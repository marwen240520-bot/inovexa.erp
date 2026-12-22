import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { API, SITE, apiFor, capture, expect, signIn, test, type Session } from "../fixtures";
import { formatDelta, formatKpiValue, kpiDelta } from "../../lib/homeOverview";
import { MODULE_MENUS, visiblePages } from "../../lib/moduleNav";

/**
 * Accueil (/dashboard) et barre latérale :
 *  - barre latérale : TOUTES les rubriques sont repliées au chargement, même celle de la page ouverte (un point la désigne, elle ne s'ouvre
 *    jamais d'elle-même) ; on peut en ouvrir et en fermer une à la main (ordinateur) ; le tiroir « Plus » du téléphone fait de même ;
 *  - tableau de bord UNIQUE (ordinateur ET téléphone) : chiffres clés, actions rapides, tableau de bord du métier (secteur), activité de la
 *    période, puis une carte d'indicateurs par module OUVERT de la société — au moins un indicateur pour chaque page de chaque module.
 *    Il n'y a plus de « vue générale » séparée ni de tableau de bord du secteur à part ; sur ordinateur, la grille des modules reste au-dessus.
 * Les projets « bureau » (1280 × 800) et « mobile » (412 × 915) passent par ce fichier ; chaque test dit pour quel appareil il vaut.
 */

const GROUP_HEADERS = 'button[id^="ix-nav-group-"][aria-expanded]';
const LAUNCHER = 'nav[aria-labelledby="ix-launcher-title"]';
/** Les sept listes complètes que lisait l'ancien tableau de bord général : le serveur agrège désormais tout (/home/overview, /home/activity). */
const LEGACY_READS = ["/sales", "/purchases", "/clients", "/products", "/invoices", "/orders", "/employees"];

async function expanded(page: Page): Promise<Record<string, string | null>> {
  const rows = await page.locator(GROUP_HEADERS).evaluateAll((els) => els.map((el) => [el.id.replace(/^ix-nav-group-|-title$/g, ""), el.getAttribute("aria-expanded")] as const));
  return Object.fromEntries(rows);
}

/** Liens de la barre latérale (dans l'ordre d'affichage, même ceux des rubriques repliées) : adresse + libellé. */
async function sidebarLinks(page: Page) {
  return page.locator("a.ix-nav-link").evaluateAll((els) => els.map((a) => ({ href: a.getAttribute("href"), label: (a.textContent || "").trim() })));
}

/** État (« true » / « false ») de la rubrique de la barre latérale qui contient cette entrée de menu. */
const groupOf = (page: Page, href: string) =>
  page.locator(`a.ix-nav-link[href="${href}"]`).first().evaluate((el) => el.closest(".ix-nav-group-body")?.getAttribute("data-open") ?? "aucune rubrique");

async function tiles(page: Page) {
  return page.locator(`${LAUNCHER} a[data-module]`).evaluateAll((els) => els.map((a) => ({ href: a.getAttribute("href"), label: (a.textContent || "").trim() })));
}

/**
 * La grille des modules et les blocs du tableau de bord unique se mettent en forme avec des classes Tailwind : si leurs fichiers manquent à `content`
 * (tailwind.config.js), ils s'affichent « bruts » (liens bleus soulignés, pas de cadre, pictogrammes de taille libre) tout en passant le typage,
 * la compilation et les contrôles de structure. On lit donc les styles CALCULÉS.
 */
async function expectStyledLauncher(page: Page) {
  const s = await page.evaluate((sel) => {
    const card = document.querySelector(`${sel} [data-group]`) as HTMLElement;
    const list = card.querySelector("ul") as HTMLElement;
    const link = card.querySelector("a[data-module]") as HTMLElement;
    const box = link.firstElementChild as HTMLElement;
    const svg = box.querySelector("svg") as SVGElement;
    const css = (el: Element) => getComputedStyle(el);
    // Tailles en pixels CSS (le tableau de bord est affiché à 90 % : les rectangles à l'écran seraient 0,9 fois plus petits).
    const size = (el: Element) => [Math.round(parseFloat(css(el).width)), Math.round(parseFloat(css(el).height))];
    const raw = Array.from(document.querySelectorAll(`${sel} a`)).filter((a) => css(a).color === "rgb(0, 0, 238)").length;
    return {
      card: { radius: parseFloat(css(card).borderTopLeftRadius), border: parseFloat(css(card).borderTopWidth), background: css(card).backgroundColor },
      list: { display: css(list).display, columns: css(list).gridTemplateColumns.split(" ").length },
      link: { decoration: css(link).textDecorationLine, display: css(link).display, direction: css(link).flexDirection },
      box: { size: size(box), radius: parseFloat(css(box).borderTopLeftRadius), background: css(box).backgroundColor },
      svg: size(svg),
      raw,
    };
  }, LAUNCHER);
  expect(s.card.radius, "coins arrondis de la rubrique").toBeGreaterThanOrEqual(12);
  expect(s.card.border, "cadre de la rubrique").toBeGreaterThanOrEqual(1);
  expect(s.card.background, "fond de la rubrique").not.toBe("rgba(0, 0, 0, 0)");
  expect(s.list.display, "les modules d'une rubrique sont en grille").toBe("grid");
  expect(s.list.columns, "colonnes de la grille").toBeGreaterThanOrEqual(1);
  expect(s.link.decoration, "le module est souligné comme un lien brut").toBe("none");
  expect(s.link.display).toBe("flex");
  expect(s.link.direction, "pictogramme au-dessus du nom").toBe("column");
  expect(s.box.size, "boîte du pictogramme (44 × 44)").toEqual([44, 44]);
  expect(s.box.radius, "coins arrondis du pictogramme").toBeGreaterThanOrEqual(8);
  expect(s.box.background, "fond du pictogramme").not.toBe("rgba(0, 0, 0, 0)");
  expect(s.svg, "taille du pictogramme (22 × 22)").toEqual([22, 22]);
  expect(s.raw, "liens de la grille à l'apparence brute du navigateur").toBe(0);
}

test.describe("Barre latérale : rubriques repliées au chargement", () => {
  test("ordinateur : aucune rubrique n'est ouverte au chargement, même celle de la page ouverte, qui reste désignée ; on ouvre et ferme à la main", async ({ page, session, isMobile }) => {
    test.skip(isMobile, "la barre latérale est la barre du bas sur téléphone");
    await signIn(page, session);
    await page.goto("/dashboard");
    await expect(page.locator(GROUP_HEADERS).first()).toBeVisible({ timeout: 25_000 });

    const home = await expanded(page);
    expect(Object.keys(home).length, "les rubriques du menu").toBeGreaterThanOrEqual(5);
    for (const [group, state] of Object.entries(home)) expect(state, `rubrique « ${group} » sur l'accueil`).toBe("false");
    // Repliée = invisible, y compris pour le clavier et les lecteurs d'écran (le corps est masqué, pas seulement réduit).
    await expect(page.locator('a.ix-nav-link[href="/dashboard/sales"]')).toBeHidden();
    // Sur l'accueil, aucune rubrique n'est « celle de la page ouverte ».
    await expect(page.locator(`${GROUP_HEADERS}[aria-current]`)).toHaveCount(0);

    // Page Ventes (rubrique « Commercial ») ouverte directement : TOUTES les rubriques restent fermées, y compris « Commercial »,
    // qui est seulement désignée (aria-current) pour dire où l'on est.
    await page.goto("/dashboard/sales");
    const commercial = page.locator("#ix-nav-group-commercial-title");
    await expect(commercial).toBeVisible({ timeout: 25_000 });
    await expect(commercial).toHaveAttribute("aria-current", "true");
    const onSales = await expanded(page);
    for (const [group, state] of Object.entries(onSales)) expect(state, `rubrique « ${group} » sur Ventes`).toBe("false");
    await expect(page.locator(`${GROUP_HEADERS}[aria-current]`), "une seule rubrique est désignée").toHaveCount(1);
    await expect(page.locator('a.ix-nav-link[href="/dashboard/sales"]')).toBeHidden();
    // Laisser le temps à un éventuel effet d'ouverture automatique de s'exécuter : rien ne doit bouger.
    await page.waitForTimeout(600);
    await expect(commercial).toHaveAttribute("aria-expanded", "false");

    // À la main : ouvrir « Commercial » montre la page courante allumée (et la rubrique n'est plus « désignée », elle est ouverte).
    await commercial.click();
    await expect(commercial).toHaveAttribute("aria-expanded", "true");
    await expect(commercial).not.toHaveAttribute("aria-current", /.*/);
    await expect(page.locator('a.ix-nav-link[href="/dashboard/sales"]')).toBeVisible();
    await expect(page.locator('a.ix-nav-link[href="/dashboard/sales"]')).toHaveAttribute("aria-current", "page");
    // « Approvisionnement » : ouverte puis refermée à la main.
    const procurement = page.locator("#ix-nav-group-procurement-title");
    await procurement.click();
    await expect(procurement).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator('a.ix-nav-link[href="/dashboard/purchases"]')).toBeVisible();
    await procurement.click();
    await expect(procurement).toHaveAttribute("aria-expanded", "false");
    // Refermer la rubrique de la page ouverte la désigne de nouveau.
    await commercial.click();
    await expect(commercial).toHaveAttribute("aria-expanded", "false");
    await expect(commercial).toHaveAttribute("aria-current", "true");
  });

  test("ordinateur : ce qu'on ouvre à la main reste ouvert en changeant de page, et changer de page n'ouvre aucune rubrique de soi-même", async ({ page, session, isMobile }) => {
    test.skip(isMobile, "la barre latérale est la barre du bas sur téléphone");
    await signIn(page, session);
    await page.goto("/dashboard");
    await expect(page.locator(GROUP_HEADERS).first()).toBeVisible({ timeout: 25_000 });
    // « Commercial » ouverte à la main, puis on va à Ventes en cliquant son entrée (navigation dans l'application, sans rechargement).
    await page.locator("#ix-nav-group-commercial-title").click();
    await page.locator('a.ix-nav-link[href="/dashboard/sales"]').click();
    await page.waitForURL(/\/dashboard\/sales/, { timeout: 25_000 });
    await expect(page.locator("#ix-nav-group-commercial-title")).toHaveAttribute("aria-expanded", "true");
    // Retour à l'accueil par le menu : la rubrique ouverte à la main reste ouverte, aucune autre ne s'ouvre.
    await page.locator('a.ix-nav-link[href="/dashboard"]').first().click();
    await page.waitForURL(/\/dashboard\/?$/, { timeout: 25_000 });
    const after = await expanded(page);
    for (const [group, state] of Object.entries(after)) expect(state, `rubrique « ${group} » après la navigation`).toBe(group === "commercial" ? "true" : "false");
    // Un rechargement complet remet tout à l'état initial : tout est fermé.
    await page.reload();
    await expect(page.locator(GROUP_HEADERS).first()).toBeVisible({ timeout: 25_000 });
    for (const [group, state] of Object.entries(await expanded(page))) expect(state, `rubrique « ${group} » après rechargement`).toBe("false");
  });

  test("téléphone : le tiroir « Plus » montre ses rubriques fermées à chaque ouverture ; on les ouvre une à une", async ({ page, session, isMobile }) => {
    test.skip(!isMobile, "tiroir réservé au téléphone");
    await signIn(page, session);
    await page.goto("/dashboard");
    const more = page.getByRole("button", { name: "Plus", exact: true });
    await expect(more).toBeVisible({ timeout: 25_000 });
    await more.click();
    const drawerGroups = page.locator('button[id^="ix-m-group-"][aria-expanded]');
    await expect(drawerGroups.first()).toBeVisible();
    const total = await drawerGroups.count();
    expect(total, "rubriques du tiroir").toBeGreaterThanOrEqual(3);
    for (let i = 0; i < total; i++) await expect(drawerGroups.nth(i), `rubrique ${i + 1} à l'ouverture du tiroir`).toHaveAttribute("aria-expanded", "false");
    // Un corps fermé est masqué : aucun lien du tiroir n'est touchable tant que la rubrique est fermée.
    const first = drawerGroups.first();
    const body = page.locator(`#${await first.getAttribute("aria-controls")}`);
    await expect(body).toBeHidden();
    // Ouvrir une rubrique montre ses entrées, les autres restent fermées.
    await first.click();
    await expect(first).toHaveAttribute("aria-expanded", "true");
    await expect(body).toBeVisible();
    await expect(body.locator("a.ix-nav-link").first()).toBeVisible();
    if (total > 1) await expect(drawerGroups.nth(1)).toHaveAttribute("aria-expanded", "false");
    // La touche est assez grande pour le doigt.
    const box = await first.boundingBox();
    expect(box?.height ?? 0, "hauteur du titre de rubrique").toBeGreaterThanOrEqual(40);
    // Refermer et rouvrir le tiroir : tout est de nouveau fermé (état de départ à chaque ouverture).
    await page.getByRole("button", { name: "Fermer", exact: true }).click();
    await more.click();
    await expect(drawerGroups.first()).toBeVisible();
    for (let i = 0; i < total; i++) await expect(drawerGroups.nth(i), `rubrique ${i + 1} après réouverture`).toHaveAttribute("aria-expanded", "false");
  });

  test("ordinateur : la visite guidée ouvre la rubrique de chaque entrée du menu qu'elle présente (Ventes, Stock, Finance, Guides)", async ({ page, session, isMobile }) => {
    test.skip(isMobile, "la visite du menu mobile passe par la barre du bas");
    await signIn(page, session);
    await page.goto("/dashboard");
    await expect(page.locator(GROUP_HEADERS).first()).toBeVisible({ timeout: 25_000 });
    // Étapes posées sur une entrée du menu : Ventes (documents), Stock, Finance (comptabilité), Guides et aide.
    const entries = ["/dashboard/documents", "/dashboard/stock", "/dashboard/accounting", "/dashboard/guides"];
    for (const href of entries) expect(await groupOf(page, href), `${href} avant la visite`).toBe("false");

    // « Revoir la visite guidée » : même événement que le guide de démarrage et la page Guides et aide.
    await page.evaluate(() => window.dispatchEvent(new Event("inovexa:open-tour")));
    const card = page.locator(".ix-tc-box");
    await expect(card).toBeVisible({ timeout: 25_000 });
    const next = card.locator(".ix-tc-actions .ix-btn-primary");
    await expect(next).toHaveText("Suivant");
    // Première étape : le menu entier, rien n'est encore ouvert.
    for (const href of entries) expect(await groupOf(page, href), `${href} à l'étape du menu`).toBe("false");

    for (const href of entries) {
      await next.click();
      // L'entrée présentée devient visible : sa rubrique s'ouvre d'elle-même.
      await expect.poll(() => groupOf(page, href), { message: `rubrique de ${href} à son étape`, timeout: 15_000 }).toBe("true");
      await expect(page.locator(`a.ix-nav-link[href="${href}"]`).first()).toBeVisible();
    }
    // Les rubriques que la visite ne présente pas restent repliées.
    await expect(page.locator("#ix-nav-group-procurement-title")).toHaveAttribute("aria-expanded", "false");

    // Fin de la visite : Échap la ferme, les rubriques ouvertes le restent.
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    for (const href of entries) expect(await groupOf(page, href), `${href} après la visite`).toBe("true");
  });
});


// ═══ Tableau de bord unique ═══════════════════════════════════════════════════════════════════════════════════════════════════════════

const HOME = '[data-home="dashboard"]';
const READY = `${HOME}[data-ready="true"]`;
const MODULES = `${HOME} [data-section="modules"]`;
const CARDS = `${MODULES} article[data-entry]`;
const TOGGLE_ALL = `${MODULES} [data-kpi-toggle="all"]`;

/** Une adresse de l'API lue par la page (chemin sans la chaîne de requête). */
const pathOf = (url: string) => new URL(url).pathname;

/** Ouvre le tableau de bord et attend que les indicateurs soient affichés (la page se charge sans rien bloquer, par morceaux). */
async function openHome(page: Page, path = "/dashboard") {
  await page.goto(path);
  await expect(page.locator(READY)).toBeAttached({ timeout: 25_000 });
  await expect(page.locator(`${MODULES} article[data-entry]`).first()).toBeVisible({ timeout: 25_000 });
}

/** Déplie tous les blocs (bouton « Tout déplier ») : les indicateurs d'un module au-delà des deux premiers sont repliés au chargement. */
async function expandAll(page: Page) {
  const toggle = page.locator(TOGGLE_ALL);
  if ((await toggle.count()) && (await toggle.getAttribute("aria-pressed")) !== "true") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
}

/** Modules à choisir ouverts pour la société d'une session (GET /account/modules). */
async function enabledModules(request: APIRequestContext, s: Session): Promise<{ all: string[]; enabled: string[] }> {
  const view = await apiFor(request, s)<{ modules: Array<{ key: string; enabled: boolean }> }>("GET", "/account/modules");
  return { all: view.modules.map((m) => m.key), enabled: view.modules.filter((m) => m.enabled).map((m) => m.key) };
}
const setModules = (request: APIRequestContext, s: Session, keys: string[]) => apiFor(request, s)("PUT", "/account/modules", { modules: keys });

/** Une carte de module : identifiant d'entrée du menu, adresse de sa page, et adresse de CHAQUE indicateur qu'elle contient (même replié). */
async function cardsOf(page: Page) {
  return page.locator(CARDS).evaluateAll((els) =>
    els.map((el) => ({
      id: el.getAttribute("data-entry") ?? "",
      link: el.querySelector("[data-entry-link]")?.getAttribute("href") ?? "",
      hrefs: Array.from(el.querySelectorAll("a[data-kpi]")).map((a) => a.getAttribute("data-href") ?? ""),
      ids: Array.from(el.querySelectorAll("a[data-kpi]")).map((a) => a.getAttribute("data-kpi") ?? ""),
    })),
  );
}

/** Aucun lien visible ne doit garder l'apparence brute du navigateur (bleu souligné) : signe de classes Tailwind manquantes. */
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

/** Hauteur en pixels CSS d'un élément (le tableau de bord est affiché à 90 % sur ordinateur : les rectangles à l'écran seraient 0,9 fois plus petits). */
const cssHeight = (locator: Locator) =>
  locator.evaluate((el) => {
    const cs = getComputedStyle(el);
    const h = parseFloat(cs.height);
    // Arrondi : à 90 % de zoom, une hauteur de 36 px est calculée 35,99 px.
    return Math.round(cs.boxSizing === "border-box" ? h : h + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth));
  });

/** La page ne doit pas être plus large que l'écran (largeur de l'écran configuré : `innerWidth` suit un contenu trop large). */
async function expectNoHorizontalOverflow(page: Page) {
  const width = page.viewportSize()?.width ?? 0;
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(overflow - width, "la page déborde de l'écran en largeur (px)").toBeLessThanOrEqual(1);
}

/**
 * Les tuiles, cartes et pastilles se mettent en forme avec des classes Tailwind (components/dashboard/*) : sans elles dans `content`
 * (tailwind.config.js) elles s'afficheraient « brutes » tout en passant le typage et la compilation. On lit donc les styles CALCULÉS.
 */
async function expectStyledDashboard(page: Page) {
  const s = await page.evaluate((cardsSel) => {
    const css = (el: Element) => getComputedStyle(el);
    const tile = document.querySelector('[data-section="headline"] a[data-kpi]') as HTMLElement;
    const card = document.querySelector(cardsSel) as HTMLElement;
    const pill = document.querySelector("[data-quick]") as HTMLElement;
    return {
      tile: { radius: parseFloat(css(tile).borderTopLeftRadius), border: parseFloat(css(tile).borderTopWidth), background: css(tile).backgroundColor, decoration: css(tile).textDecorationLine, display: css(tile).display },
      card: { radius: parseFloat(css(card).borderTopLeftRadius), border: parseFloat(css(card).borderTopWidth), background: css(card).backgroundColor },
      pill: { radius: parseFloat(css(pill).borderTopLeftRadius), decoration: css(pill).textDecorationLine, height: parseFloat(css(pill).height) },
    };
  }, CARDS);
  expect(s.tile.radius, "coins arrondis d'une tuile").toBeGreaterThanOrEqual(8);
  expect(s.tile.border, "cadre d'une tuile").toBeGreaterThanOrEqual(1);
  expect(s.tile.background, "fond d'une tuile").not.toBe("rgba(0, 0, 0, 0)");
  expect(s.tile.decoration, "une tuile est soulignée comme un lien brut").toBe("none");
  expect(s.tile.display, "une tuile empile son nom et sa valeur").toBe("flex");
  expect(s.card.radius, "coins arrondis d'une carte de module").toBeGreaterThanOrEqual(12);
  expect(s.card.border, "cadre d'une carte de module").toBeGreaterThanOrEqual(1);
  expect(s.card.background, "fond d'une carte de module").not.toBe("rgba(0, 0, 0, 0)");
  expect(s.pill.radius, "une action rapide est une pastille ronde").toBeGreaterThanOrEqual(16);
  expect(s.pill.decoration, "une action rapide est soulignée comme un lien brut").toBe("none");
  expect(s.pill.height, "hauteur d'une action rapide (zone à toucher, pixels CSS)").toBeGreaterThanOrEqual(36);
}

test.describe("Tableau de bord unique : chiffres clés, métier, activité et indicateurs des modules ouverts", () => {
  test("ordinateur : la grille des modules, puis les chiffres clés, le métier, l'activité et les modules — dans cet ordre, sans « vue générale »", async ({ page, session, isMobile }) => {
    test.skip(isMobile, "grille réservée à l'ordinateur");
    await signIn(page, session);
    await openHome(page);

    // La grille montre les mêmes modules que le menu, dans le même ordre (la rubrique du métier mène désormais au bloc « métier » de cette page).
    const expected = (await sidebarLinks(page)).filter((l) => l.href !== "/dashboard");
    expect(expected.length, "modules du menu").toBeGreaterThan(8);
    expect(await tiles(page)).toEqual(expected);
    expect(expected.find((l) => l.href === "/dashboard#metier"), "le menu garde l'entrée du métier, qui mène au bloc de cette page").toBeTruthy();
    await expectStyledLauncher(page);
    const groups = await page.locator(`${LAUNCHER} [data-group]`).evaluateAll((els) => els.map((el) => el.getAttribute("data-group")));
    expect(groups).toEqual(Object.keys(await expanded(page)));

    // Plus de bouton « Accueil | Vue générale » ni de tableau de bord du secteur à part : une seule page.
    await expect(page.locator("[data-view]")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Vue générale/ })).toHaveCount(0);

    // Les blocs, dans l'ordre : grille → chiffres clés → actions rapides → métier → activité → modules.
    for (const heading of ["Vue d'ensemble", "Actions rapides", "Indicateurs du métier", "Dernières saisies", "Échéances dépassées", "Indicateurs de vos modules"]) {
      await expect(page.getByRole("heading", { name: heading }).first(), `titre « ${heading} »`).toBeVisible();
    }
    const order = await page.evaluate((launcher) => {
      const at = (sel: string) => document.querySelector(sel);
      const sequence = [launcher, '[data-section="headline"]', '[data-section="quick"]', '#metier', '#activite', '[data-section="modules"]'].map(at);
      if (sequence.some((el) => !el)) return sequence.map((el) => !!el);
      return sequence.slice(1).map((el, i) => Boolean((sequence[i] as Element).compareDocumentPosition(el as Element) & Node.DOCUMENT_POSITION_FOLLOWING));
    }, LAUNCHER);
    expect(order, "ordre des blocs de la page").toEqual([true, true, true, true, true]);

    // Chiffres clés : de un à quatre, avec leur valeur.
    const headline = page.locator('[data-section="headline"] a[data-kpi]');
    expect(await headline.count(), "chiffres clés").toBeGreaterThanOrEqual(1);
    expect(await headline.count(), "chiffres clés").toBeLessThanOrEqual(4);
    await expect(page.locator("[data-updated]")).toContainText("Mis à jour à");
    await expect(page.locator('[data-action="refresh"]')).toBeEnabled();

    await expect(page.locator('[data-tour="search"]')).toBeVisible();
    await expect(page.locator('[data-tour="bell"]')).toBeVisible();
    await expectStyledDashboard(page);
    await expectNoRawLinks(page);
    await capture(page, "accueil-modules", isMobile);
    await page.locator(`${MODULES}`).scrollIntoViewIfNeeded();
    await capture(page, "accueil-indicateurs-modules", isMobile);
  });

  test("téléphone : pas de grille de modules ; le même tableau de bord unique, sans débordement", async ({ page, session, isMobile }) => {
    test.skip(!isMobile, "vérifie le téléphone");
    await signIn(page, session);
    await openHome(page);
    await expect(page.locator(LAUNCHER)).toHaveCount(0);
    await expect(page.locator("[data-view]")).toHaveCount(0);
    for (const heading of ["Vue d'ensemble", "Actions rapides", "Indicateurs du métier", "Dernières saisies", "Indicateurs de vos modules"]) {
      await expect(page.getByRole("heading", { name: heading }).first(), `titre « ${heading} »`).toBeVisible();
    }
    await expect(page.locator('[data-section="headline"] a[data-kpi]').first()).toBeVisible();
    await expectStyledDashboard(page);
    await expectNoRawLinks(page);
    await expectNoHorizontalOverflow(page);
    await capture(page, "accueil-general", isMobile);
  });

  test("chaque indicateur affiche la valeur du serveur (nombre, montant, pourcentage, « — » si la lecture a échoué) et son évolution seulement quand elle a un sens", async ({ page, request, session }) => {
    const overview = await apiFor(request, session)<{ kpis: Array<{ id: string; format: "number" | "money" | "percent"; value: number | null; previous: number | null; feature?: string }> }>("GET", "/home/overview");
    expect(overview.kpis.length, "indicateurs envoyés par le serveur").toBeGreaterThan(10);
    await signIn(page, session);
    await openHome(page);
    await expandAll(page);

    // La société de l'essai (dinar, 3 décimales) : le montant est formaté par la société ; on compare les chiffres, pas la mise en forme de l'unité.
    const money = (n: number) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} DT`;
    const digits = (text: string) => text.replace(/[^\d]/g, "");
    const squash = (text: string) => text.replace(/[\s\u00a0\u202f]/g, "");
    const shown = await page.locator(`${HOME} a[data-kpi]`).evaluateAll((els) =>
      els.map((a) => ({ id: a.getAttribute("data-kpi") ?? "", value: (a.children[1]?.textContent ?? "").trim(), delta: a.children[2] ? (a.children[2].textContent ?? "").trim() : null })),
    );
    const byId = new Map<string, typeof shown>();
    for (const t of shown) byId.set(t.id, [...(byId.get(t.id) ?? []), t]);
    let checked = 0;
    for (const k of overview.kpis) {
      const tiles = byId.get(k.id);
      if (!tiles) { expect(k.feature, `l'indicateur ${k.id} est envoyé mais n'est pas affiché`).toBe("payroll"); continue; }
      for (const tile of tiles) {
        if (k.value === null) expect(tile.value, `${k.id} : lecture échouée`).toBe("—");
        else if (k.format === "money") {
          expect(digits(tile.value), `${k.id} : montant`).toBe(digits(money(Math.abs(k.value))));
          if (k.value < 0) expect(tile.value, `${k.id} : montant négatif`).toMatch(/[-−]/);
        } else expect(squash(tile.value), `${k.id} : valeur`).toBe(squash(formatKpiValue(k, money, "fr-FR")));
        // Évolution : seulement quand le serveur envoie un mois précédent non nul.
        const delta = kpiDelta(k);
        if (delta) expect(squash(tile.delta ?? ""), `${k.id} : évolution`).toContain(squash(formatDelta(delta, "fr-FR")));
        else expect(tile.delta, `${k.id} : pas d'évolution à montrer`).toBeNull();
      }
      checked++;
    }
    expect(checked, "indicateurs vérifiés").toBeGreaterThan(10);
  });

  test("les indicateurs viennent du serveur agrégé : /home/overview et /home/activity, jamais les sept listes complètes de l'ancien tableau de bord", async ({ page, session }) => {
    const reads: string[] = [];
    page.on("request", (r) => { if (r.url().startsWith(API)) reads.push(pathOf(r.url())); });
    await signIn(page, session);
    await openHome(page);
    await expect(page.locator("#activite")).toBeVisible({ timeout: 25_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
    expect(reads.filter((p) => LEGACY_READS.includes(p)), "lectures de listes complètes sur l'accueil").toEqual([]);
    expect(reads, "indicateurs agrégés").toContain("/home/overview");
    expect(reads, "activité agrégée").toContain("/home/activity");
    expect(reads, "tableau de bord du métier").toContain("/sector/dashboard");
    // Une lecture de chaque, pas une par composant : le profil et les indicateurs ne sont pas demandés en double.
    expect(reads.filter((p) => p === "/home/overview").length, "lectures de /home/overview").toBeLessThanOrEqual(2);
  });

  test("UN indicateur au moins pour CHAQUE page de CHAQUE module ouvert : le menu de chaque module et les indicateurs concordent, et chaque lien mène à une page qui existe", async ({ page, request, emptySession, isMobile }) => {
    // La société « vide » ouvre ici TOUS les modules (puis retrouve les siens) : le test porte sur la couverture complète du menu.
    const before = await enabledModules(request, emptySession);
    try {
      await setModules(request, emptySession, before.all);
      const profile = await apiFor(request, emptySession)<{ features?: { payroll?: boolean } }>("GET", "/company/profile");
      const features = { payroll: profile.features?.payroll === true };
      await signIn(page, emptySession);
      await openHome(page);
      await expandAll(page);

      const cards = await cardsOf(page);
      const ids = cards.map((c) => c.id).sort();
      // Toutes les entrées du menu qui ont des chiffres (hors tableau de bord, métier, profil, paramètres, guides, modules, et sous-menus du compte).
      for (const entry of ["products", "stock", "sales", "purchases", "orders", "clients", "suppliers", "documents", "hr", "finance", "accounting", "logistics", "appointments", "projects", "ai", "reports", "business-reports", "analytics", "objectives"]) {
        expect(ids, `carte du module « ${entry} »`).toContain(entry);
      }
      expect(ids.length, "cartes de modules").toBeGreaterThanOrEqual(19);
      expect(new Set(ids).size, "une seule carte par module").toBe(ids.length);

      let covered = 0;
      const hrefs = new Set<string>();
      for (const card of cards) {
        const menu = MODULE_MENUS.find((m) => m.id === card.id);
        // Un module à plusieurs pages : une page de son menu = un indicateur ; un module à une page : sa page d'entrée.
        const pages = menu ? visiblePages(menu, features).map((p) => p.href) : [card.link];
        expect(pages.length, `pages de « ${card.id} »`).toBeGreaterThan(0);
        for (const href of pages) {
          expect(card.hrefs, `module « ${card.id} » : un indicateur pour la page ${href}`).toContain(href);
          covered++;
        }
        for (const href of card.hrefs) hrefs.add(href);
        // Un indicateur sert UNE page de SON module : rien ne traîne dans la carte d'un autre module.
        if (menu) {
          const known = new Set(menu.pages.flatMap((p) => [p.href, ...(p.also ?? [])]));
          for (const href of card.hrefs) expect(known.has(href), `module « ${card.id} » : indicateur sur ${href}, absent de son menu`).toBe(true);
        } else for (const href of card.hrefs) expect(href, `module « ${card.id} »`).toBe(card.link);
      }
      expect(covered, "pages couvertes").toBeGreaterThanOrEqual(70);

      // Chaque lien d'indicateur mène à une page qui existe (aucun 404) : une seule fois par adresse, sur ordinateur.
      if (!isMobile) {
        for (const href of hrefs) {
          const res = await request.get(`${SITE}${href}`);
          expect(res.status(), `page ${href}`).toBeLessThan(400);
        }
      }
      // Le compteur de la page dit la même chose que le contenu.
      const counted = await page.locator("[data-modules-count]").innerText();
      const total = cards.reduce((n, c) => n + c.hrefs.length, 0);
      expect(counted.replace(/\s+/g, " ")).toBe(`${total} indicateurs · ${cards.length} modules`);
      await capture(page, "accueil-tous-les-modules", isMobile);
    } finally {
      await setModules(request, emptySession, before.enabled);
    }
  });

  test("les blocs sont repliés au chargement : deux indicateurs par module ; « Tous les indicateurs » et « Tout déplier » ouvrent le reste", async ({ page, request, emptySession, isMobile }) => {
    const before = await enabledModules(request, emptySession);
    try {
      await setModules(request, emptySession, before.all);
      await signIn(page, emptySession);
      await openHome(page);

      // Au chargement : chaque bloc montre au plus deux indicateurs ; ceux des documents (11 pages) sont derrière « Tous les indicateurs ».
      const visible = await page.locator(CARDS).evaluateAll((els) => els.map((el) => [el.getAttribute("data-entry"), Array.from(el.querySelectorAll("a[data-kpi]")).filter((a) => (a as HTMLElement).offsetParent !== null).length] as const));
      for (const [entry, shown] of visible) expect(shown, `indicateurs visibles de « ${entry} » au chargement`).toBeLessThanOrEqual(2);
      const documents = page.locator('article[data-entry="documents"]');
      const toggle = documents.locator('[data-kpi-toggle="documents"]');
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toContainText("Tous les indicateurs (11)");
      await expect(documents.locator("a[data-kpi]:visible")).toHaveCount(2);
      await expect(page.locator(TOGGLE_ALL)).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator(TOGGLE_ALL)).toHaveText("Tout déplier");

      // Un bloc à la fois…
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(toggle).toContainText("Réduire");
      await expect(documents.locator("a[data-kpi]:visible")).toHaveCount(11);
      await expect(page.locator('article[data-entry="stock"] a[data-kpi]:visible')).toHaveCount(2);
      // … le bouton garde une zone à toucher confortable …
      expect(await cssHeight(toggle), "hauteur du bouton d'un bloc (pixels CSS)").toBeGreaterThanOrEqual(36);
      // … puis tout d'un coup, et tout replier.
      await page.locator(TOGGLE_ALL).click();
      await expect(page.locator(TOGGLE_ALL)).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(TOGGLE_ALL)).toHaveText("Tout replier");
      await expect(page.locator('article[data-entry="stock"] a[data-kpi]:visible')).toHaveCount(9);
      await page.locator(TOGGLE_ALL).click();
      await expect(page.locator('article[data-entry="stock"] a[data-kpi]:visible')).toHaveCount(2);
      await expect(documents.locator("a[data-kpi]:visible")).toHaveCount(2);
      await capture(page, "accueil-blocs-repliés", isMobile);
    } finally {
      await setModules(request, emptySession, before.enabled);
    }
  });

  test("la page suit les modules du client : fermer un module retire son bloc, ses indicateurs et son entrée de menu ; le rouvrir les ramène", async ({ page, request, emptySession, isMobile }) => {
    const before = await enabledModules(request, emptySession);
    const withStock = [...new Set([...before.all])];
    const withoutStock = withStock.filter((k) => k !== "stock" && k !== "hr");
    try {
      await setModules(request, emptySession, withStock);
      await signIn(page, emptySession);
      await openHome(page);
      await expect(page.locator('article[data-entry="stock"]')).toHaveCount(1);
      await expect(page.locator('article[data-entry="hr"]')).toHaveCount(1);
      await expect(page.locator('a[data-kpi="stock_items"]')).toHaveCount(1);
      if (!isMobile) await expect(page.locator(`${LAUNCHER} a[data-module="stock"]`)).toBeVisible();

      // Stock et Ressources humaines fermés : plus de bloc, plus d'indicateur, plus de pastille dans la grille ; les autres modules restent.
      await setModules(request, emptySession, withoutStock);
      await page.reload();
      await expect(page.locator('article[data-entry="sales"]').first()).toBeVisible({ timeout: 25_000 });
      await expect(page.locator('article[data-entry="stock"]')).toHaveCount(0);
      await expect(page.locator('article[data-entry="hr"]')).toHaveCount(0);
      await expect(page.locator('a[data-kpi="stock_items"]')).toHaveCount(0);
      await expect(page.locator('a[data-kpi="employees"]')).toHaveCount(0);
      if (!isMobile) {
        await expect(page.locator(`${LAUNCHER} a[data-module="stock"]`)).toHaveCount(0);
        await expect(page.locator(`${LAUNCHER} a[data-module="hr"]`)).toHaveCount(0);
        await expect(page.locator(`${LAUNCHER} a[data-module="sales"]`)).toBeVisible();
      }
      // Le serveur n'envoie pas non plus ces chiffres (un module fermé n'est jamais calculé).
      const overview = await apiFor(request, emptySession)<{ kpis: Array<{ id: string; module: string }> }>("GET", "/home/overview");
      expect(overview.kpis.filter((k) => k.module === "stock" || k.module === "hr"), "indicateurs de modules fermés envoyés par le serveur").toEqual([]);
      expect(overview.kpis.some((k) => k.module === "sales"), "les modules ouverts gardent leurs indicateurs").toBe(true);
      const counted = await page.locator("[data-modules-count]").innerText();
      expect(counted).toMatch(/^\d+ indicateurs · \d+ modules$/);
      await capture(page, "accueil-modules-fermes", isMobile);

      // Rouvert : tout revient.
      await setModules(request, emptySession, withStock);
      await page.reload();
      await expect(page.locator('article[data-entry="stock"]')).toHaveCount(1, { timeout: 25_000 });
      await expect(page.locator('article[data-entry="hr"]')).toHaveCount(1);
    } finally {
      await setModules(request, emptySession, before.enabled);
    }
  });

  test("la période de l'activité se change d'un clic : une lecture par période, le choix est annoncé", async ({ page, session }) => {
    const activity: string[] = [];
    page.on("request", (r) => { if (r.url().startsWith(API) && pathOf(r.url()) === "/home/activity") activity.push(new URL(r.url()).searchParams.get("period") ?? ""); });
    await signIn(page, session);
    await openHome(page);
    const month = page.locator('#activite [data-period="month"]');
    await expect(month).toHaveAttribute("aria-pressed", "true", { timeout: 25_000 });
    for (const period of ["week", "year", "day", "quarter"]) {
      const button = page.locator(`#activite [data-period="${period}"]`);
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(month).toHaveAttribute("aria-pressed", "false");
      await expect.poll(() => activity, { message: `lecture de la période ${period}` }).toContain(period);
      await month.click();
      await expect(month).toHaveAttribute("aria-pressed", "true");
    }
    // Le bouton de chaque période est assez grand pour le doigt.
    expect(await cssHeight(month), "hauteur du bouton de période (pixels CSS)").toBeGreaterThanOrEqual(36);
  });

  test("le bouton « Actualiser » relit les indicateurs sans cache", async ({ page, session }) => {
    const reads: string[] = [];
    page.on("request", (r) => { if (r.url().startsWith(API) && pathOf(r.url()) === "/home/overview") reads.push(r.url()); });
    await signIn(page, session);
    await openHome(page);
    const first = reads.length;
    expect(first, "lecture initiale").toBeGreaterThanOrEqual(1);
    await page.locator('[data-action="refresh"]').click();
    await expect.poll(() => reads.length, { message: "nouvelle lecture après « Actualiser »" }).toBeGreaterThan(first);
    await expect(page.locator(READY)).toBeAttached();
  });

  test("anglais et espagnol : titres, libellés des indicateurs et textes des blocs sont traduits", async ({ page, session }) => {
    await signIn(page, session, "en");
    await openHome(page);
    for (const heading of ["Overview", "Quick actions", "Your modules' indicators"]) await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
    await expect(page.locator('a[data-kpi="revenue_month"]').first()).toContainText("Revenue this month");
    await expect(page.locator("[data-modules-count]")).toContainText("indicators ·");
    await expect(page.locator(TOGGLE_ALL)).toHaveText("Expand all");

    await page.context().clearCookies();
    await signIn(page, session, "es");
    await page.goto("/dashboard");
    await expect(page.locator('a[data-kpi="revenue_month"]').first()).toContainText("Ingresos del mes", { timeout: 25_000 });
    await expect(page.locator("[data-modules-count]")).toContainText("indicadores ·");
    await expect(page.getByRole("heading", { name: "Indicadores de sus módulos" })).toBeVisible();
  });

  test("l'ancienne adresse du tableau de bord du secteur mène au bloc « métier » du tableau de bord ; les pages des modules du métier restent là", async ({ page, request, sectorSession, isMobile }) => {
    // Redirection au niveau du serveur (e-mails d'alertes, favoris, ancien menu) : temporaire, vers l'ancre du bloc.
    const hop = await request.get(`${SITE}/dashboard/sector`, { maxRedirects: 0 });
    expect(hop.status(), "redirection de /dashboard/sector").toBe(307);
    expect(hop.headers()["location"], "destination").toMatch(/\/dashboard#metier$/);

    await signIn(page, sectorSession);
    await page.goto("/dashboard/sector");
    await page.waitForURL(/\/dashboard#metier$/, { timeout: 25_000 });
    const metier = page.locator("#metier");
    await expect(metier).toBeVisible({ timeout: 25_000 });
    await expect(metier.locator("#ix-metier-title")).toContainText("Hôtellerie");
    // Arrivé par l'ancre : le bloc est à l'écran (en haut de la fenêtre), pas en bas d'une longue page.
    const height = page.viewportSize()?.height ?? 800;
    await expect.poll(() => metier.evaluate((el) => Math.round(el.getBoundingClientRect().top)), { message: "position du bloc métier à l'arrivée", timeout: 10_000 }).toBeLessThan(height / 2);

    // Une page de module du métier garde sa route : « Réservations ». Son bouton « Tableau de bord » ramène au bloc du métier.
    await page.goto("/dashboard/sector/bookings");
    await expect(page.locator("h1").first()).toHaveText("Réservations", { timeout: 25_000 });
    await page.getByRole("button", { name: "Tableau de bord", exact: true }).click();
    await page.waitForURL(/\/dashboard#metier$/, { timeout: 25_000 });
    await expect(page.locator("#metier")).toBeVisible();
    await capture(page, "accueil-metier-ancre", isMobile);
  });

  test("le menu « métier » mène au bloc du tableau de bord, reste allumé sur les pages des modules du métier, et ne reste pas allumé après le clic", async ({ page, sectorSession, isMobile }) => {
    test.skip(isMobile, "barre latérale réservée à l'ordinateur");
    await signIn(page, sectorSession);
    await page.goto("/dashboard/sector/bookings");
    await expect(page.locator(GROUP_HEADERS).first()).toBeVisible({ timeout: 25_000 });
    // Sur la page d'un module du métier : l'entrée « Hôtellerie » (et sa rubrique) est désignée, rien ne s'ouvre d'elle-même.
    await expect(page.locator("#ix-nav-group-sector-title")).toHaveAttribute("aria-current", "true", { timeout: 25_000 });
    await expect(page.locator("#ix-nav-group-sector-title")).toHaveAttribute("aria-expanded", "false");
    await page.locator("#ix-nav-group-sector-title").click();
    const entry = page.locator('a.ix-nav-link[href="/dashboard#metier"]');
    await expect(entry).toBeVisible();
    await expect(entry).toHaveAttribute("aria-current", "page");
    await expect(entry).toContainText("Hôtellerie");

    // Un clic : on arrive sur le tableau de bord, au bloc du métier ; l'entrée du tableau de bord est allumée, celle du métier ne reste pas allumée.
    await entry.click();
    await page.waitForURL(/\/dashboard#metier$/, { timeout: 25_000 });
    await expect(page.locator("#metier")).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('a.ix-nav-link[href="/dashboard"]').first()).toHaveAttribute("aria-current", "page");
    await expect(entry).not.toHaveAttribute("aria-current", /.*/);
    // Un second clic sur la même entrée, déjà sur la page : le bloc reste affiché et l'entrée ne reste pas « en attente » (pas d'état bloqué 8 s).
    await entry.click();
    await page.waitForTimeout(300);
    await expect(entry).not.toHaveAttribute("aria-current", /.*/);
    await expect(page).toHaveURL(/\/dashboard#metier$/);
  });

  test("un clic sur un module de la grille ouvre sa page", async ({ page, session, isMobile }) => {
    test.skip(isMobile, "grille réservée à l'ordinateur");
    await signIn(page, session);
    await page.goto("/dashboard");
    const suppliers = page.locator(`${LAUNCHER} a[data-module="suppliers"]`);
    await expect(suppliers).toBeVisible({ timeout: 25_000 });
    await suppliers.click();
    await page.waitForURL(/\/dashboard\/suppliers/, { timeout: 25_000 });
    await expect(page.locator("h1").first()).toBeVisible();
    // Sur la page du module, sa rubrique (« Approvisionnement ») reste fermée dans la barre latérale comme toutes les autres : elle est seulement désignée.
    await expect(page.locator("#ix-nav-group-procurement-title")).toHaveAttribute("aria-current", "true", { timeout: 25_000 });
    for (const [group, state] of Object.entries(await expanded(page))) expect(state, `rubrique « ${group} » sur la page du module`).toBe("false");
  });

  test("un clic sur un indicateur ouvre la page qu'il résume", async ({ page, session }) => {
    await signIn(page, session);
    await openHome(page);
    const tile = page.locator('article[data-entry="clients"] a[data-kpi="clients"]');
    await expect(tile).toBeVisible();
    await tile.click();
    await page.waitForURL(/\/dashboard\/clients$/, { timeout: 25_000 });
    await expect(page.locator("h1").first()).toBeVisible();
    // Retour sur l'accueil par le titre d'un bloc : même chose pour le titre du module.
    await page.goBack();
    await expect(page.locator(`${MODULES} article[data-entry="sales"]`)).toBeVisible({ timeout: 25_000 });
    await page.locator('article[data-entry="sales"] [data-entry-link="sales"]').click();
    await page.waitForURL(/\/dashboard\/sales$/, { timeout: 25_000 });
  });

  test("édition Hôtellerie : la grille porte les noms du métier, comme le menu ; le bloc métier porte le nom de l'édition", async ({ page, sectorSession, isMobile }) => {
    test.skip(isMobile, "grille réservée à l'ordinateur");
    await signIn(page, sectorSession);
    await openHome(page);
    const expected = (await sidebarLinks(page)).filter((l) => l.href !== "/dashboard");
    expect(await tiles(page)).toEqual(expected);
    // La rubrique du métier porte le nom du secteur et son propre pictogramme (celui de l'édition Hôtellerie, pas la grille par défaut).
    await expect(page.locator(`${LAUNCHER} a[data-module="sector"]`)).toHaveText(/Hôtellerie/);
    const sectorIcon = await page.locator(`${LAUNCHER} a[data-module="sector"] svg`).evaluate((svg) => svg.innerHTML);
    expect(sectorIcon, "pictogramme du secteur").toContain("M3 21V8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v13");
    // Le titre de chaque bloc est le nom de l'entrée dans le menu (noms du métier compris : « Rendez-vous », « Projets »…).
    const menu = new Map((await sidebarLinks(page)).map((l) => [l.href, l.label] as const));
    const titles = await page.locator(`${CARDS} [data-entry-link]`).evaluateAll((els) => els.map((a) => [a.getAttribute("href") ?? "", (a.textContent ?? "").trim()] as const));
    expect(titles.length, "blocs de modules de l'édition").toBeGreaterThan(8);
    for (const [href, label] of titles) expect(menu.get(href), `titre du bloc ${href}`).toBe(label);
    // Le bloc métier : titre de l'édition, accroche, modules du métier.
    await expect(page.locator("#ix-metier-title")).toContainText("Hôtellerie");
    await expect(page.locator('#metier a[data-sector-module="bookings"]')).toBeVisible();
    await capture(page, "accueil-modules-hotellerie", isMobile);
  });
});

test.describe("Accueil des comptes sans société (administrateur de la plateforme, transporteur)", () => {
  // Ces deux rôles sont posés en base (E2E_PSQL) : sans elle, leur accueil est contrôlé par e2e/modules/mobile-pages.spec.ts (téléphone) seulement.
  test("l'accueil d'une société cliente n'est pas celui d'un rôle sans société : pas de bloc RoleHome pour un client", async ({ page, session }) => {
    await signIn(page, session);
    await openHome(page);
    await expect(page.locator('[data-home="role"]')).toHaveCount(0);
  });
});
