import { apiFor, capture, expect, signIn, test, uniq } from "../fixtures";

/**
 * Parcours commercial COMPLET par l'interface, sans raccourci par l'API pour les actions testées :
 * nouveau devis (client + produit) → brouillon enregistré → validé (numéro légal) → accepté → converti en facture (brouillon)
 * → facture validée → encaissée en totalité → « Payée », reste dû 0, stock du produit décrémenté, règlement dans le journal.
 * L'API ne sert qu'à préparer le client et le produit et à vérifier ce que le serveur a réellement enregistré.
 */
test.describe("Devis → facture → règlement", () => {
  test("du devis à l'encaissement, avec le stock et le journal des règlements", async ({ page, request, session, isMobile }) => {
    const api = apiFor(request, session);
    const clientName = uniq("Client DV ");
    const productName = uniq("Article DV ");
    const sku = uniq("DV-");
    const client = await api("POST", "/clients", { name: clientName, email: `${uniq("dv")}@exemple.tn`, phone: "22000000", address: "1 rue de Tunis", taxId: "7654321B/A/M/000" });
    const product = await api("POST", "/products", { name: productName, sku, price: 100, quantity: 20, vatRate: 19 });
    const stockOf = async () => Number((await api<any[]>("GET", "/products")).find((p) => p.id === product.id)?.quantity);
    expect(await stockOf()).toBe(20);

    await signIn(page, session);

    // 1. Nouveau devis : client, produit, quantité
    await page.goto("/dashboard/documents/new?type=quote");
    await expect(page.getByRole("heading", { name: "Nouveau devis" })).toBeVisible();
    await page.locator("label", { hasText: /^Client/ }).locator("select").selectOption({ label: clientName });
    await page.getByRole("combobox", { name: "Produit" }).selectOption({ label: `${sku} · ${productName}` });
    await expect(page.getByLabel("Prix unitaire HT")).toHaveValue(/^100(\.0+)?$/);
    await page.getByLabel("Quantité", { exact: true }).fill("3");
    await capture(page, "devis-saisie", isMobile);
    await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();

    // 2. Fiche du devis en brouillon → validation (numéro légal attribué)
    await page.waitForURL(/\/dashboard\/documents\/\d+$/);
    const quoteId = Number(page.url().split("/").pop());
    await expect(page.getByRole("heading", { name: /Devis \(brouillon\)/ })).toBeVisible();
    await page.getByRole("button", { name: "Valider", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Document validé" })).toBeVisible();
    const quote = await api<any>("GET", `/documents/${quoteId}`);
    expect(quote.number, "numéro légal attribué").toMatch(/\d{4}/);
    expect(quote).toMatchObject({ type: "quote", partyId: client.id });
    expect(Number(quote.totalHT)).toBe(300);
    await expect(page.getByRole("heading", { name: new RegExp(quote.number) })).toBeVisible();
    await capture(page, "devis-valide", isMobile);

    // 3. Devis accepté, puis converti en facture (brouillon)
    await page.getByRole("button", { name: "Devis accepté" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Devis accepté." })).toBeVisible();
    await expect.poll(async () => (await api<any>("GET", `/documents/${quoteId}`)).status).toBe("accepted");
    await page.getByRole("button", { name: "Convertir en facture" }).click();
    await page.waitForURL((url) => /\/dashboard\/documents\/\d+$/.test(url.pathname) && !url.pathname.endsWith(`/${quoteId}`));
    const invoiceId = Number(page.url().split("/").pop());
    await expect(page.getByRole("heading", { name: /Facture \(brouillon\)/ })).toBeVisible();
    expect(await stockOf(), "un brouillon ne touche pas au stock").toBe(20);

    // 4. Validation de la facture : numéro FA-AAAA-NNNNN, stock décrémenté de 3
    await page.getByRole("button", { name: "Valider", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Document validé" })).toBeVisible();
    const invoice = await api<any>("GET", `/documents/${invoiceId}`);
    expect(invoice.number).toMatch(/^FA-\d{4}-\d{5}$/);
    expect(invoice).toMatchObject({ type: "invoice", status: "validated", paymentStatus: "unpaid" });
    expect(Number(invoice.balanceDue)).toBeGreaterThan(0);
    await expect.poll(stockOf, "la facture validée décrémente le stock").toBe(17);
    await capture(page, "facture-validee", isMobile);

    // 5. Encaissement total en espèces
    await page.getByRole("button", { name: "Encaisser", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Encaisser un règlement" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("combobox").selectOption({ label: "Espèces" });
    await capture(page, "reglement-saisie", isMobile);
    await dialog.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Règlement enregistré." })).toBeVisible();
    await expect(page.getByText("Payée", { exact: true }).first()).toBeVisible();

    const paid = await api<any>("GET", `/documents/${invoiceId}`);
    expect(paid.paymentStatus).toBe("paid");
    expect(Number(paid.balanceDue)).toBe(0);
    expect(Number(paid.paidAmount)).toBeCloseTo(Number(invoice.balanceDue), 3);
    expect(paid.payments).toHaveLength(1);
    expect(paid.payments[0].method).toBe("cash");
    await expect(page.getByRole("button", { name: "Encaisser", exact: true }), "plus rien à encaisser").toHaveCount(0);
    await capture(page, "facture-payee", isMobile);

    // 6. Le règlement figure dans le journal et la facture dans la liste
    await page.goto("/dashboard/documents/payments");
    await expect(page.getByText(invoice.number).first()).toBeVisible();
    await page.goto("/dashboard/documents");
    await expect(page.getByText(invoice.number).first()).toBeVisible();
    await capture(page, "documents-liste", isMobile);
  });

  test("encaissement refusé : un trop-perçu est rejeté avec le message exact du serveur, la facture reste due", async ({ page, request, session, guard, isMobile }) => {
    const api = apiFor(request, session);
    const product = await api("POST", "/products", { name: uniq("Art "), sku: uniq("TP-"), price: 200, quantity: 10, vatRate: 19 });
    const client = await api("POST", "/clients", { name: uniq("Client TP "), email: `${uniq("tp")}@exemple.tn`, phone: "22000000", address: "2 rue de Sfax", taxId: "7654321B/A/M/000" });
    const draft = await api("POST", "/documents", { type: "invoice", partyId: client.id, lines: [{ productId: product.id, quantity: 1 }] });
    const invoice = await api<any>("POST", `/documents/${draft.id}/validate`);

    await signIn(page, session);
    await page.goto(`/dashboard/documents/${invoice.id}`);
    await page.getByRole("button", { name: "Encaisser", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Encaisser un règlement" });
    await dialog.getByRole("textbox").first().fill(String(Number(invoice.balanceDue) + 500));
    guard.expect(new RegExp(`POST 4\\d\\d .*/documents/${invoice.id}/payments$`));
    const response = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/documents/${invoice.id}/payments`));
    await dialog.getByRole("button", { name: "Enregistrer", exact: true }).click();
    const res = await response;
    expect(res.status()).toBeGreaterThanOrEqual(400);
    const body = await res.json();
    const message = Array.isArray(body.message) ? body.message.join(" · ") : String(body.message);
    await expect(page.getByRole("status").filter({ hasText: message })).toBeVisible();
    await capture(page, "reglement-refuse", isMobile);

    const after = await api<any>("GET", `/documents/${invoice.id}`);
    expect(after.paymentStatus, "rien n'a été encaissé").toBe("unpaid");
    expect(Number(after.balanceDue)).toBe(Number(invoice.balanceDue));
    expect(after.payments ?? []).toHaveLength(0);
  });
});
