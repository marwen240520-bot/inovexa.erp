import { expect, test } from "@playwright/test";
import { apiClient, completeCompany, registerCompany } from "./helpers";

/**
 * Le module Factures & devis s'affiche dans la langue choisie : liste, fiche d'une facture et d'un devis, saisie, règlements.
 * Pour l'anglais et l'espagnol, la page ne doit plus contenir les libellés français de l'interface (le contenu légal de la
 * pièce — montant en lettres, « 30 jours » — reste celui du document émis).
 */
const stamp = Date.now();

const EXPECTED: Record<"fr" | "en" | "es", { invoice: string[]; quote: string[]; list: string[]; editor: string[]; payments: string[] }> = {
  fr: { list: ["Factures", "Reste dû"], invoice: ["Encaisser", "Créer un avoir", "Reste dû"], quote: ["Devis accepté", "Convertir en facture"], editor: ["Enregistrer le brouillon", "+ Ajouter une ligne"], payments: ["Journal des règlements"] },
  en: { list: ["Invoices", "Balance due"], invoice: ["Record payment", "Create a credit note", "Balance due"], quote: ["Quote accepted", "Convert to invoice"], editor: ["Save draft", "+ Add a line"], payments: ["Payment journal"] },
  es: { list: ["Facturas", "Pendiente"], invoice: ["Cobrar", "Crear una nota de crédito", "Pendiente"], quote: ["Presupuesto aceptado", "Convertir en factura"], editor: ["Guardar borrador", "+ Añadir una línea"], payments: ["Diario de pagos"] },
};

/**
 * Libellés de l'interface française qui ne doivent pas apparaître en anglais ni en espagnol. Les bornes de mot sont écrites
 * avec \p{L} : « \b » ignore les lettres accentuées (« Échéance », « Payée »…).
 */
const FRENCH_UI = /(?<!\p{L})(Brouillon|Encaisser|Enregistrer|Échéance|Règlements?|Reste dû|Total TTC|Total HT|Annuler|Valider|Dupliquer|Désignation|Remises?|Avoirs?|Devis|Créer|Ajouter|Statut|Tous les statuts|Validée?|Payées?|Partielle|Impayée)(?!\p{L})/u;

test("le module Factures & devis suit la langue choisie (FR, EN, ES)", async ({ page, request, context }) => {
  const token = await registerCompany(page, stamp, `langues.${stamp}@exemple.tn`);
  const call = apiClient(request, token);
  // Ni visite guidée ni guide de page automatique : ils couvriraient l'écran.
  await call("PATCH", "/onboarding", { welcomeSeen: true, tipsOff: true });
  await completeCompany(call, stamp);
  const product = await call("POST", "/products", { name: "Article E2E", sku: `L-${stamp}`, price: 100, quantity: 50, vatRate: 19 });
  const client = await call("POST", "/clients", { name: "Client E2E", email: `client.${stamp}@exemple.tn`, phone: "22000000", address: "5 avenue Habib Bourguiba" });
  const draft = await call("POST", "/documents", { type: "invoice", partyId: client.id, lines: [{ productId: product.id, quantity: 2 }] });
  const invoice = await call("POST", `/documents/${draft.id}/validate`);
  await call("POST", `/documents/${invoice.id}/payments`, { amount: 50, method: "transfer" });
  const quoteDraft = await call("POST", "/documents", { type: "quote", partyId: client.id, lines: [{ productId: product.id, quantity: 1 }] });
  const quote = await call("POST", `/documents/${quoteDraft.id}/validate`);

  const screens = [
    ["list", "/dashboard/documents"],
    ["invoice", `/dashboard/documents/${invoice.id}`],
    ["quote", `/dashboard/documents/${quote.id}`],
    ["editor", "/dashboard/documents/new?type=invoice"],
    ["payments", "/dashboard/documents/payments"],
  ] as const;

  // Cookie de langue posé à la racine du site (comme le fait le sélecteur de langue), pas seulement sur la page courante.
  const site = new URL(page.url()).origin;
  for (const lang of ["fr", "en", "es"] as const) {
    await context.addCookies([{ name: "lang", value: lang, url: `${site}/` }]);
    await page.evaluate((l) => localStorage.setItem("language", l), lang);
    for (const [screen, path] of screens) {
      await page.goto(path);
      const main = page.locator("main");
      for (const label of EXPECTED[lang][screen]) await expect(main.getByText(label, { exact: false }).first(), `${lang} · ${screen} : « ${label} »`).toBeVisible({ timeout: 20_000 });
      if (lang !== "fr") {
        const text = await main.innerText();
        // Les données saisies par le test (noms, adresse) et le contenu légal de la pièce ne sont pas des libellés d'interface.
        const leftover = text.split("\n").find((line) => FRENCH_UI.test(line));
        expect(leftover, `${lang} · ${screen} : texte resté en français`).toBeUndefined();
      }
    }
  }
});
