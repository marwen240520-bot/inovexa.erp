import { expect, test } from "@playwright/test";
import { apiClient, completeCompany, registerCompany } from "./helpers";

/**
 * Langue des documents PDF : réglée une fois pour la société (Paramètres › Société & fiscalité › « Langue des documents PDF »), puis
 * choisie à chaque téléchargement dans la liste de la fiche du document (à côté du bouton « PDF »).
 *
 * Ce test vérifie le parcours dans le navigateur : le réglage est enregistré, la fiche propose la langue de la société, et chaque clic sur
 * « PDF » demande bien `/documents/:id/pdf?lang=…` dans la langue choisie et reçoit un vrai PDF. Le contenu des PDF (libellés français,
 * anglais, espagnol ; montant en lettres seulement en français) est vérifié par la suite de tests du serveur (`pdf-language.e2e.js`).
 */
const stamp = Date.now();
const PDF_LANGUAGE_LABEL = /Langue du PDF|PDF language|Idioma del PDF/;

test("langue des PDF : réglage de la société, puis choix à chaque téléchargement", async ({ page, request }) => {
  const token = await registerCompany(page, stamp, `pdf.${stamp}@exemple.tn`);
  const call = apiClient(request, token);
  // Ni visite guidée ni guide de page automatique : ils couvriraient l'écran.
  await call("PATCH", "/onboarding", { welcomeSeen: true, tipsOff: true });
  await completeCompany(call, stamp);
  const product = await call("POST", "/products", { name: "Article PDF", sku: `P-${stamp}`, price: 100, quantity: 50, vatRate: 19 });
  const client = await call("POST", "/clients", { name: "Client PDF", email: `client.pdf.${stamp}@exemple.tn`, phone: "22000000", address: "5 avenue Habib Bourguiba" });
  const draft = await call("POST", "/documents", { type: "invoice", partyId: client.id, lines: [{ productId: product.id, quantity: 2 }] });
  const invoice = await call("POST", `/documents/${draft.id}/validate`);

  // Le PDF s'ouvre dans un nouvel onglet : il n'a pas à rester ouvert pendant le test.
  page.on("popup", (popup) => { void popup.close(); });

  // 1. Une société neuve imprime en français.
  expect((await call("GET", "/company")).documentLanguage, "langue des documents d'une société neuve").toBe("fr");

  // 2. Société & fiscalité : la liste propose le français ; on choisit l'anglais et on enregistre.
  await page.goto("/dashboard/company");
  await expect(page.getByLabel("Raison sociale"), "la fiche société est chargée").toHaveValue("Société E2E SARL", { timeout: 20_000 });
  const setting = page.getByLabel("Langue des documents PDF");
  await expect(setting).toHaveValue("fr");
  await expect(setting.locator("option")).toHaveText(["Français", "English", "Español"]);
  await setting.selectOption("en");
  const saved = page.waitForResponse((res) => res.request().method() === "PUT" && /\/company$/.test(res.url()));
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  expect((await saved).status(), "enregistrement de la fiche société").toBeLessThan(300);
  await expect(page.getByText("Fiche société enregistrée.")).toBeVisible();
  expect((await call("GET", "/company")).documentLanguage, "langue enregistrée par le serveur").toBe("en");

  // 3. Fiche de la facture : la liste propose la langue de la société, et « PDF » la demande.
  const pdfRequest = async (): Promise<{ lang: string | null; status: number; type: string; magic: string }> => {
    const [response] = await Promise.all([
      page.waitForResponse((res) => /\/documents\/\d+\/pdf/.test(res.url())),
      page.getByRole("button", { name: "PDF", exact: true }).click(),
    ]);
    const body = await response.body();
    return { lang: new URL(response.url()).searchParams.get("lang"), status: response.status(), type: response.headers()["content-type"] ?? "", magic: body.subarray(0, 4).toString("latin1") };
  };

  await page.goto(`/dashboard/documents/${invoice.id}`);
  const pdfLanguage = page.getByLabel(PDF_LANGUAGE_LABEL);
  await expect(pdfLanguage, "la fiche propose la langue des documents de la société").toHaveValue("en", { timeout: 20_000 });
  expect(await pdfRequest()).toEqual({ lang: "en", status: 200, type: expect.stringContaining("application/pdf"), magic: "%PDF" });

  // 4. Un autre choix pour ce seul téléchargement : espagnol, puis français ; la société garde l'anglais.
  await pdfLanguage.selectOption("es");
  expect(await pdfRequest()).toEqual({ lang: "es", status: 200, type: expect.stringContaining("application/pdf"), magic: "%PDF" });
  await pdfLanguage.selectOption("fr");
  expect(await pdfRequest()).toEqual({ lang: "fr", status: 200, type: expect.stringContaining("application/pdf"), magic: "%PDF" });
  expect((await call("GET", "/company")).documentLanguage, "un choix de téléchargement ne change pas le réglage de la société").toBe("en");

  // 5. Le serveur refuse une langue inconnue au lieu de l'ignorer.
  const refused = await request.get(`${process.env.E2E_API_URL || "http://localhost:3001"}/documents/${invoice.id}/pdf?lang=de`, { headers: { Authorization: `Bearer ${token}` } });
  expect(refused.status(), "langue de PDF inconnue").toBe(400);
});
