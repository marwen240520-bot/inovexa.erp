import type { APIRequestContext, Page, Route } from "@playwright/test";
import { apiFor, capture, expect, signIn, test, type Session } from "../fixtures";
import { seedCommerce as seed } from "../seed-commerce";
import type { HomeChart, HomeCharts } from "../../lib/homeCharts";
import { pickText } from "../../lib/homeOverview";

/**
 * Graphiques du tableau de bord unique (v11) : chaque module ouvert a, dans sa carte, un ou plusieurs graphiques (barres, anneau, segments,
 * classement, avancement) qui résument ses données, lus à part des indicateurs (GET /home/charts).
 * Ces tests comparent ce que la page DESSINE à ce que le serveur ENVOIE (valeurs exactes), puis contrôlent ce que l'œil verra : couleurs de la
 * légende et du dessin identiques, barres négatives sous la ligne zéro, textes lisibles (≥ 11 px), aucun débordement, états « chargement »,
 * « erreur » et « indisponible », trois langues. Bureau (1280 px) ET téléphone (412 px).
 */

const HOME = '[data-home="dashboard"]';
const READY = `${HOME}[data-ready="true"]`;
const MODULES = `${HOME} [data-section="modules"]`;
const CHARTS_URL = /\/home\/charts(\?.*)?$/;

async function openHome(page: Page) {
  await page.goto("/dashboard");
  await expect(page.locator(READY)).toBeAttached({ timeout: 25_000 });
  await expect(page.locator(`${MODULES} article[data-entry]`).first()).toBeVisible({ timeout: 25_000 });
}

async function allModules(request: APIRequestContext, s: Session): Promise<{ all: string[]; enabled: string[] }> {
  const view = await apiFor(request, s)<{ modules: Array<{ key: string; enabled: boolean }> }>("GET", "/account/modules");
  return { all: view.modules.map((m) => m.key), enabled: view.modules.filter((m) => m.enabled).map((m) => m.key) };
}
const setModules = (request: APIRequestContext, s: Session, keys: string[]) => apiFor(request, s)("PUT", "/account/modules", { modules: keys });

/** Société d'essai avec des données (ventes, achats, produits, objectifs…) et tous les modules ouverts ; renvoie ce qu'il faut pour tout remettre. */
async function prepare(request: APIRequestContext, s: Session) {
  await seed(request, s);
  const before = await allModules(request, s);
  await setModules(request, s, before.all);
  const { charts } = await apiFor(request, s)<HomeCharts>("GET", "/home/charts");
  return { charts, restore: () => setModules(request, s, before.enabled) };
}

/** Ce que la page dessine pour chaque graphique (identifiants du DOM lus dans le navigateur, comparés ensuite dans le test). */
async function drawn(page: Page) {
  return page.evaluate(() => {
    const num = (e: Element) => Number(e.getAttribute("data-value"));
    return Object.fromEntries(
      Array.from(document.querySelectorAll("[data-chart]")).map((el) => [
        el.getAttribute("data-chart") as string,
        {
          entry: el.getAttribute("data-chart-entry"),
          kind: el.getAttribute("data-chart-kind"),
          state: el.getAttribute("data-chart-state"),
          inCard: Boolean(el.closest(`article[data-entry="${el.getAttribute("data-chart-entry")}"]`)),
          title: el.querySelector("[data-chart-link]")?.textContent?.trim() ?? "",
          href: el.querySelector("[data-chart-link]")?.getAttribute("href") ?? "",
          cols: Array.from(el.querySelectorAll("[data-bar-col]")).map((c) => ({
            key: c.getAttribute("data-bar-col") as string,
            bars: Array.from(c.querySelectorAll("[data-bar]")).map((b) => [Number(b.getAttribute("data-series")), num(b)] as [number, number]),
          })),
          totals: Array.from(el.querySelectorAll("[data-series-total]")).map(num),
          arcs: Array.from(el.querySelectorAll("circle[data-arc]")).map(num),
          segments: Array.from(el.querySelectorAll("[data-segment]")).map(num),
          slices: Array.from(el.querySelectorAll("li[data-slice]")).map((l) => [l.getAttribute("data-slice") as string, num(l)] as [string, number]),
          notice: el.querySelector("[data-chart-notice]")?.getAttribute("data-chart-notice") ?? null,
        },
      ]),
    );
  });
}

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const sum = (xs: number[]) => xs.reduce((n, x) => n + x, 0);

test.describe("Graphiques des modules : tableau de bord unique", () => {
  test("chaque graphique du serveur est dessiné dans la carte de son module, avec les valeurs exactes envoyées", async ({ page, request, session, isMobile }) => {
    const { charts, restore } = await prepare(request, session);
    try {
      expect(charts.length, "graphiques envoyés pour une société qui a ouvert les 19 modules").toBeGreaterThanOrEqual(23);
      expect(charts.filter((c) => c.unavailable).map((c) => c.id), "graphique illisible côté serveur").toEqual([]);
      await signIn(page, session);
      await openHome(page);
      await expect(page.locator("[data-chart]")).toHaveCount(charts.length, { timeout: 25_000 });
      await expect(page.locator("[data-chart-skeleton]")).toHaveCount(0);
      await expect(page.locator("[data-charts-error]")).toHaveCount(0);
      // Le compteur des indicateurs garde sa forme ; celui des graphiques est à part.
      expect(await page.locator("[data-modules-count]").innerText()).toMatch(/^\d+ indicateurs · \d+ modules$/);
      await expect(page.locator("[data-charts-count]")).toHaveAttribute("data-charts-count", String(charts.length));
      await expect(page.locator("[data-charts-count]")).toHaveText(`${charts.length} graphiques`);

      const dom = await drawn(page);
      expect(Object.keys(dom).sort(), "graphiques dessinés = graphiques envoyés").toEqual(charts.map((c) => c.id).sort());
      const problems: string[] = [];
      for (const c of charts) {
        const d = dom[c.id];
        const want = c.unavailable ? "unavailable" : c.empty ? "empty" : "ready";
        if (d.state !== want) problems.push(`${c.id} : état ${d.state}, attendu ${want}`);
        if (d.entry !== c.entry || !d.inCard) problems.push(`${c.id} : pas dans la carte « ${c.entry} »`);
        if (d.kind !== c.kind) problems.push(`${c.id} : genre ${d.kind}, attendu ${c.kind}`);
        if (d.title !== pickText(c.title, "fr")) problems.push(`${c.id} : titre « ${d.title} »`);
        if (d.href !== c.href) problems.push(`${c.id} : lien ${d.href}, attendu ${c.href}`);
        if (want !== "ready") { if (!d.notice) problems.push(`${c.id} : pas de message « ${want} »`); continue; }

        if (c.kind === "bars") {
          const series = c.series ?? [];
          if (d.cols.map((x) => x.key).join() !== (c.points ?? []).map((p) => p.key).join()) problems.push(`${c.id} : tranches ${d.cols.map((x) => x.key)}`);
          for (const [i, p] of (c.points ?? []).entries()) {
            // Chaque valeur est dessinée une fois : au-dessus de la ligne zéro si elle est positive, dessous sinon.
            const got = [...(d.cols[i]?.bars ?? [])].sort((a, b) => a[0] - b[0]);
            const wantBars = p.values.map((v, s) => [s, v] as [number, number]);
            if (got.length !== wantBars.length || got.some(([s, v], k) => s !== wantBars[k][0] || !near(v, wantBars[k][1]))) problems.push(`${c.id} ${p.key} : barres ${JSON.stringify(got)} ≠ ${JSON.stringify(wantBars)}`);
          }
          const totals = series.map((_, s) => sum((c.points ?? []).map((p) => p.values[s] ?? 0)));
          if (d.totals.length !== totals.length || d.totals.some((v, k) => !near(v, totals[k]))) problems.push(`${c.id} : totaux ${d.totals} ≠ ${totals}`);
        } else {
          const slices = c.slices ?? [];
          const gotSlices = d.slices;
          const wantSlices = slices.map((s) => [s.key ?? (c.kind === "progress" ? "none" : "others"), s.value] as [string, number]);
          if (gotSlices.length !== wantSlices.length || gotSlices.some(([k, v], i) => k !== wantSlices[i][0] || !near(v, wantSlices[i][1]))) problems.push(`${c.id} : parts ${JSON.stringify(gotSlices)} ≠ ${JSON.stringify(wantSlices)}`);
          const positive = slices.filter((s) => s.value > 0).map((s) => s.value);
          if (c.kind === "donut" && (d.arcs.length !== positive.length || d.arcs.some((v, i) => !near(v, positive[i])))) problems.push(`${c.id} : arcs ${d.arcs} ≠ ${positive}`);
          if (c.kind === "segments" && (d.segments.length !== positive.length || d.segments.some((v, i) => !near(v, positive[i])))) problems.push(`${c.id} : segments ${d.segments} ≠ ${positive}`);
        }
      }
      expect(problems, "écarts entre le serveur et le dessin").toEqual([]);

      // Chaque genre est représenté au moins une fois dans la page (barres, anneau, segments, classement, avancement).
      const kinds = new Set(charts.map((c) => c.kind));
      for (const kind of ["bars", "donut", "segments", "hbars", "progress"]) expect(kinds.has(kind as HomeChart["kind"]), `genre « ${kind} » présent dans le catalogue`).toBe(true);
      await capture(page, "accueil-graphiques", isMobile);
    } finally {
      await restore();
    }
  });

  test("la légende et le dessin ont la même couleur (pastille = arc de l'anneau = segment), et deux parts d'un même graphique n'ont jamais la même couleur", async ({ page, request, session }) => {
    const { charts, restore } = await prepare(request, session);
    try {
      // Ce que le serveur envoie fixe ce qu'il faut avoir contrôlé : un arc par part positive d'un anneau, un segment par part positive.
      const positive = (kind: string) => charts.filter((c) => c.kind === kind && !c.empty && !c.unavailable).reduce((n, c) => n + (c.slices ?? []).filter((s) => s.value > 0).length, 0);
      const wantArcs = positive("donut");
      const wantSegments = positive("segments");
      expect(wantArcs, "la société d'essai a au moins un anneau avec des données").toBeGreaterThan(0);
      expect(wantSegments, "la société d'essai a au moins une barre de segments avec des données").toBeGreaterThan(0);
      await signIn(page, session);
      await openHome(page);
      await expect(page.locator("[data-chart]")).toHaveCount(charts.length, { timeout: 25_000 });
      const report = await page.evaluate(() => {
        const swatch = (li: Element) => getComputedStyle(li.querySelector("span[aria-hidden]") as Element).backgroundColor;
        const bad: string[] = [];
        let donuts = 0;
        let segments = 0;
        for (const el of Array.from(document.querySelectorAll('[data-chart-kind="donut"][data-chart-state="ready"]'))) {
          const arcs = Array.from(el.querySelectorAll("circle[data-arc]"));
          const lis = Array.from(el.querySelectorAll("li[data-slice]")).filter((l) => Number(l.getAttribute("data-value")) > 0);
          arcs.forEach((arc, i) => {
            donuts++;
            const stroke = getComputedStyle(arc).stroke;
            if (stroke !== swatch(lis[i])) bad.push(`${el.getAttribute("data-chart")} part ${i} : arc ${stroke}, pastille ${swatch(lis[i])}`);
          });
        }
        for (const el of Array.from(document.querySelectorAll('[data-chart-kind="segments"][data-chart-state="ready"]'))) {
          const segs = Array.from(el.querySelectorAll("[data-segment]"));
          const lis = Array.from(el.querySelectorAll("li[data-slice]")).filter((l) => Number(l.getAttribute("data-value")) > 0);
          segs.forEach((seg, i) => {
            segments++;
            const bg = getComputedStyle(seg).backgroundColor;
            if (bg !== swatch(lis[i])) bad.push(`${el.getAttribute("data-chart")} segment ${i} : ${bg}, pastille ${swatch(lis[i])}`);
          });
        }
        // Dans un même graphique, deux parts n'ont pas la même couleur (sauf les parts grises « autres »).
        const same: string[] = [];
        for (const el of Array.from(document.querySelectorAll('[data-chart-kind="donut"],[data-chart-kind="segments"]'))) {
          const colors = Array.from(el.querySelectorAll("li[data-slice]")).map(swatch).filter((c) => c !== "rgb(156, 163, 175)");
          if (new Set(colors).size !== colors.length) same.push(`${el.getAttribute("data-chart")} : ${colors.join(" | ")}`);
        }
        return { bad, same, donuts, segments };
      });
      expect(report.donuts, "arcs d'anneau contrôlés = parts positives envoyées par le serveur").toBe(wantArcs);
      expect(report.segments, "segments contrôlés = parts positives envoyées par le serveur").toBe(wantSegments);
      expect(report.bad, "pastille et dessin de couleurs différentes").toEqual([]);
      expect(report.same, "deux parts d'un même graphique de la même couleur").toEqual([]);
    } finally {
      await restore();
    }
  });

  test("lisibilité : texte de 11 px au moins, aucun débordement, barres proportionnelles à leur valeur, lien du titre à toucher", async ({ page, request, session, isMobile }) => {
    const { charts, restore } = await prepare(request, session);
    try {
      await signIn(page, session);
      await openHome(page);
      await expect(page.locator("[data-chart]")).toHaveCount(charts.length, { timeout: 25_000 });
      const report = await page.evaluate(() => {
        const small: string[] = [];
        const overflow: string[] = [];
        const tiny: string[] = [];
        for (const chart of Array.from(document.querySelectorAll("[data-chart]"))) {
          const id = chart.getAttribute("data-chart");
          const walker = document.createTreeWalker(chart, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const text = (n.textContent || "").trim();
            const el = n.parentElement;
            if (!text || !el) continue;
            const size = parseFloat(getComputedStyle(el).fontSize);
            if (size < 11) small.push(`${id} : « ${text.slice(0, 30)} » ${size}px`);
          }
          if (chart.scrollWidth > chart.clientWidth + 1) overflow.push(`${id} : ${chart.scrollWidth} > ${chart.clientWidth}`);
          const link = chart.querySelector("[data-chart-link]") as HTMLElement | null;
          if (link) { const h = parseFloat(getComputedStyle(link).minHeight); if (!(h >= 24)) tiny.push(`${id} : zone ${h}px`); }
        }
        // Barres : la plus haute valeur a la plus haute barre, et l'ordre des hauteurs suit celui des valeurs.
        const order: string[] = [];
        for (const chart of Array.from(document.querySelectorAll('[data-chart-kind="bars"][data-chart-state="ready"]'))) {
          const bars = Array.from(chart.querySelectorAll("[data-bar]"))
            .map((b) => ({ v: Number(b.getAttribute("data-value")), h: parseFloat(getComputedStyle(b.querySelector(":scope > div") as Element).height) }))
            .filter((b) => b.v > 0);
          if (bars.length < 2) continue;
          const maxV = Math.max(...bars.map((b) => b.v));
          const maxH = Math.max(...bars.map((b) => b.h));
          const tallest = bars.find((b) => b.v === maxV) as { v: number; h: number };
          if (tallest.h < maxH - 0.5) order.push(`${chart.getAttribute("data-chart")} : la plus grande valeur n'a pas la plus haute barre`);
          if (maxH < 40 || maxH > 110) order.push(`${chart.getAttribute("data-chart")} : plus haute barre ${maxH}px`);
          for (const a of bars) for (const b of bars) if (a.v > b.v * 1.2 && a.h < b.h) order.push(`${chart.getAttribute("data-chart")} : ${a.v} (${a.h}px) plus basse que ${b.v} (${b.h}px)`);
        }
        return { small, overflow, tiny, order, page: document.documentElement.scrollWidth };
      });
      expect(report.small, "textes de moins de 11 px dans un graphique").toEqual([]);
      expect(report.overflow, "graphique plus large que sa carte").toEqual([]);
      expect(report.tiny, "titre de graphique trop petit à toucher").toEqual([]);
      expect(report.order, "hauteur des barres").toEqual([]);
      const width = page.viewportSize()?.width ?? 0;
      expect(report.page - width, "la page déborde de l'écran en largeur (px)").toBeLessThanOrEqual(1);
      if (isMobile) await capture(page, "accueil-graphiques-lisibilite", true);
    } finally {
      await restore();
    }
  });

  test("un clic sur le titre d'un graphique ouvre la page qu'il résume ; « Actualiser » relit les graphiques sans cache", async ({ page, request, session }) => {
    const { restore } = await prepare(request, session);
    try {
      await signIn(page, session);
      const reads: string[] = [];
      page.on("request", (r) => { if (CHARTS_URL.test(r.url()) && r.method() === "GET") reads.push(r.url()); });
      await openHome(page);
      await expect(page.locator('[data-chart="sales_revenue_6m"]')).toBeVisible({ timeout: 25_000 });
      expect(reads.length, "une lecture des graphiques au chargement").toBeGreaterThanOrEqual(1);
      const first = reads.length;
      await page.locator('[data-action="refresh"]').click();
      await expect.poll(() => reads.length, { message: "nouvelle lecture des graphiques après « Actualiser »" }).toBeGreaterThan(first);
      await expect(page.locator('[data-action="refresh"]')).toBeEnabled({ timeout: 25_000 });

      await page.locator('[data-chart-link="sales_revenue_6m"]').click();
      await page.waitForURL(/\/dashboard\/sales$/);
    } finally {
      await restore();
    }
  });

  test("anglais et espagnol : titres et précisions des graphiques sont ceux du serveur dans la langue de l'écran", async ({ page, request, session }) => {
    const { charts, restore } = await prepare(request, session);
    try {
      for (const lang of ["en", "es"] as const) {
        await page.context().clearCookies();
        await signIn(page, session, lang);
        await openHome(page);
        await expect(page.locator("[data-chart]")).toHaveCount(charts.length, { timeout: 25_000 });
        const texts = await page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll("[data-chart]")).map((el) => [el.getAttribute("data-chart") as string, [el.querySelector("[data-chart-link]")?.textContent?.trim() ?? "", el.querySelector("p")?.textContent?.trim() ?? ""]])));
        const bad = charts.filter((c) => texts[c.id]?.[0] !== pickText(c.title, lang) || texts[c.id]?.[1] !== pickText(c.hint, lang)).map((c) => `${lang} ${c.id} : ${JSON.stringify(texts[c.id])}`);
        expect(bad, "titres ou précisions non traduits").toEqual([]);
        await expect(page.locator("[data-charts-count]")).toHaveText(lang === "en" ? `${charts.length} charts` : `${charts.length} gráficos`);
      }
    } finally {
      await restore();
    }
  });

  test("états : chargement (emplacements gris), échec des graphiques (message et « Réessayer », les chiffres restent), graphique indisponible (seul ce graphique le dit)", async ({ page, request, session, guard }) => {
    const { charts, restore } = await prepare(request, session);
    try {
      await signIn(page, session);

      // 1) Chargement lent : chaque carte montre un emplacement gris, puis les dessins le remplacent.
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => { release = resolve; });
      await page.route(CHARTS_URL, async (route) => { if (route.request().method() === "GET") await gate; await route.continue(); });
      await page.goto("/dashboard");
      await expect(page.locator(READY)).toBeAttached({ timeout: 25_000 });
      const cards = await page.locator(`${MODULES} article[data-entry]`).count();
      await expect(page.locator("[data-chart-skeleton]")).toHaveCount(cards, { timeout: 25_000 });
      await expect(page.locator("[data-chart]")).toHaveCount(0);
      await expect(page.locator('a[data-kpi]').first(), "les chiffres s'affichent sans attendre les graphiques").toBeVisible();
      await expect(page.locator('[data-action="refresh"]')).toBeDisabled();
      release();
      await expect(page.locator("[data-chart]")).toHaveCount(charts.length, { timeout: 25_000 });
      await expect(page.locator("[data-chart-skeleton]")).toHaveCount(0);
      await expect(page.locator('[data-action="refresh"]')).toBeEnabled({ timeout: 25_000 });
      await page.unroute(CHARTS_URL);

      // 2) Les graphiques échouent : message avec « Réessayer » ; les indicateurs et les cartes restent ; le bouton relit.
      guard.expect(/GET 500 .*\/home\/charts/);
      await page.route(CHARTS_URL, async (route) => {
        if (route.request().method() !== "GET") return route.continue();
        // Mêmes en-têtes (dont l'autorisation CORS) que la vraie réponse : le navigateur lit bien l'état 500 au lieu d'une erreur réseau.
        const real = await route.fetch();
        const headers = { ...real.headers() };
        delete headers["content-length"];
        delete headers["content-encoding"];
        return route.fulfill({ status: 500, headers, json: { message: "panne simulée" } });
      });
      await page.goto("/dashboard");
      await expect(page.locator(READY)).toBeAttached({ timeout: 25_000 });
      await expect(page.locator("[data-charts-error]")).toBeVisible({ timeout: 25_000 });
      await expect(page.locator("[data-charts-error]")).toContainText("graphiques n'ont pas pu être chargés");
      await expect(page.locator("[data-chart]")).toHaveCount(0);
      await expect(page.locator("[data-chart-skeleton]")).toHaveCount(0);
      await expect(page.locator(`${MODULES} article[data-entry]`).first()).toBeVisible();
      await expect(page.locator('a[data-kpi]').first(), "les indicateurs restent affichés").toBeVisible();
      await expect(page.locator("[data-charts-count]")).toHaveCount(0);
      await page.unroute(CHARTS_URL);
      await page.locator('[data-action="retry-charts"]').click();
      await expect(page.locator("[data-chart]")).toHaveCount(charts.length, { timeout: 25_000 });
      await expect(page.locator("[data-charts-error]")).toHaveCount(0);

      // 3) Un seul graphique est illisible côté serveur : il le dit, les autres sont dessinés.
      await page.route(CHARTS_URL, async (route: Route) => {
        if (route.request().method() !== "GET") return route.continue();
        const response = await route.fetch();
        const body = (await response.json()) as HomeCharts;
        const target = body.charts.find((c) => c.id === "sales_methods");
        if (target) { target.unavailable = true; target.empty = true; target.slices = []; target.total = 0; }
        const headers = { ...response.headers() };
        delete headers["content-length"];
        delete headers["content-encoding"];
        return route.fulfill({ status: 200, headers, json: body });
      });
      await page.goto("/dashboard");
      await expect(page.locator(READY)).toBeAttached({ timeout: 25_000 });
      await expect(page.locator('[data-chart="sales_methods"]')).toHaveAttribute("data-chart-state", "unavailable", { timeout: 25_000 });
      await expect(page.locator('[data-chart="sales_methods"]')).toContainText("Graphique indisponible");
      await expect(page.locator('[data-chart="sales_revenue_6m"]')).toHaveAttribute("data-chart-state", "ready");
      await expect(page.locator('[data-chart-state="unavailable"]')).toHaveCount(1);
      await page.unroute(CHARTS_URL);
    } finally {
      await restore();
    }
  });

  test("barres négatives sous la ligne zéro, noms très longs coupés sans déborder, zéro marqué d'un trait : données imposées au dessin", async ({ page, request, session, isMobile }) => {
    const { charts, restore } = await prepare(request, session);
    try {
      const longName = "Société anonyme de distribution de produits alimentaires, d'entretien et de papeterie de bureau du Grand Tunis";
      await signIn(page, session);
      await page.route(CHARTS_URL, async (route: Route) => {
        if (route.request().method() !== "GET") return route.continue();
        const response = await route.fetch();
        const body = (await response.json()) as HomeCharts;
        const by = (id: string) => body.charts.find((c) => c.id === id) as HomeChart;
        // Résultat par mois : positif, négatif, nul, très petit.
        const result = by("finance_result_6m");
        Object.assign(result, { empty: false, signed: true, points: [["2026-07-01", 1200], ["2026-08-01", -800], ["2026-09-01", 400], ["2026-10-01", 0], ["2026-11-01", -50], ["2026-12-01", 2600]].map(([key, v]) => ({ key: key as string, values: [v as number] })) });
        // Principaux fournisseurs : noms interminables.
        const top = by("suppliers_top");
        Object.assign(top, { empty: false, total: 9000, slices: [5000, 2500, 1000, 500].map((v, i) => ({ key: `${longName} ${i}`, name: `${longName} ${i}`, value: v })) });
        // Dépenses : six parts nommées plus « Autres » (la légende doit tenir).
        const exp = by("finance_expenses");
        Object.assign(exp, { empty: false, total: 100, slices: [30, 25, 15, 12, 10, 5, 3].map((v, i) => ({ key: i === 6 ? null : `cat${i}`, name: i === 6 ? undefined : `Catégorie ${i + 1} ${longName}`, label: i === 6 ? { fr: "Autres", en: "Others", es: "Otros" } : undefined, tone: i === 6 ? ("muted" as const) : undefined, value: v })) });
        const headers = { ...response.headers() };
        delete headers["content-length"];
        delete headers["content-encoding"];
        return route.fulfill({ status: 200, headers, json: body });
      });
      await openHome(page);
      await expect(page.locator("[data-chart]")).toHaveCount(charts.length, { timeout: 25_000 });

      const geometry = await page.evaluate(() => {
        const chart = document.querySelector('[data-chart="finance_result_6m"]') as HTMLElement;
        const cols = Array.from(chart.querySelectorAll("[data-bar-col]")) as HTMLElement[];
        const out: Record<string, unknown> = {};
        const above = (cols[0].firstElementChild as HTMLElement).getBoundingClientRect();
        const baseline = above.bottom;
        const rows = cols.map((col) => {
          const bar = col.querySelector("[data-bar]") as HTMLElement;
          const fill = bar.querySelector(":scope > div") as HTMLElement;
          const r = fill.getBoundingClientRect();
          return { value: Number(bar.getAttribute("data-value")), top: r.top, bottom: r.bottom, height: parseFloat(getComputedStyle(fill).height), color: getComputedStyle(fill).backgroundColor };
        });
        out.rows = rows;
        out.baseline = baseline;
        // Tous les graphiques du genre « barres » de la page : aucun ne sort de sa colonne.
        out.longRows = Array.from(document.querySelectorAll('[data-chart="suppliers_top"] li[data-slice]')).map((li) => {
          const label = li.querySelector("span.truncate") as HTMLElement;
          return { title: label.getAttribute("title"), truncated: label.scrollWidth > label.clientWidth, width: li.getBoundingClientRect().width, card: (li.closest("article") as HTMLElement).getBoundingClientRect().width };
        });
        out.expenseLegend = Array.from(document.querySelectorAll('[data-chart="finance_expenses"] li[data-slice]')).map((li) => li.getAttribute("data-slice"));
        out.expenseOverflow = (document.querySelector('[data-chart="finance_expenses"]') as HTMLElement).scrollWidth - (document.querySelector('[data-chart="finance_expenses"]') as HTMLElement).clientWidth;
        return out as { rows: Array<{ value: number; top: number; bottom: number; height: number; color: string }>; baseline: number; longRows: Array<{ title: string; truncated: boolean; width: number; card: number }>; expenseLegend: string[]; expenseOverflow: number };
      });

      const byValue = (v: number) => geometry.rows.find((r) => r.value === v) as { value: number; top: number; bottom: number; height: number; color: string };
      for (const v of [1200, 400, 2600]) expect(byValue(v).bottom, `barre positive ${v} posée sur la ligne zéro`).toBeLessThanOrEqual(geometry.baseline + 1.5);
      for (const v of [-800, -50]) expect(byValue(v).top, `barre négative ${v} sous la ligne zéro`).toBeGreaterThanOrEqual(geometry.baseline - 1.5);
      expect(byValue(-800).color, "une barre négative n'a pas la couleur des positives").not.toBe(byValue(1200).color);
      expect(byValue(-50).height, "une très petite valeur reste visible").toBeGreaterThanOrEqual(2.5);
      expect(byValue(0).height, "une valeur nulle est un simple trait").toBeLessThanOrEqual(2.5);
      expect(byValue(2600).height, "la plus grande valeur a la plus haute barre").toBeGreaterThan(byValue(1200).height * 1.8);
      expect(byValue(-800).height, "échelle commune aux barres positives et négatives").toBeGreaterThan(byValue(-50).height * 5);

      expect(geometry.longRows.length).toBe(4);
      for (const row of geometry.longRows) {
        expect(row.truncated, "nom interminable coupé avec des points de suspension").toBe(true);
        expect(row.title, "nom complet gardé dans l'infobulle").toContain("Société anonyme de distribution");
        expect(row.width, "ligne de classement plus large que sa carte").toBeLessThanOrEqual(row.card + 1);
      }
      expect(geometry.expenseLegend.length, "six parts nommées et « Autres »").toBe(7);
      expect(geometry.expenseOverflow, "légende de l'anneau qui déborde").toBeLessThanOrEqual(1);
      const width = page.viewportSize()?.width ?? 0;
      expect((await page.evaluate(() => document.documentElement.scrollWidth)) - width, "la page déborde de l'écran en largeur (px)").toBeLessThanOrEqual(1);
      await page.locator('[data-chart="finance_result_6m"]').scrollIntoViewIfNeeded();
      await capture(page, "accueil-graphiques-negatifs", isMobile);
      await page.unroute(CHARTS_URL);
    } finally {
      await restore();
    }
  });
});
