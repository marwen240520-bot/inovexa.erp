import { describe, expect, it } from "vitest";
import {
  ANCHOR, GROUP_ICON, SPARK_CHART, WIDE_FROM, groupAnchor, groupIconKey, isWideCard, navSections, pickActiveSection, sparkSeries, sparkShape,
} from "../lib/homeLayout";
import type { HomeChart } from "../lib/homeCharts";

/** Un graphique mensuel de test (une série, quatre mois). */
function monthly(id: string, values: number[], over: Partial<HomeChart> = {}): HomeChart {
  return {
    id, entry: "sales", module: "sales", kind: "bars", format: "money",
    title: { fr: id, en: id, es: id }, hint: { fr: "6 mois", en: "6 months", es: "6 meses" }, href: "/dashboard/sales",
    unit: "month", series: [{ label: { fr: "Montant", en: "Amount", es: "Importe" } }],
    points: values.map((v, i) => ({ key: `2026-0${i + 1}-01`, values: [v] })),
    empty: false, ...over,
  };
}

describe("isWideCard : une carte à plusieurs graphiques prend deux colonnes", () => {
  it("un seul graphique, ou aucun : une colonne", () => {
    expect(isWideCard(0)).toBe(false);
    expect(isWideCard(1)).toBe(false);
  });
  it("deux graphiques ou plus : deux colonnes (le seuil est WIDE_FROM)", () => {
    expect(WIDE_FROM).toBe(2);
    expect(isWideCard(2)).toBe(true);
    expect(isWideCard(3)).toBe(true);
  });
});

describe("groupIconKey : l'icône d'une rubrique du menu", () => {
  it("chaque rubrique des modules a une icône, qui existe dans le menu", () => {
    for (const id of ["commercial", "procurement", "inventory", "finance", "insights"]) expect(GROUP_ICON[id], id).toBeTruthy();
    expect(groupIconKey("commercial")).toBe("sales");
    expect(groupIconKey("insights")).toBe("analytics");
  });
  it("une rubrique inconnue prend l'icône du tableau de bord", () => {
    expect(groupIconKey("autre")).toBe("dashboard");
  });
});

describe("navSections : les pastilles de la barre de navigation, dans l'ordre de la page", () => {
  const labels = { overview: "Vue d'ensemble", metier: "Métier", activity: "Activité" };
  const groups = [{ id: "commercial", label: "Commercial" }, { id: "finance", label: "Finance & RH" }];

  it("tout est présent : chiffres clés, métier, activité, puis une pastille par rubrique", () => {
    const sections = navSections({ overview: true, metier: true, activity: true, groups, labels });
    expect(sections.map((s) => s.id)).toEqual(["apercu", "metier", "activite", "groupe-commercial", "groupe-finance"]);
    expect(sections.map((s) => s.label)).toEqual(["Vue d'ensemble", "Métier", "Activité", "Commercial", "Finance & RH"]);
  });
  it("un bloc absent de la page n'a pas de pastille", () => {
    expect(navSections({ overview: true, metier: false, activity: false, groups: [groups[0]], labels }).map((s) => s.id)).toEqual(["apercu", "groupe-commercial"]);
    expect(navSections({ overview: false, metier: true, activity: false, groups: [], labels }).map((s) => s.id)).toEqual(["metier"]);
  });
  it("aucun module ouvert et pas de métier : aucune pastille (la barre ne garde que « Actualiser »)", () => {
    expect(navSections({ overview: false, metier: false, activity: false, groups: [], labels })).toEqual([]);
  });
  it("les ancres sont celles des blocs de la page (#apercu, #metier, #activite, #groupe-…)", () => {
    expect(ANCHOR).toEqual({ overview: "apercu", metier: "metier", activity: "activite" });
    expect(groupAnchor("procurement")).toBe("groupe-procurement");
  });
});

describe("pickActiveSection : la section en cours de lecture", () => {
  const tops = [{ id: "a", top: -400 }, { id: "b", top: -20 }, { id: "c", top: 380 }, { id: "d", top: 900 }];

  it("la dernière section dont le haut a franchi la ligne de lecture", () => {
    expect(pickActiveSection(tops, 80)).toBe("b");
    expect(pickActiveSection(tops, 400)).toBe("c");
  });
  it("la première tant qu'aucune n'a franchi la ligne (haut de page)", () => {
    expect(pickActiveSection([{ id: "a", top: 300 }, { id: "b", top: 900 }], 80)).toBe("a");
  });
  it("une section dont le haut est exactement sur la ligne est déjà la section active", () => {
    expect(pickActiveSection([{ id: "a", top: -10 }, { id: "b", top: 80 }], 80)).toBe("b");
  });
  it("tout en bas de la page : la dernière, même si son haut n'a pas franchi la ligne (section courte)", () => {
    expect(pickActiveSection(tops, 80, true)).toBe("d");
  });
  it("aucune section : rien", () => {
    expect(pickActiveSection([], 80)).toBeNull();
    expect(pickActiveSection([], 80, true)).toBeNull();
  });
});

describe("sparkSeries : la courbe d'un chiffre clé vient du graphique mensuel du même module", () => {
  it("le chiffre d'affaires, les achats et le résultat du mois ont une courbe ; les autres chiffres clés non", () => {
    expect(Object.keys(SPARK_CHART).sort()).toEqual(["purchases_month", "result_month", "revenue_month"]);
    expect(sparkSeries("cash_balance", [monthly("sales_revenue_6m", [1, 2, 3])])).toBeNull();
    expect(sparkSeries("clients", [])).toBeNull();
  });
  it("renvoie la première série du graphique, un point par mois, dans l'ordre reçu", () => {
    expect(sparkSeries("revenue_month", [monthly("sales_revenue_6m", [120, 340, 280, 910])])).toEqual([120, 340, 280, 910]);
    expect(sparkSeries("purchases_month", [monthly("purchases_spend_6m", [5, 8, 6])])).toEqual([5, 8, 6]);
  });
  it("un résultat négatif garde son signe (la courbe passe sous la ligne la plus basse)", () => {
    expect(sparkSeries("result_month", [monthly("finance_result_6m", [-40, 10, 25], { signed: true })])).toEqual([-40, 10, 25]);
  });
  it("prend le bon graphique parmi ceux du serveur, et rien si le graphique du module n'est pas là", () => {
    const charts = [monthly("clients_new_6m", [1, 1, 1]), monthly("sales_revenue_6m", [10, 20, 30])];
    expect(sparkSeries("revenue_month", charts)).toEqual([10, 20, 30]);
    expect(sparkSeries("purchases_month", charts)).toBeNull();
  });
  it("graphique vide, indisponible, d'un autre genre, trop court ou à zéro partout : pas de courbe", () => {
    expect(sparkSeries("revenue_month", [monthly("sales_revenue_6m", [0, 0, 0], { empty: true })])).toBeNull();
    expect(sparkSeries("revenue_month", [monthly("sales_revenue_6m", [1, 2, 3], { unavailable: true })])).toBeNull();
    expect(sparkSeries("revenue_month", [monthly("sales_revenue_6m", [1, 2, 3], { kind: "donut" })])).toBeNull();
    expect(sparkSeries("revenue_month", [monthly("sales_revenue_6m", [5, 9])])).toBeNull();
    expect(sparkSeries("revenue_month", [monthly("sales_revenue_6m", [0, 0, 0, 0])])).toBeNull();
  });
});

describe("sparkShape : la géométrie de la courbe", () => {
  it("du plus bas au plus haut : la plus petite valeur est en bas, la plus grande en haut, de gauche à droite", () => {
    const shape = sparkShape([10, 20, 30], 100, 30, 0)!;
    expect(shape.line).toBe("M0 30 L50 15 L100 0");
  });
  it("la marge réserve de la place autour de la courbe (le trait ne touche pas le bord)", () => {
    const shape = sparkShape([0, 10], 100, 20, 2)!;
    expect(shape.line).toBe("M2 18 L98 2");
  });
  it("l'aire refermée suit la courbe puis descend sur le bas de la zone", () => {
    const shape = sparkShape([10, 20, 30], 100, 30, 0)!;
    expect(shape.area).toBe("M0 30 L50 15 L100 0 L100 30 L0 30 Z");
  });
  it("des valeurs négatives sont tracées à leur place (le résultat peut passer sous zéro)", () => {
    const shape = sparkShape([-10, 0, 10], 100, 20, 0)!;
    expect(shape.line).toBe("M0 20 L50 10 L100 0");
  });
  it("des valeurs toutes égales mais non nulles : une ligne au milieu de la zone", () => {
    expect(sparkShape([5, 5, 5], 100, 20, 0)!.line).toBe("M0 10 L50 10 L100 10");
  });
  it("moins de deux points, tout à zéro ou valeur non finie : rien à tracer", () => {
    expect(sparkShape([], 100, 20)).toBeNull();
    expect(sparkShape([7], 100, 20)).toBeNull();
    expect(sparkShape([0, 0, 0], 100, 20)).toBeNull();
    expect(sparkShape([1, Number.NaN, 3], 100, 20)).toBeNull();
  });
  it("les coordonnées sont arrondies au dixième (pas de longues décimales dans la page)", () => {
    const shape = sparkShape([1, 2, 4, 3], 100, 20, 2)!;
    expect(shape.line).toMatch(/^M[\d.]+ [\d.]+( L[\d.]+ [\d.]+){3}$/);
    for (const n of shape.line.match(/\d+\.\d+/g) ?? []) expect(n.split(".")[1].length).toBe(1);
  });
});
