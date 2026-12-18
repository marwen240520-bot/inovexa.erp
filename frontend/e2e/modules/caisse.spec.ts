import type { Page } from "@playwright/test";
import { apiFor, capture, expect, signIn, test, uniq } from "../fixtures";

/**
 * Caisse rapide par l'interface (bureau : panier à droite ; téléphone : « Voir le panier » ouvre une feuille) : écran sans produit,
 * vente payée par carte avec ticket et baisse du stock, produit en rupture non vendable, refus du serveur (le panier est conservé
 * et l'encaissement peut être refait), et achat qui AUGMENTE le stock.
 */
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const CHARGE = /^Encaisser · /;

/** Sur téléphone le panier est dans une feuille : on l'ouvre quand elle ne l'est pas déjà. */
async function openCart(page: Page, isMobile: boolean) {
  if (!isMobile) return;
  const bar = page.getByRole("button", { name: /^Voir le panier/ });
  if (await bar.isVisible().catch(() => false)) await bar.click();
}

test.describe("Caisse", () => {
  test("société sans produit : l'écran l'explique", async ({ page, emptySession, isMobile }) => {
    await signIn(page, emptySession);
    await page.goto("/dashboard/pos");
    await expect(page.getByText("Aucun produit : ajoutez-en dans le module Produits.")).toBeVisible();
    await expect(page.getByRole("tab", { name: "Vente" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab", { name: "Achat" })).toBeVisible();
    await capture(page, "caisse-vide", isMobile);
  });

  test("vente par carte : panier, ticket, stock décrémenté, total du jour", async ({ page, request, session, isMobile }) => {
    const api = apiFor(request, session);
    const name = uniq("Caisse ");
    const sku = uniq("PS-");
    const product = await api("POST", "/products", { name, sku, price: 25, quantity: 10, vatRate: 19 });
    const before = await api<any>("GET", "/pos/today");

    await signIn(page, session);
    await page.goto("/dashboard/pos");
    await page.getByRole("textbox", { name: /Rechercher un produit/ }).fill(sku);
    const card = page.getByRole("button", { name: new RegExp(`^${esc(name)}`) });
    await expect(card).toBeVisible();
    await expect(card).toContainText("Stock 10");
    await card.click();
    await card.click();
    await openCart(page, isMobile);
    await expect(page.getByRole("spinbutton", { name: `Quantité : ${name}` })).toHaveValue("2");
    await capture(page, "caisse-panier", isMobile);

    await page.getByRole("group", { name: "Moyen de paiement" }).getByRole("button", { name: "Carte" }).click();
    await expect(page.getByRole("group", { name: "Moyen de paiement" }).getByRole("button", { name: "Carte" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: CHARGE }).click();

    const ticket = page.getByRole("dialog").filter({ hasText: "Opération enregistrée" });
    await expect(ticket).toBeVisible();
    await expect(ticket).toContainText(`2 × ${name}`);
    await expect(ticket).toContainText("Carte");
    await capture(page, "caisse-ticket", isMobile);

    // Côté serveur : stock 10 → 8, une vente de plus pour 50 aujourd'hui
    await expect.poll(async () => Number((await api<any[]>("GET", "/products")).find((p) => p.id === product.id)?.quantity)).toBe(8);
    const after = await api<any>("GET", "/pos/today");
    expect(after.sales.count).toBe(before.sales.count + 1);
    expect(Number(after.sales.total) - Number(before.sales.total)).toBeCloseTo(50, 2);

    await ticket.getByRole("button", { name: "Nouvelle vente" }).click();
    await expect(ticket).toBeHidden();
    // Le stock affiché est celui du serveur
    await page.getByRole("textbox", { name: /Rechercher un produit/ }).fill(sku);
    await expect(page.getByRole("button", { name: new RegExp(`^${esc(name)}`) })).toContainText("Stock 8");
  });

  test("rupture de stock : le produit n'est pas vendable ; refus du serveur : panier conservé, encaissement refait ensuite", async ({ page, request, session, guard, isMobile }) => {
    const api = apiFor(request, session);
    const rupture = uniq("Rupture ");
    const dispo = uniq("Dispo ");
    const skuDispo = uniq("PD-");
    await api("POST", "/products", { name: rupture, sku: uniq("PR-"), price: 10, quantity: 0, vatRate: 19 });
    const product = await api("POST", "/products", { name: dispo, sku: skuDispo, price: 40, quantity: 3, vatRate: 19 });

    await signIn(page, session);
    await page.goto("/dashboard/pos");
    const searchBox = page.getByRole("textbox", { name: /Rechercher un produit/ });
    await searchBox.fill(rupture);
    const ruptureCard = page.getByRole("button", { name: new RegExp(`^${esc(rupture)}`) });
    await expect(ruptureCard).toBeDisabled();
    await expect(ruptureCard).toContainText("Rupture");

    // Plafond : on ne peut pas mettre plus que le stock (3) dans le panier
    await searchBox.fill(skuDispo);
    const card = page.getByRole("button", { name: new RegExp(`^${esc(dispo)}`) });
    for (let i = 0; i < 5; i++) await card.click();
    await openCart(page, isMobile);
    await expect(page.getByRole("spinbutton", { name: `Quantité : ${dispo}` })).toHaveValue("3");

    // Refus du serveur (le stock a été pris entre-temps) : message affiché tel quel, panier conservé
    const message = `Stock insuffisant pour « ${dispo} » : 1 disponible.`;
    await page.route(/\/pos\/checkout$/, async (route) => {
      await route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ statusCode: 400, message }) });
    });
    guard.expect(/POST 400 .*\/pos\/checkout/);
    await page.getByRole("button", { name: CHARGE }).click();
    await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
    await expect(page.getByRole("spinbutton", { name: `Quantité : ${dispo}` }), "le panier n'est pas vidé").toHaveValue("3");
    await capture(page, "caisse-refus", isMobile);
    expect((await api<any[]>("GET", "/products")).find((p) => p.id === product.id).quantity, "rien n'a été vendu").toBe(3);

    // La panne passée, le même panier s'encaisse
    await page.unroute(/\/pos\/checkout$/);
    await page.getByRole("button", { name: CHARGE }).click();
    await expect(page.getByRole("dialog").filter({ hasText: "Opération enregistrée" })).toBeVisible();
    await expect.poll(async () => Number((await api<any[]>("GET", "/products")).find((p) => p.id === product.id)?.quantity)).toBe(0);
  });

  test("onglet Achat : l'achat enregistré AUGMENTE le stock", async ({ page, request, session, isMobile }) => {
    const api = apiFor(request, session);
    const name = uniq("Achat ");
    const sku = uniq("PA-");
    const product = await api("POST", "/products", { name, sku, price: 30, quantity: 5, vatRate: 19 });

    await signIn(page, session);
    await page.goto("/dashboard/pos");
    await page.getByRole("tab", { name: "Achat" }).click();
    await expect(page.getByRole("tab", { name: "Achat" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("textbox", { name: /Rechercher un produit/ }).fill(sku);
    const card = page.getByRole("button", { name: new RegExp(`^${esc(name)}`) });
    await card.click();
    await card.click();
    await card.click();
    await openCart(page, isMobile);
    await expect(page.getByRole("spinbutton", { name: `Quantité : ${name}` })).toHaveValue("3");
    await page.getByRole("button", { name: /^Enregistrer l'achat · / }).click();

    const ticket = page.getByRole("dialog").filter({ hasText: "Opération enregistrée" });
    await expect(ticket).toBeVisible();
    await expect(ticket).toContainText(`3 × ${name}`);
    await capture(page, "caisse-achat", isMobile);
    await expect.poll(async () => Number((await api<any[]>("GET", "/products")).find((p) => p.id === product.id)?.quantity)).toBe(8);
    await ticket.getByRole("button", { name: "Nouvel achat" }).click();
    await expect(ticket).toBeHidden();
  });
});
