import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CATEGORY_PALETTE, DONUT_RADIUS, MIN_BAR_PX, PRIMARY_COLOR, TONE_COLOR, axisLabel, barHeight, barScale, chartSummary, chartsByEntry, compactChartValue,
  donutArcs, formatChartValue, fullAxisLabel, rankColors, seriesColors, sharePercent, sliceColors, sliceName, type HomeChart,
} from "../lib/homeCharts";
import { bucketLabel, compactNumber } from "../lib/homeOverview";

/** Un graphique de test (barres d'une série sur trois mois, sans rien de superflu). */
function chart(id: string, over: Partial<HomeChart> = {}): HomeChart {
  return {
    id, entry: "sales", module: "sales", kind: "bars", format: "money",
    title: { fr: `Titre ${id}`, en: `Title ${id}`, es: `Título ${id}` }, hint: { fr: "6 mois", en: "6 months", es: "6 meses" }, href: "/dashboard/sales",
    unit: "month", series: [{ label: { fr: "Chiffre d'affaires", en: "Revenue", es: "Ingresos" } }],
    points: [{ key: "2026-10-01", values: [100] }, { key: "2026-11-01", values: [250] }, { key: "2026-12-01", values: [400] }],
    empty: false, ...over,
  };
}

const money = (n: number) => `${n} DT`;
/** Les espaces des formats régionaux (insécable, fine insécable) deviennent des espaces ordinaires : le test ne dépend pas de la version d'ICU. */
const plain = (text: string) => text.replace(/\s/g, " ");

describe("chartsByEntry : un groupe par entrée du menu, dans l'ordre reçu", () => {
  it("regroupe les graphiques d'une même entrée (ventes : deux graphiques) sans changer l'ordre", () => {
    const list = [chart("a", { entry: "sales" }), chart("b", { entry: "stock", module: "stock" }), chart("c", { entry: "sales" })];
    const grouped = chartsByEntry(list);
    expect([...grouped.keys()]).toEqual(["sales", "stock"]);
    expect(grouped.get("sales")!.map((c) => c.id)).toEqual(["a", "c"]);
    expect(grouped.get("stock")!.map((c) => c.id)).toEqual(["b"]);
  });
  it("une liste vide donne une table vide (société sans module ouvert, ou lecture refusée)", () => {
    expect(chartsByEntry([]).size).toBe(0);
  });
  it("une entrée sans graphique n'existe pas dans la table", () => {
    expect(chartsByEntry([chart("a")]).get("hr")).toBeUndefined();
  });
});

describe("couleurs", () => {
  it("une part qui a une couleur sémantique la garde ; les autres prennent la palette dans l'ordre, sans trou", () => {
    const colors = sliceColors([{ tone: "good" }, {}, { tone: "muted" }, {}, {}]);
    expect(colors).toEqual([TONE_COLOR.good, CATEGORY_PALETTE[0], TONE_COLOR.muted, CATEGORY_PALETTE[1], CATEGORY_PALETTE[2]]);
  });
  it("la palette reprend au début quand il y a plus de parts que de couleurs", () => {
    const many = Array.from({ length: CATEGORY_PALETTE.length + 2 }, () => ({}));
    const colors = sliceColors(many);
    expect(colors[CATEGORY_PALETTE.length]).toBe(CATEGORY_PALETTE[0]);
    expect(colors[CATEGORY_PALETTE.length + 1]).toBe(CATEGORY_PALETTE[1]);
  });
  it("les séries : la couleur sémantique d'abord, sinon la couleur de leur rang", () => {
    const l = { fr: "a", en: "a", es: "a" };
    expect(seriesColors([{ label: l, tone: "bad" }, { label: l }, { label: l }])).toEqual([TONE_COLOR.bad, CATEGORY_PALETTE[1], CATEGORY_PALETTE[2]]);
  });
  it("chaque couleur sémantique est définie, et les couleurs de la palette sont toutes différentes", () => {
    for (const tone of ["good", "warn", "bad", "info", "accent", "alt", "muted"] as const) expect(TONE_COLOR[tone], tone).toMatch(/^(#|var\()/);
    expect(new Set(CATEGORY_PALETTE).size).toBe(CATEGORY_PALETTE.length);
  });
  it("un classement n'a qu'une couleur (celle du thème) ; une part qui a une couleur sémantique la garde", () => {
    expect(rankColors([{}, {}, { tone: "muted" }])).toEqual([PRIMARY_COLOR, PRIMARY_COLOR, TONE_COLOR.muted]);
  });
  it("les couleurs des graphiques sont des variables du thème : la pastille d'une légende et l'arc qu'elle désigne ont la même couleur", () => {
    // app/theme-remap.css remplace, sur les thèmes clairs, un `background` en ligne « rgb(16, 185, 129) » (vert, ambre, bleu, violet, rouge, indigo…) par la teinte
    // foncée du thème — mais pas le trait d'un SVG. Une couleur écrite en dur donnerait une pastille plus foncée que son arc. Une variable n'est jamais remplacée.
    const remapped = new Set(Array.from(readFileSync("app/theme-remap.css", "utf8").matchAll(/background(?:-color)?: (rgb\(\d+, \d+, \d+\))/g), (m) => m[1]));
    expect(remapped.size, "règles de remplacement lues dans theme-remap.css").toBeGreaterThan(20);
    const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
    const literal = [...Object.values(TONE_COLOR), ...CATEGORY_PALETTE].filter((c) => !c.startsWith("var("));
    expect(literal.length, "couleurs écrites en dur : bleu-vert, gris « Autres » et trois couleurs de la palette").toBe(5);
    for (const color of literal) expect(remapped.has(rgb(color)), `${color} serait remplacée par le thème`).toBe(false);
    // Toutes les autres sont des variables (avec une valeur de repli).
    for (const color of [...Object.values(TONE_COLOR), ...CATEGORY_PALETTE, PRIMARY_COLOR]) expect(color).toMatch(/^(#[0-9a-f]{6}|var\(--theme-[a-z0-9-]+, #[0-9a-f]{6}\))$/i);
  });
});

describe("sliceName : le nom affiché d'une part", () => {
  it("le libellé traduit d'une clé connue passe avant le nom propre, dans la langue de l'écran", () => {
    const slice = { key: "cash", label: { fr: "Espèces", en: "Cash", es: "Efectivo" }, name: "autre" };
    expect(sliceName(slice, "fr")).toBe("Espèces");
    expect(sliceName(slice, "en")).toBe("Cash");
    expect(sliceName(slice, "es")).toBe("Efectivo");
    expect(sliceName(slice, "de")).toBe("Espèces");
  });
  it("un nom propre (produit, fournisseur) s'affiche tel quel ; à défaut la clé ; à défaut un tiret", () => {
    expect(sliceName({ key: "p1", name: "Huile d'olive 1 L" }, "fr")).toBe("Huile d'olive 1 L");
    expect(sliceName({ key: "draft" }, "fr")).toBe("draft");
    expect(sliceName({ key: null }, "fr")).toBe("—");
  });
});

describe("formats de valeur", () => {
  it("un montant passe par la fonction de la société (devise et décimales de la société)", () => {
    expect(formatChartValue("money", 1234.5, money)).toBe("1234.5 DT");
  });
  it("un pourcentage garde au plus une décimale et son signe", () => {
    expect(plain(formatChartValue("percent", 12.34, money, "fr-FR"))).toBe("12,3 %");
    expect(plain(formatChartValue("percent", 100, money, "fr-FR"))).toBe("100 %");
    expect(plain(formatChartValue("percent", 7.5, money, "en-US"))).toBe("7.5 %");
  });
  it("un nombre est écrit selon la langue de l'écran, avec deux décimales au plus", () => {
    expect(plain(formatChartValue("number", 3.14159, money, "fr-FR"))).toBe("3,14");
    expect(plain(formatChartValue("number", 3.14159, money, "en-US"))).toBe("3.14");
    expect(formatChartValue("number", 7, money, "fr-FR")).toBe("7");
  });
  it("une valeur qui n'est pas un nombre fini s'écrit « — » (jamais « NaN »)", () => {
    for (const format of ["money", "percent", "number"] as const) {
      expect(formatChartValue(format, Number.NaN, money)).toBe("—");
      expect(formatChartValue(format, Number.POSITIVE_INFINITY, money)).toBe("—");
      expect(compactChartValue(format, Number.NaN)).toBe("—");
    }
  });
  it("la version abrégée suit compactNumber ; un pourcentage s'arrondit et garde son signe", () => {
    expect(compactChartValue("number", 1500, "fr-FR")).toBe(compactNumber(1500, "fr-FR"));
    expect(compactChartValue("money", 1_250_000, "en-US")).toBe(compactNumber(1_250_000, "en-US"));
    expect(plain(compactChartValue("percent", 12.6, "fr-FR"))).toBe("13 %");
  });
});

describe("sharePercent : la part d'une valeur dans un total", () => {
  it("un pourcentage entier", () => {
    expect(sharePercent(50, 200)).toBe(25);
    expect(sharePercent(1, 3)).toBe(33);
    expect(sharePercent(200, 200)).toBe(100);
  });
  it("une part non nulle n'est jamais écrite « 0 % »", () => {
    expect(sharePercent(1, 1000)).toBe(1);
    expect(sharePercent(0.2, 1000)).toBe(1);
  });
  it("0 pour une valeur nulle ou négative, ou pour un total nul", () => {
    expect(sharePercent(0, 100)).toBe(0);
    expect(sharePercent(-5, 100)).toBe(0);
    expect(sharePercent(5, 0)).toBe(0);
    expect(sharePercent(5, Number.NaN)).toBe(0);
  });
});

describe("étiquettes de l'axe", () => {
  it("une tranche d'un mois : le mois abrégé (celui de bucketLabel, donc le même que dans l'activité)", () => {
    expect(axisLabel("month", "2026-07-01", "fr-FR", "fr")).toBe(bucketLabel("month", "2026-07-01", "fr-FR", "fr").short);
    expect(axisLabel(undefined, "2026-07-01", "fr-FR", "fr")).toBe(bucketLabel("month", "2026-07-01", "fr-FR", "fr").short);
  });
  it("une tranche d'un jour : la version étroite (initiale du jour et numéro)", () => {
    expect(axisLabel("day", "2026-12-22", "fr-FR", "fr")).toBe(bucketLabel("day", "2026-12-22", "fr-FR", "fr").narrow);
    expect(axisLabel("day", "2026-12-22", "fr-FR", "fr")).toContain("22");
  });
  it("l'étiquette complète d'un mois nomme le mois et l'année ; celle d'un jour, le jour et le mois", () => {
    const month = plain(fullAxisLabel("month", "2026-01-01", "fr-FR"));
    expect(month).toContain("janvier");
    expect(month).toContain("2026");
    const day = plain(fullAxisLabel("day", "2026-12-22", "fr-FR"));
    expect(day).toContain("22");
    expect(day).toContain("déc");
  });
  it("le premier jour d'un mois reste le premier, quel que soit le fuseau (pas de décalage d'un jour)", () => {
    expect(plain(fullAxisLabel("day", "2026-03-01", "fr-FR"))).toContain("1");
    expect(plain(fullAxisLabel("day", "2026-03-01", "fr-FR"))).not.toContain("28");
    expect(plain(fullAxisLabel("month", "2026-03-01", "en-US"))).toBe("March 2026");
  });
});

describe("barScale / barHeight : la hauteur des barres", () => {
  it("sans valeur négative : tout est au-dessus de la ligne zéro, la plus haute barre fait toute la zone", () => {
    const scale = barScale([10, 20, 40], 100);
    expect(scale).toEqual({ scale: 2.5, above: 100, below: 0 });
    expect(barHeight(40, scale.scale)).toBe(100);
    expect(barHeight(10, scale.scale)).toBe(25);
  });
  it("avec des valeurs négatives : la zone se partage entre le dessus et le dessous, à la même échelle", () => {
    const { scale, above, below } = barScale([40, -20, 10], 90);
    expect(scale).toBe(1.5);
    expect(above).toBe(60);
    expect(below).toBe(30);
    expect(above + below).toBe(90);
    expect(barHeight(-20, scale)).toBe(30);
    expect(barHeight(40, scale)).toBe(60);
  });
  it("que des valeurs négatives : rien au-dessus de la ligne zéro", () => {
    expect(barScale([-10, -30], 60)).toEqual({ scale: 2, above: 0, below: 60 });
  });
  it("aucune valeur non nulle : échelle nulle, aucune barre", () => {
    expect(barScale([0, 0, 0], 100)).toEqual({ scale: 0, above: 0, below: 0 });
    expect(barScale([], 100)).toEqual({ scale: 0, above: 0, below: 0 });
    expect(barHeight(5, 0)).toBe(0);
  });
  it("les valeurs qui ne sont pas des nombres finis sont ignorées", () => {
    expect(barScale([Number.NaN, 10, Number.POSITIVE_INFINITY], 50)).toEqual({ scale: 5, above: 50, below: 0 });
    expect(barHeight(Number.NaN, 2)).toBe(0);
  });
  it("une valeur nulle n'a pas de barre ; une toute petite valeur reste visible (MIN_BAR_PX)", () => {
    expect(barHeight(0, 2.5)).toBe(0);
    expect(barHeight(0.001, 2.5)).toBe(MIN_BAR_PX);
    expect(barHeight(-0.001, 2.5)).toBe(MIN_BAR_PX);
  });
  it("une barre ne dépasse jamais la zone, quelle que soit la valeur", () => {
    for (const values of [[1, 2, 3], [1e9, 5], [-7, 3, 9], [0.5, 0.25]]) {
      const { scale, above, below } = barScale(values, 92);
      for (const v of values) expect(barHeight(v, scale), `${values} → ${v}`).toBeLessThanOrEqual(v >= 0 ? above : below);
    }
  });
});

describe("donutArcs : les arcs de l'anneau", () => {
  it("la longueur d'un arc est la part de la valeur dans le total, en % du tour ; la somme vaut 100 ; les arcs se suivent", () => {
    const arcs = donutArcs([{ key: "paid", value: 50 }, { key: "pending", value: 30 }, { key: null, value: 20 }]);
    expect(arcs.map((a) => a.length)).toEqual([50, 30, 20]);
    expect(arcs.map((a) => a.start)).toEqual([0, 50, 80]);
    expect(arcs.reduce((n, a) => n + a.length, 0)).toBeCloseTo(100, 10);
    expect(arcs[2].key).toBeNull();
  });
  it("une part nulle ou négative n'a pas d'arc", () => {
    const arcs = donutArcs([{ key: "a", value: 0 }, { key: "b", value: 10 }, { key: "c", value: -4 }]);
    expect(arcs).toEqual([{ key: "b", value: 10, start: 0, length: 100 }]);
  });
  it("sans total : aucun arc (l'anneau est remplacé par « Pas encore de données »)", () => {
    expect(donutArcs([])).toEqual([]);
    expect(donutArcs([{ key: "a", value: 0 }])).toEqual([]);
  });
  it("le rayon donne une circonférence de 100 : les longueurs se lisent directement en pourcentages", () => {
    expect(2 * Math.PI * DONUT_RADIUS).toBeCloseTo(100, 2);
  });
});

describe("chartSummary : la phrase lue par les lecteurs d'écran, valeurs exactes comprises", () => {
  const ctx = { language: "fr", locale: "fr-FR", money };

  it("barres d'une série : le titre puis une valeur par tranche", () => {
    const text = plain(chartSummary(chart("rev"), ctx));
    expect(text.startsWith("Titre rev : ")).toBe(true);
    expect(text).toContain("octobre 2026 100 DT");
    expect(text).toContain("novembre 2026 250 DT");
    expect(text).toContain("décembre 2026 400 DT");
  });
  it("barres de deux séries : chaque valeur est précédée du nom de sa série", () => {
    const two = chart("two", {
      series: [{ label: { fr: "Ventes", en: "Sales", es: "Ventas" } }, { label: { fr: "Achats", en: "Purchases", es: "Compras" } }],
      points: [{ key: "2026-12-01", values: [900, 400] }],
    });
    const text = plain(chartSummary(two, ctx));
    expect(text).toContain("Ventes 900 DT, Achats 400 DT");
    expect(plain(chartSummary(two, { ...ctx, language: "en", locale: "en-US" }))).toContain("Sales 900 DT, Purchases 400 DT");
  });
  it("anneau, segments et classement : le nom et la valeur de chaque part", () => {
    const donut = chart("pay", {
      kind: "donut", format: "number", unit: undefined, series: undefined, points: undefined, total: 8,
      slices: [{ key: "cash", value: 5, label: { fr: "Espèces", en: "Cash", es: "Efectivo" } }, { key: "p1", value: 3, name: "Huile" }],
    });
    expect(chartSummary(donut, ctx)).toBe("Titre pay : Espèces 5 ; Huile 3");
    expect(chartSummary({ ...donut, kind: "hbars" }, ctx)).toBe("Titre pay : Espèces 5 ; Huile 3");
    expect(chartSummary({ ...donut, kind: "segments" }, ctx)).toBe("Titre pay : Espèces 5 ; Huile 3");
  });
  it("avancement : l'objectif et son pourcentage", () => {
    const progress = chart("obj", { kind: "progress", format: "percent", unit: undefined, series: undefined, points: undefined, slices: [{ key: "o1", value: 62.5, name: "Chiffre d'affaires 2026" }] });
    expect(plain(chartSummary(progress, ctx))).toBe("Titre obj : Chiffre d'affaires 2026 62,5 %");
  });
  it("le titre suit la langue de l'écran", () => {
    expect(chartSummary(chart("t"), { ...ctx, language: "en", locale: "en-US" }).startsWith("Title t : ")).toBe(true);
    expect(chartSummary(chart("t"), { ...ctx, language: "es", locale: "es-ES" }).startsWith("Título t : ")).toBe(true);
  });
  it("sans tranche ni part, la phrase reste valide (titre seul)", () => {
    expect(chartSummary(chart("e", { points: [] }), ctx)).toBe("Titre e : ");
    expect(chartSummary(chart("e", { kind: "donut", points: undefined, slices: undefined }), ctx)).toBe("Titre e : ");
  });
});
