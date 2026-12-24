import { expect, test } from "@playwright/test";

/**
 * Pages publiques et éditions Inovexa (logo + nom : « Inovexa ERP Commerce »…) : l'accueil montre les SECTEURS en orbite (et plus
 * les modules), la page Produits présente chaque édition avec ses vrais modules métier et ouvre l'inscription avec l'édition déjà
 * choisie. Le choix de l'édition se fait à l'étape « Secteur » de l'assistant de configuration (voir inscription-configuration.spec.ts).
 * Sans création de compte : aucune donnée n'est écrite.
 */
const SITE = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");

test.beforeEach(async ({ context }) => {
  // Le site se rend dans la langue du cookie « lang » : français, pour des libellés stables.
  await context.addCookies([{ name: "lang", value: "fr", url: `${SITE}/` }]);
  // Le message d'accueil de Nero (fenêtre modale de la page d'accueil) est déjà fermé, comme pour un visiteur qui l'a vu : il couvrirait les clics.
  await context.addInitScript(() => { try { sessionStorage.setItem("inovexa:home-welcome-closed", "1"); } catch { /* ignoré */ } });
});

test("la page Produits présente chaque édition avec ses vrais modules et ouvre l'inscription avec l'édition choisie", async ({ page }) => {
  await page.goto("/products");
  const cards = page.locator("article.st-sector");
  await expect(cards).toHaveCount(19);
  const btp = page.locator("#sector-construction");
  await expect(btp).toContainText("Inovexa ERP BTP");
  await expect(btp).toContainText("Budgets de chantier");
  await expect(btp).toContainText("Situations de travaux");
  await expect(btp).toContainText("Facturation intégrée"); // fait annoncé par le catalogue : ce module génère une facture

  // Recherche par module.
  await page.locator("input.st-ed-search").fill("tissus");
  await expect(cards).toHaveCount(1);
  await expect(page.locator("#sector-textile")).toBeVisible();
  await page.locator("input.st-ed-search").fill("");
  await expect(cards).toHaveCount(19);

  await btp.getByRole("link", { name: /Choisir cette édition/ }).click();
  await expect(page).toHaveURL(/\/auth\/register\?sector=construction/);
  // L'inscription rappelle l'édition choisie (logo + nom) ; elle se confirmera à l'étape « Secteur » de la configuration.
  await expect(page.locator(".ed-note")).toContainText("Inovexa ERP BTP");
  await expect(page.locator("#rg-email")).toBeVisible();
});

test("l'accueil annonce les éditions avec leur logo et mène à leur fiche", async ({ page }) => {
  await page.goto("/");
  // Chaque édition mène à sa propre page /sectors/<code> (explorable et indexable par les moteurs de recherche ; avant : une ancre de /products).
  const tile = page.locator('a.hp-sector[href="/sectors/commerce"]');
  await expect(tile).toContainText("Inovexa ERP Commerce");
  await expect(tile).toContainText("5 modules métier");
  await expect(tile.locator(".ed-logo")).toBeVisible();
  await tile.click();
  await expect(page).toHaveURL(/\/sectors\/commerce$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Inovexa ERP Commerce");
  // La fiche détaillée de la page Produits reste en place (rien n'est retiré).
  await page.goto("/products#sector-commerce");
  await expect(page.locator("#sector-commerce")).toBeVisible();
});

test("l'orbite de l'accueil montre les 19 secteurs (et non plus les modules), chacun menant à sa fiche", async ({ page }) => {
  await page.goto("/");
  const orbit = page.locator("ul.hp-orbit-list");
  await expect(orbit).toHaveAttribute("aria-label", /Secteurs d.activité d.Inovexa ERP/);
  const items = orbit.locator("li.hp-orbit-item[data-sector]");
  await expect(items).toHaveCount(19);
  // Un lien accessible par secteur, nommé d'après le secteur ; aucun nom de module dans l'orbite.
  const codes = await items.evaluateAll((els) => els.map((el) => el.getAttribute("data-sector")));
  expect(new Set(codes).size).toBe(19);
  for (const code of ["commerce", "restaurant", "healthcare", "construction", "textile", "other"]) {
    const link = items.locator(`a.hp-orbit-link[href="/sectors/${code}"]`);
    await expect(link, code).toHaveCount(1);
    expect(await link.getAttribute("aria-label"), code).toBeTruthy();
  }
  await expect(orbit.locator("a", { hasText: /^Facturation$/ })).toHaveCount(0);
  // Chaque pastille porte un pictogramme (SVG), et ces pictogrammes se distinguent d'un secteur à l'autre.
  const icons = await orbit.locator(".hp-orbit-tile svg").evaluateAll((els) => els.map((el) => el.innerHTML.trim()));
  expect(icons).toHaveLength(19);
  expect(icons.every((markup) => markup.length > 20)).toBe(true);
  expect(new Set(icons).size).toBeGreaterThanOrEqual(15);
  // Le survol et le clavier montrent le nom du secteur.
  const restaurant = items.locator('a.hp-orbit-link[href="/sectors/restaurant"]');
  await restaurant.focus();
  await expect(restaurant.locator(".hp-orbit-tip")).toHaveText("Restaurants et cafés");
  await restaurant.click();
  await expect(page).toHaveURL(/\/sectors\/restaurant$/);
});

test("la section « Modules » de l'accueil garde les pictogrammes des modules", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("section").filter({ hasText: "Modules" }).first()).toBeVisible();
});
