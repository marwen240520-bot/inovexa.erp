import { expect, type APIRequestContext, type Page } from "@playwright/test";

/** Adresse de l'API (les données de test sont créées par l'API, avec la session ouverte dans le navigateur). */
export const API = (process.env.E2E_API_URL || "http://localhost:3001").replace(/\/+$/, "");
export const PASSWORD = "Essai#2026ok";

/**
 * Étape « Secteur » de l'assistant de configuration : clique l'édition Inovexa voulue (« Inovexa ERP Commerce »…) ; le rappel de
 * l'édition choisie et le bouton « Continuer » (vers l'étape « Modules ») apparaissent ensuite.
 */
export async function chooseEdition(page: Page, code: string): Promise<void> {
  await page.locator(`button.ed-card[data-edition="${code}"]`).click();
  await expect(page.locator("#rg-sector"), "le rappel de l'édition choisie s'affiche").toBeVisible();
  await expect(setupNext(page), "« Continuer » apparaît une fois l'édition choisie").toBeVisible();
}

/** Sélecteur de modules de l'étape « Modules » de l'assistant (ses rubriques sont fermées à l'arrivée). */
export const modulePicker = (page: Page) => page.getByTestId("module-picker");

/** Ouvre la rubrique du sélecteur qui contient ce module, si elle est fermée (une rubrique fermée cache ses cases), et renvoie la case du module. */
export async function revealModule(page: Page, key: string) {
  const box = modulePicker(page).locator(`input[data-module="${key}"]`);
  if (!(await box.isVisible())) {
    const panelId = await box.evaluate((el) => el.closest("[role='region']")?.id ?? "");
    await modulePicker(page).locator(`button[aria-controls="${panelId}"]`).click();
  }
  return box;
}

/**
 * Étape « Modules » : coche EXACTEMENT ces modules (clés du catalogue : « sales », « stock »…). Part de « Le strict minimum », puis ouvre la
 * rubrique de chaque module demandé avant de le cocher.
 */
export async function pickSetupModules(page: Page, keys: string[]): Promise<void> {
  await page.getByTestId("setup-pick-none").click();
  for (const key of keys) await (await revealModule(page, key)).check();
}

/** Remplit l'inscription (email, mot de passe, conditions) et l'envoie ; attend l'arrivée sur l'assistant de configuration. */
export async function submitRegistration(page: Page, email: string, path = "/auth/register"): Promise<void> {
  await page.goto(path);
  await page.fill("#rg-email", email);
  await page.fill("#rg-password", PASSWORD);
  await page.check("#rg-terms");
  await page.locator("form button[type=submit]").click();
  await page.waitForURL((url) => url.pathname.startsWith("/setup"), { timeout: 30_000 });
  // Premier champ de l'assistant (indépendant de la langue d'affichage : sans cookie « lang », le site suit celle du navigateur).
  await expect(page.locator("#su-name")).toBeVisible();
}

/** Bouton principal de l'assistant : « Continuer » aux trois premières étapes, « Terminer la configuration » à la dernière (étape « Modules »). */
export const setupNext = (page: Page) => page.locator("form.su-root button[type=submit]");

/**
 * Choisit une valeur dans une liste à drapeaux de l'assistant (champs « Langue » et « Pays ») comme le fait une personne : ouvrir la liste, puis
 * cliquer l'option — repérée par sa valeur (« en », « FR »), donc sans dépendre de la langue d'affichage. `field` est l'identifiant du champ
 * (« #su-language », « #su-countryCode »).
 */
export async function chooseFlagOption(page: Page, field: string, value: string): Promise<void> {
  const control = page.locator(field);
  await control.click();
  await expect(control).toHaveAttribute("aria-expanded", "true");
  await page.locator(`${field}-list [role="option"][data-value="${value}"]`).click();
  await expect(control).toHaveAttribute("aria-expanded", "false");
}

export interface SetupInput {
  name?: string; phone?: string; company: string; edition?: string;
  /** Modules à ouvrir (clés du catalogue). Sans cette liste : ceux que l'édition conseille, tels que l'assistant les propose. */
  modules?: string[];
}

/** Parcourt les quatre étapes de l'assistant (profil, société, secteur, modules) et attend l'arrivée dans l'ERP. */
export async function completeSetup(page: Page, input: SetupInput): Promise<void> {
  await page.fill("#su-name", input.name ?? "Sami Trabelsi");
  await page.fill("#su-phone", input.phone ?? "22 535 181");
  await setupNext(page).click();
  await expect(page.locator("#su-companyName")).toBeVisible();
  await page.fill("#su-companyName", input.company);
  await setupNext(page).click();
  await expect(page.locator("button.ed-card").first()).toBeVisible();
  if (input.edition) await chooseEdition(page, input.edition);
  await setupNext(page).click();
  await expect(modulePicker(page), "l'étape « Modules » s'affiche après le secteur").toBeVisible();
  if (input.modules) await pickSetupModules(page, input.modules);
  await setupNext(page).click();
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), { timeout: 30_000 });
}

/**
 * Inscrit une société par le vrai parcours — inscription (email + mot de passe), puis assistant de configuration (profil, société,
 * secteur, modules) — et renvoie le jeton de session gardé par le navigateur.
 */
export async function registerCompany(page: Page, stamp: number, email = `e2e.${stamp}@exemple.tn`, edition = "commerce"): Promise<string> {
  await submitRegistration(page, email);
  await completeSetup(page, { company: `Société E2E ${stamp}`, edition });
  const token = await page.evaluate(() => localStorage.getItem("token"));
  expect(token, "jeton enregistré après l'inscription").toBeTruthy();
  return token!;
}

/** Compte neuf créé par l'API avec l'inscription minimale (email, mot de passe, conditions) : il reste à le configurer. */
export async function registerMinimalByApi(request: APIRequestContext, email: string, extra: Record<string, unknown> = {}) {
  const res = await request.post(`${API}/auth/register`, { data: { email, password: PASSWORD, acceptTerms: true, ...extra } });
  expect(res.status(), `inscription par l'API : ${await res.text()}`).toBe(201);
  const body = await res.json();
  return { token: body.access_token as string, user: body.user, account: body.account, email };
}

/** Une photo valide de 1 × 1 pixel (PNG), pour tester l'envoi de la photo de profil. */
export const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

/** Appel authentifié à l'API ; échoue avec le corps de la réponse si le statut n'est pas un succès. */
export function apiClient(request: APIRequestContext, token: string) {
  return async <T = any>(method: "GET" | "POST" | "PUT" | "PATCH", path: string, data?: unknown): Promise<T> => {
    const res = await request.fetch(`${API}${path}`, { method, data, headers: { Authorization: `Bearer ${token}` } });
    expect(res.status(), `${method} ${path} : ${await res.text()}`).toBeLessThan(300);
    const type = res.headers()["content-type"] || "";
    return (type.includes("json") ? res.json() : res.text()) as Promise<T>;
  };
}

/** Fiche société complète : les mentions légales sont exigées avant d'émettre une facture. */
export async function completeCompany(call: ReturnType<typeof apiClient>, stamp: number) {
  await call("PUT", "/company", {
    legalName: "Société E2E SARL", legalForm: "SARL", taxId: "1234567X/A/M/000", tradeRegister: "B1234562020",
    address: "12 rue de Carthage", city: "Tunis", postalCode: "1000", phone: "71000000", email: `contact.${stamp}@exemple.tn`,
  });
}
