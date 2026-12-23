// lib/homeCharts.ts
// Graphiques du tableau de bord unique (page /dashboard) : types de la réponse de GET /home/charts et règles d'affichage (couleurs,
// pourcentages, géométrie des barres et de l'anneau, texte lu par les lecteurs d'écran). Ni appel réseau ni composant : tout se teste seul
// (tests/home-charts.test.ts). Le serveur agrège et filtre (modules ouverts, droits de la personne) ; ici on ne fait que dessiner.
import { type Localized, bucketLabel, compactNumber, pickText } from "@/lib/homeOverview";

export type ChartKind = "bars" | "hbars" | "donut" | "segments" | "progress";
export type ChartFormat = "number" | "money" | "percent";
/** Couleur sémantique d'une série ou d'une part : bon, à surveiller, mauvais, neutre, accent, couleur de plus (bleu-vert), « autres » (gris). */
export type ChartTone = "good" | "warn" | "bad" | "info" | "accent" | "alt" | "muted";

export interface ChartSeries { label: Localized; tone?: ChartTone }

export interface ChartSlice {
  /** Code ou nom ; `null` : la part « Autres ». */
  key: string | null;
  value: number;
  /** Nom propre à afficher tel quel (produit, fournisseur, objectif…). */
  name?: string;
  /** Libellé traduit d'une clé connue (statut, moyen de paiement…). */
  label?: Localized;
  tone?: ChartTone;
  /** `progress` : valeur atteinte, cible et unité. */
  current?: number | null;
  target?: number | null;
  unit?: string;
}

/** Un graphique d'une page d'un module : la page qu'il résume (`href`), le module qui doit être ouvert (`module`), l'entrée du menu (`entry`). */
export interface HomeChart {
  id: string;
  entry: string;
  module: string;
  kind: ChartKind;
  format: ChartFormat;
  title: Localized;
  hint: Localized;
  href: string;
  /** `bars` : durée d'une tranche (le début de chaque tranche est `points[i].key`, « AAAA-MM-JJ »). */
  unit?: "month" | "day";
  series?: ChartSeries[];
  /** `bars` : des valeurs négatives sont possibles (résultat, marge) : barres sous la ligne zéro. */
  signed?: true;
  /** `bars` : une valeur par série et par tranche. */
  points?: Array<{ key: string; values: number[] }>;
  /** `donut`, `segments`, `hbars`, `progress`. */
  slices?: ChartSlice[];
  /** Somme des parts (`donut`, `segments`, `hbars`). */
  total?: number;
  /** Aucune donnée à tracer. */
  empty: boolean;
  /** La lecture a échoué : le graphique est « indisponible », le reste de la page n'est pas touché. */
  unavailable?: true;
}

export interface HomeCharts { generatedAt: string; charts: HomeChart[] }

/** Graphiques rangés par entrée du menu, dans l'ordre reçu. */
export function chartsByEntry(charts: readonly HomeChart[]): Map<string, HomeChart[]> {
  const byEntry = new Map<string, HomeChart[]>();
  for (const chart of charts) {
    const list = byEntry.get(chart.entry);
    if (list) list.push(chart); else byEntry.set(chart.entry, [chart]);
  }
  return byEntry;
}

// ───────────── Couleurs ─────────────

/**
 * Couleurs des graphiques : TOUJOURS des variables du thème (jamais « #10b981 » écrit en dur dans un style). Le fichier `app/theme-remap.css` remplace,
 * sur les thèmes clairs, les couleurs en dur d'un `background` en ligne (vert, ambre, bleu, violet, rouge, indigo) par la teinte foncée du thème,
 * mais pas celles d'un trait SVG : avec des couleurs en dur, la pastille de la légende aurait été plus foncée que l'arc de l'anneau qu'elle désigne.
 * Une variable n'est pas touchée par ces règles : la pastille et le dessin ont donc exactement la même couleur, en thème clair comme en sombre.
 * Les valeurs de repli (après la virgule) ne servent que si le thème ne définit pas la variable.
 */
export const PRIMARY_COLOR = "var(--theme-primary, #4f46e5)";

/** Teinte d'une couleur sémantique : bon, à surveiller, mauvais, neutre, accent, une de plus (bleu-vert), « autres » (gris). Le bleu-vert et le gris sont écrits en dur : le thème ne les remplace pas. */
export const TONE_COLOR: Record<ChartTone, string> = {
  good: "var(--theme-success-solid, #10b981)",
  warn: "var(--theme-warning-solid, #f59e0b)",
  bad: "var(--theme-danger-solid, #ef4444)",
  info: "var(--theme-info-solid, #3b82f6)",
  accent: "var(--theme-accent2-solid, #8b5cf6)",
  alt: "#0891b2",
  muted: "#9ca3af",
};

/**
 * Palette des parts qui n'ont pas de couleur sémantique (noms de produits, de catégories, de services…) : cinq couleurs du thème, puis trois autres
 * qui ne font partie d'aucune famille remplacée par `theme-remap.css` (rose, citron vert, vert sapin). Le rouge n'y est pas : il est réservé aux
 * valeurs « mauvaises ». Un graphique montre au plus cinq parts nommées et « Autres » (en gris) : les trois dernières couleurs servent rarement.
 */
export const CATEGORY_PALETTE = [PRIMARY_COLOR, TONE_COLOR.good, TONE_COLOR.warn, TONE_COLOR.info, TONE_COLOR.accent, "#ec4899", "#84cc16", "#0f766e"] as const;

/**
 * Couleur de la part n° `index` : sa couleur sémantique si elle en a une, sinon la palette — en sautant les parts grises (« Autres », « Sans … »)
 * pour que les couleurs de la palette se suivent sans trou.
 */
export function sliceColors(slices: readonly Pick<ChartSlice, "tone">[]): string[] {
  let next = 0;
  return slices.map((s) => (s.tone ? TONE_COLOR[s.tone] : CATEGORY_PALETTE[next++ % CATEGORY_PALETTE.length]));
}

export function seriesColors(series: readonly ChartSeries[]): string[] {
  return series.map((s, i) => (s.tone ? TONE_COLOR[s.tone] : CATEGORY_PALETTE[i % CATEGORY_PALETTE.length]));
}

/** Classement : une seule couleur (celle du thème) pour toutes les lignes, puisque la couleur n'y dit rien ; une part qui a une couleur sémantique la garde. */
export function rankColors(slices: readonly Pick<ChartSlice, "tone">[]): string[] {
  return slices.map((s) => (s.tone ? TONE_COLOR[s.tone] : PRIMARY_COLOR));
}

// ───────────── Textes et formats ─────────────

/** Nom affiché d'une part : le libellé traduit d'une clé connue, sinon le nom propre ; « — » si rien. */
export function sliceName(slice: Pick<ChartSlice, "label" | "name" | "key">, lang: string): string {
  if (slice.label) return pickText(slice.label, lang);
  return slice.name || slice.key || "—";
}

/** Valeur exacte formatée : montant de la société (devise, décimales), pourcentage, ou nombre. */
export function formatChartValue(format: ChartFormat, value: number, money: (n: number) => string, locale = "fr-FR"): string {
  if (!Number.isFinite(value)) return "—";
  if (format === "money") return money(value);
  if (format === "percent") return `${value.toLocaleString(locale, { maximumFractionDigits: 1 })} %`;
  return value.toLocaleString(locale, { maximumFractionDigits: 2 });
}

/** Valeur abrégée pour un petit espace (au-dessus d'une barre, dans une légende) : « 4,9 k » ; le pourcentage garde son signe. */
export function compactChartValue(format: ChartFormat, value: number, locale = "fr-FR"): string {
  if (!Number.isFinite(value)) return "—";
  if (format === "percent") return `${Math.round(value)} %`;
  return compactNumber(value, locale);
}

/** Part d'une valeur dans un total, en % entier (0 si le total est nul) ; une part non nulle n'est jamais affichée « 0 % ». */
export function sharePercent(value: number, total: number): number {
  if (!(total > 0) || !(value > 0)) return 0;
  return Math.max(1, Math.round((value / total) * 100));
}

/** Étiquette d'une tranche de l'axe : le mois abrégé (« janv. »), ou le jour (« L 22 », version étroite) selon la durée d'une tranche. */
export function axisLabel(unit: "month" | "day" | undefined, key: string, locale = "fr-FR", lang = "fr"): string {
  if (unit === "day") return bucketLabel("day", key, locale, lang).narrow;
  return bucketLabel("month", key, locale, lang).short;
}

/** Étiquette complète d'une tranche, pour l'infobulle et la description lue : « 22 déc. » ou « décembre 2026 ». */
export function fullAxisLabel(unit: "month" | "day" | undefined, key: string, locale = "fr-FR"): string {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const opts: Intl.DateTimeFormatOptions = unit === "day" ? { weekday: "short", day: "numeric", month: "short" } : { month: "long", year: "numeric" };
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...opts }).format(date);
}

// ───────────── Barres ─────────────

/** Hauteur minimale d'une barre non nulle, en pixels : une petite valeur reste visible. */
export const MIN_BAR_PX = 3;

export interface BarScale {
  /** Pixels par unité. */
  scale: number;
  /** Hauteur de la zone au-dessus de la ligne zéro (la plus haute barre positive), en pixels. */
  above: number;
  /** Hauteur de la zone sous la ligne zéro (la plus basse barre négative), en pixels. */
  below: number;
}

/**
 * Échelle commune à toutes les barres d'un graphique : `plot` pixels couvrent de la plus basse valeur à la plus haute (zéro compris).
 * Sans valeur négative, tout est au-dessus de la ligne zéro ; sans aucune valeur non nulle, l'échelle est nulle.
 */
export function barScale(values: readonly number[], plot: number): BarScale {
  const finite = values.filter((v) => Number.isFinite(v));
  const maxPos = Math.max(0, ...finite);
  const maxNeg = Math.max(0, ...finite.map((v) => -v));
  const span = maxPos + maxNeg;
  if (!(span > 0)) return { scale: 0, above: 0, below: 0 };
  const scale = plot / span;
  return { scale, above: Math.round(maxPos * scale), below: Math.round(maxNeg * scale) };
}

/** Hauteur d'une barre en pixels (toujours positive : le sens — au-dessus ou sous la ligne zéro — dépend du signe de la valeur). */
export function barHeight(value: number, scale: number): number {
  if (!Number.isFinite(value) || value === 0 || !(scale > 0)) return 0;
  return Math.max(MIN_BAR_PX, Math.round(Math.abs(value) * scale));
}

// ───────────── Anneau ─────────────

/** Rayon pour lequel la circonférence vaut 100 : les longueurs d'arc s'écrivent directement en pourcentages. */
export const DONUT_RADIUS = 15.9155;

export interface DonutArc {
  key: string | null;
  value: number;
  /** Début de l'arc, en % du tour (0 = en haut, sens des aiguilles d'une montre). */
  start: number;
  /** Longueur de l'arc, en % du tour. */
  length: number;
}

/** Arcs d'un anneau : une part nulle n'a pas d'arc ; la somme des longueurs vaut 100 (ou 0 sans total). */
export function donutArcs(slices: readonly Pick<ChartSlice, "key" | "value">[]): DonutArc[] {
  const total = slices.reduce((sum, s) => sum + (s.value > 0 ? s.value : 0), 0);
  if (!(total > 0)) return [];
  let start = 0;
  const arcs: DonutArc[] = [];
  for (const s of slices) {
    if (!(s.value > 0)) continue;
    const length = (s.value / total) * 100;
    arcs.push({ key: s.key, value: s.value, start, length });
    start += length;
  }
  return arcs;
}

// ───────────── Texte lu par les lecteurs d'écran ─────────────

export interface ChartText { language: string; locale: string; money: (n: number) => string }

/** Description d'un graphique en une phrase, valeurs exactes comprises (le dessin lui-même est masqué aux lecteurs d'écran). */
export function chartSummary(chart: HomeChart, ctx: ChartText): string {
  const title = pickText(chart.title, ctx.language);
  const fmt = (v: number) => formatChartValue(chart.format, v, ctx.money, ctx.locale);
  if (chart.kind === "bars") {
    const series = chart.series ?? [];
    const parts = (chart.points ?? []).map((p) => `${fullAxisLabel(chart.unit, p.key, ctx.locale)} ${p.values.map((v, i) => (series.length > 1 ? `${pickText(series[i]?.label, ctx.language)} ${fmt(v)}` : fmt(v))).join(", ")}`);
    return `${title} : ${parts.join(" ; ")}`;
  }
  // Anneau, segments, classement et avancement : une part = un nom et une valeur (pour l'avancement, la valeur est le pourcentage atteint).
  const parts = (chart.slices ?? []).map((s) => `${sliceName(s, ctx.language)} ${fmt(s.value)}`);
  return `${title} : ${parts.join(" ; ")}`;
}
