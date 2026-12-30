import { expect, test as base, type APIRequestContext, type Page, type PlaywrightWorkerArgs } from "@playwright/test";

/**
 * Socle des parcours « modules du cœur » (dossier e2e/modules).
 *
 *  - `session` / `emptySession` : deux sociétés créées une seule fois par l'API (inscription minimale puis configuration du compte, édition Commerce, fiche société
 *    complète, visite guidée désactivée). `emptySession` n'est utilisée que pour les écrans vides : jamais de données écrites dedans qui
 *    survivent au test. On évite ainsi de passer vingt fois par l'écran d'inscription (limité à 20 par 10 minutes et par adresse IP).
 *  - `sectorSession` : une troisième société, de l'édition Hôtellerie, pour les écrans du secteur (e2e/modules/secteur.spec.ts).
 *  - `signIn(page, société)` ouvre la session dans le navigateur exactement comme le fait l'écran de connexion (jeton + profil dans le
 *    stockage local) ; le reste du parcours se fait par l'interface.
 *  - `guard` (automatique) : un parcours ÉCHOUE s'il laisse une erreur dans la console du navigateur, une erreur JavaScript non
 *    rattrapée, une requête interrompue ou une réponse HTTP ≥ 400 du site ou de l'API. Un test qui provoque volontairement un refus du
 *    serveur le déclare avec `guard.expect(...)` ; il doit alors l'avoir réellement observé.
 */
export const API = (process.env.E2E_API_URL || "http://localhost:3001").replace(/\/+$/, "");
export const SITE = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
export const PASSWORD = "Essai#2026ok";

export interface Session { token: string; user: unknown; email: string; companyName: string }

let counter = 0;
/** Identifiant unique pour les noms et adresses créés par un test (plusieurs exécutions possibles sur la même base). */
export const uniq = (prefix = "") => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

async function registerByApi(playwright: PlaywrightWorkerArgs["playwright"], label: string, sector = "commerce"): Promise<Session> {
  const stamp = uniq();
  const api = await playwright.request.newContext();
  try {
    const email = `e2e.${label}.${stamp}@exemple.tn`;
    const companyName = `Société E2E ${label} ${stamp}`;
    // Le vrai parcours d'un nouveau client : inscription minimale (email, mot de passe, conditions), puis configuration du compte
    // (profil, société, édition) — comme le font l'écran d'inscription et l'assistant « Configurez votre compte ».
    const res = await api.post(`${API}/auth/register`, { data: { email, password: PASSWORD, acceptTerms: true } });
    expect(res.status(), `inscription par l'API : ${await res.text()}`).toBeLessThan(300);
    const body = await res.json();
    expect(body.account?.setupRequired, "un compte neuf est à configurer").toBe(true);
    const headers = { Authorization: `Bearer ${body.access_token}` };
    const setup = await api.post(`${API}/account/setup`, {
      data: { name: "Sami Trabelsi", phone: "22 535 181", companyName, sector, language: "fr" },
      headers,
    });
    expect(setup.status(), `configuration du compte par l'API : ${await setup.text()}`).toBeLessThan(300);
    const configured = await setup.json();
    const user = { ...body.user, ...configured.user };
    // Ni visite guidée ni guide de page automatique : ils couvriraient l'écran.
    const onboarding = await api.patch(`${API}/onboarding`, { data: { welcomeSeen: true, tipsOff: true }, headers });
    expect(onboarding.status(), await onboarding.text()).toBeLessThan(300);
    // Mentions légales exigées avant d'émettre une facture.
    const company = await api.put(`${API}/company`, {
      data: {
        legalName: "Société E2E SARL", legalForm: "SARL", taxId: "1234567X/A/M/000", tradeRegister: "B1234562020",
        address: "12 rue de Carthage", city: "Tunis", postalCode: "1000", phone: "71000000", email: `contact.${stamp}@exemple.tn`,
      },
      headers,
    });
    expect(company.status(), await company.text()).toBeLessThan(300);
    return { token: body.access_token, user, email, companyName };
  } finally {
    await api.dispose();
  }
}

/** Appel authentifié à l'API pour préparer ou vérifier des données (le parcours testé, lui, passe par l'interface). */
export function apiFor(request: APIRequestContext, session: Session) {
  return async <T = any>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, data?: unknown, expectStatus?: number): Promise<T> => {
    const res = await request.fetch(`${API}${path}`, { method, data, headers: { Authorization: `Bearer ${session.token}` } });
    if (expectStatus) expect(res.status(), `${method} ${path} : ${await res.text()}`).toBe(expectStatus);
    else expect(res.status(), `${method} ${path} : ${await res.text()}`).toBeLessThan(300);
    const type = res.headers()["content-type"] || "";
    return (type.includes("json") ? res.json() : res.text()) as Promise<T>;
  };
}

/** Ouvre la session de `s` dans le navigateur (comme l'écran de connexion) et fixe la langue de l'interface. */
export async function signIn(page: Page, s: Session, lang: "fr" | "en" | "es" = "fr"): Promise<void> {
  const context = page.context();
  await context.addCookies([{ name: "lang", value: lang, url: `${SITE}/` }]);
  await context.addInitScript(([token, user, language]) => {
    try { localStorage.setItem("token", token); localStorage.setItem("user", user); localStorage.setItem("language", language); } catch { /* ignoré */ }
  }, [s.token, JSON.stringify(s.user), lang] as [string, string, string]);
}

export class Guard {
  /** Tout ce qui est observé et n'a pas été déclaré attendu. */
  readonly problems: string[] = [];
  private readonly expected: Array<{ re: RegExp; seen: number }> = [];

  /** Déclare qu'une requête en échec (« MÉTHODE statut url ») ou un message de console est voulu(e) par le test. */
  expect(re: RegExp) { this.expected.push({ re, seen: 0 }); }

  /** Appelé par les gestionnaires : retient le problème sauf s'il correspond à une attente déclarée. */
  report(line: string) {
    const hit = this.expected.find((e) => e.re.test(line));
    if (hit) { hit.seen++; return; }
    this.problems.push(line);
  }

  /** Les attentes déclarées doivent avoir été observées, sinon le test ne prouve rien. */
  unmet(): string[] { return this.expected.filter((e) => e.seen === 0).map((e) => `attendu mais jamais observé : ${e.re}`); }
}

type Fixtures = { guard: Guard };
type WorkerFixtures = { session: Session; emptySession: Session; sectorSession: Session };

export const test = base.extend<Fixtures, WorkerFixtures>({
  session: [async ({ playwright }, use, workerInfo) => { await use(await registerByApi(playwright, `${workerInfo.project.name}`)); }, { scope: "worker" }],
  emptySession: [async ({ playwright }, use, workerInfo) => { await use(await registerByApi(playwright, `vide-${workerInfo.project.name}`)); }, { scope: "worker" }],
  // Société de l'édition Hôtellerie (écrans du secteur : tableau de bord du métier, réservations) : ses données ne se mélangent pas à celles du Commerce.
  sectorSession: [async ({ playwright }, use, workerInfo) => { await use(await registerByApi(playwright, `hotel-${workerInfo.project.name}`, "hospitality")); }, { scope: "worker" }],
  guard: [async ({ page }, use) => {
    const guard = new Guard();
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      // « Failed to load resource » n'indique pas l'adresse : la réponse correspondante est déjà signalée par l'écouteur « response ».
      if (/Failed to load resource/.test(m.text())) return;
      guard.report(`console.error : ${m.text().slice(0, 300)} (${m.location().url || "?"})`);
    });
    page.on("pageerror", (e) => guard.report(`erreur JavaScript : ${e.message.slice(0, 300)}`));
    page.on("requestfailed", (r) => {
      const why = r.failure()?.errorText || "";
      if (/ERR_ABORTED/.test(why)) return; // navigation ou préchargement annulé par le navigateur : normal
      // Seuls le site et l'API sont sous notre contrôle. Un service tiers injoignable (ex. une police ou une image hébergée ailleurs, derrière un pare-feu
      // d'entreprise ou dans un environnement sans Internet) n'est pas un défaut de l'application : on le signale seulement en mode debug.
      if (!r.url().startsWith(API) && !r.url().startsWith(SITE)) {
        if (process.env.E2E_DEBUG) console.log(`[guard] service tiers injoignable (ignoré) : ${r.url().slice(0, 120)} (${why})`);
        return;
      }
      guard.report(`requête échouée : ${r.method()} ${r.url().slice(0, 160)} (${why})`);
    });
    page.on("response", (r) => {
      if (r.status() < 400) return;
      const url = r.url();
      if (!url.startsWith(API) && !url.startsWith(SITE)) return;
      if (process.env.E2E_DEBUG) console.log(`[guard] ${r.request().method()} ${r.status()} ${url}`);
      guard.report(`${r.request().method()} ${r.status()} ${url.slice(0, 160)}`);
    });
    await use(guard);
    expect(guard.problems, "erreurs console / réseau non attendues pendant le parcours").toEqual([]);
    expect(guard.unmet(), "attentes déclarées du test").toEqual([]);
  }, { auto: true }],
});

export { expect };

/**
 * Captures des parcours (relues à la main) : dossier test-results/captures, une par écran et par appareil.
 * On attend d'abord la fin des animations qui se terminent (fondus, graphiques) pour ne pas photographier un écran à moitié affiché ;
 * les animations infinies (pastille de l'assistant) sont ignorées, et l'attente est plafonnée à 2 s.
 */
export async function capture(page: Page, name: string, isMobile: boolean): Promise<void> {
  await page
    .evaluate(() => {
      const finite = document.getAnimations().filter((a) => {
        const iterations = (a.effect as AnimationEffect | null)?.getComputedTiming().iterations;
        return iterations !== Infinity;
      });
      return Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => undefined))), new Promise((r) => setTimeout(r, 2000))]);
    })
    .catch(() => undefined);
  await page.screenshot({ path: `test-results/captures/${name}-${isMobile ? "mobile" : "bureau"}.png`, fullPage: false });
}
