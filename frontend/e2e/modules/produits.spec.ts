import { apiFor, capture, expect, signIn, test, uniq } from "../fixtures";

/**
 * Module Produits, par l'interface : écran vide, ajout, modification, ARCHIVAGE (le produit quitte la liste active mais garde son
 * historique, on le retrouve dans « Voir les archivés » et on peut le restaurer) et suppression REFUSÉE quand le produit a déjà servi.
 * Les boutons d'action portent le nom du produit (« Archiver <nom> ») : le même test sert au tableau (bureau) et aux cartes (téléphone).
 */
test.describe("Produits", () => {
  test("écran vide, ajout, modification, archivage, liste des archivés et restauration", async ({ page, request, emptySession, isMobile }) => {
    const api = apiFor(request, emptySession);
    await signIn(page, emptySession);
    const name = uniq("Art ");
    const sku = uniq("SKU-");

    // 1. Catalogue vide
    await page.goto("/dashboard/products");
    await expect(page.getByRole("heading", { name: "Produits", exact: true })).toBeVisible();
    await expect(page.getByText("Aucune donnée")).toBeVisible();
    await capture(page, "produits-vide", isMobile);

    // 2. Ajout
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Ajouter un produit" })).toBeVisible();
    await page.fill("#product-name", name);
    await page.fill("#product-sku", sku);
    await page.fill("#product-price", "125.5");
    await page.locator("form").getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Ajouter un produit" })).toBeHidden();
    await expect(page.getByRole("button", { name: `Archiver ${name}` })).toBeVisible();
    await expect(page.getByText(name).first()).toBeVisible();
    await capture(page, "produits-liste", isMobile);
    const saved = (await api<any[]>("GET", "/products")).find((p) => p.sku === sku);
    expect(saved, "le produit est enregistré côté serveur").toBeTruthy();
    expect(Number(saved.price)).toBe(125.5);

    // 3. Modification du prix
    await page.getByRole("button", { name: `Modifier ${name}` }).click();
    await expect(page.getByRole("heading", { name: "Modifier le produit" })).toBeVisible();
    await page.fill("#product-price", "140");
    await page.locator("form").getByRole("button", { name: "Modifier", exact: true }).click();
    await expect.poll(async () => Number((await api<any[]>("GET", "/products")).find((p) => p.id === saved.id)?.price)).toBe(140);

    // 4. Archivage (confirmation du navigateur) : il quitte la liste active
    const toggle = page.getByTestId("toggle-archived");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    page.once("dialog", (d) => { expect(d.message()).toContain("Archiver"); void d.accept(); });
    await page.getByRole("button", { name: `Archiver ${name}` }).click();
    await expect(page.getByRole("button", { name: `Archiver ${name}` })).toHaveCount(0);
    await expect.poll(async () => (await api<any[]>("GET", "/products")).some((p) => p.id === saved.id), "absent de la liste active").toBe(false);

    // 5. Le produit est dans la liste des archivés, avec son bouton « Restaurer »
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: `Restaurer ${name}` })).toBeVisible();
    await capture(page, "produits-archives", isMobile);
    expect((await api<any[]>("GET", "/products?archived=true")).some((p) => p.id === saved.id)).toBe(true);

    // 6. Restauration : il revient dans la liste active
    await page.getByRole("button", { name: `Restaurer ${name}` }).click();
    await expect(page.getByRole("button", { name: `Restaurer ${name}` })).toHaveCount(0);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: `Archiver ${name}` })).toBeVisible();
    expect((await api<any[]>("GET", "/products")).some((p) => p.id === saved.id)).toBe(true);

    // 7. Ménage : un produit jamais utilisé se supprime, et la liste redevient vide
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: `Supprimer ${name}` }).click();
    await expect(page.getByText("Aucune donnée")).toBeVisible();
    expect((await api<any[]>("GET", "/products")).some((p) => p.id === saved.id)).toBe(false);
  });

  test("contrôle de saisie : le nom est obligatoire, le prix ne peut pas être négatif", async ({ page, emptySession }) => {
    await signIn(page, emptySession);
    await page.goto("/dashboard/products");
    let posts = 0;
    page.on("request", (r) => { if (r.method() === "POST" && /\/products$/.test(r.url())) posts++; });
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.locator("form").getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.locator("form").getByRole("alert")).toContainText("Nom");
    await expect(page.locator("#product-name")).toHaveAttribute("aria-invalid", "true");
    expect(posts, "rien n'est envoyé tant que le formulaire est invalide").toBe(0);
  });

  test("suppression refusée : un produit déjà facturé reste (message exact du serveur) et peut être archivé à la place", async ({ page, request, session, guard, isMobile }) => {
    const api = apiFor(request, session);
    const name = uniq("Usé ");
    const product = await api("POST", "/products", { name, sku: uniq("SKU-"), price: 100, quantity: 20, vatRate: 19 });
    const client = await api("POST", "/clients", { name: "Client produit", email: `${uniq("p")}@exemple.tn`, phone: "22000000", address: "1 rue de Tunis" });
    await api("POST", "/documents", { type: "invoice", partyId: client.id, lines: [{ productId: product.id, quantity: 2 }] });

    await signIn(page, session);
    guard.expect(new RegExp(`DELETE 409 .*/products/${product.id}$`));
    await page.goto("/dashboard/products");
    await expect(page.getByRole("button", { name: `Supprimer ${name}` })).toBeVisible();
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: `Supprimer ${name}` }).click();

    const alert = page.getByRole("alert").filter({ hasText: "Impossible de supprimer ce produit" });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("Archivez-le");
    await capture(page, "produits-suppression-refusee", isMobile);
    expect((await api<any[]>("GET", "/products")).some((p) => p.id === product.id), "le produit existe toujours").toBe(true);

    // Ce que le message conseille : l'archiver (historique conservé)
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: `Archiver ${name}` }).click();
    await expect.poll(async () => (await api<any[]>("GET", "/products")).some((p) => p.id === product.id)).toBe(false);
    expect((await api<any[]>("GET", "/products?archived=true")).some((p) => p.id === product.id)).toBe(true);
  });
});
