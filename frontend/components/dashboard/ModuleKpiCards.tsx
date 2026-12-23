"use client";
import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { CLIENT_MODULES, ICONS, buildSections, getCachedUser, navLabel, subscribeNavCache } from "@/components/Sidebar";
import { type HomeKpi, LEAD_COUNT, splitLead } from "@/lib/homeOverview";
import type { HomeChart } from "@/lib/homeCharts";
import { type KpiContext, renderKpi } from "@/components/dashboard/KpiTile";
import ModuleChart, { ChartSkeleton } from "@/components/dashboard/ModuleChart";

const TX: Record<string, {
  title: string; count: (n: number, m: number) => string; charts: (n: number) => string; expandAll: string; collapseAll: string; more: (n: number) => string; less: string;
  chartsFailed: string; retry: string;
}> = {
  fr: {
    title: "Indicateurs de vos modules", count: (n, m) => `${n} indicateurs · ${m} modules`, charts: (n) => `${n} graphique${n > 1 ? "s" : ""}`, expandAll: "Tout déplier", collapseAll: "Tout replier",
    more: (n) => `Tous les indicateurs (${n})`, less: "Réduire", chartsFailed: "Les graphiques n'ont pas pu être chargés. Les indicateurs ci-dessous sont à jour.", retry: "Réessayer",
  },
  en: {
    title: "Your modules' indicators", count: (n, m) => `${n} indicators · ${m} modules`, charts: (n) => `${n} chart${n > 1 ? "s" : ""}`, expandAll: "Expand all", collapseAll: "Collapse all",
    more: (n) => `All indicators (${n})`, less: "Show less", chartsFailed: "The charts could not be loaded. The indicators below are up to date.", retry: "Retry",
  },
  es: {
    title: "Indicadores de sus módulos", count: (n, m) => `${n} indicadores · ${m} módulos`, charts: (n) => `${n} gráfico${n > 1 ? "s" : ""}`, expandAll: "Desplegar todo", collapseAll: "Contraer todo",
    more: (n) => `Todos los indicadores (${n})`, less: "Mostrar menos", chartsFailed: "No se pudieron cargar los gráficos. Los indicadores siguientes están al día.", retry: "Reintentar",
  },
};

/** Lecture des graphiques : « loading » (emplacements gris), « ready » (dessins) ou « error » (message avec « Réessayer », les chiffres restent). */
export type ChartsState = "loading" | "ready" | "error";

/** Rubriques du menu qui regroupent des modules (le métier a son propre bloc, le compte n'a pas d'indicateur). Même ordre que la barre latérale. */
const GROUPS = buildSections(CLIENT_MODULES).groups.filter((g) => g.id !== "sector" && g.id !== "account");

const TOGGLE = "inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--theme-border)] bg-transparent px-3 text-xs font-semibold text-[var(--theme-text-secondary)] transition-colors hover:border-[var(--theme-primary)] hover:text-[var(--theme-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)]";

/**
 * Un bloc par module ouvert de la société (rangés par rubrique, dans l'ordre de la barre latérale) : les deux indicateurs principaux
 * du module, puis tous les autres — un au moins par page du module — derrière « Tous les indicateurs », replié au chargement.
 * Entre les deux : le ou les graphiques du module (barres, anneau, segments, classement ou avancement), lus à part pour que les chiffres
 * s'affichent d'abord. Les modules fermés n'ont pas de bloc, et un indicateur ou un graphique que la personne n'a pas le droit de lire
 * n'est jamais envoyé par le serveur.
 */
export default function ModuleKpiCards({ byEntry, ctx, charts, chartsState, onRetryCharts }: {
  byEntry: Map<string, HomeKpi[]>;
  ctx: KpiContext;
  charts: Map<string, HomeChart[]>;
  chartsState: ChartsState;
  onRetryCharts: () => void;
}) {
  const { t, language } = useLanguage();
  const tx = TX[language] || TX.fr;
  const user = useSyncExternalStore(subscribeNavCache, getCachedUser, () => null);
  const sector = user?.sector ?? null;
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());

  const groups = useMemo(
    () => GROUPS.map((g) => ({ ...g, items: g.items.filter((item) => byEntry.has(item.id)) })).filter((g) => g.items.length > 0),
    [byEntry],
  );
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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id="ix-modules-title" className="m-0 text-sm font-bold text-[var(--theme-text-secondary)]">{tx.title}</h2>
          <p className="m-0 mt-0.5 text-xs text-[var(--theme-text-secondary)]">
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
        <div role="status" data-charts-error className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--theme-border)] bg-[var(--theme-surface-hover)] px-3.5 py-2 text-xs text-[var(--theme-text-secondary)]">
          <span className="min-w-0">{tx.chartsFailed}</span>
          <button type="button" data-action="retry-charts" onClick={onRetryCharts} className={TOGGLE}>{tx.retry}</button>
        </div>
      )}

      <div className="flex flex-col gap-5">
        {groups.map((group) => (
          <div key={group.id} data-group={group.id}>
            <h3 className="m-0 mb-2 px-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--theme-text-secondary)]">
              {navLabel(group.label, language, t, sector)}
            </h3>
            <div className="grid grid-cols-1 items-start gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {group.items.map((item) => {
                const list = byEntry.get(item.id) ?? [];
                const { lead, rest } = splitLead(list);
                const isOpen = open.has(item.id);
                const entryCharts = charts.get(item.id) ?? [];
                return (
                  <article key={item.id} data-entry={item.id} className="flex min-w-0 flex-col rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface)] p-3.5">
                    <header className="mb-2.5 flex items-center gap-2.5">
                      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[color-mix(in_srgb,var(--theme-primary)_12%,transparent)] text-[var(--theme-primary)] [&_svg]:h-[18px] [&_svg]:w-[18px]">
                        {ICONS[item.iconKey] ?? ICONS.dashboard}
                      </span>
                      <h4 className="m-0 min-w-0 flex-1 text-sm font-bold">
                        <Link href={item.path} prefetch={false} data-entry-link={item.id} className="block truncate py-3 text-[var(--theme-text)] sm:py-1.5 no-underline hover:text-[var(--theme-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)]">
                          {navLabel(item.label, language, t, sector)}
                        </Link>
                      </h4>
                      <span className="shrink-0 rounded-full bg-[var(--theme-surface-hover)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--theme-text-secondary)]">{list.length}</span>
                    </header>

                    <div className={`grid gap-2 ${lead.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>{lead.map((k) => renderKpi(k, ctx))}</div>

                    {chartsState === "loading" && <ChartSkeleton />}
                    {chartsState === "ready" && entryCharts.map((chart) => <ModuleChart key={chart.id} chart={chart} ctx={ctx} />)}

                    {rest.length > 0 && (
                      <div>
                        <button
                          type="button"
                          data-kpi-toggle={item.id}
                          aria-expanded={isOpen}
                          aria-controls={`ix-kpis-${item.id}`}
                          onClick={() => toggle(item.id)}
                          className="mt-3 inline-flex min-h-[36px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-1 text-xs font-semibold text-[var(--theme-primary)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)]"
                        >
                          <span>{isOpen ? tx.less : tx.more(list.length)}</span>
                          <span aria-hidden="true" className={`flex transition-transform [&_svg]:h-4 [&_svg]:w-4 ${isOpen ? "rotate-180" : ""}`}>{ICONS.chevron}</span>
                        </button>
                        <div id={`ix-kpis-${item.id}`} hidden={!isOpen}>
                          <div className="mt-1 grid grid-cols-2 gap-2">{rest.map((k) => renderKpi(k, ctx))}</div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
