// lib/homeLayout.ts
// Mise en page du tableau de bord unique (page /dashboard) : règles d'affichage sans composant ni appel réseau, pour qu'elles se testent
// seules (tests/home-layout.test.ts) — largeur d'une carte de module, sections de la barre de navigation, section « en cours de lecture »,
// courbe des chiffres clés. Les données viennent toujours du serveur (GET /home/overview et GET /home/charts) : rien n'est calculé ici
// qui ne soit déjà dans une de ces réponses.
import type { HomeChart } from "@/lib/homeCharts";

// ───────────── Cartes de modules ─────────────

/** À partir de ce nombre de graphiques, la carte d'un module prend deux colonnes de la grille : ses graphiques se posent côte à côte. */
export const WIDE_FROM = 2;
export const isWideCard = (chartCount: number): boolean => chartCount >= WIDE_FROM;

/** Icône d'une rubrique du menu (la barre latérale n'en a pas pour ses rubriques) : celle de son entrée la plus représentative. */
export const GROUP_ICON: Readonly<Record<string, string>> = {
  commercial: "sales",
  procurement: "purchases",
  inventory: "stock",
  finance: "finance",
  insights: "analytics",
};
export const groupIconKey = (groupId: string): string => GROUP_ICON[groupId] ?? "dashboard";

// ───────────── Barre de navigation de la page ─────────────

/** Ancres des blocs de la page (le bloc du métier et l'activité avaient déjà les leurs : `#metier`, `#activite`). */
export const ANCHOR = { overview: "apercu", metier: "metier", activity: "activite" } as const;
export const groupAnchor = (groupId: string): string => `groupe-${groupId}`;

export interface NavSection { id: string; label: string }

/**
 * Les pastilles de la barre de navigation, dans l'ordre de la page : chiffres clés, métier, activité, puis une pastille par rubrique de
 * modules qui a au moins un bloc. Un bloc absent de la page (module fermé, pas de métier, pas d'activité) n'a pas de pastille.
 */
export function navSections(opts: {
  overview: boolean;
  metier: boolean;
  activity: boolean;
  groups: ReadonlyArray<{ id: string; label: string }>;
  labels: { overview: string; metier: string; activity: string };
}): NavSection[] {
  const out: NavSection[] = [];
  if (opts.overview) out.push({ id: ANCHOR.overview, label: opts.labels.overview });
  if (opts.metier) out.push({ id: ANCHOR.metier, label: opts.labels.metier });
  if (opts.activity) out.push({ id: ANCHOR.activity, label: opts.labels.activity });
  for (const g of opts.groups) out.push({ id: groupAnchor(g.id), label: g.label });
  return out;
}

export interface SectionTop { id: string; top: number }

/**
 * La section « en cours de lecture » : la dernière dont le haut a franchi la ligne de lecture (juste sous la barre collée en haut de l'écran) ;
 * la première tant qu'aucune ne l'a franchie ; la dernière quand on est tout en bas (une section courte à la fin de la page ne franchit
 * jamais la ligne : sans cette règle la barre resterait sur la précédente). `tops` est dans l'ordre de la page.
 */
export function pickActiveSection(tops: readonly SectionTop[], line: number, atBottom = false): string | null {
  if (tops.length === 0) return null;
  if (atBottom) return tops[tops.length - 1].id;
  let active = tops[0].id;
  for (const t of tops) if (t.top <= line) active = t.id;
  return active;
}

// ───────────── Courbe d'un chiffre clé ─────────────

/** Chiffre clé → graphique mensuel du même module dont la dernière barre est la valeur du mois en cours (ce que dit le chiffre clé). */
export const SPARK_CHART: Readonly<Record<string, string>> = {
  revenue_month: "sales_revenue_6m",
  purchases_month: "purchases_spend_6m",
  result_month: "finance_result_6m",
};

/**
 * Les valeurs de la courbe d'un chiffre clé (une par mois, la première série du graphique), ou `null` : pas de graphique pour ce chiffre,
 * graphique vide ou indisponible, moins de trois points, ou aucune valeur non nulle (une ligne plate à zéro ne dirait rien).
 */
export function sparkSeries(kpiId: string, charts: readonly HomeChart[]): number[] | null {
  const chartId = SPARK_CHART[kpiId];
  if (!chartId) return null;
  const chart = charts.find((c) => c.id === chartId);
  if (!chart || chart.kind !== "bars" || chart.empty || chart.unavailable) return null;
  const values = (chart.points ?? []).map((p) => p.values[0] ?? 0);
  if (values.length < 3) return null;
  if (!values.some((v) => v !== 0)) return null;
  return values;
}

export interface SparkShape {
  /** Trait de la courbe (attribut `d` d'un `<path>`). */
  line: string;
  /** Même trait refermé sur le bas : l'aire teintée sous la courbe. */
  area: string;
}

const r1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Géométrie de la courbe dans une zone de `width` × `height` (marge `pad` tout autour) : du plus bas au plus haut des valeurs, de gauche à
 * droite. `null` s'il y a moins de deux points ou aucune valeur non nulle. Des valeurs toutes égales donnent une ligne au milieu.
 */
export function sparkShape(values: readonly number[], width: number, height: number, pad = 2): SparkShape | null {
  if (values.length < 2 || !values.every(Number.isFinite) || !values.some((v) => v !== 0)) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const innerW = width - 2 * pad;
  const innerH = height - 2 * pad;
  const pts = values.map((v, i) => ({
    x: r1(pad + (i / (values.length - 1)) * innerW),
    y: r1(span === 0 ? pad + innerH / 2 : pad + (1 - (v - min) / span) * innerH),
  }));
  const line = `M${pts.map((p) => `${p.x} ${p.y}`).join(" L")}`;
  const first = pts[0];
  const last = pts[pts.length - 1];
  return { line, area: `${line} L${last.x} ${height} L${first.x} ${height} Z` };
}
