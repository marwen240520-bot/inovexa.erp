import type { APIRequestContext } from "@playwright/test";
import { apiFor, capture, expect, signIn, test, uniq, type Session } from "../fixtures";

/**
 * Affichage des écrans du cœur, sur ordinateur ET sur téléphone (projets « bureau » et « mobile ») avec des DONNÉES (pas seulement des
 * écrans vides) : chaque écran doit s'ouvrir sans erreur console ni réponse HTTP en échec (le garde-fou des tests le vérifie), avoir son
 * titre, ne pas déborder de la largeur de l'écran, et une capture est enregistrée pour relecture (test-results/captures).
 */
let seeded: Promise<{ invoiceId: number; quoteId: number }> | null = null;

function seed(request: APIRequestContext, session: Session) {
  seeded ??= (async () => {
    const api = apiFor(request, session);
    const low = await api("POST", "/products", { name: uniq("Stylo bille "), sku: uniq("AF-"), price: 1.5, quantity: 4, vatRate: 19 });
    const product = await api("POST", "/products", { name: uniq("Cahier 200 pages "), sku: uniq("AF-"), price: 6.9, quantity: 120, vatRate: 19 });
    const client = await api("POST", "/clients", { name: uniq("Librairie du Lac "), email: `${uniq("lac")}@exemple.tn`, phone: "71 555 666", address: "Les Berges du Lac, Tunis", taxId: "7654321B/A/M/000" });
    await api("POST", "/suppliers", { name: uniq("Papeterie Centrale "), email: `${uniq("pc")}@exemple.tn`, phone: "71 222 333" });
    await api("POST", "/employees", { name: uniq("Amel Ben Salah "), email: `${uniq("amel")}@exemple.tn`, position: "Caissière", department: "Magasin", salary: 1100, phone: "22 333 444", hireDate: "2025-01-15" });
    await api("POST", "/purchases", { productId: product.id, quantity: 30, unitPrice: 4.2, supplierName: "Papeterie Centrale", status: "pending" });
    await api("POST", "/sales", { productId: low.id, quantity: 2, unitPrice: 1.5, clientName: "Client comptoir", status: "completed" });
    const invoiceDraft = await api("POST", "/documents", { type: "invoice", partyId: client.id, lines: [{ productId: product.id, quantity: 10 }] });
    const invoice = await api<any>("POST", `/documents/${invoiceDraft.id}/validate`);
    await api("POST", `/documents/${invoice.id}/payments`, { amount: 20, method: "cash" });
    const quoteDraft = await api("POST", "/documents", { type: "quote", partyId: client.id, lines: [{ productId: low.id, quantity: 50 }] });
    const quote = await api<any>("POST", `/documents/${quoteDraft.id}/validate`);
    return { invoiceId: invoice.id as number, quoteId: quote.id as number };
  })();
  return seeded;
}

const PAGES: Array<[name: string, path: string | ((ids: { invoiceId: number; quoteId: number }) => string)]> = [
  ["tableau-de-bord", "/dashboard"],
  ["clients", "/dashboard/clients"],
  ["produits", "/dashboard/products"],
  ["fournisseurs", "/dashboard/suppliers"],
  ["caisse", "/dashboard/pos"],
  ["ventes", "/dashboard/sales"],
  ["achats", "/dashboard/purchases"],
  ["commandes", "/dashboard/orders"],
  ["stock", "/dashboard/stock"],
  ["rh", "/dashboard/hr"],
  ["documents", "/dashboard/documents"],
  ["document-facture", (ids) => `/dashboard/documents/${ids.invoiceId}`],
  ["document-devis", (ids) => `/dashboard/documents/${ids.quoteId}`],
  ["document-nouveau", "/dashboard/documents/new?type=invoice"],
  ["reglements", "/dashboard/documents/payments"],
  ["comptabilite", "/dashboard/accounting"],
  ["finance", "/dashboard/finance"],
  ["rapports", "/dashboard/reports"],
  ["parametres", "/dashboard/settings"],
  ["societe", "/dashboard/company"],
];

test.describe("Affichage des écrans du cœur", () => {
  for (const [name, target] of PAGES) {
    test(`${name} : s'ouvre sans erreur, sans débordement horizontal`, async ({ page, request, session, isMobile }) => {
      const ids = await seed(request, session);
      await signIn(page, session);
      await page.goto(typeof target === "function" ? target(ids) : target);
      await expect(page.locator("h1").first()).toBeVisible({ timeout: 25_000 });
      // Laisse les chargements de données se terminer (les erreurs tardives sont ainsi vues par le garde-fou)
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
      await page.waitForTimeout(400);

      const body = (await page.locator("body").innerText()).slice(0, 4000);
      expect(body, "page d'erreur technique affichée").not.toMatch(/Application error|Unhandled Runtime Error|This page couldn.t load|Internal Server Error/i);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, "la page déborde de l'écran en largeur (px)").toBeLessThanOrEqual(1);
      await capture(page, `ecran-${name}`, isMobile);
    });
  }
});
