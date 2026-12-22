"use client";
import React from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { SectorDashboardView } from "@/components/erp/SectorDashboard";
import { SectorDashboard, pick, sectorApi } from "@/lib/sectorModules";
import { Loading, useLoad } from "@/components/erp/kit";

const TX: Record<string, string> = { fr: "Voir tout le tableau de bord du métier", en: "Open the full sector dashboard", es: "Abrir el panel completo del sector" };
// Accueil du bureau : le tableau de bord du métier est affiché en entier, le lien mène aux alertes et aux modules du métier.
const TX_MODULES: Record<string, string> = { fr: "Modules et alertes du métier", en: "Sector modules and alerts", es: "Módulos y alertas del sector" };

/**
 * Bloc du tableau de bord général : nom de l'édition du secteur + indicateurs du métier.
 * `full` : le tableau de bord du métier en entier (tendance sur 6 mois, répartition, échéances dépassées, dernières saisies),
 * comme sur l'accueil du bureau, après la grille des modules.
 * Discret en cas de souci (serveur ancien, droits) : rien ne s'affiche plutôt qu'une erreur au milieu de la page.
 */
export default function SectorGlance({ isMobile, full = false }: { isMobile?: boolean; full?: boolean }) {
  const { language } = useLanguage();
  const { data, loading } = useLoad<SectorDashboard | null>(() => sectorApi.dashboard().catch(() => null), []);
  if (!data) return full && loading ? <section className="mb-6"><Loading /></section> : null;
  return (
    <section className={isMobile ? "mb-4" : "mb-6"}>
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={`m-0 font-bold ${isMobile ? "text-base" : "text-lg"}`}>{pick(data.edition, language)}</h2>
        <Link href="/dashboard/sector" className="m-tap text-[13px] font-semibold text-[var(--theme-primary,#4f46e5)] no-underline">
          {(full ? TX_MODULES : TX)[language] || (full ? TX_MODULES : TX).fr} →
        </Link>
      </div>
      <SectorDashboardView compact={!full} initial={data} />
    </section>
  );
}
