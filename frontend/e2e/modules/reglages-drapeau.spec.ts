import { expect, signIn, test, SITE } from "../fixtures";

/**
 * Paramètres › Langue : le drapeau de la langue choisie est un fichier du site (public/flags), comme dans l'assistant de configuration —
 * plus aucune image ne vient d'un service tiers (flagcdn.com), donc rien à autoriser dans la politique de sécurité et rien qui tombe derrière
 * un pare-feu. Le drapeau suit le choix dans la liste, sans enregistrer. Ordinateur et téléphone.
 */
test("Paramètres : le drapeau de la langue vient du site, suit le choix, et aucune requête ne part vers un service de drapeaux", async ({ page, session }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));

  await signIn(page, session, "fr");
  await page.goto("/dashboard/settings");
  const flag = page.getByTestId("settings-language-flag");
  const select = page.locator("select").filter({ has: page.locator('option[value="es"]') }).first();
  await expect(select).toBeVisible();

  // Le drapeau du français est le fichier du site, bien dessiné (une image cassée ne passerait pas).
  await expect(flag).toHaveAttribute("src", "/flags/fr.svg");
  await expect.poll(() => flag.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

  // Le drapeau suit la liste : anglais → Royaume-Uni, espagnol → Espagne, français → France.
  await select.selectOption("en");
  await expect(flag).toHaveAttribute("src", "/flags/gb.svg");
  await expect.poll(() => flag.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await select.selectOption("es");
  await expect(flag).toHaveAttribute("src", "/flags/es.svg");
  await expect.poll(() => flag.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await select.selectOption("fr");
  await expect(flag).toHaveAttribute("src", "/flags/fr.svg");

  // Le drapeau a une taille raisonnable (pas écrasé, pas plus large que l'écran).
  const box = await flag.boundingBox();
  expect(box && box.width >= 28 && box.width <= 42 && box.height >= 18 && box.height <= 30, `taille du drapeau : ${JSON.stringify(box)}`).toBe(true);

  // Aucune requête vers un service de drapeaux ; les drapeaux demandés viennent tous du site.
  expect(requests.filter((url) => /flagcdn/i.test(url)), "requêtes vers un service de drapeaux").toEqual([]);
  const flagRequests = requests.filter((url) => /\/flags\/[a-z]{2}\.svg/.test(url));
  expect(flagRequests.length, "au moins le drapeau de la langue est demandé").toBeGreaterThan(0);
  expect(flagRequests.every((url) => url.startsWith(SITE)), `drapeaux demandés : ${flagRequests.join(", ")}`).toBe(true);
});
