"use client";
import React, { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { Badge, Card, Empty, ErrorBox, Loading, moneyDT, useLoad } from "@/components/erp/kit";
import { ICONS } from "@/components/Sidebar";
import { homeApi } from "@/lib/homeApi";
import { documentListPath } from "@/lib/moduleNav";
import { ANCHOR } from "@/lib/homeLayout";
import { SCROLL_MARGIN, SECTION_TITLE } from "@/components/dashboard/styles";
import {
  ACTIVITY_PERIODS, type ActivityPeriod, type HomeRecent, type RankedAmount, RECENT_STATUS, barPercent, bucketLabel, pickText, sum,
} from "@/lib/homeOverview";

const TX: Record<string, {
  title: string; periodLabel: string; periods: Record<ActivityPeriod, string>; chart: string; sales: string; purchases: string; balance: string;
  products: string; clients: string; recent: string; noData: string; noRecent: string; order: string; document: string; sale: string;
}> = {
  fr: {
    title: "Activité", periodLabel: "Période", periods: { day: "Jour", week: "Semaine", month: "Mois", quarter: "Trimestre", year: "Année" },
    chart: "Ventes et achats", sales: "Ventes", purchases: "Achats", balance: "Solde",
    products: "Meilleurs produits", clients: "Meilleurs clients", recent: "Dernières opérations", noData: "Aucune donnée sur cette période.", noRecent: "Aucune opération récente.",
    order: "Commande", document: "Facture", sale: "Vente",
  },
  en: {
    title: "Activity", periodLabel: "Period", periods: { day: "Day", week: "Week", month: "Month", quarter: "Quarter", year: "Year" },
    chart: "Sales and purchases", sales: "Sales", purchases: "Purchases", balance: "Balance",
    products: "Top products", clients: "Top customers", recent: "Latest operations", noData: "No data for this period.", noRecent: "No recent operations.",
    order: "Order", document: "Invoice", sale: "Sale",
  },
  es: {
    title: "Actividad", periodLabel: "Período", periods: { day: "Día", week: "Semana", month: "Mes", quarter: "Trimestre", year: "Año" },
    chart: "Ventas y compras", sales: "Ventas", purchases: "Compras", balance: "Saldo",
    products: "Mejores productos", clients: "Mejores clientes", recent: "Últimas operaciones", noData: "Sin datos en este período.", noRecent: "Sin operaciones recientes.",
    order: "Pedido", document: "Factura", sale: "Venta",
  },
};

const SALES_COLOR = "var(--theme-primary, #4f46e5)";
const PURCHASES_COLOR = "#f59e0b";
/** Une carte de la page n'a pas la marge du bas des cartes ordinaires (la grille a son propre écart). */
const NO_MARGIN: React.CSSProperties = { marginBottom: 0 };
const barBox = (percent: number, color: string): React.CSSProperties => ({ height: `${percent}%`, background: color });
const swatchBox = (color: string): React.CSSProperties => ({ background: color });
const widthBox = (percent: number): React.CSSProperties => ({ width: `${percent}%` });
const RANK_BADGE = "flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--theme-primary)_14%,transparent)] text-[11px] font-bold text-[var(--theme-primary)]";

/** Barres groupées (une par série et par tranche), sans bibliothèque : hauteur proportionnelle au maximum, valeur exacte dans l'infobulle. */
function GroupedBars({ labels, series, format, ariaLabel }: {
  labels: Array<{ short: string; narrow: string }>; series: Array<{ name: string; color: string; values: number[] }>; format: (n: number) => string; ariaLabel: string;
}) {
  const max = Math.max(0, ...series.flatMap((s) => s.values));
  return (
    <div role="img" aria-label={ariaLabel}>
      <div className="relative h-[170px]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col justify-between">
          {[0, 1, 2, 3].map((i) => <div key={i} className="border-t border-dashed border-[var(--theme-border)]" />)}
        </div>
        <div className="relative flex h-full items-end gap-1 sm:gap-2">
          {labels.map((label, i) => (
            <div key={`${label.short}-${i}`} className="flex h-full min-w-0 flex-1 items-end justify-center gap-0.5">
              {series.map((s) => (
                <div
                  key={s.name}
                  title={`${label.short} · ${s.name} : ${format(s.values[i] ?? 0)}`}
                  className="w-full max-w-[22px] rounded-t-[4px]"
                  style={barBox(barPercent(s.values[i] ?? 0, max), s.color)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="mt-1.5 flex gap-1 sm:gap-2">
        {labels.map((label, i) => (
          <span key={`${label.short}-${i}`} className="min-w-0 flex-1 truncate text-center text-[11px] text-[var(--theme-text-secondary)]">
            <span className="sm:hidden">{label.narrow}</span><span className="hidden sm:inline">{label.short}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Total({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className="min-w-0 rounded-lg bg-[var(--theme-surface-hover)] px-3 py-2">
      <div className="text-[11px] font-semibold text-[var(--theme-text-secondary)]">{label}</div>
      <div className={`break-words text-sm font-extrabold ${tone === "bad" ? "text-[var(--theme-danger,#ef4444)]" : tone === "good" ? "text-[var(--theme-success,#10b981)]" : "text-[var(--theme-text)]"}`}>{value}</div>
    </div>
  );
}

function RankList({ items, empty }: { items: RankedAmount[]; empty: string }) {
  if (items.length === 0) return <Empty>{empty}</Empty>;
  const max = Math.max(0, ...items.map((i) => i.amount));
  return (
    <ol className="m-0 flex list-none flex-col gap-3 p-0">
      {items.map((item, i) => (
        <li key={`${item.name}-${i}`}>
          <div className="flex items-baseline justify-between gap-2 text-[13px]">
            <span className="flex min-w-0 items-center gap-2"><span className={RANK_BADGE}>{i + 1}</span><span className="truncate">{item.name}</span></span>
            <span className="shrink-0 font-bold tabular-nums">{moneyDT(item.amount)}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--theme-surface-hover)]">
            <div className="h-full rounded-full bg-[var(--theme-primary)]" style={widthBox(barPercent(item.amount, max))} />
          </div>
        </li>
      ))}
    </ol>
  );
}

const KIND_ICON: Record<HomeRecent["kind"], string> = { order: "orders", document: "invoices", sale: "sales" };
const recentHref = (r: HomeRecent) => (r.kind === "order" ? "/dashboard/orders" : r.kind === "document" ? documentListPath(r.type) : "/dashboard/sales");

function RecentList({ items, tx, language, locale }: { items: HomeRecent[]; tx: (typeof TX)["fr"]; language: string; locale: string }) {
  if (items.length === 0) return <Empty>{tx.noRecent}</Empty>;
  const date = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <ul className="m-0 list-none p-0">
      {items.map((r) => {
        const status = r.status ? RECENT_STATUS[r.status] : null;
        return (
          <li key={`${r.kind}-${r.id}`} className="border-t border-[var(--theme-border)] first:border-t-0">
            <Link href={recentHref(r)} prefetch={false} data-recent={r.kind} className="flex items-center gap-3 px-4 py-2.5 text-[var(--theme-text)] no-underline hover:bg-[var(--theme-surface-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--theme-primary)]">
              <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--theme-primary)_12%,transparent)] text-[var(--theme-primary)] [&_svg]:h-4 [&_svg]:w-4">{ICONS[KIND_ICON[r.kind]]}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{tx[r.kind]} {r.ref || `#${r.id}`}</span>
                <span className="block truncate text-xs text-[var(--theme-text-secondary)]">{r.party || "—"} · {date.format(new Date(r.at))}</span>
              </span>
              {r.status && <span className="hidden sm:inline"><Badge tone={status?.tone ?? "gray"}>{status ? pickText(status.text, language) : r.status}</Badge></span>}
              <span className="shrink-0 text-[13px] font-bold tabular-nums">{moneyDT(r.amount)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Activité de la période choisie (jour, semaine, mois, trimestre, année) : ventes et achats par tranche, meilleurs produits et clients,
 * dernières opérations. Chaque bloc n'apparaît que si son module est ouvert et lisible par la personne (le serveur envoie `null` sinon).
 */
export default function ActivitySection({ refreshKey }: { refreshKey: number }) {
  const { language, locale } = useLanguage();
  const tx = TX[language] || TX.fr;
  const [period, setPeriod] = useState<ActivityPeriod>("month");
  const { data, error, loading, reload } = useLoad(() => homeApi.activity(period, refreshKey > 0), [period, refreshKey]);

  const chart = data && data.buckets && (data.sales || data.purchases) ? data : null;
  const labels = chart ? chart.buckets!.map((b) => bucketLabel(period, b.from, locale, language)) : [];
  const series = chart
    ? [
        ...(chart.sales ? [{ name: tx.sales, color: SALES_COLOR, values: chart.sales }] : []),
        ...(chart.purchases ? [{ name: tx.purchases, color: PURCHASES_COLOR, values: chart.purchases }] : []),
      ]
    : [];
  // Blocs du côté (meilleurs produits, meilleurs clients) : 0, 1 ou 2. Ils se posent à droite du graphique et des dernières opérations.
  const sides = data ? (data.topProducts !== null ? 1 : 0) + (data.topClients !== null ? 1 : 0) : 0;
  const totalSales = sum(chart?.sales);
  const totalPurchases = sum(chart?.purchases);
  const chartIsEmpty = series.every((s) => s.values.every((v) => !v));

  return (
    <section id={ANCHOR.activity} data-section="activity" aria-labelledby="ix-activity-title" className={SCROLL_MARGIN}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="ix-activity-title" className={SECTION_TITLE}>{tx.title}</h2>
        <div role="group" aria-label={tx.periodLabel} className="inline-flex flex-wrap gap-1 rounded-full border border-[var(--theme-border)] bg-[var(--theme-surface)] p-1">
          {ACTIVITY_PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              data-period={p}
              aria-pressed={p === period}
              onClick={() => setPeriod(p)}
              className={`min-h-[36px] cursor-pointer rounded-full border-0 px-3 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)] ${
                p === period ? "bg-[var(--theme-primary)] text-white" : "bg-transparent text-[var(--theme-text-secondary)] hover:text-[var(--theme-text)]"
              }`}
            >
              {tx.periods[p]}
            </button>
          ))}
        </div>
      </div>

      {error && !data && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loading />}

      {data && (
        <div aria-busy={loading} className={`grid grid-cols-1 gap-4 [grid-auto-flow:dense] lg:grid-cols-3 transition-opacity ${loading ? "opacity-60" : ""}`}>
          {chart && (
            <div className={`min-w-0 ${sides >= 1 ? "lg:col-span-2" : "lg:col-span-3"}`}>
              <Card
                level={3}
                title={tx.chart}
                style={NO_MARGIN} fill
                right={
                  <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-[11px] text-[var(--theme-text-secondary)]">
                    {series.map((s) => (
                      <span key={s.name} className="inline-flex items-center gap-1"><span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={swatchBox(s.color)} />{s.name}</span>
                    ))}
                  </span>
                }
              >
                {chartIsEmpty ? <Empty>{tx.noData}</Empty> : (
                  <GroupedBars labels={labels} series={series} format={moneyDT} ariaLabel={`${tx.chart} · ${tx.periods[period]}`} />
                )}
                <div className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
                  {chart.sales && <Total label={tx.sales} value={moneyDT(totalSales)} />}
                  {chart.purchases && <Total label={tx.purchases} value={moneyDT(totalPurchases)} />}
                  {chart.sales && chart.purchases && <Total label={tx.balance} value={moneyDT(totalSales - totalPurchases)} tone={totalSales - totalPurchases >= 0 ? "good" : "bad"} />}
                </div>
              </Card>
            </div>
          )}
          {data.topProducts !== null && <div className="min-w-0"><Card level={3} title={tx.products} style={NO_MARGIN} fill><RankList items={data.topProducts} empty={tx.noData} /></Card></div>}
          {data.recent !== null && (
            <div className={`min-w-0 ${sides === 2 ? "lg:col-span-2" : "lg:col-span-3"}`}>
              <Card level={3} title={tx.recent} pad={false} style={NO_MARGIN} fill><RecentList items={data.recent} tx={tx} language={language} locale={locale} /></Card>
            </div>
          )}
          {data.topClients !== null && <div className="min-w-0"><Card level={3} title={tx.clients} style={NO_MARGIN} fill><RankList items={data.topClients} empty={tx.noData} /></Card></div>}
        </div>
      )}
    </section>
  );
}
