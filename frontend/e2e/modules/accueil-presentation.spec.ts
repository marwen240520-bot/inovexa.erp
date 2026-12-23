import type { APIRequestContext, Page } from "@playwright/test";
import { API, apiFor, expect, signIn, test, type Session } from "../fixtures";
import { seedCommerce as seed } from "../seed-commerce";
import type { HomeCharts } from "../../lib/homeCharts";
import { sparkSeries } from "../../lib/homeLayout";

/**
 * Présentation du tableau de bord quand beaucoup de modules sont ouverts (v12). Les chiffres et les graphiques sont contrôlés ailleurs
 * (accueil-bureau, accueil-graphiques) ; ici on contrôle ce que l'œil voit de la mise en page :
 *  - la barre du haut : une pastille par bloc de la page (dans l'ordre), collée en haut quand on descend, qui dit où l'on est (`aria-current`)
 *    et qui mène au bloc au clic ; « Actualiser » reste à portée de la main sans faire remonter la page ;
 *  - les cartes de module : mêmes hauteurs et mêmes pieds dans une rangée, pas de colonne vide, carte large pour les modules à plusieurs graphiques ;
 *  - les deux chiffres principaux d'une carte sur la même ligne (le nom, la valeur et l'évolution de l'un en face de ceux de l'autre) ;
 *  - la courbe des chiffres clés, tirée du graphique du même module ;
 *  - le téléphone : la liste des pastilles défile de côté, la page ne déborde pas, la pastille courante reste visible.
 * Bureau (1280 px) ET téléphone (412 px).
 */

const HOME = '[data-home="dashboard"]';
const READY = `${HOME}[data-ready="true"]`;
const MODULES = `${HOME} [data-section="modules"]`;
const TOOLBAR = `${HOME} [data-toolbar]`;
const CHIPS = `${TOOLBAR} [data-nav-chip]`;
const pathOf = (u: string) => new URL(u).pathname;

/** Ouvre le tableau de bord et attend les chiffres ET les graphiques (les largeurs et hauteurs ne se mesurent pas sur des emplacements gris). */
async function openHome(page: Page) {
  await page.goto("/dashboard");
  await expect(page.locator(READY)).toBeAttached({ timeout: 25_000 });
  await expect(page.locator(`${MODULES} article[data-entry]`).first()).toBeVisible({ timeout: 25_000 });
  await expect(page.locator("[data-chart-skeleton]")).toHaveCount(0, { timeout: 25_000 });
}

async function modulesOf(request: APIRequestContext, s: Session): Promise<{ all: string[]; enabled: string[] }> {
  const view = await apiFor(request, s)<{ modules: Array<{ key: string; enabled: boolean }> }>("GET", "/account/modules");
  return { all: view.modules.map((m) => m.key), enabled: view.modules.filter((m) => m.enabled).map((m) => m.key) };
}
const setModules = (request: APIRequestContext, s: Session, keys: string[]) => apiFor(request, s)("PUT", "/account/modules", { modules: keys });

/** Société d'essai avec des données et tous les modules ouverts ; renvoie les graphiques du serveur et de quoi tout remettre en l'état. */
async function prepare(request: APIRequestContext, s: Session) {
  await seed(request, s);
  const before = await modulesOf(request, s);
  await setModules(request, s, before.all);
  const { charts } = await apiFor(request, s)<HomeCharts>("GET", "/home/charts");
  return { charts, restore: () => setModules(request, s, before.enabled) };
}

/** Les blocs de la page qui ont une ancre (dans l'ordre du document) et les pastilles de la barre du haut. */
async function chipsAndBlocks(page: Page) {
  return page.evaluate(() => ({
    chips: Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-toolbar] [data-nav-chip]")).map((a) => ({
      id: a.dataset.navChip ?? "",
      href: a.getAttribute("href") ?? "",
      label: (a.textContent ?? "").trim(),
    })),
    blocks: Array.from(document.querySelectorAll<HTMLElement>("#apercu, #metier, #activite, [data-group]")).map((e) => ({
      id: e.id,
      top: e.getBoundingClientRect().top + window.scrollY,
      title: e.matches("[data-group]") ? (e.querySelector("h3")?.textContent ?? "").trim() : "",
    })),
  }));
}

/** Les blocs et les pastilles ne se posent pas au même instant (le métier arrive à part) : on attend qu'ils concordent. */
async function settled(page: Page) {
  await expect
    .poll(async () => {
      const { chips, blocks } = await chipsAndBlocks(page);
      return JSON.stringify(chips.map((c) => c.id)) === JSON.stringify(blocks.map((b) => b.id));
    }, { message: "une pastille par bloc de la page", timeout: 20_000 })
    .toBe(true);
}

/** Descend la page pour que le haut du bloc `id` soit à 50 px du haut de l'écran (juste sous la barre collée). */
const scrollToBlock = (page: Page, id: string) =>
  page.evaluate((i) => {
    const el = document.getElementById(i);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 50, behavior: "instant" as ScrollBehavior });
  }, id);

test.describe("Tableau de bord : barre du haut", () => {
  test("une pastille par bloc de la page, dans l'ordre de la page ; chacune mène à un bloc qui existe et les rubriques portent leur titre", async ({ page, request, session }) => {
    const { restore } = await prepare(request, session);
    try {
      await signIn(page, session);
      await openHome(page);
      await settled(page);
      const { chips, blocks } = await chipsAndBlocks(page);
      expect(chips.length, "vue d'ensemble + au moins une rubrique de modules").toBeGreaterThanOrEqual(2);
      expect(chips.map((c) => c.href), "chaque pastille est un lien vers l'ancre de son bloc").toEqual(chips.map((c) => `#${c.id}`));
      expect(chips.map((c) => c.id), "une pastille par bloc, dans l'ordre").toEqual(blocks.map((b) => b.id));
      const tops = blocks.map((b) => b.top);
      expect(tops, "les blocs se suivent du haut vers le bas").toEqual([...tops].sort((a, b) => a - b));
      expect(chips[0]).toMatchObject({ id: "apercu", label: "Vue d'ensemble" });
      for (const [i, b] of blocks.entries()) if (b.title) expect(chips[i].label, `pastille de la rubrique ${b.id}`).toBe(b.title);
      // Les rubriques de modules sont bien dans la barre (une pastille « groupe-… » par rubrique affichée dans la page).
      expect(chips.filter((c) => c.id.startsWith("groupe-")).length).toBe(await page.locator("[data-group]").count());
      // Une seule pastille est la page courante, et en haut de page c'est la vue d'ensemble.
      await expect(page.locator(`${CHIPS}[aria-current="location"]`)).toHaveCount(1);
      await expect(page.locator(`${CHIPS}[data-nav-chip="apercu"]`)).toHaveAttribute("aria-current", "location");
    } finally { await restore(); }
  });

  test("elle reste collée en haut quand on descend, sans faire déborder la page ; « Actualiser » reste à portée et relit sans remonter la page", async ({ page, request, session, isMobile }) => {
    const { restore } = await prepare(request, session);
    try {
      const reads: string[] = [];
      page.on("request", (r) => { if (r.url().startsWith(API) && pathOf(r.url()) === "/home/overview") reads.push(r.url()); });
      await signIn(page, session);
      await openHome(page);
      const toolbar = page.locator(TOOLBAR);
      await expect(toolbar).toHaveAttribute("data-stuck", "false");

      await page.evaluate(() => window.scrollTo({ top: 1600, behavior: "instant" as ScrollBehavior }));
      await expect(toolbar).toHaveAttribute("data-stuck", "true");
      const top = await toolbar.evaluate((el) => el.getBoundingClientRect().top);
      expect(Math.abs(top), "barre collée en haut de l'écran").toBeLessThanOrEqual(1);
      const widths = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
      expect(widths.doc, "la page ne déborde pas de côté").toBeLessThanOrEqual(widths.win);
      if (!isMobile) await expect(page.locator(`${TOOLBAR} [data-updated]`)).toBeVisible();

      // « Actualiser » depuis le bas de la page : nouvelle lecture, et la page ne remonte pas.
      const before = reads.length;
      const scrolled = await page.evaluate(() => window.scrollY);
      await page.locator(`${TOOLBAR} [data-action="refresh"]`).click();
      await expect.poll(() => reads.length, { message: "nouvelle lecture après « Actualiser »" }).toBeGreaterThan(before);
      await expect(page.locator(`${TOOLBAR} [data-action="refresh"]`)).toBeEnabled({ timeout: 25_000 });
      expect(await page.evaluate(() => window.scrollY), "la page reste où elle est").toBeGreaterThan(scrolled / 2);

      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior }));
      await expect(toolbar).toHaveAttribute("data-stuck", "false");
    } finally { await restore(); }
  });

  test("un clic sur une pastille mène au bloc, sous la barre, et la pastille reste la page courante ; en défilant, la pastille suit le bloc affiché", async ({ page, request, session }) => {
    const { restore } = await prepare(request, session);
    try {
      // Défilement immédiat : le test ne dépend pas de la durée de l'animation (le chemin « mouvement réduit » est celui qu'on exerce).
      await page.emulateMedia({ reducedMotion: "reduce" });
      await signIn(page, session);
      await openHome(page);
      await settled(page);
      const groupChips = page.locator(`${CHIPS}[data-nav-chip^="groupe-"]`);
      expect(await groupChips.count(), "au moins deux rubriques de modules").toBeGreaterThanOrEqual(2);
      const target = groupChips.nth(1);
      const id = (await target.getAttribute("data-nav-chip")) as string;

      await target.click();
      await expect(target).toHaveAttribute("aria-current", "location");
      await expect(page.locator(`${CHIPS}[aria-current="location"]`)).toHaveCount(1);
      const gap = await page.evaluate((i) => {
        const el = document.getElementById(i) as HTMLElement;
        const bar = document.querySelector("[data-toolbar]") as HTMLElement;
        return el.getBoundingClientRect().top - bar.getBoundingClientRect().bottom;
      }, id);
      expect(gap, "le haut du bloc n'est pas caché sous la barre").toBeGreaterThanOrEqual(0);
      expect(gap, "…et il est tout en haut de l'écran").toBeLessThanOrEqual(60);
      // Une fois la page posée, la pastille cliquée reste la page courante (elle ne retombe pas sur le bloc d'avant).
      await page.waitForTimeout(1500);
      await expect(target).toHaveAttribute("aria-current", "location");

      // Défilement à la main : le haut de chaque rubrique franchi allume sa pastille.
      const ids = await groupChips.evaluateAll((els) => els.map((e) => e.getAttribute("data-nav-chip") as string));
      for (const gid of [ids[0], ids[ids.length - 1]]) {
        await scrollToBlock(page, gid);
        await expect(page.locator(`${CHIPS}[data-nav-chip="${gid}"]`), `pastille de ${gid} après avoir défilé jusqu'à elle`).toHaveAttribute("aria-current", "location");
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior }));
      await expect(page.locator(`${CHIPS}[data-nav-chip="apercu"]`)).toHaveAttribute("aria-current", "location");
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" as ScrollBehavior }));
      await expect(page.locator(`${CHIPS}`).last(), "tout en bas de la page : la dernière pastille").toHaveAttribute("aria-current", "location");
    } finally { await restore(); }
  });

  test("anglais et espagnol : le nom accessible de la barre, ses pastilles (vue d'ensemble, rubriques) et « Actualiser » sont traduits", async ({ page, request, session }) => {
    const { restore } = await prepare(request, session);
    try {
      const cases = [
        { lang: "en", nav: "Page sections", overview: "Overview", refresh: "Refresh", group: "Sales & CRM" },
        { lang: "es", nav: "Secciones de la página", overview: "Resumen", refresh: "Actualizar", group: "Comercial" },
      ] as const;
      for (const c of cases) {
        await page.context().clearCookies();
        await signIn(page, session, c.lang);
        await openHome(page);
        await settled(page);
        const { chips, blocks } = await chipsAndBlocks(page);
        expect(chips[0], `${c.lang} : première pastille`).toMatchObject({ id: "apercu", label: c.overview });
        // Les pastilles des rubriques portent le titre de la rubrique dans la langue de la page (le même texte que le menu latéral).
        for (const [i, b] of blocks.entries()) if (b.title) expect(chips[i].label, `${c.lang} : pastille de ${b.id}`).toBe(b.title);
        await expect(page.locator(`${TOOLBAR} [data-page-nav]`)).toHaveAttribute("aria-label", c.nav);
        await expect(page.locator(`${TOOLBAR} [data-action="refresh"]`)).toHaveAttribute("aria-label", c.refresh);
        expect(chips.some((x) => x.label === c.group), `${c.lang} : une pastille « ${c.group} »`).toBe(true);
      }
    } finally { await restore(); }
  });

  test("aucun module ouvert : pas de liste de pastilles (un seul bloc), mais « Actualiser » reste là", async ({ page, request, emptySession, isMobile }) => {
    const before = await modulesOf(request, emptySession);
    try {
      await setModules(request, emptySession, []);
      await signIn(page, emptySession);
      await page.goto("/dashboard");
      await expect(page.locator(READY)).toBeAttached({ timeout: 25_000 });
      await expect(page.locator(`${MODULES} article[data-entry]`)).toHaveCount(0);
      await expect(page.locator(`${TOOLBAR} [data-action="refresh"]`)).toBeVisible();
      if (!isMobile) await expect(page.locator(`${TOOLBAR} [data-updated]`)).toBeVisible();
      // Une liste de pastilles d'un seul élément ne sert à rien : elle n'est dessinée qu'à partir de deux blocs (ici : au plus le bloc du métier).
      await expect(page.locator(`${HOME} [data-section="metier"]`)).toHaveCount(1, { timeout: 25_000 });
      expect((await chipsAndBlocks(page)).blocks.length, "sans module ouvert il ne reste au plus que le bloc du métier").toBeLessThanOrEqual(1);
      await expect(page.locator(`${TOOLBAR} [data-page-nav]`)).toHaveCount(0);
      await expect(page.locator(CHIPS)).toHaveCount(0);
    } finally { await setModules(request, emptySession, before.enabled); }
  });

  test("la règle qui permet à la barre de rester collée ne vaut que sur le tableau de bord : une autre page garde sa règle d'avant", async ({ page, request, session }) => {
    const { restore } = await prepare(request, session);
    try {
      await signIn(page, session);
      await openHome(page);
      const onHome = await page.evaluate(() => ({ cls: document.body.classList.contains("ix-sticky-ok"), overflowX: getComputedStyle(document.body).overflowX }));
      expect(onHome, "sur le tableau de bord").toEqual({ cls: true, overflowX: "clip" });
      // Navigation dans l'application (sans recharger) : le titre d'un bloc de module mène à sa page.
      const link = page.locator(`${MODULES} [data-entry-link]`).first();
      const href = (await link.getAttribute("href")) as string;
      await link.click();
      await expect(page).toHaveURL(new RegExp(`${href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), { timeout: 25_000 });
      await expect.poll(() => page.evaluate(() => document.body.classList.contains("ix-sticky-ok")), { message: "classe retirée en quittant le tableau de bord" }).toBe(false);
      expect(await page.evaluate(() => getComputedStyle(document.body).overflowX), "autre page : règle d'avant").toBe("hidden");
    } finally { await restore(); }
  });
});

test.describe("Tableau de bord : cartes de module et chiffres clés", () => {
  test("les cartes d'une rangée ont la même hauteur et leurs pieds alignés, sans colonne vide ni débordement ; une carte à plusieurs graphiques est plus large", async ({ page, request, session, isMobile }) => {
    const { restore } = await prepare(request, session);
    try {
      await signIn(page, session);
      await openHome(page);
      const groups = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>("[data-group]")).map((g) => {
          const box = g.getBoundingClientRect();
          return {
            id: g.dataset.group ?? "",
            left: box.left,
            right: box.right,
            width: box.width,
            cards: Array.from(g.querySelectorAll<HTMLElement>("article[data-entry]")).map((a) => {
              const r = a.getBoundingClientRect();
              const foot = a.querySelector<HTMLElement>("[data-kpi-toggle]")?.getBoundingClientRect();
              return { id: a.dataset.entry ?? "", top: r.top, left: r.left, right: r.right, width: r.width, height: r.height, foot: foot ? foot.bottom : null, charts: a.querySelectorAll("[data-chart]").length };
            }),
          };
        }),
      );
      expect(groups.length, "rubriques de modules").toBeGreaterThanOrEqual(3);
      const problems: string[] = [];
      let sideBySide = 0;
      let wideChecked = 0;
      for (const g of groups) {
        const rows: Array<typeof g.cards> = [];
        for (const c of g.cards) {
          const row = rows.find((r) => Math.abs(r[0].top - c.top) <= 2);
          if (row) row.push(c); else rows.push([c]);
        }
        for (const c of g.cards) {
          if (c.left < g.left - 1 || c.right > g.right + 1) problems.push(`${g.id}/${c.id} : déborde de sa rubrique`);
          if (isMobile && c.width < g.width - 1) problems.push(`${g.id}/${c.id} : téléphone, la carte n'occupe pas toute la largeur (${Math.round(c.width)} / ${Math.round(g.width)})`);
        }
        for (const row of rows) {
          const heights = row.map((c) => c.height);
          if (Math.max(...heights) - Math.min(...heights) > 1) problems.push(`${g.id} : hauteurs inégales ${heights.map(Math.round)}`);
          const feet = row.flatMap((c) => (c.foot === null ? [] : [c.foot]));
          if (feet.length > 1 && Math.max(...feet) - Math.min(...feet) > 1) problems.push(`${g.id} : pieds de carte désalignés ${feet.map(Math.round)}`);
          if (row.length > 1) {
            sideBySide++;
            if (Math.min(...row.map((c) => c.left)) > g.left + 2 || Math.max(...row.map((c) => c.right)) < g.right - 2) problems.push(`${g.id} : colonne vide dans la rangée ${row.map((c) => c.id)}`);
          }
        }
        // Dans une rubrique, une carte à plusieurs graphiques est plus large que toute carte à un graphique ou moins (sauf sur téléphone : une par ligne).
        const wide = g.cards.filter((c) => c.charts >= 2);
        const narrow = g.cards.filter((c) => c.charts < 2);
        if (!isMobile && wide.length > 0 && narrow.length > 0) {
          wideChecked++;
          const minWide = Math.min(...wide.map((c) => c.width));
          const maxNarrow = Math.max(...narrow.map((c) => c.width));
          if (!(minWide > maxNarrow)) problems.push(`${g.id} : carte large ${Math.round(minWide)} px pas plus large que ${Math.round(maxNarrow)} px`);
        }
      }
      expect(problems).toEqual([]);
      if (!isMobile) {
        expect(sideBySide, "des cartes côte à côte sur grand écran").toBeGreaterThan(0);
        expect(wideChecked, "au moins une rubrique compare une carte large à une carte étroite").toBeGreaterThan(0);
      }
    } finally { await restore(); }
  });

  test("les deux chiffres principaux d'une carte sont alignés : noms en haut, valeurs sur la même ligne, évolutions sur la même ligne", async ({ page, request, session }) => {
    const { restore } = await prepare(request, session);
    try {
      await signIn(page, session);
      await openHome(page);
      const out = await page.evaluate(() => {
        const problems: string[] = [];
        let pairs = 0;
        for (const card of Array.from(document.querySelectorAll<HTMLElement>("article[data-entry]"))) {
          const tiles = Array.from(card.querySelectorAll<HTMLElement>("a[data-kpi]")).filter((a) => !a.closest("[hidden]"));
          if (tiles.length < 2) continue;
          pairs++;
          const at = (sel: string, edge: "top" | "bottom") => tiles.flatMap((t) => { const e = t.querySelector(sel); return e ? [e.getBoundingClientRect()[edge]] : []; });
          const spread = (xs: number[]) => (xs.length > 1 ? Math.max(...xs) - Math.min(...xs) : 0);
          if (spread(at("[data-kpi-label]", "top")) > 1.5) problems.push(`${card.dataset.entry} : noms désalignés`);
          if (spread(at("[data-kpi-value]", "bottom")) > 1.5) problems.push(`${card.dataset.entry} : valeurs désalignées`);
          if (spread(at("[data-kpi-delta]", "top")) > 1.5) problems.push(`${card.dataset.entry} : évolutions désalignées`);
        }
        return { problems, pairs };
      });
      expect(out.pairs, "cartes à deux chiffres principaux").toBeGreaterThanOrEqual(5);
      expect(out.problems).toEqual([]);
    } finally { await restore(); }
  });

  test("chiffres clés : la courbe des six derniers mois est dessinée quand le serveur envoie le graphique du même module, et jamais sinon", async ({ page, request, session }) => {
    const { charts, restore } = await prepare(request, session);
    try {
      await signIn(page, session);
      await openHome(page);
      const tiles = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>('[data-section="headline"] a[data-kpi]')).map((a) => ({
          id: a.dataset.kpi ?? "",
          spark: a.querySelectorAll("[data-spark]").length,
          pending: a.querySelectorAll("[data-spark-pending]").length,
          path: a.querySelectorAll("[data-spark] path").length,
          hidden: a.querySelector("[data-spark]")?.getAttribute("aria-hidden") ?? null,
        })),
      );
      expect(tiles.length, "chiffres clés").toBeGreaterThanOrEqual(2);
      for (const t of tiles) {
        const want = sparkSeries(t.id, charts) !== null;
        expect(t.pending, `${t.id} : emplacement gris resté après l'arrivée des graphiques`).toBe(0);
        expect(t.spark, `${t.id} : courbe ${want ? "attendue" : "inattendue"}`).toBe(want ? 1 : 0);
        if (want) {
          expect(t.path, `${t.id} : un trait et une aire`).toBe(2);
          expect(t.hidden, `${t.id} : la courbe est décorative, cachée aux lecteurs d'écran`).toBe("true");
        }
      }
      expect(tiles.some((t) => sparkSeries(t.id, charts) !== null), "ce jeu de données a au moins une courbe").toBe(true);
    } finally { await restore(); }
  });
});

test.describe("Tableau de bord : téléphone", () => {
  test("la liste des pastilles défile de côté sans faire déborder la page, ses cibles sont assez grandes et la pastille courante reste visible", async ({ page, request, session, isMobile }) => {
    test.skip(!isMobile, "défilement de côté de la liste : propre au téléphone");
    const { restore } = await prepare(request, session);
    try {
      await signIn(page, session);
      await openHome(page);
      await settled(page);
      const nav = page.locator(`${TOOLBAR} [data-page-nav]`);
      const dims = await nav.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
      expect(dims.scroll, "plus de pastilles que de largeur : la liste défile").toBeGreaterThan(dims.client + 1);
      expect((await page.evaluate(() => document.documentElement.scrollWidth)), "pas de débordement de la page").toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
      const heights = await page.locator(CHIPS).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
      expect(Math.min(...heights), "cible tactile d'une pastille").toBeGreaterThanOrEqual(35.5);

      const ids = await page.locator(`${CHIPS}[data-nav-chip^="groupe-"]`).evaluateAll((els) => els.map((e) => e.getAttribute("data-nav-chip") as string));
      const last = ids[ids.length - 1];
      await scrollToBlock(page, last);
      const chip = page.locator(`${CHIPS}[data-nav-chip="${last}"]`);
      await expect(chip).toHaveAttribute("aria-current", "location");
      await expect
        .poll(() => chip.evaluate((el) => {
          const n = (el.closest("[data-page-nav]") as HTMLElement).getBoundingClientRect();
          const c = el.getBoundingClientRect();
          return c.left >= n.left - 1 && c.right <= n.right + 1;
        }), { message: "la pastille courante est entièrement visible dans la liste" })
        .toBe(true);
      // La barre collée ne cache pas le titre du bloc atteint : le haut du bloc est sous la barre.
      const gap = await page.evaluate((i) => (document.getElementById(i) as HTMLElement).getBoundingClientRect().top - (document.querySelector("[data-toolbar]") as HTMLElement).getBoundingClientRect().bottom, last);
      expect(gap).toBeGreaterThanOrEqual(-1);
    } finally { await restore(); }
  });
});
