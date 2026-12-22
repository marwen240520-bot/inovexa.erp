"use client";
import React from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { HomeKpi } from "@/lib/homeOverview";
import { type KpiContext, renderKpi } from "@/components/dashboard/KpiTile";

const TX: Record<string, { title: string }> = {
  fr: { title: "Vue d'ensemble" },
  en: { title: "Overview" },
  es: { title: "Resumen" },
};

/** Les chiffres clés de l'entreprise (4 au plus) : les premiers disponibles parmi les modules ouverts de la société. */
export default function HeadlineBand({ kpis, ctx }: { kpis: HomeKpi[]; ctx: KpiContext }) {
  const { language } = useLanguage();
  const tx = TX[language] || TX.fr;
  if (kpis.length === 0) return null;
  return (
    <section data-section="headline" aria-labelledby="ix-headline-title">
      <h2 id="ix-headline-title" className="m-0 mb-2.5 text-sm font-bold text-[var(--theme-text-secondary)]">{tx.title}</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{kpis.map((k) => renderKpi(k, ctx, "lg"))}</div>
    </section>
  );
}
