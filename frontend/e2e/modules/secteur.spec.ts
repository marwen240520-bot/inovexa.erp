import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { apiFor, capture, expect, signIn, test, uniq, type Session } from "../fixtures";

/**
 * Écrans du secteur (édition Hôtellerie), sur ordinateur ET sur téléphone, avec des DONNÉES : le bloc « métier » du tableau de bord unique
 * (indicateurs du métier, alertes, graphiques, modules du métier, échéances et dernières saisies), les indicateurs des modules ouverts de la
 * même page, l'accueil du bureau (grille des modules puis tableau de bord), liste, formulaire et disponibilités des réservations.
 *
 * Le tableau de bord du secteur n'existe plus à part : il est le bloc « métier » (`#metier`) de /dashboard. Les pages des modules du métier
 * (/dashboard/sector/bookings…) restent, avec leur bouton « Retour » vers ce bloc.
 *
 * Pourquoi ce fichier existe : ces écrans se mettent en forme avec des classes utilitaires (Tailwind). Sans la configuration de Tailwind
 * (tailwind.config.js, postcss.config.js et les directives @tailwind de app/globals.css), ils s'affichent « bruts » — liens bleus soulignés,
 * aucun cadre, barres de graphique de hauteur nulle — tout en passant le typage, la compilation et les contrôles réseau : seul un
 * navigateur le voit. Les tests lisent donc les styles CALCULÉS (cadre arrondi, pas de soulignement, hauteur des barres, aucun lien à
 * l'apparence du navigateur) et vérifient les chiffres affichés ; une capture est enregistrée pour relecture (test-results/captures).
 */

/** Date du jour décalée de `offset` jours, au format AAAA-MM-JJ. */
const iso = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

interface Seed { clientName: string }
let seeded: Promise<Seed> | null = null;

/**
 * Une petite maison d'hôtes : 5 chambres (une à nettoyer, une hors service), un séjour terminé il y a deux mois, un séjour en cours, un
 * départ dépassé encore « en séjour », une arrivée confirmée, une option, un client et une vente du jour (courbe du chiffre d'affaires).
 * Comptes attendus : 2 clients en séjour, 1 chambre à nettoyer, 1 chambre hors service, 1 réservation en retard.
 */
function seed(request: APIRequestContext, session: Session) {
  seeded ??= (async () => {
    const api = apiFor(request, session);
    const rec = (module: string, body: unknown) => api<{ id: number }>("POST", `/sector/records/${module}`, body);
    // Le serveur impose qu'une réservation démarre à « Option », puis avance selon le cycle réel du séjour.
    const booking = async (title: string, party: string, from: number, nights: number, amount: number, room: string, steps: string[]) => {
      const created = await rec("bookings", {
        title, party, status: "option", amount, quantity: nights, recordDate: iso(from), dueDate: iso(from + nights),
        data: { room, guests: 2, channel: "direct", board: "bb" },
      });
      for (const status of steps) await api("PUT", `/sector/records/bookings/${created.id}`, { status });
    };

    for (const [number, status] of [["101", "clean"], ["102", "dirty"], ["103", "clean"], ["104", "clean"], ["105", "maintenance"]]) {
      await rec("rooms", { title: number, status, amount: 120, quantity: 2, data: { type: "double", floor: 1 } });
    }
    await booking("Séjour Karray", "Famille Karray", -60, 5, 1180, "101", ["confirmed", "checked_in", "checked_out"]);
    await booking("Séjour Laurent", "Laurent", -1, 4, 1610, "103", ["confirmed", "checked_in"]);
    await booking("Séjour Messaoudi (départ à régulariser)", "Messaoudi", -6, 5, 1960, "104", ["confirmed", "checked_in"]);
    await booking("Séjour Moreau", "Moreau", 4, 5, 1650, "102", ["confirmed"]);
    await booking("Option Colombo", "Colombo", 12, 4, 1240, "101", []);

    const clientName = uniq("Agence Horizons ");
    await api("POST", "/clients", { name: clientName, email: `${uniq("agence")}@exemple.tn`, phone: "71 555 666" });
    const product = await api<{ id: number }>("POST", "/products", { name: uniq("Boisson du bar "), sku: uniq("HT-"), price: 5, quantity: 200, vatRate: 19 });
    await api("POST", "/sales", { productId: product.id, quantity: 20, unitPrice: 5, clientName: "Client comptoir", status: "completed" });
    return { clientName };
  })();
  return seeded;
}

/**
 * Une tuile d'indicateur doit être un cadre arrondi, avec un fond, et le lien ne doit pas être souligné.
 * Le cadre est le lien lui-même (indicateurs du tableau de bord) ou son premier enfant (tuiles du bloc « métier »).
 */
async function expectStyledTile(tile: Locator) {
  await expect(tile).toBeVisible();
  const s = await tile.evaluate((link) => {
    const candidates = [link as HTMLElement, link.firstElementChild as HTMLElement | null].filter((el): el is HTMLElement => el !== null);
    const box = candidates.find((el) => parseFloat(getComputedStyle(el).borderTopWidth) >= 1) ?? candidates[0];
    const card = getComputedStyle(box);
    return {
      decoration: getComputedStyle(link).textDecorationLine,
      radius: parseFloat(card.borderTopLeftRadius), border: parseFloat(card.borderTopWidth), background: card.backgroundColor,
    };
  });
  expect(s.decoration, "la tuile est soulignée comme un lien brut").toBe("none");
  expect(s.radius, "la tuile n'a pas de coins arrondis").toBeGreaterThanOrEqual(8);
  expect(s.border, "la tuile n'a pas de cadre").toBeGreaterThanOrEqual(1);
  expect(s.background, "la tuile n'a pas de fond").not.toBe("rgba(0, 0, 0, 0)");
}

/** Aucun lien visible ne doit garder la couleur par défaut du navigateur (bleu souligné) : signe de styles manquants. */
async function expectNoRawLinks(page: Page) {
  const raw = await page.evaluate(() =>
    Array.from(document.querySelectorAll("a"))
      .filter((a) => {
        const r = a.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(a).color === "rgb(0, 0, 238)";
      })
      .map((a) => (a.textContent || "").trim().slice(0, 40)),
  );
  expect(raw, "liens affichés avec l'apparence brute du navigateur (styles manquants)").toEqual([]);
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "la page déborde de l'écran en largeur (px)").toBeLessThanOrEqual(1);
}

/** Laisse les chargements de données se terminer : les erreurs tardives sont ainsi vues par le garde-fou des tests. */
async function settle(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(400);
}

test.describe("Écrans du secteur (édition Hôtellerie)", () => {
  test("bloc « métier » du tableau de bord : chiffres justes, graphiques, alertes et modules mis en forme", async ({ page, request, sectorSession, isMobile }) => {
    await seed(request, sectorSession);
    await signIn(page, sectorSession);
    await page.goto("/dashboard#metier");
    await expect(page.locator("#ix-metier-title")).toContainText("Hôtellerie", { timeout: 25_000 });
    await expect(page.getByRole("heading", { name: "Indicateurs du métier" })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole("heading", { name: "Dernières saisies" })).toBeVisible();
    await settle(page);

    // Chiffres du métier (lus à l'écran, comptés dans les données de départ)
    const stays = page.getByRole("link", { name: /^Clients en séjour/ });
    await expect(stays).toHaveText(/^Clients en séjour\s*2$/);
    await expect(page.getByRole("link", { name: /^Chambres à nettoyer/ })).toHaveText(/^Chambres à nettoyer\s*1$/);
    await expect(page.getByRole("link", { name: /^Chambres hors service/ })).toHaveText(/^Chambres hors service\s*1$/);
    await expect(page.getByRole("link", { name: /1 · Réservations en retard/ })).toBeVisible();

    // Mise en forme : tuiles, cartes des modules, graphiques, aucun lien brut
    await expectStyledTile(stays);
    const moduleCard = page.getByRole("link", { name: /^Réservations\s*Ouvrir/ }).first();
    const card = await moduleCard.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { radius: parseFloat(cs.borderTopLeftRadius), border: parseFloat(cs.borderTopWidth), decoration: cs.textDecorationLine };
    });
    expect(card.decoration, "carte de module soulignée comme un lien brut").toBe("none");
    expect(card.radius, "carte de module sans coins arrondis").toBeGreaterThanOrEqual(8);
    expect(card.border, "carte de module sans cadre").toBeGreaterThanOrEqual(1);

    const bars = await page.evaluate(() => Array.from(document.querySelectorAll("div[title]")).map((b) => b.getBoundingClientRect().height));
    expect(bars.length, "deux graphiques de 6 barres (réservations, chiffre d'affaires)").toBeGreaterThanOrEqual(12);
    expect(Math.max(...bars), "les barres des graphiques ont une hauteur nulle").toBeGreaterThan(40);

    // Une échéance dépassée : ligne du tableau « Échéances dépassées » (le séjour figure aussi dans « Dernières saisies », sans retard), avec son badge coloré
    const late = page.getByRole("row", { name: /Séjour Messaoudi.* 1 j$/ });
    await expect(late).toBeVisible();
    const badge = await late.locator("span", { hasText: /^1 j$/ }).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(badge, "le badge de retard n'a pas de couleur de fond").not.toBe("rgba(0, 0, 0, 0)");

    await expectNoRawLinks(page);
    await expectNoHorizontalOverflow(page);
    await capture(page, "secteur-tableau-de-bord", isMobile);
  });

  test("tableau de bord unique : les blocs des modules ouverts de l'édition montrent les chiffres justes et sont mis en forme", async ({ page, request, sectorSession, isMobile }) => {
    await seed(request, sectorSession);
    await signIn(page, sectorSession);
    await page.goto("/dashboard");
    await expect(page.locator('[data-home="dashboard"][data-ready="true"]')).toBeAttached({ timeout: 25_000 });
    await expect(page.locator('article[data-entry="clients"]')).toBeVisible({ timeout: 25_000 });
    await settle(page);

    // Les modules de l'édition Hôtellerie : ventes, clients, produits… ; ni commandes, ni logistique, ni projets (non conseillés pour ce métier).
    await expect(page.locator('article[data-entry="sales"]')).toBeVisible();
    await expect(page.locator('article[data-entry="orders"]')).toHaveCount(0);
    await expect(page.locator('article[data-entry="logistics"]')).toHaveCount(0);
    await expect(page.locator('article[data-entry="projects"]')).toHaveCount(0);

    // Chiffres du jeu de départ : des clients (l'agence, et le client de la vente au comptoir), une vente de 20 × 5 = 100 DT, un produit.
    await expect(page.locator('a[data-kpi="clients"]')).toContainText(/Clients\s*[1-9]\d*$/);
    await expect(page.locator('a[data-kpi="products"]')).toContainText(/Produits et services\s*1$/);
    const revenue = page.locator('a[data-kpi="revenue_month"]').first();
    await expect(revenue).toContainText(/Chiffre d.affaires du mois\s*100[,.]000/);

    // Le bloc du métier porte aussi ses propres chiffres, sans doublon avec les indicateurs généraux (« Clients en séjour », pas « Clients »).
    await expect(page.locator('a[data-sector-kpi]').first()).toBeVisible();
    await expectStyledTile(revenue);
    const card = await page.locator('article[data-entry="sales"]').evaluate((el) => {
      const cs = getComputedStyle(el);
      return { radius: parseFloat(cs.borderTopLeftRadius), border: parseFloat(cs.borderTopWidth), background: cs.backgroundColor };
    });
    expect(card.radius, "bloc de module sans coins arrondis").toBeGreaterThanOrEqual(12);
    expect(card.border, "bloc de module sans cadre").toBeGreaterThanOrEqual(1);
    expect(card.background, "bloc de module sans fond").not.toBe("rgba(0, 0, 0, 0)");

    await expectNoRawLinks(page);
    await expectNoHorizontalOverflow(page);
    await capture(page, "secteur-tableau-de-bord-unique", isMobile);
  });

  test("accueil du bureau : la grille des modules, puis le bloc « métier » en entier, sont mis en forme", async ({ page, request, sectorSession, isMobile }) => {
    test.skip(isMobile, "grille réservée à l'ordinateur");
    await seed(request, sectorSession);
    await signIn(page, sectorSession);
    await page.goto("/dashboard");
    await expect(page.locator('#metier a[data-sector-module="bookings"]')).toBeVisible({ timeout: 25_000 });
    await settle(page);

    // Bloc du métier : tuile d'indicateur, chiffre lu à l'écran, carte d'un module du métier sans soulignement.
    const stays = page.getByRole("link", { name: /^Clients en séjour/ });
    await expect(stays).toHaveText(/^Clients en séjour\s*2$/);
    await expectStyledTile(stays);
    const more = await page.locator('#metier a[data-sector-module="bookings"]').evaluate((el) => getComputedStyle(el).textDecorationLine);
    expect(more, "la carte d'un module du métier est soulignée comme un lien brut").toBe("none");

    // La grille des modules est au-dessus du bloc du métier, qui précède les indicateurs des modules.
    const order = await page.evaluate(() => {
      const at = (sel: string) => document.querySelector(sel);
      const grid = at('nav[aria-labelledby="ix-launcher-title"]');
      const metier = at("#metier");
      const modules = at('[data-section="modules"]');
      if (!grid || !metier || !modules) return null;
      return [Boolean(grid.compareDocumentPosition(metier) & Node.DOCUMENT_POSITION_FOLLOWING), Boolean(metier.compareDocumentPosition(modules) & Node.DOCUMENT_POSITION_FOLLOWING)];
    });
    expect(order, "grille des modules → bloc du métier → indicateurs des modules").toEqual([true, true]);

    // Cliquer le module du métier ouvre sa page.
    await page.locator('#metier a[data-sector-module="bookings"]').click();
    await page.waitForURL(/\/dashboard\/sector\/bookings/, { timeout: 25_000 });

    await page.goBack();
    await expect(page.locator("#metier")).toBeVisible({ timeout: 25_000 });
    await expectNoRawLinks(page);
    await expectNoHorizontalOverflow(page);
    await capture(page, "accueil-bureau-metier", isMobile);
  });

  test("réservations : liste, création par le formulaire (client lié) et disponibilités", async ({ page, request, sectorSession, isMobile }) => {
    const { clientName } = await seed(request, sectorSession);
    await signIn(page, sectorSession);
    await page.goto("/dashboard/sector/bookings");
    await expect(page.locator("h1").first()).toHaveText("Réservations", { timeout: 25_000 });
    await expect(page.getByText("Séjour Moreau", { exact: true })).toBeVisible({ timeout: 25_000 });
    await settle(page);
    await expect(page.getByText("en retard", { exact: true }).first()).toBeVisible();
    await expectNoRawLinks(page);
    await expectNoHorizontalOverflow(page);
    await capture(page, "secteur-reservations-liste", isMobile);

    // Création par le formulaire : nom du séjour + client choisi dans la liste de recherche
    const stay = uniq("Séjour Bouaziz ");
    await page.getByRole("button", { name: /Nouveau/ }).click();
    const form = page.getByRole("dialog", { name: /Nouveau/ });
    await expect(form).toBeVisible();
    await form.getByLabel(/^Nom du séjour/).fill(stay);
    const search = form.getByPlaceholder("Rechercher…");
    await search.fill("Agence Horizons");
    const option = form.getByRole("button", { name: clientName });
    await expect(option).toBeVisible();
    const dropdown = await option.evaluate((el) => {
      const list = el.parentElement as HTMLElement;
      const cs = getComputedStyle(list);
      return { position: cs.position, shadow: cs.boxShadow, zIndex: cs.zIndex };
    });
    expect(dropdown.position, "la liste de recherche du client doit se superposer au formulaire").toBe("absolute");
    expect(dropdown.shadow, "la liste de recherche du client n'a pas d'ombre").not.toBe("none");
    await option.click();
    await expect(form.getByText(clientName, { exact: true })).toBeVisible();
    await capture(page, "secteur-reservations-formulaire", isMobile);
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await expect(form).toBeHidden();
    const row = page.getByRole("row", { name: new RegExp(stay) });
    await expect(row).toBeVisible();
    await expect(row.getByText("Option", { exact: true })).toBeVisible(); // une nouvelle réservation démarre toujours à « Option »

    // Disponibilités des chambres : « Occupée » (séjour en cours), « Libre », « En travaux » (chambre hors service)
    await page.getByRole("button", { name: "Disponibilités" }).click();
    const dispo = page.getByRole("dialog", { name: "Disponibilités" });
    await expect(dispo).toBeVisible();
    await dispo.getByRole("button", { name: "Vérifier" }).click();
    await expect(dispo.getByText(/chambre\(s\) libre\(s\) sur 5 pour 1 nuit\(s\)/)).toBeVisible();
    await expect(dispo.getByRole("listitem").filter({ hasText: "103" })).toContainText("Occupée");
    await expect(dispo.getByRole("listitem").filter({ hasText: "101" })).toContainText("Libre");
    await expect(dispo.getByRole("listitem").filter({ hasText: "105" })).toContainText("En travaux");
    await capture(page, "secteur-reservations-disponibilites", isMobile);
    await dispo.getByRole("button", { name: "Fermer" }).last().click(); // la croix de l'en-tête et le bouton du pied portent le même nom
    await expect(dispo).toBeHidden();
    await expectNoHorizontalOverflow(page);
  });
});
