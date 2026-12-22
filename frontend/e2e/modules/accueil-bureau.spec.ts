import type { Page } from "@playwright/test";
import { API, capture, expect, signIn, test } from "../fixtures";

/**
 * Accueil (/dashboard) et barre latérale :
 *  - barre latérale : TOUTES les rubriques sont repliées au chargement, même celle de la page ouverte (un point la désigne, elle ne s'ouvre
 *    jamais d'elle-même) ; on peut en ouvrir et en fermer une à la main (ordinateur) ; le tiroir « Plus » du téléphone fait de même ;
 *  - ordinateur : l'accueil montre d'abord la grille des modules (les MÊMES que le menu), puis le tableau de bord du métier en entier ;
 *    la vue générale (ventes, achats, stock…) reste à un clic et n'est chargée que si on la demande ;
 *  - téléphone : le tableau de bord général est inchangé (ni grille ni bouton « Vue générale »).
 * Les projets « bureau » (1280 × 800) et « mobile » (412 × 915) passent par ce fichier ; chaque test dit pour quel appareil il vaut.
 */

const GROUP_HEADERS = 'button[id^="ix-nav-group-"][aria-expanded]';
const LAUNCHER = 'nav[aria-labelledby="ix-launcher-title"]';
/** Lectures du tableau de bord général : l'accueil du bureau ne doit pas les demander. */
const GENERAL_READS = ["/sales", "/purchases", "/clients", "/products", "/invoices", "/orders", "/employees"];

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
 * La grille et le bouton « Accueil | Vue générale » se mettent en forme avec des classes Tailwind : si leurs fichiers manquent à `content`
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

async function expectStyledSwitch(page: Page) {
  const s = await page.evaluate(() => {
    const css = (el: Element) => getComputedStyle(el);
    const on = document.querySelector('[data-view][aria-pressed="true"]') as HTMLElement;
    const off = document.querySelector('[data-view][aria-pressed="false"]') as HTMLElement;
    const group = on.parentElement as HTMLElement;
    return {
      // Élément de flexbox : « inline-flex » est calculé « flex ». Les deux boutons doivent être côte à côte.
      group: { display: css(group).display, radius: parseFloat(css(group).borderTopLeftRadius), border: parseFloat(css(group).borderTopWidth), sameRow: Math.abs(on.getBoundingClientRect().top - off.getBoundingClientRect().top) < 1 },
      on: { background: css(on).backgroundColor, color: css(on).color, radius: parseFloat(css(on).borderTopLeftRadius), cursor: css(on).cursor },
      off: { background: css(off).backgroundColor, color: css(off).color },
    };
  });
  expect(s.group.display, "le bouton à deux positions est une rangée").toBe("flex");
  expect(s.group.sameRow, "les deux positions sont côte à côte").toBe(true);
  expect(s.group.radius, "bouton à deux positions arrondi").toBeGreaterThanOrEqual(12);
  expect(s.group.border, "cadre du bouton à deux positions").toBeGreaterThanOrEqual(1);
  expect(s.on.background, "la position choisie a un fond plein").not.toBe("rgba(0, 0, 0, 0)");
  expect(s.on.color, "texte de la position choisie").toBe("rgb(255, 255, 255)");
  expect(s.on.radius, "position choisie arrondie").toBeGreaterThanOrEqual(12);
  expect(s.on.cursor).toBe("pointer");
  expect(s.off.background, "la position non choisie est sans fond").toBe("rgba(0, 0, 0, 0)");
  expect(s.off.color, "texte de la position non choisie").not.toBe("rgb(255, 255, 255)");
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

test.describe("Accueil sur ordinateur : modules puis tableau de bord du métier", () => {
  test("la grille montre les mêmes modules que le menu, dans le même ordre, puis le tableau de bord du métier en entier", async ({ page, session, isMobile }) => {
    test.skip(isMobile, "grille réservée à l'ordinateur");
    await signIn(page, session);
    await page.goto("/dashboard");
    await expect(page.locator(`${LAUNCHER} a[data-module]`).first()).toBeVisible({ timeout: 25_000 });

    const expected = (await sidebarLinks(page)).filter((l) => l.href !== "/dashboard");
    expect(expected.length, "modules du menu").toBeGreaterThan(8);
    expect(await tiles(page)).toEqual(expected);
    await expectStyledLauncher(page);
    await expectStyledSwitch(page);

    // Un titre par rubrique, comme dans la barre latérale.
    const groups = await page.locator(`${LAUNCHER} [data-group]`).evaluateAll((els) => els.map((el) => el.getAttribute("data-group")));
    expect(groups).toEqual(Object.keys(await expanded(page)));

    // Le tableau de bord du métier vient APRÈS la grille et se montre en entier (pas seulement les indicateurs).
    await expect(page.getByRole("heading", { name: "Indicateurs du métier" })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText("Dernières saisies")).toBeVisible();
    await expect(page.getByText("Échéances dépassées")).toBeVisible();
    const order = await page.evaluate((sel) => {
      const grid = document.querySelector(sel);
      const dash = Array.from(document.querySelectorAll("h2")).find((h) => h.textContent?.trim() === "Indicateurs du métier");
      return grid && dash ? Boolean(grid.compareDocumentPosition(dash) & Node.DOCUMENT_POSITION_FOLLOWING) : null;
    }, LAUNCHER);
    expect(order, "le tableau de bord du métier suit la grille des modules").toBe(true);
    await expect(page.getByRole("link", { name: /Modules et alertes du métier/ })).toBeVisible();

    // Le guide de démarrage, la recherche et la cloche restent sur l'accueil (la visite guidée les montre).
    await expect(page.locator('[data-tour="search"]')).toBeVisible();
    await expect(page.locator('[data-tour="bell"]')).toBeVisible();
    await capture(page, "accueil-modules", isMobile);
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

  test("l'accueil ne demande pas les lectures de la vue générale ; « Vue générale » les demande et affiche l'ancien tableau de bord", async ({ page, session, isMobile }) => {
    test.skip(isMobile, "grille réservée à l'ordinateur");
    const reads: string[] = [];
    page.on("request", (r) => {
      if (r.url().startsWith(API)) reads.push(new URL(r.url()).pathname);
    });
    await signIn(page, session);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Indicateurs du métier" })).toBeVisible({ timeout: 25_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
    expect(reads.filter((p) => GENERAL_READS.includes(p)), "lectures du tableau de bord général sur l'accueil du bureau").toEqual([]);
    // « Actions rapides » est un bloc du tableau de bord général seulement (le tableau de bord du métier n'a pas ce titre).
    await expect(page.getByRole("heading", { name: "Actions rapides" })).toHaveCount(0);

    await page.locator('[data-view="general"]').click();
    await expect(page.locator('[data-view="general"]')).toHaveAttribute("aria-pressed", "true", { timeout: 25_000 });
    await expect(page.getByRole("heading", { name: "Actions rapides" })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText("Ventes du mois").first()).toBeVisible();
    await expect(page.locator(LAUNCHER)).toHaveCount(0);
    // Dans la vue générale, le bloc du métier garde sa forme d'aperçu (indicateurs seulement).
    await expect(page.getByRole("heading", { name: "Indicateurs du métier" })).toBeVisible();
    await expect(page.getByText("Dernières saisies")).toHaveCount(0);
    expect(reads.filter((p) => GENERAL_READS.includes(p)).length, "lectures de la vue générale").toBeGreaterThanOrEqual(GENERAL_READS.length);
    await capture(page, "vue-generale", isMobile);

    // Retour à l'accueil : la grille revient.
    await page.locator('[data-view="home"]').click();
    await expect(page.locator(`${LAUNCHER} a[data-module]`).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Actions rapides" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Indicateurs du métier" })).toBeVisible();
  });

  test("édition Hôtellerie : la grille porte les noms du métier, comme le menu", async ({ page, sectorSession, isMobile }) => {
    test.skip(isMobile, "grille réservée à l'ordinateur");
    await signIn(page, sectorSession);
    await page.goto("/dashboard");
    await expect(page.locator(`${LAUNCHER} a[data-module]`).first()).toBeVisible({ timeout: 25_000 });
    const expected = (await sidebarLinks(page)).filter((l) => l.href !== "/dashboard");
    expect(await tiles(page)).toEqual(expected);
    // La rubrique du métier porte le nom du secteur et son propre pictogramme (celui de l'édition Hôtellerie, pas la grille par défaut).
    await expect(page.locator(`${LAUNCHER} a[data-module="sector"]`)).toHaveText(/Hôtellerie/);
    const sectorIcon = await page.locator(`${LAUNCHER} a[data-module="sector"] svg`).evaluate((svg) => svg.innerHTML);
    expect(sectorIcon, "pictogramme du secteur").toContain("M3 21V8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v13");
    await capture(page, "accueil-modules-hotellerie", isMobile);
  });
});

test.describe("Accueil sur téléphone : tableau de bord général inchangé", () => {
  test("ni grille des modules ni bouton « Vue générale » ; les indicateurs généraux et l'aperçu du métier sont là", async ({ page, session, isMobile }) => {
    test.skip(!isMobile, "vérifie le téléphone");
    await signIn(page, session);
    await page.goto("/dashboard");
    await expect(page.getByText("Ventes du mois").first()).toBeVisible({ timeout: 25_000 });
    await expect(page.locator(LAUNCHER)).toHaveCount(0);
    await expect(page.locator("[data-view]")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Indicateurs du métier" })).toBeVisible();
    await expect(page.getByText("Dernières saisies")).toHaveCount(0);
    await capture(page, "accueil-general", isMobile);
  });
});
