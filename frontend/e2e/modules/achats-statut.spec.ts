import { apiFor, capture, expect, signIn, test, uniq } from "../fixtures";

/**
 * P3-1 — changement de statut d'un achat. Avant la correction, l'écran tentait « PATCH /purchases/:id/status » puis, en cas d'échec,
 * « PUT /purchases/:id » (route inexistante) et masquait la vraie raison du refus. Désormais : UNE seule requête (le PATCH), et le message
 * exact du serveur est affiché.
 */
test.describe("Achats — statut", () => {
  test("changement accepté : une seule requête PATCH, aucun PUT, statut mis à jour", async ({ page, request, session }) => {
    const api = apiFor(request, session);
    const product = await api("POST", "/products", { name: uniq("Art "), sku: uniq("PU-"), price: 20, quantity: 5, vatRate: 19 });
    const purchase = await api("POST", "/purchases", { productId: product.id, quantity: 4, unitPrice: 12, supplierName: uniq("Fourn "), status: "pending" });

    const calls: string[] = [];
    page.on("request", (r) => { if (["PATCH", "PUT"].includes(r.method()) && /\/purchases\//.test(r.url())) calls.push(`${r.method()} ${new URL(r.url()).pathname}`); });
    await signIn(page, session);
    await page.goto("/dashboard/purchases");
    const select = page.getByRole("combobox", { name: `Statut #${purchase.id}` });
    await expect(select).toHaveValue("pending");
    await select.selectOption({ label: "Livré" });
    await expect(page.getByRole("status").filter({ hasText: "Statut mis à jour" })).toBeVisible();
    await expect(select).toHaveValue("delivered");
    expect(calls).toEqual([`PATCH /purchases/${purchase.id}/status`]);
    expect((await api<any>("GET", `/purchases/${purchase.id}`)).status).toBe("delivered");
  });

  test("achat supprimé entre-temps : le message exact du serveur s'affiche (rien n'est masqué par un repli)", async ({ page, request, session, guard, isMobile }) => {
    const api = apiFor(request, session);
    const product = await api("POST", "/products", { name: uniq("Art "), sku: uniq("PU-"), price: 20, quantity: 5, vatRate: 19 });
    const purchase = await api("POST", "/purchases", { productId: product.id, quantity: 2, unitPrice: 12, supplierName: uniq("Fourn "), status: "pending" });

    const calls: string[] = [];
    page.on("request", (r) => { if (["PATCH", "PUT", "POST", "DELETE"].includes(r.method()) && /\/purchases(\/|$)/.test(r.url())) calls.push(`${r.method()} ${new URL(r.url()).pathname}`); });
    await signIn(page, session);
    await page.goto("/dashboard/purchases");
    const select = page.getByRole("combobox", { name: `Statut #${purchase.id}` });
    await expect(select).toBeVisible();
    // Une autre personne supprime l'achat pendant que la page est ouverte
    await api("DELETE", `/purchases/${purchase.id}`);

    guard.expect(new RegExp(`PATCH 404 .*/purchases/${purchase.id}/status$`));
    await select.selectOption({ label: "Annulé" });
    const alert = page.getByRole("alert").filter({ hasText: "Achat non trouve" });
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText("Achat non trouve");
    expect(calls, "une seule requête de statut, aucun PUT de repli").toEqual([`PATCH /purchases/${purchase.id}/status`]);
    await capture(page, "achats-statut-refus", isMobile);
  });

  test("saisie refusée par le serveur (plusieurs messages) : ils s'affichent tous, séparés lisiblement", async ({ page, request, session, guard }) => {
    const api = apiFor(request, session);
    const product = await api("POST", "/products", { name: uniq("Art "), sku: uniq("PU-"), price: 20, quantity: 5, vatRate: 19 });
    const purchase = await api("POST", "/purchases", { productId: product.id, quantity: 1, unitPrice: 12, supplierName: uniq("Fourn "), status: "pending" });

    await signIn(page, session);
    await page.goto("/dashboard/purchases");
    const select = page.getByRole("combobox", { name: `Statut #${purchase.id}` });
    await expect(select).toBeVisible();
    await page.route(new RegExp(`/purchases/${purchase.id}/status$`), async (route) => {
      await route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ statusCode: 400, message: ["Statut : valeur non autorisée.", "Achat verrouillé."] }) });
    });
    guard.expect(new RegExp(`PATCH 400 .*/purchases/${purchase.id}/status$`));
    await select.selectOption({ label: "Livré" });
    await expect(page.getByRole("alert").filter({ hasText: "Statut : valeur non autorisée. · Achat verrouillé." })).toBeVisible();
    await expect(select, "le statut affiché reste celui du serveur").toHaveValue("pending");
  });
});
