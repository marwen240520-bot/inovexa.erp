import { expect, test } from "@playwright/test";
import { chooseEdition } from "./helpers";

/**
 * Inscription et pages publiques : la personne choisit d'abord son édition Inovexa (logo + nom : « Inovexa ERP Commerce »…),
 * voit ses vrais modules métier, puis remplit le formulaire. La page Produits présente les mêmes éditions et ouvre
 * l'inscription avec l'édition déjà choisie. Sans création de compte : aucune donnée n'est écrite.
 */
const SITE = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");

test.beforeEach(async ({ context }) => {
  // Le site se rend dans la langue du cookie « lang » : français, pour des libellés stables.
  await context.addCookies([{ name: "lang", value: "fr", url: `${SITE}/` }]);
});

test("l'inscription demande d'abord l'édition Inovexa, avec son logo, avant tout champ du formulaire", async ({ page }) => {
  await page.goto("/auth/register");
  await expect(page.getByRole("heading", { name: "Choisissez votre édition Inovexa" })).toBeVisible();
  await expect(page.locator("#rg-name")).toHaveCount(0);
  await expect(page.locator("#rg-password")).toHaveCount(0);

  const cards = page.locator("button.ed-card");
  expect(await cards.count()).toBeGreaterThanOrEqual(15);
  // Ordre du catalogue : le Commerce d'abord.
  await expect(cards.first()).toHaveAttribute("data-edition", "commerce");

  const commerce = page.locator('button.ed-card[data-edition="commerce"]');
  await expect(commerce).toContainText("Inovexa ERP Commerce");
  await expect(commerce).toContainText("Promotions et remises"); // un vrai module de l'édition, pas un module générique
  // Le logo est une vraie image servie par le site.
  const logo = commerce.locator(".ed-logo");
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("/images/editions/commerce.svg");
  const image = await page.request.get("/images/editions/commerce.svg");
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toContain("svg");
});

test("choisir une édition ouvre le formulaire avec le rappel de l'édition et de ses modules, et permet d'en changer", async ({ page }) => {
  await page.goto("/auth/register");
  await chooseEdition(page, "restaurant");
  const chip = page.locator("#rg-sector");
  await expect(chip).toContainText("Inovexa ERP Restauration");
  await expect(chip).toContainText("Fiches techniques");
  await expect(page.locator("#rg-companyName")).toBeVisible();
  await expect(page.locator("#rg-terms")).toBeAttached();

  await chip.getByRole("button", { name: "Changer d'édition" }).click();
  await expect(page.locator("#rg-name")).toHaveCount(0);
  await chooseEdition(page, "construction");
  await expect(page.locator("#rg-sector")).toContainText("Inovexa ERP BTP");
});

test("un lien « ?sector=textile » ouvre directement le formulaire de l'édition Textile", async ({ page }) => {
  await page.goto("/auth/register?sector=textile");
  await expect(page.locator("#rg-name")).toBeVisible();
  await expect(page.locator("#rg-sector")).toContainText("Inovexa ERP Textile");
  await expect(page.locator("#rg-sector")).toContainText("Collections et modèles");
  // Un code inconnu n'ouvre rien : le choix de l'édition reste demandé.
  await page.goto("/auth/register?sector=inconnu");
  await expect(page.locator("button.ed-card").first()).toBeVisible();
  await expect(page.locator("#rg-name")).toHaveCount(0);
});

test("la recherche d'édition filtre par métier ou par module, et dit quand rien ne correspond", async ({ page }) => {
  await page.goto("/auth/register");
  await expect(page.locator("button.ed-card").first()).toBeVisible(); // la liste est affichée avant de la compter
  const all = await page.locator("button.ed-card").count();
  const search = page.getByRole("searchbox");
  await search.fill("chantier");
  await expect(page.locator('button.ed-card[data-edition="construction"]')).toBeVisible();
  expect(await page.locator("button.ed-card").count()).toBeLessThan(all);
  await search.fill("zzzzqqq");
  await expect(page.getByText("Aucune édition ne correspond.")).toBeVisible();
  await expect(page.locator("button.ed-card")).toHaveCount(0);
  // Plus sûr de son métier : l'édition Polyvalent reste proposée.
  await page.getByRole("button", { name: "Choisir l'édition Polyvalent" }).click();
  await expect(page.locator("#rg-sector")).toContainText("Inovexa ERP Polyvalent");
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
  await expect(page.locator("#rg-sector")).toContainText("Inovexa ERP BTP");
});

test("l'accueil annonce les éditions avec leur logo et mène à leur fiche", async ({ page }) => {
  await page.goto("/");
  const tile = page.locator('a.hp-sector[href="/products#sector-commerce"]');
  await expect(tile).toContainText("Inovexa ERP Commerce");
  await expect(tile).toContainText("5 modules métier");
  await expect(tile.locator(".ed-logo")).toBeVisible();
  await tile.click();
  await expect(page).toHaveURL(/\/products#sector-commerce/);
  await expect(page.locator("#sector-commerce")).toBeVisible();
});
