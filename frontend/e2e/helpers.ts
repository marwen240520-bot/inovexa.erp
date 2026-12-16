import { expect, type APIRequestContext, type Page } from "@playwright/test";

/** Adresse de l'API (les données de test sont créées par l'API, avec la session ouverte dans le navigateur). */
export const API = (process.env.E2E_API_URL || "http://localhost:3001").replace(/\/+$/, "");
export const PASSWORD = "Essai#2026ok";

/** Première étape de l'inscription : clique l'édition Inovexa voulue (« Inovexa ERP Commerce »…) ; le formulaire apparaît ensuite. */
export async function chooseEdition(page: Page, code: string): Promise<void> {
  await page.locator(`button.ed-card[data-edition="${code}"]`).click();
  await expect(page.locator("#rg-name"), "le formulaire s'affiche une fois l'édition choisie").toBeVisible();
}

/** Inscrit une société par le vrai parcours (choix de l'édition, puis formulaire) et renvoie le jeton de session gardé par le navigateur. */
export async function registerCompany(page: Page, stamp: number, email = `e2e.${stamp}@exemple.tn`, edition = "commerce"): Promise<string> {
  await page.goto("/auth/register");
  await chooseEdition(page, edition);
  await page.fill("#rg-name", "Sami Trabelsi");
  await page.fill("#rg-companyName", `Société E2E ${stamp}`);
  await page.fill("#rg-email", email);
  await page.fill("#rg-phone", "22 535 181");
  await page.fill("#rg-password", PASSWORD);
  await page.check("#rg-terms");
  await page.locator("form button[type=submit]").click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/register"), { timeout: 30_000 });
  const token = await page.evaluate(() => localStorage.getItem("token"));
  expect(token, "jeton enregistré après l'inscription").toBeTruthy();
  return token!;
}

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
