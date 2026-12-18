import { apiFor, capture, expect, signIn, test, uniq } from "../fixtures";

/**
 * Module Clients, par l'interface : écran vide, ajout, contrôle de saisie, erreur du serveur, modification, changement de statut,
 * suppression, et suppression REFUSÉE quand le client est déjà utilisé (le message exact du serveur s'affiche et le client reste).
 */
test.describe("Clients", () => {
  test("écran vide, puis ajout, modification, statut et suppression d'un client", async ({ page, request, emptySession, guard: _guard, isMobile }) => {
    const api = apiFor(request, emptySession);
    await signIn(page, emptySession);
    const name = uniq("Client ");
    const email = `${uniq("c")}@exemple.tn`;

    // 1. Société sans client : l'écran le dit et propose d'en ajouter un.
    await page.goto("/dashboard/clients");
    await expect(page.getByRole("heading", { name: "Clients", exact: true })).toBeVisible();
    await expect(page.getByText("Aucun client. Cliquez sur '+ Ajouter' pour en créer un.")).toBeVisible();
    await capture(page, "clients-vide", isMobile);

    // 2. Ajout par le formulaire
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    const dialogTitle = page.getByRole("heading", { name: "Ajouter un client" });
    await expect(dialogTitle).toBeVisible();
    await page.fill("#client-name", name);
    await page.fill("#client-email", email);
    await page.fill("#client-phone", "22 000 111");
    await page.fill("#client-address", "5 avenue Habib Bourguiba, Tunis");
    await page.locator("form").getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(dialogTitle).toBeHidden();
    // La ligne se retrouve par l'adresse email (unique et affichée en entier) : l'écran raccourcit les noms trop longs.
    const rows = page.getByTestId("client-row");
    const row = rows.filter({ hasText: email });
    await expect(row).toBeVisible();
    await expect(row).toContainText(name);
    await expect(page.getByText("Aucun client. Cliquez sur '+ Ajouter' pour en créer un.")).toBeHidden();
    await capture(page, "clients-liste", isMobile);

    // Ce que l'écran montre est bien ce qui est enregistré
    const saved = (await api<any[]>("GET", "/clients")).find((c) => c.email === email);
    expect(saved, "le client est enregistré côté serveur").toBeTruthy();
    expect(saved).toMatchObject({ name, phone: "22 000 111", status: "active" });

    // 3. Modification
    await row.getByRole("button", { name: "Modifier", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Modifier le client" })).toBeVisible();
    await expect(page.locator("#client-name")).toHaveValue(name);
    await page.fill("#client-phone", "98 765 432");
    await page.locator("form").getByRole("button", { name: "Modifier", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Modifier le client" })).toBeHidden();
    await expect.poll(async () => (await api<any[]>("GET", "/clients")).find((c) => c.id === saved.id)?.phone).toBe("98 765 432");

    // 4. Statut : actif → inactif (le badge est un bouton)
    await row.getByRole("button", { name: /Actif/ }).click();
    await expect(row.getByRole("button", { name: /Inactif/ })).toBeVisible();
    await expect.poll(async () => (await api<any[]>("GET", "/clients")).find((c) => c.id === saved.id)?.status).toBe("inactive");

    // 5. Suppression (confirmation du navigateur acceptée)
    page.once("dialog", (d) => { expect(d.message()).toContain("supprimer ce client"); void d.accept(); });
    await row.getByRole("button", { name: "Supprimer", exact: true }).click();
    await expect(rows.filter({ hasText: email })).toHaveCount(0);
    await expect(page.getByText("Aucun client. Cliquez sur '+ Ajouter' pour en créer un.")).toBeVisible();
    expect((await api<any[]>("GET", "/clients")).some((c) => c.id === saved.id), "le client n'existe plus côté serveur").toBe(false);
  });

  test("contrôle de saisie : un formulaire incomplet est refusé avec un message clair, sans appel au serveur", async ({ page, emptySession }) => {
    await signIn(page, emptySession);
    await page.goto("/dashboard/clients");
    let posts = 0;
    page.on("request", (r) => { if (r.method() === "POST" && /\/clients$/.test(r.url())) posts++; });

    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.locator("form").getByRole("button", { name: "Ajouter", exact: true }).click();
    const alert = page.locator("form").getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("Nom");
    await expect(page.locator("#client-name")).toHaveAttribute("aria-invalid", "true");

    // Adresse email invalide : message sur le champ email
    await page.fill("#client-name", uniq("Client "));
    await page.fill("#client-email", "pas-une-adresse");
    await page.locator("form").getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.locator("#client-email")).toHaveAttribute("aria-invalid", "true");
    await expect(alert).toBeVisible();
    expect(posts, "aucune requête envoyée tant que le formulaire est invalide").toBe(0);
  });

  test("erreur du serveur à l'enregistrement : le message s'affiche, la saisie est conservée", async ({ page, emptySession, guard }) => {
    await signIn(page, emptySession);
    await page.goto("/dashboard/clients");
    // Panne simulée côté réseau (l'objet du test est l'affichage de l'erreur, pas le serveur).
    await page.route(/\/clients$/, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ statusCode: 500, message: "Le serveur est momentanément indisponible." }) });
    });
    guard.expect(/POST 500 .*\/clients/);

    const name = uniq("Client ");
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.fill("#client-name", name);
    await page.fill("#client-email", `${uniq("c")}@exemple.tn`);
    await page.locator("form").getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.locator("form").getByRole("alert")).toContainText("Le serveur est momentanément indisponible.");
    await expect(page.locator("#client-name"), "la saisie n'est pas perdue").toHaveValue(name);
  });

  test("suppression refusée : un client déjà facturé reste, et le message exact du serveur s'affiche", async ({ page, request, session, guard, isMobile }) => {
    const api = apiFor(request, session);
    const product = await api("POST", "/products", { name: uniq("Article "), sku: uniq("SKU-"), price: 100, quantity: 20, vatRate: 19 });
    const email = `${uniq("f")}@exemple.tn`;
    const client = await api("POST", "/clients", { name: "Client facturé", email, phone: "22000000", address: "1 rue de Tunis", taxId: "7654321B/A/M/000" });
    await api("POST", "/documents", { type: "invoice", partyId: client.id, lines: [{ productId: product.id, quantity: 1 }] });

    await signIn(page, session);
    guard.expect(new RegExp(`DELETE 409 .*/clients/${client.id}$`));
    await page.goto("/dashboard/clients");
    const row = page.getByTestId("client-row").filter({ hasText: email });
    await expect(row).toBeVisible();
    page.once("dialog", (d) => void d.accept());
    await row.getByRole("button", { name: "Supprimer", exact: true }).click();

    const alert = page.getByRole("alert").filter({ hasText: "Impossible de supprimer ce client" });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("utilisé par 1 document");
    await expect(alert).toContainText("Passez-le au statut « inactif »");
    await expect(row, "le client est toujours dans la liste").toBeVisible();
    expect((await api<any[]>("GET", "/clients")).some((c) => c.id === client.id)).toBe(true);
    await capture(page, "clients-suppression-refusee", isMobile);
  });
});
