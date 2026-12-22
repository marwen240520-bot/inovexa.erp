"use client";
import React from "react";
import { useLanguage } from "@/contexts/LanguageContext";

/** Les deux affichages de l'accueil sur ordinateur : modules + tableau de bord du métier, ou la vue générale de l'entreprise. */
export type HomeView = "home" | "general";

const TX: Record<string, { label: string; home: string; general: string }> = {
  fr: { label: "Affichage de l'accueil", home: "Accueil", general: "Vue générale" },
  en: { label: "Home display", home: "Home", general: "Overview" },
  es: { label: "Vista de inicio", home: "Inicio", general: "Resumen" },
};

const VIEWS: HomeView[] = ["home", "general"];

/**
 * Sur ordinateur, l'accueil montre d'abord les modules et le tableau de bord du métier. La vue générale (ventes, achats,
 * stock, graphiques, activités récentes) reste à un clic d'ici : rien n'est retiré, on choisit ce qu'on regarde.
 */
export default function HomeViewSwitch({ view, onChange }: { view: HomeView; onChange: (view: HomeView) => void }) {
  const { language } = useLanguage();
  const tx = TX[language] || TX.fr;
  return (
    <div className="mb-4 flex justify-end">
      <div role="group" aria-label={tx.label} className="inline-flex gap-1 rounded-full border border-[var(--theme-border)] bg-[var(--theme-surface)] p-1">
        {VIEWS.map((v) => (
          <button
            key={v}
            type="button"
            data-view={v}
            aria-pressed={view === v}
            onClick={() => onChange(v)}
            className={`cursor-pointer rounded-full border-0 px-4 py-1.5 text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)] ${
              view === v
                ? "bg-[var(--theme-primary)] text-white"
                : "bg-transparent text-[var(--theme-text-secondary)] hover:text-[var(--theme-text)]"
            }`}
          >
            {tx[v]}
          </button>
        ))}
      </div>
    </div>
  );
}
