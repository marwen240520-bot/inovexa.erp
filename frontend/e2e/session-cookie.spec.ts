import { expect, test } from "@playwright/test";
import { chooseEdition } from "./helpers";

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
 */
test.skip(process.env.E2E_COOKIE !== "1", "E2E_COOKIE=1 requis (API et site en mode cookie)");

const API = (process.env.E2E_API_URL || "http://localhost:3001").replace(/\/+$/, "");
const PASSWORD = "Essai#2026ok";
const stamp = Date.now();

test("cookie HttpOnly, renouvellement après expiration du jeton, déconnexion", async ({ page, context, request, baseURL }) => {
  // Échauffement : premiers affichages du site et de l'API (rendu serveur à froid) hors de la partie mesurée.
  for (const path of ["/auth/register", "/dashboard"]) await request.get(`${baseURL}${path}`, { maxRedirects: 0, failOnStatusCode: false });
  await request.get(`${API}/health`, { failOnStatusCode: false });

  const refreshCalls: number[] = [];
  page.on("response", (r) => { if (r.url().startsWith(`${API}/auth/refresh`)) refreshCalls.push(r.status()); });

  // 1. Inscription par l'écran
  await page.goto("/auth/register");
  await chooseEdition(page, "commerce"); // l'édition Inovexa se choisit avant le formulaire
  await page.fill("#rg-name", "Sami Cookie");
  await page.fill("#rg-companyName", `Société Cookie ${stamp}`);
  await page.fill("#rg-email", `cookie.${stamp}@exemple.tn`);
  await page.fill("#rg-phone", "22 535 181");
  await page.fill("#rg-password", PASSWORD);
  await page.check("#rg-terms");
  await page.locator("form button[type=submit]").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/auth/register"), { timeout: 30_000 });
  // Le tableau de bord finit ses chargements (et ses éventuels rafraîchissements) avant que le test ne compte quoi que ce soit.
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);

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
  await context.clearCookies({ name: "inovexa_session" });
  refreshCalls.length = 0;
  const statuses = await page.evaluate(async (api) => Promise.all(Array.from({ length: 5 }, async () => (await fetch(`${api}/auth/me`, { credentials: "include", cache: "no-store" })).status)), API);
  expect(statuses).toEqual([200, 200, 200, 200, 200]);
  expect(refreshCalls.filter((s) => s === 200).length, `rafraîchissements observés : ${JSON.stringify(refreshCalls)}`).toBe(1);

  // 5. Rechargement complet : la session survit
  await page.reload();
  expect(await me()).toBe(200);

  // 6. Déconnexion : les deux cookies disparaissent et l'API répond 401
  const out = await page.evaluate(async (api) => (await fetch(`${api}/auth/logout`, { method: "POST", credentials: "include" })).status, API);
  expect(out).toBeLessThan(300);
  const after = await context.cookies();
  expect(after.find((c) => c.name === "inovexa_session")).toBeUndefined();
  expect(after.find((c) => c.name === "inovexa_refresh")).toBeUndefined();
  expect(await me()).toBe(401);
});
