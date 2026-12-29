import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { chooseFlagOption, registerMinimalByApi } from "./helpers";
import { SITE, signIn, uniq, type Session } from "./fixtures";

/**
 * Assistant de configuration, étape « Profil » : les champs « Langue » et « Pays » montrent le drapeau de chaque choix.
 *  - le champ affiche le drapeau du choix en cours, la liste ouverte celui de chaque option (images du site, jamais d'emoji : Windows ne les dessine pas) ;
 *  - la liste se manie comme une liste native : clic, doigt, flèches, début/fin, Entrée, Échap, Tab, recherche en tapant le début d'un nom ;
 *  - choisir une langue change l'écran tout de suite, choisir un pays étranger impose une devise (le comportement d'avant ne change pas) ;
 *  - sur téléphone : la liste tient dans l'écran, sans débordement latéral, avec des lignes assez hautes pour le doigt.
 *
 * UN SEUL compte d'essai (créé par l'API, jamais configuré) pour tout le fichier : l'API limite les inscriptions à 20 par tranche de 10 minutes
 * et par adresse IP, et la série « parcours » en consomme déjà presque autant. Aucun test ne termine l'assistant : le compte reste « à configurer »
 * et chaque test repart de l'étape « Profil » dans un navigateur neuf.
 */
let session: Session;

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext();
  try {
    const account = await registerMinimalByApi(api, `drapeaux.${uniq()}@exemple.tn`);
    expect(account.account.setupRequired, "un compte neuf est à configurer").toBe(true);
    session = { token: account.token, user: account.user, email: account.email, companyName: "" };
  } finally {
    await api.dispose();
  }
});

test.beforeEach(async ({ page }) => {
  // Session du compte d'essai + langue française (libellés stables), puis l'assistant s'ouvre sur l'étape « Profil ».
  await signIn(page, session, "fr");
  await page.goto("/setup");
  await expect(page.locator("#su-name")).toBeVisible();
});

/** Drapeau affiché dans le champ (à gauche, à la place de l'icône). */
const fieldFlag = (page: Page, field: string): Locator => page.locator(".lg-field", { has: page.locator(field) }).locator(".lg-input-icon img.fl");

/** Le drapeau est bien chargé et décodable (une image cassée ne passerait pas). */
const isDrawn = (flag: Locator) => flag.evaluate(async (img: HTMLImageElement) => { try { await img.decode(); return img.complete; } catch { return false; } });

/** Texte (nom) de l'option que la liste désigne comme « en surbrillance ». */
async function activeLabel(page: Page, field: string): Promise<string> {
  const id = await page.locator(field).getAttribute("aria-activedescendant");
  expect(id, "une option est désignée par aria-activedescendant").toBeTruthy();
  return ((await page.locator(`[id="${id}"]`).innerText()) || "").trim();
}

test("langue : drapeau dans le champ et dans chaque option, le choix change la langue de l'écran", async ({ page }) => {
  const control = page.locator("#su-language");

  // Un vrai champ de choix : nom accessible = son libellé, valeur = la langue en cours, drapeau de la France.
  await expect(page.getByRole("combobox", { name: "Langue de l’application" })).toHaveCount(1);
  await expect(control).toHaveText("Français");
  await expect(control).toHaveAttribute("aria-expanded", "false");
  await expect(fieldFlag(page, "#su-language")).toHaveAttribute("data-flag", "FR");
  await expect(fieldFlag(page, "#su-language")).toHaveAttribute("src", "/flags/fr.svg");
  expect(await isDrawn(fieldFlag(page, "#su-language")), "le drapeau du champ est dessiné").toBe(true);

  // Liste ouverte : trois options, chacune avec son drapeau (le français → France, l'anglais → Royaume-Uni, l'espagnol → Espagne).
  await control.click();
  await expect(control).toHaveAttribute("aria-expanded", "true");
  const list = page.locator("#su-language-list");
  await expect(list).toHaveAttribute("role", "listbox");
  const options = list.getByRole("option");
  await expect(options).toHaveCount(3);
  expect(await options.evaluateAll((els) => els.map((el) => [el.getAttribute("data-value"), el.querySelector("img")?.getAttribute("data-flag"), el.textContent?.trim(), el.getAttribute("aria-selected")]))).toEqual([
    ["fr", "FR", "Français", "true"],
    ["en", "GB", "English", "false"],
    ["es", "ES", "Español", "false"],
  ]);
  for (const flag of await list.locator("img.fl").all()) expect(await isDrawn(flag)).toBe(true);

  // Échap referme sans rien changer ; un clic ailleurs aussi.
  await page.keyboard.press("Escape");
  await expect(control).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("heading", { name: "Votre profil" })).toBeVisible();
  await control.click();
  await page.getByRole("heading", { name: "Votre profil" }).click();
  await expect(control).toHaveAttribute("aria-expanded", "false");

  // Choix à la souris : l'écran passe tout de suite en anglais, le champ montre le drapeau britannique.
  await chooseFlagOption(page, "#su-language", "en");
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  await expect(control).toHaveText("English");
  await expect(fieldFlag(page, "#su-language")).toHaveAttribute("data-flag", "GB");

  // Au clavier : flèche bas ouvre la liste sur le choix en cours (English), encore une flèche → Español, Entrée valide.
  await control.focus();
  await page.keyboard.press("ArrowDown");
  await expect(control).toHaveAttribute("aria-expanded", "true");
  expect(await activeLabel(page, "#su-language")).toBe("English");
  await page.keyboard.press("ArrowDown");
  expect(await activeLabel(page, "#su-language")).toBe("Español");
  await page.keyboard.press("ArrowDown");
  expect(await activeLabel(page, "#su-language"), "la liste s'arrête à sa dernière option").toBe("Español");
  await page.keyboard.press("Enter");
  await expect(control).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("heading", { name: "Su perfil" })).toBeVisible();
  await expect(control).toHaveText("Español");
  await expect(fieldFlag(page, "#su-language")).toHaveAttribute("data-flag", "ES");

  // Début de liste, puis retour au français : Home → Français, Entrée.
  await page.keyboard.press("Home");
  await expect(control).toHaveAttribute("aria-expanded", "true");
  expect(await activeLabel(page, "#su-language")).toBe("Français");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Votre profil" })).toBeVisible();
  await expect(control).toHaveText("Français");
});

test("pays : 250 drapeaux, recherche en tapant, choix d'un pays étranger (devise) puis retour en Tunisie", async ({ page }) => {
  // Tous les drapeaux demandés doivent être servis (200, image SVG, gardés en cache par le navigateur).
  const served: Array<{ url: string; status: number; type: string; cache: string }> = [];
  page.on("response", (res) => {
    if (new URL(res.url()).pathname.startsWith("/flags/")) served.push({ url: res.url(), status: res.status(), type: res.headers()["content-type"] || "", cache: res.headers()["cache-control"] || "" });
  });

  const control = page.locator("#su-countryCode");
  await expect(page.getByRole("combobox", { name: "Pays" })).toHaveCount(1);
  await expect(control).toHaveText("Tunisie");
  await expect(fieldFlag(page, "#su-countryCode")).toHaveAttribute("data-flag", "TN");
  expect(await isDrawn(fieldFlag(page, "#su-countryCode"))).toBe(true);

  // Liste ouverte : toutes les options, chacune avec le drapeau de SON pays ; la Tunisie (choix en cours) est visible, cochée, au milieu de la liste.
  await control.click();
  const list = page.locator("#su-countryCode-list");
  const options = list.getByRole("option");
  await expect(options).toHaveCount(250);
  const rows = await options.evaluateAll((els) => els.map((el) => ({ value: el.getAttribute("data-value") || "", src: el.querySelector("img")?.getAttribute("src") || "", name: (el.textContent || "").trim() })));
  expect(rows.filter((r) => r.src !== `/flags/${r.value.toLowerCase()}.svg`), "chaque option montre le drapeau de son pays").toEqual([]);
  expect(new Set(rows.map((r) => r.value)).size, "aucun pays en double").toBe(250);
  expect(rows.every((r) => r.name.length > 1), "chaque option porte le nom du pays").toBe(true);
  await expect(list.locator('[role="option"][data-value="TN"]')).toHaveAttribute("aria-selected", "true");
  await expect(list.locator('[role="option"][data-value="TN"]')).toBeInViewport();

  // Recherche en tapant le début du nom (accents ignorés) : « mar » → Maroc, validé par Entrée ; pays étranger → la devise est à choisir.
  await page.keyboard.type("mar");
  expect(await activeLabel(page, "#su-countryCode")).toBe("Maroc");
  await expect(list.locator('[role="option"][data-value="MA"]')).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(control).toHaveAttribute("aria-expanded", "false");
  await expect(control).toHaveText("Maroc");
  await expect(fieldFlag(page, "#su-countryCode")).toHaveAttribute("data-flag", "MA");
  await expect(page.locator("#su-currency")).toHaveValue("MAD");
  await expect(page.getByTestId("setup-currency-fixed")).toHaveCount(0);

  // « é » ou « e » : « etats » trouve « États-Unis » ; Fin de liste, Début de liste ; Échap garde le choix en cours.
  await control.focus();
  await page.keyboard.type("etats");
  expect(await activeLabel(page, "#su-countryCode")).toMatch(/^États-Unis/);
  await page.keyboard.press("End");
  expect(await activeLabel(page, "#su-countryCode")).toBe((await options.last().innerText()).trim());
  await page.keyboard.press("Home");
  expect(await activeLabel(page, "#su-countryCode")).toBe((await options.first().innerText()).trim());
  await page.keyboard.press("Escape");
  await expect(control).toHaveText("Maroc");

  // Tab valide l'option en surbrillance et passe au champ suivant : on tape « tun » puis Tab → Tunisie, la devise redevient celle du pays (fixe).
  await control.focus();
  await page.keyboard.type("tun");
  await page.keyboard.press("Tab");
  await expect(control).toHaveText("Tunisie");
  await expect(control).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("setup-currency-fixed")).toBeVisible();

  // Souris : un pays à l'autre bout de la liste, puis retour à la Tunisie.
  await chooseFlagOption(page, "#su-countryCode", "ZW");
  await expect(control).toHaveText(/Zimbabwe/);
  await expect(fieldFlag(page, "#su-countryCode")).toHaveAttribute("data-flag", "ZW");
  await chooseFlagOption(page, "#su-countryCode", "TN");
  await expect(control).toHaveText("Tunisie");

  // Les drapeaux ont été servis par le site lui-même, sans erreur, en SVG, avec un cache navigateur.
  expect(served.length, "des drapeaux ont été chargés").toBeGreaterThan(5);
  expect(served.filter((r) => r.status !== 200), "aucun drapeau en erreur").toEqual([]);
  expect(served.filter((r) => !r.type.includes("image/svg+xml")), "servis comme des images SVG").toEqual([]);
  expect(served.filter((r) => !/max-age=\d{4,}/.test(r.cache)), "gardés en cache par le navigateur").toEqual([]);
  expect(served.every((r) => r.url.startsWith(SITE)), "aucun service tiers : tout vient du site").toBe(true);
});

test("le nom du pays reste la seule chose lue : le drapeau est décoratif, la liste est bien étiquetée", async ({ page }) => {
  await page.locator("#su-countryCode").click();
  const list = page.locator("#su-countryCode-list");
  // Liste étiquetée par le même libellé que le champ ; drapeaux sans texte alternatif (sinon « drapeau du Maroc Maroc » à chaque ligne).
  await expect(page.getByRole("listbox", { name: "Pays" })).toHaveCount(1);
  expect(await list.locator("img.fl").evaluateAll((imgs) => imgs.filter((img) => img.getAttribute("alt") !== "").length)).toBe(0);
  // Le champ garde le focus pendant que la liste est ouverte (on pilote la liste depuis le champ).
  await expect(page.locator("#su-countryCode")).toBeFocused();
  // Cliquer le libellé met le focus sur le champ.
  await page.keyboard.press("Escape");
  await page.locator("#su-name").focus();
  await page.getByText("Pays", { exact: true }).click();
  await expect(page.locator("#su-countryCode")).toBeFocused();
});

// Téléphone (même modèle que le projet « mobile » : Pixel 7, tactile) : la liste tient dans l'écran et se touche sans effort.
const { defaultBrowserType: _browser, ...phone } = devices["Pixel 7"];
test.describe("sur téléphone", () => {
  test.use({ ...phone });

  test("les listes à drapeaux s'ouvrent dans l'écran, sans débordement, avec des lignes à toucher", async ({ page }) => {
      const viewport = page.viewportSize()!;
    const widthOverflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await widthOverflow(), "la page ne déborde pas à l'arrivée").toBeLessThanOrEqual(0);

    // Langue : un toucher ouvre la liste, un toucher sur une option la valide.
    await page.locator("#su-language").tap();
    await expect(page.locator("#su-language")).toHaveAttribute("aria-expanded", "true");
    await page.locator('#su-language-list [role="option"][data-value="es"]').tap();
    await expect(page.getByRole("heading", { name: "Su perfil" })).toBeVisible();
    await page.locator("#su-language").tap();
    await page.locator('#su-language-list [role="option"][data-value="fr"]').tap();
    await expect(page.getByRole("heading", { name: "Votre profil" })).toBeVisible();

    // Pays : la liste est entièrement dans la largeur de l'écran, ses lignes font au moins 44 px de haut.
    await page.locator("#su-countryCode").tap();
    const list = page.locator("#su-countryCode-list");
    await expect(list).toBeVisible();
    const box = (await list.boundingBox())!;
    expect(box.x, "bord gauche dans l'écran").toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, "bord droit dans l'écran").toBeLessThanOrEqual(viewport.width);
    const row = (await list.locator('[role="option"]').nth(2).boundingBox())!;
    expect(row.height, "ligne assez haute pour le doigt").toBeGreaterThanOrEqual(44);
    expect(await widthOverflow(), "liste ouverte : pas de défilement latéral").toBeLessThanOrEqual(0);
    await page.screenshot({ path: "test-results/captures/setup-drapeaux-telephone-pays.png" });

    // Un toucher sur « Maroc » (au milieu de la liste) le choisit et referme la liste.
    await list.locator('[role="option"][data-value="MA"]').scrollIntoViewIfNeeded();
    await list.locator('[role="option"][data-value="MA"]').tap();
    await expect(page.locator("#su-countryCode")).toHaveText("Maroc");
    await expect(page.locator("#su-countryCode")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#su-currency")).toHaveValue("MAD");
    expect(await widthOverflow()).toBeLessThanOrEqual(0);

    // Un toucher ailleurs referme une liste ouverte, sans rien changer.
    await page.locator("#su-countryCode").tap();
    await expect(page.locator("#su-countryCode")).toHaveAttribute("aria-expanded", "true");
    await page.getByRole("heading", { name: "Votre profil" }).tap();
    await expect(page.locator("#su-countryCode")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#su-countryCode")).toHaveText("Maroc");
  });
});
