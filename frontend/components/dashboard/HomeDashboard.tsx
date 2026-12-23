"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, ErrorBox, moneyDT, useLoad } from "@/components/erp/kit";
import { ICONS } from "@/components/Sidebar";
import ActivitySection from "@/components/dashboard/ActivitySection";
import HeadlineBand from "@/components/dashboard/HeadlineBand";
import type { KpiContext } from "@/components/dashboard/KpiTile";
import MetierDashboard from "@/components/dashboard/MetierDashboard";
import ModuleKpiCards, { type ChartsState } from "@/components/dashboard/ModuleKpiCards";
import PageToolbar from "@/components/dashboard/PageToolbar";
import { FOCUS_RING, SECTION_TITLE } from "@/components/dashboard/styles";
import { useModuleGroups } from "@/components/dashboard/useModuleGroups";
import { useCompanyProfile } from "@/lib/company-profile";
import { type HomeCharts, chartsByEntry } from "@/lib/homeCharts";
import { homeApi } from "@/lib/homeApi";
import { navSections } from "@/lib/homeLayout";
import { type HomeOverview, kpisByEntry, pickHeadline } from "@/lib/homeOverview";

const TX: Record<string, {
  refresh: string; updated: (time: string) => string; quick: string; deltaHint: string; deltaShort: string; emptyTitle: string; emptyText: string; manage: string;
  navAria: string; navOverview: string; navMetier: string; navActivity: string;
}> = {
  fr: {
    refresh: "Actualiser", updated: (time) => `Mis à jour à ${time}`, quick: "Actions rapides", deltaHint: "par rapport au mois précédent", deltaShort: "vs mois préc.",
    emptyTitle: "Aucun indicateur à afficher", emptyText: "Aucun module n'est ouvert pour votre compte, ou vos droits ne permettent pas de lire leurs chiffres.", manage: "Gérer les modules",
    navAria: "Sections de la page", navOverview: "Vue d'ensemble", navMetier: "Métier", navActivity: "Activité",
  },
  en: {
    refresh: "Refresh", updated: (time) => `Updated at ${time}`, quick: "Quick actions", deltaHint: "compared with the previous month", deltaShort: "vs last month",
    emptyTitle: "No indicator to show", emptyText: "No module is open for your account, or your permissions do not allow reading their figures.", manage: "Manage modules",
    navAria: "Page sections", navOverview: "Overview", navMetier: "Sector", navActivity: "Activity",
  },
  es: {
    refresh: "Actualizar", updated: (time) => `Actualizado a las ${time}`, quick: "Acciones rápidas", deltaHint: "respecto al mes anterior", deltaShort: "vs mes ant.",
    emptyTitle: "Ningún indicador que mostrar", emptyText: "Ningún módulo está abierto para su cuenta, o sus permisos no permiten leer sus cifras.", manage: "Gestionar módulos",
    navAria: "Secciones de la página", navOverview: "Resumen", navMetier: "Sector", navActivity: "Actividad",
  },
};

/** Actions rapides : celles d'un module n'apparaissent que si le module est ouvert (et lisible) pour la société. */
const QUICK: Array<{ id: string; module?: string; path: string; icon: string; label: Record<string, string> }> = [
  { id: "sale", module: "sales", path: "/dashboard/sales", icon: "sales", label: { fr: "Nouvelle vente", en: "New sale", es: "Nueva venta" } },
  { id: "product", module: "products", path: "/dashboard/products", icon: "products", label: { fr: "Ajouter un produit", en: "Add a product", es: "Añadir un producto" } },
  { id: "client", module: "clients", path: "/dashboard/clients", icon: "clients", label: { fr: "Nouveau client", en: "New customer", es: "Nuevo cliente" } },
  { id: "report", module: "reports", path: "/dashboard/reports", icon: "reports", label: { fr: "Rapports", en: "Reports", es: "Informes" } },
  { id: "profile", path: "/dashboard/profile", icon: "profile", label: { fr: "Mon profil", en: "My profile", es: "Mi perfil" } },
  { id: "settings", path: "/dashboard/settings", icon: "settings", label: { fr: "Paramètres", en: "Settings", es: "Ajustes" } },
];

const PILL = `inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[var(--theme-border)] bg-[var(--theme-surface)] px-4 text-[13px] font-semibold text-[var(--theme-text)] no-underline shadow-[0_1px_2px_rgba(16,24,40,.04)] transition-colors hover:border-[var(--theme-primary)] hover:text-[var(--theme-primary)] ${FOCUS_RING} [&_svg]:h-4 [&_svg]:w-4`;

/** Emplacements gris pendant la première lecture des indicateurs. */
function Skeleton() {
  return (
    <div aria-busy="true" data-home-skeleton className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-[120px] animate-pulse rounded-xl bg-[var(--theme-surface-hover)]" />)}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-[180px] animate-pulse rounded-2xl bg-[var(--theme-surface-hover)]" />)}
      </div>
    </div>
  );
}

/**
 * Le tableau de bord unique de la société (page /dashboard) : barre de navigation collée en haut, chiffres clés, actions rapides, tableau de
 * bord du métier (secteur), activité de la période, puis un bloc d'indicateurs par module OUVERT — un indicateur au moins pour chaque page du module.
 * Tout vient du serveur, qui ne calcule et n'envoie que les modules ouverts de la société et les chiffres que la personne a le droit de lire :
 * deux sociétés (ou deux membres d'une équipe) n'ont donc pas la même page. Il n'y a plus de grille « Vos modules » (v11) : le menu et les
 * blocs de modules ci-dessous la remplacent, et chaque bloc porte son ou ses graphiques (GET /home/charts, lu à part).
 * La barre du haut (v12) n'a une pastille que pour les blocs présents : un module fermé ne laisse ni bloc ni pastille.
 */
export default function HomeDashboard() {
  const { language, locale } = useLanguage();
  const tx = TX[language] || TX.fr;
  const { features } = useCompanyProfile();
  const [refreshKey, setRefreshKey] = useState(0);
  const { data, error, loading, reload } = useLoad<HomeOverview>(() => homeApi.overview(refreshKey > 0), [refreshKey]);
  // Les graphiques se lisent en parallèle, mais à part : les chiffres s'affichent sans les attendre, et un graphique qui échoue ne cache rien d'autre.
  const charts = useLoad<HomeCharts>(() => homeApi.charts(refreshKey > 0), [refreshKey]);
  const chartsState: ChartsState = charts.data ? "ready" : charts.error ? "error" : "loading";
  const chartList = useMemo(() => charts.data?.charts ?? [], [charts.data]);
  const chartMap = useMemo(() => chartsByEntry(chartList), [chartList]);

  const byEntry = useMemo(() => kpisByEntry(data?.kpis ?? [], features), [data, features]);
  const visible = useMemo(() => [...byEntry.values()].flat(), [byEntry]);
  const headline = useMemo(() => pickHeadline(visible), [visible]);
  const openModules = useMemo(() => new Set(visible.map((k) => k.module)), [visible]);
  const showActivity = ["sales", "purchases", "orders", "invoices"].some((m) => openModules.has(m));
  const groups = useModuleGroups(byEntry);
  const [metierPresent, setMetierPresent] = useState(false);
  const ctx: KpiContext = useMemo(
    () => ({ language, locale, money: moneyDT, deltaHint: tx.deltaHint, deltaShort: tx.deltaShort }),
    [language, locale, tx.deltaHint, tx.deltaShort],
  );
  const time = data ? new Date(data.generatedAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "";
  const quick = QUICK.filter((q) => !q.module || openModules.has(q.module));
  const sections = useMemo(
    () => (data ? navSections({
      overview: headline.length > 0,
      metier: metierPresent,
      activity: showActivity,
      groups,
      labels: { overview: tx.navOverview, metier: tx.navMetier, activity: tx.navActivity },
    }) : []),
    [data, headline.length, metierPresent, showActivity, groups, tx],
  );

  // Arrivée par l'entrée « métier » du menu (« /dashboard#metier ») depuis une autre page : le bloc n'est pas encore à sa place quand le
  // navigateur cherche l'ancre (les chiffres du haut arrivent après). On y va une fois, dès que les indicateurs sont affichés.
  const anchored = useRef(false);
  useEffect(() => {
    if (!data || anchored.current) return;
    anchored.current = true;
    if (window.location.hash !== "#metier") return;
    document.getElementById("metier")?.scrollIntoView({ behavior: "instant" as ScrollBehavior, block: "start" });
  }, [data]);

  return (
    <div data-home="dashboard" data-ready={data ? "true" : "false"} className="flex flex-col gap-7">
      <PageToolbar
        sections={sections}
        navLabel={tx.navAria}
        updated={data ? tx.updated(time) : undefined}
        refreshLabel={tx.refresh}
        busy={loading || charts.loading}
        onRefresh={() => setRefreshKey((k) => k + 1)}
      />

      {error && !data && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && !error && <Skeleton />}

      {data && <HeadlineBand kpis={headline} ctx={ctx} charts={chartList} chartsState={chartsState} />}

      {data && quick.length > 0 && (
        <section data-section="quick" aria-labelledby="ix-quick-title">
          <h2 id="ix-quick-title" className={`${SECTION_TITLE} mb-3`}>{tx.quick}</h2>
          <div className="flex flex-wrap gap-2.5">
            {quick.map((q) => (
              <Link key={q.id} href={q.path} prefetch={false} data-quick={q.id} className={PILL}>
                <span aria-hidden="true" className="flex text-[var(--theme-primary)]">{ICONS[q.icon]}</span>
                {q.label[language] || q.label.fr}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Le bloc du métier se lit en parallèle des indicateurs mais ne s'affiche qu'avec eux : sinon il apparaîtrait en haut de page puis
          serait repoussé par les chiffres clés qui arrivent au-dessus. (Une enveloppe sans classe : l'attribut `hidden` suffit.) */}
      <div hidden={loading && !data && !error}>
        <MetierDashboard refreshKey={refreshKey} onPresence={setMetierPresent} />
      </div>

      {data && showActivity && <ActivitySection refreshKey={refreshKey} />}

      {data && <ModuleKpiCards groups={groups} byEntry={byEntry} ctx={ctx} charts={chartMap} chartsState={chartsState} onRetryCharts={charts.reload} />}

      {data && byEntry.size === 0 && (
        <Card title={tx.emptyTitle}>
          <p className="m-0 mb-3 text-sm text-[var(--theme-text-secondary)]">{tx.emptyText}</p>
          <Link href="/dashboard/modules" className="text-sm font-semibold text-[var(--theme-primary)] no-underline">{tx.manage} →</Link>
        </Card>
      )}
    </div>
  );
}
