import { expect, test, type Page } from "@playwright/test";
import { API, PASSWORD, TINY_PNG, chooseFlagOption, completeSetup, modulePicker, pickSetupModules, registerMinimalByApi, revealModule, submitRegistration } from "./helpers";

/**
 * Inscription allégée puis assistant « Configurez votre compte », dans un vrai navigateur :
 *  - l'inscription ne demande plus que l'email, le mot de passe et les conditions (ni nom, ni société, ni téléphone, ni secteur) ;
 *  - juste après, quatre étapes — profil (photo, nom, téléphone, langue, pays, devise), société, secteur, modules (la personne choisit ses
 *    modules ; les rubriques du sélecteur sont fermées à l'arrivée) — puis l'ERP s'ouvre ;
 *  - un compte neuf qui tente d'ouvrir l'ERP, ou qui se reconnecte, est ramené à l'assistant ; un compte configuré n'y revient plus.
 * Chaque parcours crée sa propre société d'essai.
 */
const SITE = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
const stamp = Date.now();
let counter = 0;
const email = (label: string) => `config.${label}.${stamp}.${counter++}@exemple.tn`;

test.beforeEach(async ({ context }) => {
  // Le site se rend dans la langue du cookie « lang » : français, pour des libellés stables.
  await context.addCookies([{ name: "lang", value: "fr", url: `${SITE}/` }]);
});

const CORE = ["dashboard", "profile", "settings"];

/** Modules à choisir qui sont ouverts pour le compte de la session du navigateur, triés (les modules de base ne se choisissent pas). */
async function openModules(page: Page): Promise<string[]> {
  const token = await page.evaluate(() => localStorage.getItem("token"));
  const res = await page.request.get(`${API}/account/modules`, { headers: { Authorization: `Bearer ${token}` } });
  expect(res.status()).toBe(200);
  const view = await res.json();
  return (view.modules as Array<{ key: string; enabled: boolean }>).filter((m) => m.enabled).map((m) => m.key).sort();
}

/** Modules que l'édition conseille (lus sur l'API publique des secteurs), restreints à ceux que le sélecteur propose. */
async function recommendedFor(page: Page, sector: string): Promise<string[]> {
  const list = await (await page.request.get(`${API}/public/sectors`)).json() as Array<{ code: string; modules: string[] }>;
  const proposed = await modulePicker(page).locator("input[data-module]").evaluateAll((els) => els.map((el) => el.getAttribute("data-module") || ""));
  return (list.find((x) => x.code === sector)?.modules ?? []).filter((k) => !CORE.includes(k) && proposed.includes(k)).sort();
}

/** Modules cochés dans le sélecteur de l'étape « Modules », triés. */
const pickedInPicker = (page: Page) =>
  modulePicker(page).locator("input[data-module]").evaluateAll((els) => els.filter((el) => (el as HTMLInputElement).checked).map((el) => el.getAttribute("data-module") || "").sort());

async function meOf(page: Page) {
  const token = await page.evaluate(() => localStorage.getItem("token"));
  const res = await page.request.get(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
  expect(res.status()).toBe(200);
  return { token: token!, me: await res.json() };
}

test("l'inscription ne demande plus que l'email, le mot de passe et les conditions", async ({ page }) => {
  await page.goto("/auth/register");
  await expect(page.locator("#rg-email")).toBeVisible();
  await expect(page.locator("#rg-password")).toBeVisible();
  await expect(page.locator("#rg-terms")).toBeAttached();
  // Ce qui se demandait avant se renseigne maintenant dans l'assistant de configuration.
  for (const gone of ["#rg-name", "#rg-companyName", "#rg-phone", "#rg-country", "#rg-currency", "#rg-city", "#rg-address", "#rg-taxId", "#rg-legalForm", "#rg-sector", "button.ed-card"]) {
    await expect(page.locator(gone), gone).toHaveCount(0);
  }
  await expect(page.getByTestId("register-next")).toContainText("vous configurerez votre profil, votre société, votre secteur d’activité et vos modules");

  // Envoi à vide : les trois champs sont signalés, rien n'est envoyé.
  const sent: string[] = [];
  page.on("request", (r) => { if (r.url().startsWith(`${API}/auth/register`)) sent.push(r.url()); });
  await page.locator("form button[type=submit]").click();
  await expect(page.getByRole("alert").first()).toContainText("Vérifiez les champs signalés");
  await expect(page.locator("#rg-email-err")).toBeVisible();
  await expect(page.locator("#rg-password-err")).toBeVisible();
  await expect(page.locator("#rg-email")).toBeFocused();
  expect(sent, "aucune requête d'inscription n'est partie").toHaveLength(0);

  await page.fill("#rg-email", email("vide"));
  await page.fill("#rg-password", PASSWORD);
  await page.locator("form button[type=submit]").click();
  await expect(page.locator(".lg-field-error").filter({ hasText: "conditions d’utilisation" })).toBeVisible();
  expect(sent).toHaveLength(0);
});

test("inscription → profil → société → édition → ERP : tout est enregistré", async ({ page }) => {
  const mail = email("parcours");
  await submitRegistration(page, mail);

  // ── Étape 1 : profil. Le nom provisoire vient de l'adresse ; le dinar est imposé pour la Tunisie.
  await expect(page.getByText("Étape 1 sur 4")).toBeVisible();
  // Le nom provisoire déduit de l'adresse n'est pas proposé : la personne tape son vrai nom.
  await expect(page.locator("#su-name")).toHaveValue("");
  await expect(page.locator("#su-phone")).toHaveValue("");
  await expect(page.getByTestId("setup-currency-fixed")).toContainText(/TND|dinar/i);
  await expect(page.locator("#su-currency")).toHaveCount(0);

  // Champs obligatoires : on ne passe pas à l'étape suivante, les erreurs sont à côté des champs.
  await page.fill("#su-name", "");
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByText("Indiquez votre nom complet.")).toBeVisible();
  await expect(page.locator("#su-phone-err")).toContainText("Numéro invalide");
  await expect(page.locator("#su-name")).toBeFocused();
  await expect(page.getByRole("heading", { name: "Votre profil" })).toBeVisible();

  // Langue : le changement s'applique tout de suite.
  await chooseFlagOption(page, "#su-language", "en");
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  await expect(page.getByText("Step 1 of 4")).toBeVisible();
  await chooseFlagOption(page, "#su-language", "fr");
  await expect(page.getByRole("heading", { name: "Votre profil" })).toBeVisible();

  // Pays étranger : devise à choisir (celle du pays proposée), numéro avec indicatif.
  await chooseFlagOption(page, "#su-countryCode", "FR");
  await expect(page.locator("#su-currency")).toHaveValue("EUR");
  await expect(page.getByTestId("setup-currency-fixed")).toHaveCount(0);
  await page.fill("#su-name", "Amel Ben Youssef");
  await page.fill("#su-phone", "06 12 34 56 78");
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.locator("#su-phone-err")).toContainText("indicatif du pays");
  await chooseFlagOption(page, "#su-countryCode", "TN");
  await expect(page.getByTestId("setup-currency-fixed")).toBeVisible();

  // Photo de profil : envoyée tout de suite, visible, puis retirée.
  const pic = page.getByTestId("setup-avatar");
  await expect(pic.locator("img")).toHaveCount(0);
  await expect(pic).toContainText("AY");
  await page.setInputFiles("#su-avatar-file", { name: "photo.png", mimeType: "image/png", buffer: TINY_PNG });
  await expect(pic.locator("img")).toBeVisible();
  expect(await pic.locator("img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), "la photo est bien servie par l'API").toBe(true);
  await page.getByRole("button", { name: "Retirer" }).click();
  await expect(pic.locator("img")).toHaveCount(0);
  await page.setInputFiles("#su-avatar-file", { name: "texte.png", mimeType: "image/png", buffer: Buffer.from("ceci n'est pas une image") });
  await expect(page.getByText(/n’est pas une image valide|n’a pas pu être envoyée/)).toBeVisible();
  await page.setInputFiles("#su-avatar-file", { name: "photo.png", mimeType: "image/png", buffer: TINY_PNG });
  await expect(pic.locator("img")).toBeVisible();

  await page.fill("#su-phone", "22 535 181");
  await page.getByRole("button", { name: "Continuer" }).click();

  // ── Étape 2 : société. Seul le nom est obligatoire ; le matricule fiscal est contrôlé.
  await expect(page.getByRole("heading", { name: "Votre société" })).toBeVisible();
  await expect(page.getByText("Étape 2 sur 4")).toBeVisible();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByText("Indiquez le nom de votre société.")).toBeVisible();
  await page.fill("#su-companyName", "Boutique Amel SARL");
  await page.locator("#su-legalForm").selectOption("SARL");
  await page.fill("#su-taxId", "ABC");
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.locator("#su-taxId-err")).toContainText("Matricule fiscal invalide");
  await page.fill("#su-taxId", "1234567X/A/M/000");
  await page.fill("#su-address", "12 rue de Carthage");
  await page.fill("#su-city", "Tunis");

  // Une page rechargée en cours de route ne fait pas perdre la saisie.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Votre société" })).toBeVisible();
  await expect(page.locator("#su-companyName")).toHaveValue("Boutique Amel SARL");
  await expect(page.locator("#su-city")).toHaveValue("Tunis");
  await page.getByRole("button", { name: "Retour" }).click();
  await expect(page.locator("#su-name")).toHaveValue("Amel Ben Youssef");
  await expect(page.locator("#su-phone")).toHaveValue("22 535 181");
  await expect(page.getByTestId("setup-avatar").locator("img"), "la photo déjà envoyée reste en place").toBeVisible();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();

  // ── Étape 3 : l'édition Inovexa (logo + nom + modules conseillés), sans que rien ne soit choisi d'avance.
  await expect(page.getByRole("heading", { name: "Votre secteur d’activité" })).toBeVisible();
  await expect(page.getByText("Étape 3 sur 4")).toBeVisible();
  // Rien n'est choisi d'avance : ni « Continuer » ni « Terminer » tant qu'aucune édition n'est choisie.
  await expect(page.getByRole("button", { name: "Terminer la configuration" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continuer" })).toHaveCount(0);
  const cards = page.locator("button.ed-card");
  expect(await cards.count()).toBeGreaterThanOrEqual(15);
  await expect(cards.first()).toHaveAttribute("data-edition", "commerce");
  const commerce = page.locator('button.ed-card[data-edition="commerce"]');
  await expect(commerce).toContainText("Inovexa ERP Commerce");
  await expect(commerce).toContainText("Promotions et remises");
  expect(await commerce.locator(".ed-logo").evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("/images/editions/commerce.svg");
  // Recherche par métier ou par module.
  const all = await cards.count();
  await page.getByRole("searchbox").fill("chantier");
  await expect(page.locator('button.ed-card[data-edition="construction"]')).toBeVisible();
  // « Entrée » dans la recherche ne valide pas l'assistant : pas de message d'erreur, la liste reste affichée.
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByText("Vérifiez les champs signalés")).toHaveCount(0);
  await expect(page.locator('button.ed-card[data-edition="construction"]')).toBeVisible();
  expect(await cards.count()).toBeLessThan(all);
  await page.getByRole("searchbox").fill("zzzzqqq");
  await expect(page.getByText("Aucune édition ne correspond.")).toBeVisible();
  await page.getByRole("button", { name: "Choisir l'édition Polyvalent" }).click();
  await expect(page.locator("#rg-sector")).toContainText("Inovexa ERP Polyvalent");
  await page.locator("#rg-sector").getByRole("button", { name: "Changer d'édition" }).click();
  await expect(cards.first()).toBeVisible();
  await page.locator('button.ed-card[data-edition="restaurant"]').click();
  await expect(page.locator("#rg-sector")).toContainText("Inovexa ERP Restauration");
  await expect(page.locator("#rg-sector")).toContainText("Fiches techniques");
  // Édition choisie : « Continuer » mène à l'étape « Modules » ; « Terminer » n'est proposé qu'à la dernière étape.
  await expect(page.getByRole("button", { name: "Terminer la configuration" })).toHaveCount(0);
  await page.getByRole("button", { name: "Continuer" }).click();

  // ── Étape 4 : modules ERP core. Rubriques FERMÉES à l'arrivée, modules conseillés par l'édition déjà cochés, modules de base toujours ouverts.
  await expect(page.getByText("Étape 4 sur 4")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Choisissez vos modules" })).toBeVisible();
  await expect(page.getByTestId("setup-core-modules")).toContainText("Tableau de bord, Profil, Paramètres");
  const picker = modulePicker(page);
  const toggles = picker.locator("button.mp-toggle");
  expect(await toggles.count(), "rubriques du sélecteur").toBeGreaterThanOrEqual(3);
  for (let i = 0; i < (await toggles.count()); i++) await expect(toggles.nth(i), `rubrique ${i + 1} à l'arrivée`).toHaveAttribute("aria-expanded", "false");
  await expect(picker.locator("input[data-module]").first(), "une rubrique fermée cache ses cases").toBeHidden();
  const recommended = await recommendedFor(page, "restaurant");
  expect(recommended.length, "l'édition Restauration conseille des modules").toBeGreaterThan(3);
  expect(await pickedInPicker(page), "les modules conseillés par l'édition sont déjà cochés, et eux seuls").toEqual(recommended);
  const total = await picker.locator("input[data-module]").count();
  await expect(page.getByTestId("setup-modules-count")).toHaveText(`${recommended.length} modules sélectionnés sur ${total}`);
  // Une rubrique s'ouvre au clic (et seulement celle-là) ; ses modules se cochent un à un.
  await toggles.first().click();
  await expect(toggles.first()).toHaveAttribute("aria-expanded", "true");
  await expect(toggles.nth(1)).toHaveAttribute("aria-expanded", "false");
  await expect(picker.locator("input[data-module]:visible").first()).toBeVisible();
  // « Le strict minimum » vide la sélection et le dit ; « Modules conseillés pour … » la rétablit ; « Tout sélectionner » prend tout.
  await page.getByTestId("setup-pick-none").click();
  expect(await pickedInPicker(page)).toEqual([]);
  await expect(page.getByTestId("setup-modules-count")).toHaveText(`0 modules sélectionnés sur ${total}`);
  await expect(page.getByText("Aucun module sélectionné : seuls le tableau de bord, le profil et les paramètres seront ouverts.")).toBeVisible();
  await page.getByTestId("setup-pick-all").click();
  expect((await pickedInPicker(page)).length).toBe(total);
  await page.getByTestId("setup-pick-recommended").click();
  expect(await pickedInPicker(page)).toEqual(recommended);
  // Le choix final : exactement ces quatre modules (les rubriques qui les contiennent s'ouvrent pour les cocher).
  const wanted = ["sales", "invoices", "stock", "clients"];
  await pickSetupModules(page, wanted);
  expect(await pickedInPicker(page)).toEqual([...wanted].sort());
  await expect(page.getByTestId("setup-modules-count")).toHaveText(`4 modules sélectionnés sur ${total}`);
  // Retour puis retour à l'étape : la sélection faite est gardée.
  await page.getByRole("button", { name: "Retour" }).click();
  await expect(page.getByRole("heading", { name: "Votre secteur d’activité" })).toBeVisible();
  await page.getByRole("button", { name: "Continuer" }).click();
  expect(await pickedInPicker(page), "la sélection survit à un aller-retour").toEqual([...wanted].sort());

  await page.getByRole("button", { name: "Terminer la configuration" }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), { timeout: 30_000 });
  expect(await openModules(page), "le serveur ouvre exactement les modules choisis").toEqual([...wanted].sort());

  // ── Tout est enregistré par le serveur : profil, société, secteur, langue ; plus rien à configurer.
  const { token, me } = await meOf(page);
  expect(me).toMatchObject({ name: "Amel Ben Youssef", companyName: "Boutique Amel SARL", sector: "restaurant", phone: "+21622535181", email: mail });
  expect(me.account.setupRequired).toBe(false);
  const avatar = await (await page.request.get(`${API}/upload/avatar`, { headers: { Authorization: `Bearer ${token}` } })).json();
  expect(avatar, "la photo de profil a été gardée").toMatchObject({ success: true, url: expect.stringMatching(/^\/uploads\/avatars\/avatar-.+\.png$/) });
  const company = await (await page.request.get(`${API}/company`, { headers: { Authorization: `Bearer ${token}` } })).json();
  expect(company).toMatchObject({ legalName: "Boutique Amel SARL", legalForm: "SARL", taxId: "1234567X/A/M/000", address: "12 rue de Carthage", city: "Tunis", countryCode: "TN", currency: "TND" });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("user") || "{}"));
  expect(stored).toMatchObject({ name: "Amel Ben Youssef", companyName: "Boutique Amel SARL", sector: "restaurant" });
  // Le tableau de bord salue la personne par son nom et annonce l'édition choisie.
  await expect(page.getByRole("heading", { level: 1, name: /Amel Ben Youssef/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Inovexa ERP Restauration" })).toBeVisible();

  // Le brouillon est effacé, et l'assistant ne revient plus.
  expect(await page.evaluate(() => sessionStorage.getItem("inovexa_setup_draft"))).toBeNull();
  await page.goto("/setup");
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), { timeout: 30_000 });
});

test("un compte neuf qui ouvre l'ERP avec sa session est ramené à l'assistant ; une fois configuré, il n'y revient plus", async ({ page, request }) => {
  const account = await registerMinimalByApi(request, email("garde"));
  expect(account.account.setupRequired).toBe(true);

  await page.addInitScript(([token, user]) => { try { localStorage.setItem("token", token); localStorage.setItem("user", user); } catch { /* ignoré */ } }, [account.token, JSON.stringify(account.user)] as [string, string]);
  await page.goto("/dashboard");
  await page.waitForURL((url) => url.pathname.startsWith("/setup"), { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Votre profil" })).toBeVisible();

  // Configuration terminée par l'API (autre appareil, par exemple) : l'ERP s'ouvre, et /setup renvoie vers l'ERP.
  const done = await request.post(`${API}/account/setup`, { data: { name: "Nadia Gharbi", phone: "22 535 181", companyName: "Nadia Conseil", sector: "services" }, headers: { Authorization: `Bearer ${account.token}` } });
  expect(done.status(), await done.text()).toBe(200);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1, name: /Nadia Gharbi/ })).toBeVisible({ timeout: 20_000 });
  expect(new URL(page.url()).pathname.startsWith("/dashboard")).toBe(true);
  await page.goto("/setup");
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), { timeout: 30_000 });
});

test("la connexion d'un compte neuf mène à l'assistant, puis à l'ERP une fois la configuration terminée", async ({ page, request }) => {
  const mail = email("reconnexion");
  await registerMinimalByApi(request, mail);

  await page.goto("/auth/login");
  await page.fill("#lg-email", mail);
  await page.fill("#lg-password", PASSWORD);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL((url) => url.pathname.startsWith("/setup"), { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Votre profil" })).toBeVisible();

  await completeStepsUntilSector(page);
  await page.locator('button.ed-card[data-edition="services"]').click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(modulePicker(page)).toBeVisible();
  await page.getByRole("button", { name: "Terminer la configuration" }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), { timeout: 30_000 });

  // Déconnexion puis nouvelle connexion : cette fois, directement l'ERP.
  // On quitte d'abord l'ERP (document sans code applicatif, même origine) avant d'effacer la session : un ERP resté ouvert dont la session
  // disparaît reçoit 401 à son appel suivant et se renvoie lui-même vers la connexion (mesuré : environ 0,4 s après l'effacement), ce qui
  // interrompait parfois le « goto » du test (net::ERR_ABORTED).
  await page.goto("/robots.txt");
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.context().clearCookies();
  await page.goto("/auth/login");
  await page.fill("#lg-email", mail);
  await page.fill("#lg-password", PASSWORD);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), { timeout: 30_000 });
});

test("une édition choisie sur le site est rappelée à l'inscription et préchoisie dans l'assistant, où l'on peut en changer", async ({ page }) => {
  await page.goto("/auth/register?sector=textile");
  const note = page.locator(".ed-note");
  await expect(note).toContainText("Édition choisie : Inovexa ERP Textile");
  await expect(note.locator(".ed-logo")).toBeVisible();
  // Un code inconnu n'ouvre rien et ne bloque pas l'inscription.
  await page.goto("/auth/register?sector=inconnu");
  await expect(page.locator("#rg-email")).toBeVisible();
  await expect(page.locator(".ed-note")).toHaveCount(0);

  await submitRegistration(page, email("lien"), "/auth/register?sector=textile");
  await page.fill("#su-name", "Hedi Mansour");
  await page.fill("#su-phone", "22 535 181");
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.fill("#su-companyName", "Tissus du Cap SARL");
  await page.getByRole("button", { name: "Continuer" }).click();
  // Édition déjà choisie : rappel avec ses modules, bouton « Continuer » disponible, choix modifiable.
  await expect(page.locator("#rg-sector")).toContainText("Inovexa ERP Textile");
  await expect(page.locator("#rg-sector")).toContainText("Collections et modèles");
  // L'étape « Modules » propose d'abord les modules conseillés pour l'édition préchoisie (textile).
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(modulePicker(page)).toBeVisible();
  const textile = await recommendedFor(page, "textile");
  expect(textile.length).toBeGreaterThan(3);
  expect(await pickedInPicker(page)).toEqual(textile);
  // Changer d'édition remet la sélection sur les modules conseillés de la NOUVELLE édition (jamais ceux de l'ancienne).
  await page.getByRole("button", { name: "Retour" }).click();
  await page.locator("#rg-sector").getByRole("button", { name: "Changer d'édition" }).click();
  await page.locator('button.ed-card[data-edition="construction"]').click();
  await expect(page.locator("#rg-sector")).toContainText("Inovexa ERP BTP");
  await page.getByRole("button", { name: "Continuer" }).click();
  const building = await recommendedFor(page, "construction");
  expect(await pickedInPicker(page), "modules conseillés de l'édition BTP").toEqual(building);
  expect(building).not.toEqual(textile);
  // « Le strict minimum » : seuls les modules de base restent ouverts, et la personne en est prévenue.
  await page.getByTestId("setup-pick-none").click();
  await expect(page.getByText("Aucun module sélectionné")).toBeVisible();
  await page.getByRole("button", { name: "Terminer la configuration" }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), { timeout: 30_000 });
  const { me } = await meOf(page);
  expect(me).toMatchObject({ sector: "construction", companyName: "Tissus du Cap SARL" });
  expect(await openModules(page), "aucun module à choisir n'est ouvert").toEqual([]);
  // Le tableau de bord, le profil et les paramètres restent ouverts : le menu n'est pas vide.
  expect(me.modules).toMatchObject({ dashboard: true, profile: true, settings: true });
});

test.describe("sur téléphone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("l'inscription et les quatre étapes tiennent dans l'écran, sans défilement horizontal", async ({ page, request }, testInfo) => {
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

    await page.goto("/auth/register");
    await expect(page.locator("#rg-email")).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(1);
    await testInfo.attach("inscription-mobile", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });

    const account = await registerMinimalByApi(request, email("mobile"));
    await page.addInitScript(([token, user]) => { try { localStorage.setItem("token", token); localStorage.setItem("user", user); } catch { /* ignoré */ } }, [account.token, JSON.stringify(account.user)] as [string, string]);
    await page.goto("/setup");
    await expect(page.getByRole("heading", { name: "Votre profil" })).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(1);
    await testInfo.attach("configuration-profil-mobile", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
    await page.fill("#su-name", "Samia Mobile");
    await page.fill("#su-phone", "22 535 181");
    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(page.getByRole("heading", { name: "Votre société" })).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(1);
    await testInfo.attach("configuration-societe-mobile", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
    await page.fill("#su-companyName", "Mobile SARL");
    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(page.locator("button.ed-card").first()).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(1);
    await testInfo.attach("configuration-secteur-mobile", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
    await page.locator('button.ed-card[data-edition="hospitality"]').click();
    expect(await overflow()).toBeLessThanOrEqual(1);
    await page.getByRole("button", { name: "Continuer" }).click();
    // Étape « Modules » : rubriques fermées, touches assez grandes pour le doigt, rien ne dépasse de l'écran.
    await expect(modulePicker(page)).toBeVisible();
    await expect(page.getByText("Étape 4 sur 4")).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(1);
    await testInfo.attach("configuration-modules-mobile", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
    const toggles = modulePicker(page).locator("button.mp-toggle");
    for (let i = 0; i < (await toggles.count()); i++) await expect(toggles.nth(i)).toHaveAttribute("aria-expanded", "false");
    const header = await toggles.first().boundingBox();
    expect(header?.height ?? 0, "hauteur du titre de rubrique").toBeGreaterThanOrEqual(44);
    await toggles.first().click();
    expect(await overflow()).toBeLessThanOrEqual(1);
    const row = await modulePicker(page).locator("label.mp-mod:visible").first().boundingBox();
    expect(row?.height ?? 0, "hauteur d'une ligne de module").toBeGreaterThanOrEqual(44);
    const pills = page.locator(".su-quick .su-pill");
    for (let i = 0; i < (await pills.count()); i++) expect((await pills.nth(i).boundingBox())?.height ?? 0, `bouton rapide ${i + 1}`).toBeGreaterThanOrEqual(36);
    await testInfo.attach("configuration-modules-ouverte-mobile", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
    await page.getByRole("button", { name: "Terminer la configuration" }).click();
    await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), { timeout: 30_000 });
  });
});

test("une configuration déjà terminée ailleurs : message clair et accès à l'ERP", async ({ page, request }) => {
  const account = await registerMinimalByApi(request, email("deux-onglets"));
  await page.addInitScript(([token, user]) => { try { localStorage.setItem("token", token); localStorage.setItem("user", user); } catch { /* ignoré */ } }, [account.token, JSON.stringify(account.user)] as [string, string]);
  await page.goto("/setup");
  await expect(page.getByRole("heading", { name: "Votre profil" })).toBeVisible();
  await completeStepsUntilSector(page);
  // Pendant ce temps, la configuration est terminée depuis un autre onglet.
  const other = await request.post(`${API}/account/setup`, { data: { name: "Autre Onglet", phone: "22 535 181", companyName: "Autre Onglet SARL", sector: "commerce" }, headers: { Authorization: `Bearer ${account.token}` } });
  expect(other.status(), await other.text()).toBe(200);
  await page.locator('button.ed-card[data-edition="restaurant"]').click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(modulePicker(page)).toBeVisible();
  await page.getByRole("button", { name: "Terminer la configuration" }).click();
  await expect(page.getByText("Votre compte est déjà configuré.")).toBeVisible();
  await page.getByRole("button", { name: "Ouvrir mon ERP" }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), { timeout: 30_000 });
  // Rien n'a été écrasé par le second envoi.
  const { me } = await meOf(page);
  expect(me).toMatchObject({ companyName: "Autre Onglet SARL", sector: "commerce" });
});

async function completeStepsUntilSector(page: Page) {
  await page.fill("#su-name", "Autre Onglet");
  await page.fill("#su-phone", "22 535 181");
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.fill("#su-companyName", "Société Seconde");
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.locator("button.ed-card").first()).toBeVisible();
}

// L'assistant complet via l'aide commune (utilisée par les autres parcours) reste valable pour une édition quelconque.
test("l'aide commune « completeSetup » mène jusqu'à l'ERP", async ({ page }) => {
  await submitRegistration(page, email("aide"));
  await completeSetup(page, { company: "Aide Commune SARL", edition: "education" });
  const { me } = await meOf(page);
  expect(me).toMatchObject({ sector: "education", companyName: "Aide Commune SARL" });
});

test("modules choisis à l'assistant : seuls ceux-là apparaissent dans le menu et sur la page « Modules et secteur » ; les autres restent fermés", async ({ page }) => {
  await submitRegistration(page, email("modules"));
  const wanted = ["products", "purchases", "suppliers"];
  await completeSetup(page, { company: "Choix Exact SARL", edition: "commerce", modules: wanted });
  expect(await openModules(page)).toEqual([...wanted].sort());
  const { me } = await meOf(page);
  expect(me.modules).toMatchObject({ dashboard: true, profile: true, settings: true, products: true, purchases: true, suppliers: true, sales: false, hr: false });

  // Le menu ne propose que les modules choisis (et les modules de base) ; les modules fermés n'ont aucune entrée.
  await page.goto("/dashboard");
  await expect(page.locator("a.ix-nav-link").first()).toBeAttached({ timeout: 25_000 });
  const hrefs = await page.locator("a.ix-nav-link").evaluateAll((els) => els.map((a) => a.getAttribute("href") || ""));
  for (const open of ["/dashboard/products", "/dashboard/purchases", "/dashboard/suppliers"]) expect(hrefs, `entrée ${open}`).toContain(open);
  for (const closed of ["/dashboard/sales", "/dashboard/hr", "/dashboard/finance", "/dashboard/clients"]) expect(hrefs, `entrée ${closed}`).not.toContain(closed);

  // Un compte neuf reçoit la visite guidée, dont le voile intercepte les clics : on la désactive comme le fait un client qui l'a déjà vue.
  const token = await page.evaluate(() => localStorage.getItem("token") || "");
  const quiet = await page.request.patch(`${API}/onboarding`, { data: { welcomeSeen: true, tipsOff: true }, headers: { Authorization: `Bearer ${token}` } });
  expect(quiet.status(), await quiet.text()).toBeLessThan(300);

  // La page « Modules et secteur » montre la même sélection, rubriques fermées à l'arrivée ; ouvrir une rubrique montre ses cases.
  await page.goto("/dashboard/modules");
  const picker = modulePicker(page);
  await expect(picker).toBeVisible({ timeout: 25_000 });
  const toggles = picker.locator("button.mp-toggle");
  for (let i = 0; i < (await toggles.count()); i++) await expect(toggles.nth(i), `rubrique ${i + 1} sur la page Modules`).toHaveAttribute("aria-expanded", "false");
  expect(await pickedInPicker(page)).toEqual([...wanted].sort());
  // Cocher « Ventes » puis enregistrer : le serveur l'ouvre.
  await (await revealModule(page, "sales")).check();
  await page.getByRole("button", { name: "Enregistrer mes modules" }).click();
  await expect.poll(() => openModules(page), { timeout: 15_000 }).toEqual([...wanted, "sales"].sort());
});
