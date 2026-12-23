"use client";
import React from "react";
import Link from "next/link";
import type { KpiContext } from "@/components/dashboard/KpiTile";
import {
  type ChartSlice, type HomeChart, DONUT_RADIUS, PRIMARY_COLOR, TONE_COLOR, axisLabel, barHeight, barScale, chartSummary, compactChartValue, donutArcs,
  formatChartValue, fullAxisLabel, rankColors, seriesColors, sharePercent, sliceColors, sliceName,
} from "@/lib/homeCharts";
import { pickText } from "@/lib/homeOverview";

// Dessins sans bibliothèque (HTML + CSS ; SVG seulement pour les arcs de l'anneau) : tous les textes (valeurs, libellés, légendes) sont du
// vrai texte HTML de 11 px au moins, lisible par les lecteurs d'écran et testable. Les tailles qui dépendent des données passent par de
// petites fonctions qui renvoient un style, jamais par du style en ligne écrit à la main.

const TX: Record<string, { empty: string; unavailable: string; unavailableHint: string; total: string }> = {
  fr: { empty: "Pas encore de données", unavailable: "Graphique indisponible", unavailableHint: "Le reste de la page n'est pas touché. Utilisez « Actualiser » pour réessayer.", total: "Total" },
  en: { empty: "No data yet", unavailable: "Chart unavailable", unavailableHint: "The rest of the page is not affected. Use “Refresh” to try again.", total: "Total" },
  es: { empty: "Aún no hay datos", unavailable: "Gráfico no disponible", unavailableHint: "El resto de la página no se ve afectado. Use «Actualizar» para reintentar.", total: "Total" },
};

/** Hauteur de la zone des barres (de la valeur la plus basse à la plus haute), et marge réservée aux valeurs écrites au-dessus ou au-dessous. */
const PLOT = 92;
const ROOM = 16;

const heightBox = (px: number): React.CSSProperties => ({ height: `${px}px` });
const barBox = (px: number, color: string): React.CSSProperties => ({ height: `${px}px`, background: color });
const swatchBox = (color: string): React.CSSProperties => ({ background: color });
const fillBox = (percent: number, color: string): React.CSSProperties => ({ width: `${Math.max(0, Math.min(100, percent))}%`, background: color });
const arcStyle = (color: string): React.CSSProperties => ({ stroke: color });

const TEXT_SECONDARY = "text-[var(--theme-text-secondary)]";
/** Fond d'une piste (anneau, segments, classement, avancement) : assez marqué pour qu'on voie où la barre s'arrête, en thème clair comme en sombre. */
const TRACK = "bg-[color-mix(in_srgb,var(--theme-text-secondary)_18%,transparent)]";
const TRACK_STROKE = "color-mix(in srgb, var(--theme-text-secondary) 18%, transparent)";
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)]";
const RANK_BADGE = "flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--theme-primary)_14%,transparent)] text-[11px] font-bold text-[var(--theme-primary)]";

interface Props { chart: HomeChart; ctx: KpiContext }

// ───────────── Barres (1 ou 2 séries, valeurs négatives sous la ligne zéro) ─────────────

function BarsChart({ chart, ctx }: Props) {
  const series = chart.series ?? [];
  const colors = seriesColors(series);
  const points = chart.points ?? [];
  const { scale, above, below } = barScale(points.flatMap((p) => p.values), PLOT);
  /** Une série et peu de tranches : la valeur s'écrit au-dessus de chaque barre ; avec deux séries, elle reste dans l'infobulle et la légende. */
  const labelled = series.length === 1 && points.length <= 7;
  const exact = (v: number) => formatChartValue(chart.format, v, ctx.money, ctx.locale);
  const compact = (v: number) => compactChartValue(chart.format, v, ctx.locale);
  const totals = series.map((_, i) => points.reduce((sum, p) => sum + (p.values[i] ?? 0), 0));

  return (
    <div>
      <div role="img" aria-label={chartSummary(chart, ctx)} className="flex gap-1 overflow-hidden sm:gap-1.5">
        {points.map((p) => (
          <div key={p.key} data-bar-col={p.key} className="flex min-w-0 flex-1 flex-col">
            <div aria-hidden="true" className="flex items-end justify-center gap-0.5 border-b border-[var(--theme-border)]" style={heightBox(above + ROOM)}>
              {p.values.map((v, i) => v < 0 ? null : (
                <div
                  key={i}
                  data-bar
                  data-series={i}
                  data-value={v}
                  title={`${fullAxisLabel(chart.unit, p.key, ctx.locale)} · ${pickText(series[i]?.label, ctx.language)} : ${exact(v)}`}
                  className="flex min-w-0 flex-1 flex-col items-center justify-end"
                >
                  {labelled && v !== 0 && <span className={`whitespace-nowrap text-[11px] font-semibold leading-4 tabular-nums ${TEXT_SECONDARY}`}>{compact(v)}</span>}
                  <div className={`w-full rounded-t-[4px] ${series.length > 1 ? "max-w-[14px]" : "max-w-[22px]"}`} style={barBox(v === 0 ? 2 : barHeight(v, scale), v === 0 ? "var(--theme-border)" : colors[i])} />
                </div>
              ))}
            </div>
            {below > 0 && (
              <div aria-hidden="true" className="flex items-start justify-center gap-0.5" style={heightBox(below + ROOM)}>
                {p.values.map((v, i) => v >= 0 ? null : (
                  <div
                    key={i}
                    data-bar
                    data-series={i}
                    data-value={v}
                    title={`${fullAxisLabel(chart.unit, p.key, ctx.locale)} · ${pickText(series[i]?.label, ctx.language)} : ${exact(v)}`}
                    className="flex min-w-0 flex-1 flex-col items-center justify-start"
                  >
                    <div className="w-full max-w-[22px] rounded-b-[4px]" style={barBox(barHeight(v, scale), TONE_COLOR.bad)} />
                    {labelled && <span className={`whitespace-nowrap text-[11px] font-semibold leading-4 tabular-nums ${TEXT_SECONDARY}`}>{compact(v)}</span>}
                  </div>
                ))}
              </div>
            )}
            <span aria-hidden="true" className={`mt-1 block truncate text-center text-[11px] ${TEXT_SECONDARY}`}>{axisLabel(chart.unit, p.key, ctx.locale, ctx.language)}</span>
          </div>
        ))}
      </div>
      <ul className="m-0 mt-2.5 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[11px]">
        {series.map((s, i) => (
          <li key={i} data-series-total={i} data-value={totals[i]} className="inline-flex min-w-0 items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={swatchBox(colors[i])} />
            <span className={TEXT_SECONDARY}>{pickText(s.label, ctx.language)}</span>
            <span className="font-bold tabular-nums">{exact(totals[i])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ───────────── Légende d'une répartition (anneau, segments) ─────────────

function Legend({ chart, ctx, colors }: Props & { colors: string[] }) {
  const total = chart.total ?? 0;
  return (
    <ul className="m-0 flex min-w-0 flex-1 list-none flex-col gap-1.5 p-0">
      {(chart.slices ?? []).map((s, i) => (
        <li key={`${s.key ?? "others"}-${i}`} data-slice={s.key ?? "others"} data-value={s.value} className="flex min-w-0 items-center gap-1.5 text-xs">
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={swatchBox(colors[i])} />
          <span className="min-w-0 flex-1 truncate" title={sliceName(s, ctx.language)}>{sliceName(s, ctx.language)}</span>
          <span className="shrink-0 font-bold tabular-nums" title={formatChartValue(chart.format, s.value, ctx.money, ctx.locale)}>{compactChartValue(chart.format, s.value, ctx.locale)}</span>
          <span className={`w-9 shrink-0 text-right text-[11px] tabular-nums ${TEXT_SECONDARY}`}>{sharePercent(s.value, total)} %</span>
        </li>
      ))}
    </ul>
  );
}

// ───────────── Anneau ─────────────

function DonutChart({ chart, ctx }: Props) {
  const slices = chart.slices ?? [];
  const colors = sliceColors(slices);
  const arcs = donutArcs(slices);
  // Un petit blanc entre deux arcs (sauf pour un arc unique, qui fait le tour entier).
  const gap = arcs.length > 1 ? 0.8 : 0;
  const colorByKey = new Map(slices.map((s, i) => [s.key, colors[i]] as const));
  const tx = TX[ctx.language] || TX.fr;
  return (
    <div className="flex items-center gap-3.5">
      <div aria-hidden="true" className="relative h-[92px] w-[92px] shrink-0">
        <svg viewBox="0 0 42 42" className="h-full w-full" focusable="false">
          <circle cx="21" cy="21" r={DONUT_RADIUS} fill="none" strokeWidth="5.5" style={arcStyle(TRACK_STROKE)} />
          {arcs.map((arc) => {
            const dash = Math.max(0.6, arc.length - gap);
            return (
              <circle
                key={arc.key ?? "others"}
                data-arc={arc.key ?? "others"}
                data-value={arc.value}
                cx="21"
                cy="21"
                r={DONUT_RADIUS}
                fill="none"
                strokeWidth="5.5"
                strokeDasharray={`${dash} ${100 - dash}`}
                strokeDashoffset={25 - arc.start - gap / 2}
                style={arcStyle(colorByKey.get(arc.key) ?? colors[0])}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
          <span data-donut-total={chart.total ?? 0} className="max-w-[56px] truncate text-[13px] font-extrabold tabular-nums">{compactChartValue(chart.format, chart.total ?? 0, ctx.locale)}</span>
          <span className={`text-[11px] ${TEXT_SECONDARY}`}>{tx.total}</span>
        </div>
      </div>
      <Legend chart={chart} ctx={ctx} colors={colors} />
    </div>
  );
}

// ───────────── Segments (barre empilée) ─────────────

function SegmentsChart({ chart, ctx }: Props) {
  const slices = chart.slices ?? [];
  const colors = sliceColors(slices);
  const total = chart.total ?? 0;
  const tx = TX[ctx.language] || TX.fr;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className={`text-[11px] ${TEXT_SECONDARY}`}>{tx.total}</span>
        <span data-segments-total={total} className="text-[15px] font-extrabold tabular-nums" title={formatChartValue(chart.format, total, ctx.money, ctx.locale)}>
          {chart.format === "money" ? compactChartValue(chart.format, total, ctx.locale) : formatChartValue(chart.format, total, ctx.money, ctx.locale)}
        </span>
      </div>
      <div aria-hidden="true" className={`flex h-3.5 w-full overflow-hidden rounded-full ${TRACK}`}>
        {slices.map((s, i) => s.value > 0 && (
          <div key={`${s.key ?? "others"}-${i}`} data-segment={s.key ?? "others"} data-value={s.value} className="h-full border-r border-[var(--theme-surface)] last:border-r-0" style={fillBox((s.value / total) * 100, colors[i])} />
        ))}
      </div>
      <div className="mt-2.5 flex"><Legend chart={chart} ctx={ctx} colors={colors} /></div>
    </div>
  );
}

// ───────────── Classement (barres horizontales) ─────────────

function RankChart({ chart, ctx }: Props) {
  const slices = chart.slices ?? [];
  const colors = rankColors(slices);
  const max = Math.max(0, ...slices.map((s) => s.value));
  return (
    <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
      {slices.map((s, i) => (
        <li key={`${s.key ?? "others"}-${i}`} data-slice={s.key ?? "others"} data-value={s.value}>
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="flex min-w-0 items-center gap-2"><span className={RANK_BADGE}>{i + 1}</span><span className="truncate" title={sliceName(s, ctx.language)}>{sliceName(s, ctx.language)}</span></span>
            <span className="shrink-0 font-bold tabular-nums">{formatChartValue(chart.format, s.value, ctx.money, ctx.locale)}</span>
          </div>
          <div aria-hidden="true" className={`mt-1 h-1.5 overflow-hidden rounded-full ${TRACK}`}>
            <div className="h-full rounded-full" style={fillBox(max > 0 ? Math.max(3, (s.value / max) * 100) : 0, colors[i])} />
          </div>
        </li>
      ))}
    </ol>
  );
}

// ───────────── Avancement (objectifs) ─────────────

function progressDetail(s: ChartSlice, ctx: KpiContext): string {
  const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString(ctx.locale, { maximumFractionDigits: 2 }));
  return `${num(s.current)} / ${num(s.target)}${s.unit ? ` ${s.unit}` : ""}`;
}

function ProgressChart({ chart, ctx }: Props) {
  const slices = chart.slices ?? [];
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {slices.map((s, i) => (
        <li key={`${s.key ?? "none"}-${i}`} data-slice={s.key ?? "none"} data-value={s.value}>
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="min-w-0 truncate font-semibold" title={sliceName(s, ctx.language)}>{sliceName(s, ctx.language)}</span>
            <span className="shrink-0 font-bold tabular-nums">{formatChartValue("percent", s.value, ctx.money, ctx.locale)}</span>
          </div>
          <div aria-hidden="true" className={`mt-1 h-2 overflow-hidden rounded-full ${TRACK}`}>
            <div className="h-full rounded-full" style={fillBox(s.value, s.value >= 100 ? TONE_COLOR.good : PRIMARY_COLOR)} />
          </div>
          <div className={`mt-0.5 text-[11px] tabular-nums ${TEXT_SECONDARY}`}>{progressDetail(s, ctx)}</div>
        </li>
      ))}
    </ul>
  );
}

// ───────────── Cadre commun ─────────────

function Notice({ state, ctx }: { state: "empty" | "unavailable"; ctx: KpiContext }) {
  const tx = TX[ctx.language] || TX.fr;
  return (
    <div data-chart-notice={state} role={state === "unavailable" ? "status" : undefined} className={`flex min-h-[92px] flex-col items-center justify-center gap-0.5 rounded-lg bg-[var(--theme-surface-hover)] px-3 py-3 text-center text-xs ${TEXT_SECONDARY}`}>
      <span className="font-semibold">{state === "empty" ? tx.empty : tx.unavailable}</span>
      {state === "unavailable" && <span className="text-[11px]">{tx.unavailableHint}</span>}
    </div>
  );
}

/** Séparation d'un graphique et de ce qui le précède dans la carte : un trait fin (plus de cadre dans le cadre), et un trait vertical entre deux graphiques côte à côte. */
const ZONE = "min-w-0 border-t border-[var(--theme-border)] px-4 pb-4 pt-2.5 sm:[&:nth-child(even)]:border-s";

/** Emplacement gris pendant la lecture des graphiques (hauteur proche d'un vrai graphique : la carte ne saute presque pas quand il arrive). */
export function ChartSkeleton() {
  return (
    <div aria-hidden="true" data-chart-skeleton className={ZONE}>
      <div className="h-[150px] animate-pulse rounded-xl bg-[var(--theme-surface-hover)]" />
    </div>
  );
}

/**
 * Un graphique d'une page de module, dans la carte du module : barres, anneau, segments, classement ou avancement selon les données.
 * `data-chart` : identifiant du graphique ; `data-chart-state` : « ready », « empty » (rien à tracer) ou « unavailable » (lecture échouée :
 * seul ce graphique le dit, le reste de la page est intact). Le titre est un lien vers la page qui contient les données.
 * Pas de cadre propre : la carte du module le sépare du reste par un trait fin ; deux graphiques d'un même module se posent côte à côte
 * (carte large) ou l'un sous l'autre (téléphone).
 */
export default function ModuleChart({ chart, ctx }: Props) {
  const state = chart.unavailable ? "unavailable" : chart.empty ? "empty" : "ready";
  const titleId = `ix-chart-${chart.id}`;
  return (
    <section
      data-chart={chart.id}
      data-chart-kind={chart.kind}
      data-chart-entry={chart.entry}
      data-chart-state={state}
      aria-labelledby={titleId}
      className={ZONE}
    >
      <Link
        id={titleId}
        href={chart.href}
        prefetch={false}
        data-chart-link={chart.id}
        className={`inline-flex min-h-[32px] max-w-full items-center text-xs font-bold text-[var(--theme-text)] no-underline hover:text-[var(--theme-primary)] ${FOCUS}`}
      >
        <span className="truncate">{pickText(chart.title, ctx.language)}</span>
      </Link>
      <p className={`m-0 mb-2.5 text-[11px] leading-snug ${TEXT_SECONDARY}`}>{pickText(chart.hint, ctx.language)}</p>
      {state !== "ready" ? <Notice state={state} ctx={ctx} /> : (
        chart.kind === "bars" ? <BarsChart chart={chart} ctx={ctx} />
          : chart.kind === "donut" ? <DonutChart chart={chart} ctx={ctx} />
            : chart.kind === "segments" ? <SegmentsChart chart={chart} ctx={ctx} />
              : chart.kind === "hbars" ? <RankChart chart={chart} ctx={ctx} />
                : <ProgressChart chart={chart} ctx={ctx} />
      )}
    </section>
  );
}
