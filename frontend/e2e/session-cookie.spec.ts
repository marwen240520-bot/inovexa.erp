import { expect, test, type Page, type Request } from "@playwright/test";
import { completeSetup, submitRegistration } from "./helpers";

/**
 * Session par cookie HttpOnly + rafraîchissement automatique, dans un vrai navigateur.
 * Ne tourne que si E2E_COOKIE=1 : l'API doit être lancée avec AUTH_COOKIE=true AUTH_REFRESH=true AUTH_TOKEN_IN_BODY=false
 * et le site construit avec NEXT_PUBLIC_AUTH_COOKIE=true NEXT_PUBLIC_AUTH_REFRESH=true (voir e2e/README.md).
 *
 * Robustesse (P3-5) : l'expiration du jeton d'accès est SIMULÉE en supprimant son cookie, comme le fait le navigateur à l'échéance.
 * Le test ne dépend donc plus d'un jeton à durée de vie très courte (JWT_EXPIRES_IN=10s) : sur une machine lente ou au premier
 * chargement d'une page, le jeton expirait « tout seul » pendant le test et ajoutait des rafraîchissements parasites au décompte.
 * Avec la durée de vie par défaut, seuls les rafraîchissements provoqués par le test sont comptés. Les pages sont aussi chargées une
 * première fois avant la mesure, pour que la lenteur d'un premier affichage ne compte pas.
 *
 * Robustesse (v8) : la page finit de charger APRÈS le moment où le test croyait qu'elle avait fini. `waitForLoadState("networkidle")`
 * revient tout de suite après une navigation interne (configuration → tableau de bord : le document ne change pas, l'état « inactif »
 * déjà atteint est renvoyé) et, après un rechargement, des requêtes tardives de la page (indicateurs du métier, guide) partent encore.
 * Elles croisaient alors une étape du test : jeton supprimé → un renouvellement de plus que prévu (« [200, 200] »), ou déconnexion →
 * la page reçoit un 401, se redirige vers la connexion et détruit le contexte de l'évaluation en cours. `settle` attend donc que la
 * page n'ait plus aucune requête en cours vers l'API avant chaque étape qui touche à la session. Aucune vérification n'est retirée.
 */
test.skip(process.env.E2E_COOKIE !== "1", "E2E_COOKIE=1 requis (API et site en mode cookie)");

const API = (process.env.E2E_API_URL || "http://localhost:3001").replace(/\/+$/, "");
const PASSWORD = "Essai#2026ok";
const stamp = Date.now();

/** Attend qu'aucune requête vers l'API ne soit en cours ni n'ait fini depuis `quietMs` (la page a fini ses chargements). */
async function settle(page: Page, { quietMs = 700, timeoutMs = 20_000 } = {}): Promise<void> {
  let inFlight = 0;
  let lastActivity = Date.now();
  const started = (r: Request) => { if (r.url().startsWith(API)) { inFlight += 1; lastActivity = Date.now(); } };
  const ended = (r: Request) => { if (r.url().startsWith(API)) { inFlight = Math.max(0, inFlight - 1); lastActivity = Date.now(); } };
  page.on("request", started);
  page.on("requestfinished", ended);
  page.on("requestfailed", ended);
  try {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (inFlight === 0 && Date.now() - lastActivity >= quietMs) return;
      await page.waitForTimeout(100);
    }
  } finally {
    page.off("request", started);
    page.off("requestfinished", ended);
    page.off("requestfailed", ended);
  }
}

test("cookie HttpOnly, renouvellement après expiration du jeton, déconnexion", async ({ page, context, request, baseURL }) => {
  // Échauffement : premiers affichages du site et de l'API (rendu serveur à froid) hors de la partie mesurée.
  for (const path of ["/auth/register", "/dashboard"]) await request.get(`${baseURL}${path}`, { maxRedirects: 0, failOnStatusCode: false });
  await request.get(`${API}/health`, { failOnStatusCode: false });

  const refreshCalls: number[] = [];
  page.on("response", (r) => { if (r.url().startsWith(`${API}/auth/refresh`)) refreshCalls.push(r.status()); });

  // 1. Inscription par l'écran, puis configuration du compte (profil, société, édition) : l'ERP s'ouvre ensuite
  await submitRegistration(page, `cookie.${stamp}@exemple.tn`);
  await completeSetup(page, { name: "Sami Cookie", company: `Société Cookie ${stamp}`, edition: "commerce" });
  // Le tableau de bord finit ses chargements (et ses éventuels rafraîchissements) avant que le test ne compte quoi que ce soit.
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);
  await settle(page);

  // 2. Le vrai jeton n'est jamais lisible par le JavaScript de la page
  expect(await page.evaluate(() => localStorage.getItem("token"))).toBe("cookie-session");
  expect(await page.evaluate(() => document.cookie)).not.toContain("inovexa_session");
  const cookies = await context.cookies();
  const session = cookies.find((c) => c.name === "inovexa_session");
  const refresh = cookies.find((c) => c.name === "inovexa_refresh");
  expect(session?.httpOnly, "cookie de session HttpOnly").toBe(true);
  expect(refresh?.httpOnly, "cookie de rafraîchissement HttpOnly").toBe(true);

  // 3. Session valide
  const me = () => page.evaluate(async (api) => (await fetch(`${api}/auth/me`, { credentials: "include", cache: "no-store" })).status, API);
  expect(await me()).toBe(200);

  // 4. Le jeton d'accès disparaît (ce que fait le navigateur à son expiration) : la page doit se rattraper seule grâce au
  //    cookie de rafraîchissement, avec UN seul renouvellement, puis rejouer la requête.
  await context.clearCookies({ name: "inovexa_session" });
  refreshCalls.length = 0;
  expect(await me(), "toujours connecté après expiration du jeton").toBe(200);
  expect(refreshCalls, `rafraîchissements observés : ${JSON.stringify(refreshCalls)}`).toEqual([200]);
  expect((await context.cookies()).find((c) => c.name === "inovexa_session")?.httpOnly, "nouveau cookie de session HttpOnly").toBe(true);

  // 4 bis. Cinq requêtes en même temps sans jeton : un seul renouvellement partagé (pas de rafale, pas de déconnexion)
  await settle(page);
  await context.clearCookies({ name: "inovexa_session" });
  refreshCalls.length = 0;
  const statuses = await page.evaluate(async (api) => Promise.all(Array.from({ length: 5 }, async () => (await fetch(`${api}/auth/me`, { credentials: "include", cache: "no-store" })).status)), API);
  expect(statuses).toEqual([200, 200, 200, 200, 200]);
  expect(refreshCalls.filter((s) => s === 200).length, `rafraîchissements observés : ${JSON.stringify(refreshCalls)}`).toBe(1);

  // 5. Rechargement complet : la session survit
  await page.reload();
  await settle(page);
  expect(await me()).toBe(200);

  // 6. Déconnexion : les deux cookies disparaissent et l'API répond 401
  const out = await page.evaluate(async (api) => (await fetch(`${api}/auth/logout`, { method: "POST", credentials: "include" })).status, API);
  expect(out).toBeLessThan(300);
  const after = await context.cookies();
  expect(after.find((c) => c.name === "inovexa_session")).toBeUndefined();
  expect(after.find((c) => c.name === "inovexa_refresh")).toBeUndefined();
  expect(await me()).toBe(401);
});
