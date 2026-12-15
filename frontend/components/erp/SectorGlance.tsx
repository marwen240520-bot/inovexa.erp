"use client";
import React from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { SectorDashboardView } from "@/components/erp/SectorDashboard";
import { SectorDashboard, pick, sectorApi } from "@/lib/sectorModules";
import { useLoad } from "@/components/erp/kit";

const TX: Record<string, string> = { fr: "Voir tout le tableau de bord du métier", en: "Open the full sector dashboard", es: "Abrir el panel completo del sector" };

/**
 * Bloc du tableau de bord général : nom de l'édition du secteur + indicateurs du métier.
 * Discret en cas de souci (serveur ancien, droits) : rien ne s'affiche plutôt qu'une erreur au milieu de la page.
 */
export default function SectorGlance({ isMobile }: { isMobile?: boolean }) {
  const { language } = useLanguage();
  const { data } = useLoad<SectorDashboard | null>(() => sectorApi.dashboard().catch(() => null), []);
  if (!data) return null;
  return (
    <section className={isMobile ? "mb-4" : "mb-6"}>
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={`m-0 font-bold ${isMobile ? "text-base" : "text-lg"}`}>{pick(data.edition, language)}</h2>
        <Link href="/dashboard/sector" className="text-[13px] font-semibold text-[var(--theme-primary,#4f46e5)] no-underline">{TX[language] || TX.fr} →</Link>
      </div>
      <SectorDashboardView compact initial={data} />
    </section>
  );
}
