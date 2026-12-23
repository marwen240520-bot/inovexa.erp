"use client";
import React from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { HomeKpi } from "@/lib/homeOverview";
import type { HomeChart } from "@/lib/homeCharts";
import { ANCHOR, SPARK_CHART, sparkSeries } from "@/lib/homeLayout";
import { type KpiContext, type KpiSpark, renderKpi } from "@/components/dashboard/KpiTile";
import type { ChartsState } from "@/components/dashboard/ModuleKpiCards";
import { SCROLL_MARGIN, SECTION_TITLE } from "@/components/dashboard/styles";

const TX: Record<string, { title: string }> = {
  fr: { title: "Vue d'ensemble" },
  en: { title: "Overview" },
  es: { title: "Resumen" },
};

/**
 * La courbe d'un chiffre clé : celle du graphique mensuel du même module (chiffre d'affaires, achats, résultat). « pending » tant que les
 * graphiques se lisent (la place est réservée, la tuile ne saute pas), rien si le graphique est vide, absent ou en panne.
 */
function sparkFor(k: HomeKpi, charts: readonly HomeChart[], state: ChartsState): KpiSpark {
  if (!SPARK_CHART[k.id]) return undefined;
  if (state === "loading") return "pending";
  if (state === "error") return null;
  return sparkSeries(k.id, charts);
}

/** Les chiffres clés de l'entreprise (4 au plus) : les premiers disponibles parmi les modules ouverts de la société. */
export default function HeadlineBand({ kpis, ctx, charts, chartsState }: { kpis: HomeKpi[]; ctx: KpiContext; charts: readonly HomeChart[]; chartsState: ChartsState }) {
  const { language } = useLanguage();
  const tx = TX[language] || TX.fr;
  if (kpis.length === 0) return null;
  return (
    <section id={ANCHOR.overview} data-section="headline" aria-labelledby="ix-headline-title" className={SCROLL_MARGIN}>
      <h2 id="ix-headline-title" className={`${SECTION_TITLE} mb-3`}>{tx.title}</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{kpis.map((k) => renderKpi(k, ctx, "headline", sparkFor(k, charts, chartsState)))}</div>
    </section>
  );
}
