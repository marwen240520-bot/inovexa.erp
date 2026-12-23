"use client";
import React, { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { ICONS } from "@/components/Sidebar";
import { type HomeKpi, LEAD_COUNT, kpiDelta, splitLead } from "@/lib/homeOverview";
import type { HomeChart } from "@/lib/homeCharts";
import { groupAnchor, groupIconKey, isWideCard } from "@/lib/homeLayout";
import { type KpiContext, renderKpi } from "@/components/dashboard/KpiTile";
import ModuleChart, { ChartSkeleton } from "@/components/dashboard/ModuleChart";
import type { DashGroup, DashModule } from "@/components/dashboard/useModuleGroups";
import { CARD_SHADOW, FOCUS_RING, FOCUS_RING_INSET, SCROLL_MARGIN, SECTION_HINT, SECTION_TITLE } from "@/components/dashboard/styles";

const TX: Record<string, {
  title: string; count: (n: number, m: number) => string; charts: (n: number) => string; expandAll: string; collapseAll: string; more: (n: number) => string; less: string;
  chartsFailed: string; retry: string; modules: (n: number) => string;
}> = {
  fr: {
    title: "Indicateurs de vos modules", count: (n, m) => `${n} indicateurs · ${m} modules`, charts: (n) => `${n} graphique${n > 1 ? "s" : ""}`, expandAll: "Tout déplier", collapseAll: "Tout replier",
    more: (n) => `Tous les indicateurs (${n})`, less: "Réduire", chartsFailed: "Les graphiques n'ont pas pu être chargés. Les indicateurs ci-dessous sont à jour.", retry: "Réessayer",
    modules: (n) => `${n} module${n > 1 ? "s" : ""}`,
  },
  en: {
    title: "Your modules' indicators", count: (n, m) => `${n} indicators · ${m} modules`, charts: (n) => `${n} chart${n > 1 ? "s" : ""}`, expandAll: "Expand all", collapseAll: "Collapse all",
    more: (n) => `All indicators (${n})`, less: "Show less", chartsFailed: "The charts could not be loaded. The indicators below are up to date.", retry: "Retry",
    modules: (n) => `${n} module${n > 1 ? "s" : ""}`,
  },
  es: {
    title: "Indicadores de sus módulos", count: (n, m) => `${n} indicadores · ${m} módulos`, charts: (n) => `${n} gráfico${n > 1 ? "s" : ""}`, expandAll: "Desplegar todo", collapseAll: "Contraer todo",
    more: (n) => `Todos los indicadores (${n})`, less: "Mostrar menos", chartsFailed: "No se pudieron cargar los gráficos. Los indicadores siguientes están al día.", retry: "Reintentar",
    modules: (n) => `${n} módulo${n > 1 ? "s" : ""}`,
  },
};

/** Lecture des graphiques : « loading » (emplacements gris), « ready » (dessins) ou « error » (message avec « Réessayer », les chiffres restent). */
export type ChartsState = "loading" | "ready" | "error";

const TOGGLE = `inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--theme-border)] bg-[var(--theme-surface)] px-3 text-xs font-semibold text-[var(--theme-text-secondary)] transition-colors hover:border-[var(--theme-primary)] hover:text-[var(--theme-primary)] ${FOCUS_RING}`;

const ARROW = (
  <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 -translate-x-0.5 opacity-0 transition-[opacity,transform] group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
    <line x1="7" y1="17" x2="17" y2="7" />
    <polyline points="8 7 17 7 17 16" />
  </svg>
);

type Tx = (typeof TX)[string];

/**
 * Largeur d'une carte dans la rangée (les cartes passent à la ligne, et celles d'une rangée incomplète s'élargissent pour la remplir : plus de
 * colonne vide à droite) : une par ligne sur téléphone, deux dès « sm », trois dès « xl » ; une carte large (plusieurs graphiques) en vaut deux.
 * Une carte seule sur sa ligne ne dépasse pas la moitié de la largeur (un graphique de mille pixels de large ne se lit pas), sauf la carte large.
 * Les cartes d'une même rangée ont la même hauteur (étirées par la rangée) : les pieds de carte restent alignés.
 */
const CARD_WIDTH = "min-w-0 flex-[1_1_100%] sm:max-w-[calc(50%_-_0.5rem)] sm:flex-[1_1_calc(50%_-_0.5rem)] xl:flex-[1_1_calc(33.333%_-_0.68rem)]";
const CARD_WIDTH_WIDE = "min-w-0 flex-[1_1_100%] sm:flex-[2_1_100%] xl:flex-[2_1_calc(66.667%_-_0.34rem)]";

/**
 * La carte d'un module : son nom (lien vers sa page), ses deux indicateurs principaux, son ou ses graphiques, puis tous les autres
 * indicateurs derrière « Tous les indicateurs », replié au chargement. Les zones sont séparées par un trait fin (pas de cadre dans le
 * cadre) et le pied de la carte reste en bas : les cartes d'une même rangée ont la même hauteur et leurs pieds sont alignés.
 */
function ModuleCard({ item, list, charts, chartsState, ctx, isOpen, onToggle, tx }: {
  item: DashModule; list: HomeKpi[]; charts: HomeChart[]; chartsState: ChartsState; ctx: KpiContext; isOpen: boolean; onToggle: () => void; tx: Tx;
}) {
  const { lead, rest } = splitLead(list);
  // Un chiffre principal au moins a une évolution : tous gardent la ligne de l'évolution, pour que les valeurs soient alignées.
  const leadHasDelta = lead.some((k) => kpiDelta(k) !== null);
  const wide = chartsState === "ready" && isWideCard(charts.length);
  return (
    <article
      data-entry={item.id}
      className={`flex flex-col rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface)] ${CARD_SHADOW} transition-shadow hover:shadow-[0_8px_24px_-14px_rgba(16,24,40,.28)] ${wide ? CARD_WIDTH_WIDE : CARD_WIDTH}`}
    >
      <header className="flex items-center gap-3 px-4 pt-3.5">
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--theme-primary)_12%,transparent)] text-[var(--theme-primary)] [&_svg]:h-5 [&_svg]:w-5">
          {ICONS[item.iconKey] ?? ICONS.dashboard}
        </span>
        <h4 className="m-0 min-w-0 flex-1 text-[15px] font-bold">
          <Link
            href={item.path}
            prefetch={false}
            data-entry-link={item.id}
            className={`group flex items-center gap-1.5 py-3 text-[var(--theme-text)] no-underline hover:text-[var(--theme-primary)] sm:py-2 ${FOCUS_RING}`}
          >
            <span className="truncate">{item.name}</span>
            {ARROW}
          </Link>
        </h4>
      </header>

      <div className={`grid px-2 pb-3 pt-0.5 ${lead.length > 1 ? "grid-cols-[1fr_auto_1fr]" : "grid-cols-1"}`}>
        {lead.map((k, i) => (
          <React.Fragment key={k.id}>
            {i > 0 && <span aria-hidden="true" className={`mx-1 my-1.5 w-px bg-[var(--theme-border)] ${leadHasDelta ? "row-span-3" : "row-span-2"}`} />}
            {renderKpi(k, ctx, "plain", undefined, leadHasDelta)}
          </React.Fragment>
        ))}
      </div>

      {chartsState === "loading" && <div data-charts-zone><ChartSkeleton /></div>}
      {chartsState === "ready" && charts.length > 0 && (
        <div data-charts-zone className={wide ? "grid grid-cols-1 sm:grid-cols-2" : undefined}>
          {charts.map((chart) => <ModuleChart key={chart.id} chart={chart} ctx={ctx} />)}
        </div>
      )}

      {rest.length > 0 && (
        <div className="mt-auto">
          <button
            type="button"
            data-kpi-toggle={item.id}
            aria-expanded={isOpen}
            aria-controls={`ix-kpis-${item.id}`}
            onClick={onToggle}
            className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 border-0 border-t border-[var(--theme-border)] bg-transparent px-4 text-xs font-semibold text-[var(--theme-primary-text,var(--theme-primary))] transition-colors hover:bg-[var(--theme-surface-hover)] ${isOpen ? "" : "rounded-b-2xl"} ${FOCUS_RING_INSET}`}
          >
            <span>{isOpen ? tx.less : tx.more(list.length)}</span>
            <span aria-hidden="true" className={`flex transition-transform [&_svg]:h-4 [&_svg]:w-4 ${isOpen ? "rotate-180" : ""}`}>{ICONS.chevron}</span>
          </button>
          <div id={`ix-kpis-${item.id}`} hidden={!isOpen}>
            <div className="rounded-b-2xl border-t border-[var(--theme-border)] px-2 pb-2 pt-1">{rest.map((k) => renderKpi(k, ctx, "row"))}</div>
          </div>
        </div>
      )}
    </article>
  );
}

/**
 * Un bloc par module ouvert de la société (rangés par rubrique, dans l'ordre de la barre latérale) : les deux indicateurs principaux
 * du module, puis tous les autres — un au moins par page du module — derrière « Tous les indicateurs », replié au chargement.
 * Entre les deux : le ou les graphiques du module (barres, anneau, segments, classement ou avancement), lus à part pour que les chiffres
 * s'affichent d'abord. Les modules fermés n'ont pas de bloc, et un indicateur ou un graphique que la personne n'a pas le droit de lire
 * n'est jamais envoyé par le serveur. Chaque rubrique a son ancre (`#groupe-…`) : la barre du haut de la page y mène.
 */
export default function ModuleKpiCards({ groups, byEntry, ctx, charts, chartsState, onRetryCharts }: {
  groups: DashGroup[];
  byEntry: Map<string, HomeKpi[]>;
  ctx: KpiContext;
  charts: Map<string, HomeChart[]>;
  chartsState: ChartsState;
  onRetryCharts: () => void;
}) {
  const { language } = useLanguage();
  const tx = TX[language] || TX.fr;
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());

  const shown = groups.flatMap((g) => g.items);
  const total = shown.reduce((n, item) => n + (byEntry.get(item.id)?.length ?? 0), 0);
  const chartTotal = chartsState === "ready" ? shown.reduce((n, item) => n + (charts.get(item.id)?.length ?? 0), 0) : 0;
  const expandable = shown.filter((item) => (byEntry.get(item.id)?.length ?? 0) > LEAD_COUNT).map((item) => item.id);
  const allOpen = expandable.length > 0 && expandable.every((id) => open.has(id));

  if (shown.length === 0) return null;

  const toggle = (id: string) => setOpen((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  return (
    <section data-section="modules" aria-labelledby="ix-modules-title">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="ix-modules-title" className={SECTION_TITLE}>{tx.title}</h2>
          <p className={SECTION_HINT}>
            <span data-modules-count>{tx.count(total, shown.length)}</span>
            {chartTotal > 0 && <><span aria-hidden="true"> · </span><span data-charts-count={chartTotal}>{tx.charts(chartTotal)}</span></>}
          </p>
        </div>
        {expandable.length > 0 && (
          <button type="button" data-kpi-toggle="all" aria-pressed={allOpen} onClick={() => setOpen(allOpen ? new Set() : new Set(expandable))} className={TOGGLE}>
            {allOpen ? tx.collapseAll : tx.expandAll}
          </button>
        )}
      </div>

      {chartsState === "error" && (
        <div role="status" data-charts-error className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--theme-border)] bg-[var(--theme-surface-hover)] px-3.5 py-2 text-xs text-[var(--theme-text-secondary)]">
          <span className="min-w-0">{tx.chartsFailed}</span>
          <button type="button" data-action="retry-charts" onClick={onRetryCharts} className={TOGGLE}>{tx.retry}</button>
        </div>
      )}

      <div className="flex flex-col gap-9">
        {groups.map((group) => (
          <div key={group.id} id={groupAnchor(group.id)} data-group={group.id} className={SCROLL_MARGIN}>
            <div className="mb-3 flex items-center gap-2.5">
              <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--theme-primary)_10%,transparent)] text-[var(--theme-primary)] [&_svg]:h-4 [&_svg]:w-4">
                {ICONS[groupIconKey(group.id)] ?? ICONS.dashboard}
              </span>
              <h3 className="m-0 text-xs font-bold uppercase tracking-[0.08em] text-[var(--theme-text)]">{group.label}</h3>
              <span className="text-xs tabular-nums text-[var(--theme-text-secondary)]">{tx.modules(group.items.length)}</span>
              <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-[var(--theme-border)]" />
            </div>
            <div className="flex flex-wrap gap-4">
              {group.items.map((item) => (
                <ModuleCard
                  key={item.id}
                  item={item}
                  list={byEntry.get(item.id) ?? []}
                  charts={charts.get(item.id) ?? []}
                  chartsState={chartsState}
                  ctx={ctx}
                  isOpen={open.has(item.id)}
                  onToggle={() => toggle(item.id)}
                  tx={tx}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
