import { apiFor, capture, expect, signIn, test, uniq } from "../fixtures";

/**
 * Ressources humaines par l'interface : écran vide, contrôle de saisie (champs obligatoires, aucun envoi), ajout d'un employé,
 * modification, suppression. Bureau : tableau ; téléphone : cartes (le même test sert aux deux, la ligne se retrouve par son email).
 */
const EMPTY = "Aucun employé. Cliquez sur '+ Ajouter' pour en créer un.";

test.describe("RH", () => {
  test("écran vide, ajout, modification et suppression d'un employé", async ({ page, request, emptySession, isMobile }) => {
    const api = apiFor(request, emptySession);
    await signIn(page, emptySession);
    const name = uniq("Employé ");
    const email = `${uniq("e")}@exemple.tn`;

    await page.goto("/dashboard/hr");
    await expect(page.getByText(EMPTY)).toBeVisible();
    await capture(page, "rh-vide", isMobile);

    // Contrôle de saisie : formulaire vide refusé, aucune requête
    let posts = 0;
    page.on("request", (r) => { if (r.method() === "POST" && /\/employees$/.test(r.url())) posts++; });
    await page.getByRole("button", { name: "Ajouter un employé" }).click();
    await page.locator("form").getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.locator("form").getByRole("alert")).toContainText("Nom");
    await expect(page.locator("#employee-name")).toHaveAttribute("aria-invalid", "true");
    expect(posts).toBe(0);

    // Ajout
    await page.fill("#employee-name", name);
    await page.fill("#employee-email", email);
    await page.fill("#employee-position", "Comptable");
    await page.fill("#employee-department", "Finance");
    await page.fill("#employee-salary", "1800");
    await page.fill("#employee-phone", "22 111 222");
    await page.fill("#employee-hireDate", "2025-03-01");
    await page.locator("form").getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByText("Employé créé avec succès")).toBeVisible();
    const row = page.getByTestId("employee-row").filter({ hasText: email });
    await expect(row).toBeVisible();
    await expect(page.getByText(EMPTY)).toBeHidden();
    await capture(page, "rh-liste", isMobile);
    const saved = (await api<any[]>("GET", "/employees")).find((e) => e.email === email);
    expect(saved, "l'employé est enregistré côté serveur").toBeTruthy();
    expect(saved).toMatchObject({ name, position: "Comptable", department: "Finance" });
    expect(Number(saved.salary)).toBe(1800);

    // Modification du poste
    await row.getByRole("button", { name: "Modifier", exact: true }).click();
    await expect(page.locator("#employee-name")).toHaveValue(name);
    await page.fill("#employee-position", "Directeur financier");
    await page.locator("form").getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Employé mis à jour avec succès")).toBeVisible();
    await expect.poll(async () => (await api<any[]>("GET", "/employees")).find((e) => e.id === saved.id)?.position).toBe("Directeur financier");

    // Suppression (confirmation du navigateur)
    page.once("dialog", (d) => void d.accept());
    await row.getByRole("button", { name: "Supprimer", exact: true }).click();
    await expect(page.getByTestId("employee-row").filter({ hasText: email })).toHaveCount(0);
    await expect(page.getByText(EMPTY)).toBeVisible();
    expect((await api<any[]>("GET", "/employees")).some((e) => e.id === saved.id)).toBe(false);
  });

  test("saisie refusée par le serveur (nom trop long) : son message exact s'affiche dans le formulaire, la saisie reste", async ({ page, session, guard }) => {
    await signIn(page, session);
    await page.goto("/dashboard/hr");
    await page.getByRole("button", { name: "Ajouter un employé" }).click();
    const longName = "N".repeat(130); // le serveur limite le nom à 120 caractères ; le formulaire ne le vérifie pas
    await page.fill("#employee-name", longName);
    await page.fill("#employee-email", `${uniq("long")}@exemple.tn`);
    await page.fill("#employee-position", "Vendeur");
    await page.fill("#employee-salary", "900");
    guard.expect(/POST 400 .*\/employees$/);
    const response = page.waitForResponse((r) => r.request().method() === "POST" && /\/employees$/.test(r.url()));
    await page.locator("form").getByRole("button", { name: "Ajouter", exact: true }).click();
    const res = await response;
    expect(res.status()).toBe(400);
    const body = await res.json();
    const shown = Array.isArray(body.message) ? body.message.join(" · ") : String(body.message);
    expect(shown).toContain("Nom");
    await expect(page.locator("form").getByRole("alert")).toContainText(shown);
    await expect(page.locator("#employee-name"), "la saisie n'est pas perdue").toHaveValue(longName);
  });
});
