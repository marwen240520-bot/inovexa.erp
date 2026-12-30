import { apiFor, expect, signIn, test } from "../fixtures";

/**
 * Date « du jour » des formulaires : celle de la société (son fuseau horaire), pas celle du navigateur ni celle de Greenwich.
 *
 * Le test utilise l'horloge RÉELLE et un fuseau dont la date diffère de celle d'UTC : UTC−11 (Pago Pago) de 00:00 à 11:00 UTC, UTC+14 (Kiritimati)
 * de 10:00 à 24:00 UTC — l'un des deux l'est à tout instant. Le navigateur d'essai tourne en UTC : si la date préremplie était celle du navigateur
 * (ou l'ancien `toISOString()`), elle serait la mauvaise. Les dates attendues sont calculées ici par décalage fixe en heures (ces fuseaux n'ont pas
 * d'heure d'été), sans le code du site. Le détail des règles (factures, règlements, caisse, loyers…) est vérifié par le serveur : `local-dates.e2e.js`.
 *
 * La société d'essai est partagée avec les autres parcours : le test la remet en « automatique » quoi qu'il arrive.
 */
const HOUR = 3_600_000;
const dateAt = (offsetHours: number, at = Date.now()) => new Date(at + offsetHours * HOUR).toISOString().slice(0, 10);

const BEHIND = { zone: "Pacific/Pago_Pago", offset: -11 };
const AHEAD = { zone: "Pacific/Kiritimati", offset: 14 };
const TUNIS_OFFSET = 1; // Tunisie : UTC+1 toute l'année

/** Attend qu'aucun minuit (UTC, de la Tunisie ou du fuseau d'essai) ne tombe dans les 150 prochaines secondes : la date attendue ne doit pas changer en cours de test. */
async function waitForStableDay(offsets: number[]): Promise<void> {
  for (let i = 0; i < 40; i += 1) {
    const soon = Date.now() + 150_000;
    if (offsets.every((o) => dateAt(o) === dateAt(o, soon))) return;
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
}

test("fuseau horaire de la société : la date préremplie d'une facture suit son fuseau", async ({ page, request, session }) => {
  test.setTimeout(360_000); // jusqu'à 200 s d'attente en cas de minuit proche (environ une fois sur 150), puis le parcours
  await waitForStableDay([0, BEHIND.offset, AHEAD.offset, TUNIS_OFFSET]);
  const utc = dateAt(0);
  const picked = dateAt(BEHIND.offset) !== utc ? BEHIND : AHEAD;
  const local = dateAt(picked.offset);
  expect(local, "le fuseau d'essai donne une autre date que UTC (le test ne passe pas à vide)").not.toBe(utc);

  const call = apiFor(request, session);
  try {
    expect((await call("GET", "/company")).timezone, "société d'essai : fuseau « automatique » (vide)").toBeNull();

    // 1. Paramètres › Société & fiscalité : « Automatique » est proposé en premier, puis les fuseaux ; on choisit celui d'essai et on enregistre.
    await signIn(page, session, "fr");
    await page.goto("/dashboard/company");
    await expect(page.getByLabel("Raison sociale"), "la fiche société est chargée").toHaveValue("Société E2E SARL", { timeout: 20_000 });
    const setting = page.getByLabel("Fuseau horaire");
    await expect(setting).toHaveValue("");
    await expect(setting.locator("option").first()).toHaveText(/Automatique/);
    await expect(setting.locator(`option[value="${picked.zone}"]`), "le fuseau d'essai figure dans la liste").toHaveCount(1);
    await expect(setting.locator('option[value="Africa/Tunis"]'), "…comme celui de la Tunisie").toHaveCount(1);
    await expect(page.getByText(/Fuseau utilisé actuellement : Africa\/Tunis/), "sans réglage, c'est celui du pays").toBeVisible();
    await setting.selectOption(picked.zone);
    const saved = page.waitForResponse((res) => res.request().method() === "PUT" && /\/company$/.test(res.url()));
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    expect((await saved).status(), "enregistrement de la fiche société").toBeLessThan(300);
    await expect(page.getByText("Fiche société enregistrée.")).toBeVisible();
    expect((await call("GET", "/company")).timezone, "fuseau enregistré par le serveur").toBe(picked.zone);
    expect((await call("GET", "/company/profile")).timeZone, "profil : le fuseau réglé").toBe(picked.zone);
    await expect(page.getByText(new RegExp(`Fuseau utilisé actuellement : ${picked.zone.replace("_", " ")}`))).toBeVisible();

    // 2. Nouvelle facture (chargement complet de la page : le profil vient de la copie gardée par le navigateur) : la date proposée est celle de la société.
    await page.goto("/dashboard/documents/new?type=invoice");
    await expect(page.getByRole("heading", { name: "Nouvelle facture" })).toBeVisible();
    await expect(page.locator('input[type="date"]').first(), `date d'émission proposée : ${local} (société), pas ${utc} (UTC, comme le navigateur)`).toHaveValue(local, { timeout: 20_000 });

    // 3. « Automatique » : le fuseau du pays (Tunisie, UTC+1) redevient celui des dates proposées.
    await page.goto("/dashboard/company");
    await expect(page.getByLabel("Fuseau horaire")).toHaveValue(picked.zone, { timeout: 20_000 });
    await page.getByLabel("Fuseau horaire").selectOption({ value: "" });
    const savedAuto = page.waitForResponse((res) => res.request().method() === "PUT" && /\/company$/.test(res.url()));
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    expect((await savedAuto).status(), "retour à « automatique »").toBeLessThan(300);
    await expect(page.getByText("Fiche société enregistrée.")).toBeVisible();
    expect((await call("GET", "/company")).timezone, "fuseau de nouveau vide en base").toBeNull();
    expect((await call("GET", "/company/profile")).timeZone, "profil : le fuseau du pays").toBe("Africa/Tunis");
    await page.goto("/dashboard/documents/new?type=invoice");
    await expect(page.locator('input[type="date"]').first(), "date proposée : celle de Tunis").toHaveValue(dateAt(TUNIS_OFFSET), { timeout: 20_000 });
  } finally {
    // La société d'essai est partagée avec les autres parcours : retour au fuseau automatique, même si le test a échoué en route.
    await call("PUT", "/company", { timezone: "" });
  }
});
