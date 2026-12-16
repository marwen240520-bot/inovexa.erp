import { expect, test, type APIRequestContext } from "@playwright/test";
import { chooseEdition } from "./helpers";

/**
 * Parcours complet d'une société : inscription par l'écran, puis produit, client, facture validée, règlement et export
 * TEIF (El Fatoora). L'inscription passe par le vrai formulaire ; la suite passe par l'API avec la session ouverte dans le
 * navigateur, puis l'écran des documents est rouvert pour vérifier que la facture y apparaît.
 */
const API = (process.env.E2E_API_URL || "http://localhost:3001").replace(/\/+$/, "");
const PASSWORD = "Essai#2026ok";
const stamp = Date.now();
const EMAIL = `e2e.${stamp}@exemple.tn`;

async function call(request: APIRequestContext, token: string, method: "GET" | "POST" | "PUT", path: string, data?: unknown) {
  const res = await request.fetch(`${API}${path}`, { method, data, headers: { Authorization: `Bearer ${token}` } });
  return res;
}

test("inscription → facture → règlement → export TEIF", async ({ page, request }) => {
  // 1. Inscription par l'écran
  await page.goto("/auth/register");
  await chooseEdition(page, "commerce"); // l'édition Inovexa se choisit avant le formulaire
  await page.fill("#rg-name", "Sami Trabelsi");
  await page.fill("#rg-companyName", `Société E2E ${stamp}`);
  await page.fill("#rg-email", EMAIL);
  await page.fill("#rg-phone", "22 535 181");
  await page.fill("#rg-password", PASSWORD);
  await page.check("#rg-terms");
  await page.locator("form button[type=submit]").click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/register"), { timeout: 30_000 });

  // 2. Session ouverte dans le navigateur
  const token = await page.evaluate(() => localStorage.getItem("token"));
  expect(token, "jeton enregistré après l'inscription").toBeTruthy();

  // 3. Fiche société complète (mentions légales exigées avant d'émettre une facture), produit, client, facture
  let res = await call(request, token!, "PUT", "/company", { legalName: "Société E2E SARL", legalForm: "SARL", taxId: "1234567X/A/M/000", tradeRegister: "B1234562020", address: "12 rue de Carthage", city: "Tunis", postalCode: "1000", phone: "71000000", email: `contact.${stamp}@exemple.tn` });
  expect(res.status(), await res.text()).toBeLessThan(300);
  res = await call(request, token!, "POST", "/products", { name: "Article E2E", sku: `E2E-${stamp}`, price: 100, quantity: 50, vatRate: 19 });
  expect(res.status(), await res.text()).toBeLessThan(300);
  const product = await res.json();
  res = await call(request, token!, "POST", "/clients", { name: "Client E2E", email: `client.${stamp}@exemple.tn`, phone: "22000000", address: "5 avenue Habib Bourguiba", taxId: "7654321B/A/M/000" });
  expect(res.status(), await res.text()).toBeLessThan(300);
  const client = await res.json();
  res = await call(request, token!, "POST", "/documents", { type: "invoice", partyId: client.id, lines: [{ productId: product.id, quantity: 2 }] });
  expect(res.status(), await res.text()).toBe(201);
  const draft = await res.json();
  res = await call(request, token!, "POST", `/documents/${draft.id}/validate`);
  expect(res.status(), await res.text()).toBeLessThan(300);
  const invoice = await res.json();
  expect(invoice.number).toMatch(/^FA-\d{4}-\d{5}$/);

  // 4. Règlement total
  res = await call(request, token!, "POST", `/documents/${invoice.id}/payments`, { amount: Number(invoice.balanceDue), method: "cash" });
  expect(res.status(), await res.text()).toBe(201);
  expect((await res.json()).document.paymentStatus).toBe("paid");

  // 5. Export TEIF
  res = await call(request, token!, "GET", `/documents/${invoice.id}/teif`);
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain('<TEIF version="1.8.8"');

  // 6. L'écran liste la facture
  await page.goto("/dashboard/documents");
  await expect(page.getByText(invoice.number).first()).toBeVisible({ timeout: 20_000 });
});
