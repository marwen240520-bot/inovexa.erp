"use client";
import React from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, ErrorBox, Loading, Page, useLoad, useRequireAuth } from "@/components/erp/kit";
import { SectorDashboardView } from "@/components/erp/SectorDashboard";
import { SectorPackInfo, pick, sectorApi } from "@/lib/sectorModules";

const TX: Record<string, Record<string, string>> = {
  fr: { modules: "Modules du métier", open: "Ouvrir" },
  en: { modules: "Sector modules", open: "Open" },
  es: { modules: "Módulos del sector", open: "Abrir" },
};

/** Tableau de bord du secteur de la société : « Inovexa ERP Industrie », « Inovexa ERP Commerce »… */
export default function SectorHomePage() {
  useRequireAuth();
  const { language } = useLanguage();
  const tx = TX[language] || TX.fr;
  const { data: pack, error, loading, reload } = useLoad<SectorPackInfo>(() => sectorApi.pack(), []);
  const { data: alerts } = useLoad(() => sectorApi.alerts(), []);

  if (loading && !pack) return <Page title="…"><Loading /></Page>;
  if (error && !pack) return <Page title="…"><ErrorBox message={error} onRetry={reload} /></Page>;
  if (!pack) return null;

  return (
    <Page title={pick(pack.edition, language)} subtitle={pick(pack.tagline, language)}>
      <div className="flex flex-col gap-[18px]">
        {alerts && alerts.items.length > 0 && (
          <Card title={`${language === "en" ? "Alerts" : language === "es" ? "Alertas" : "Alertes"} (${alerts.total})`}>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {alerts.items.map((a) => (
                <li key={a.id}>
                  <Link href={a.href} className={`text-sm no-underline ${a.severity === "bad" ? "text-red-600" : "text-amber-600"}`}>
                    <strong>{a.count}</strong> · {pick(a.label, language)} →
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Card title={tx.modules}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5">
            {pack.modules.map((m) => (
              <Link key={m.key} href={`/dashboard/sector/${m.key}`} className="block rounded-[10px] border border-[var(--theme-border)] bg-[var(--theme-surface)] px-3 py-2.5 text-[var(--theme-text)] no-underline">
                <div className="text-sm font-bold">{pick(m.label, language)}</div>
                <div className="mt-0.5 text-xs text-[var(--theme-text-secondary)]">{tx.open} →</div>
              </Link>
            ))}
          </div>
        </Card>
        <SectorDashboardView />
      </div>
    </Page>
  );
}
