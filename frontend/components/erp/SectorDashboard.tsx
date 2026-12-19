"use client";
import React from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { Badge, Card, Empty, ErrorBox, Loading, TableWrap, money, qty, td, th, useLoad, fmtDate } from "@/components/erp/kit";
import { SectorDashboard as Dash, DashKpi, Tone, KpiTone, monthLabel, pick, sectorApi } from "@/lib/sectorModules";

const T: Record<string, Record<string, string>> = {
  fr: {
    core: "Activité de l'entreprise", sector: "Indicateurs du métier", trend: "6 derniers mois", count: "Nombre", amount: "Montant", revenue: "Chiffre d'affaires",
    breakdown: "Répartition par statut", overdue: "Échéances dépassées", recent: "Dernières saisies", none: "Rien à signaler.", noRecent: "Aucune saisie pour le moment : ouvrez un module du métier pour commencer.",
    reference: "Référence", title: "Intitulé", module: "Module", status: "Statut", due: "Échéance", late: "Retard", updated: "Modifié", days: "j", noData: "Pas encore de données",
  },
  en: {
    core: "Business activity", sector: "Sector indicators", trend: "Last 6 months", count: "Count", amount: "Amount", revenue: "Revenue",
    breakdown: "Breakdown by status", overdue: "Overdue", recent: "Latest entries", none: "Nothing to report.", noRecent: "No entries yet: open one of the sector modules to start.",
    reference: "Reference", title: "Title", module: "Module", status: "Status", due: "Due", late: "Late", updated: "Updated", days: "d", noData: "No data yet",
  },
  es: {
    core: "Actividad de la empresa", sector: "Indicadores del sector", trend: "Últimos 6 meses", count: "Número", amount: "Importe", revenue: "Ingresos",
    breakdown: "Reparto por estado", overdue: "Vencidos", recent: "Últimos registros", none: "Nada que señalar.", noRecent: "Aún no hay registros: abra un módulo del sector para empezar.",
    reference: "Referencia", title: "Título", module: "Módulo", status: "Estado", due: "Vence", late: "Retraso", updated: "Modificado", days: "d", noData: "Aún no hay datos",
  },
};

const KPI_COLOR: Record<KpiTone, string> = {
  good: "text-[var(--theme-success,#10b981)]", bad: "text-[var(--theme-danger,#ef4444)]", warn: "text-[#d97706]", info: "text-[var(--theme-text)]",
};
const TONE_COLOR: Record<Tone, string> = { gray: "#9ca3af", blue: "#3b82f6", green: "#10b981", amber: "#f59e0b", red: "#ef4444" };
const SECTION_TITLE = "m-0 mb-2 text-sm font-bold text-[var(--theme-text-secondary)]";
const TILE_BOX = "flex min-w-[150px] flex-[1_1_170px]";

function Tile({ k, lang }: { k: DashKpi; lang: string }) {
  const value = k.value === null ? "—" : k.format === "money" ? money(k.value) : qty(k.value);
  const body = (
    <div className="h-full w-full rounded-xl border border-[var(--theme-border)] bg-[var(--theme-surface)] px-3.5 py-3">
      <div className="text-xs font-semibold text-[var(--theme-text-secondary)]">{pick(k.label, lang)}</div>
      <div className={`mt-0.5 text-[22px] font-extrabold tabular-nums ${KPI_COLOR[k.tone]}`}>{value}</div>
    </div>
  );
  const href = k.href || (k.module ? `/dashboard/sector/${k.module}` : null);
  return href ? <Link href={href} className={`${TILE_BOX} text-inherit no-underline`}>{body}</Link> : <div className={TILE_BOX}>{body}</div>;
}

/** Largeur d'une barre de répartition (part du total). */
const shareStyle = (n: number, total: number, color: string): React.CSSProperties => ({ width: `${total > 0 ? (n / total) * 100 : 0}%`, background: color });

/** Hauteur d'une barre : proportionnelle au maximum, au moins 3 % pour qu'une petite valeur reste visible. */
const barStyle = (v: number, max: number, color: string, last: boolean): React.CSSProperties => ({
  height: max > 0 && v > 0 ? `${Math.max(3, (v / max) * 100)}%` : 0, background: color, opacity: last ? 1 : 0.75,
});

/** Valeur courte au-dessus d'une barre : six montants à trois décimales ne tiennent pas côte à côte ; le détail reste dans l'infobulle. */
const shortAmount = (n: number) => Math.round(n).toLocaleString("fr-FR");

/** Courbe en barres sur 6 mois, sans bibliothèque : une barre par mois, valeur au-dessus (`short` : version abrégée de `format`). */
function Bars({ labels, values, format, short, color }: { labels: string[]; values: number[]; format: (n: number) => string; short?: (n: number) => string; color: string }) {
  const max = Math.max(...values, 0);
  return (
    <div className="flex h-[150px] items-end gap-2">
      {values.map((v, i) => (
        <div key={labels[i]} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <span className="whitespace-nowrap text-[11px] tabular-nums text-[var(--theme-text-secondary)]">{v ? (short ?? format)(v) : ""}</span>
          <div title={`${labels[i]} : ${format(v)}`} className="w-full max-w-[44px] rounded-t-[5px]" style={barStyle(v, max, color, i === values.length - 1)} />
          <span className="whitespace-nowrap text-[11px] text-[var(--theme-text-secondary)]">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

function RowsTable({ rows, lang, tx, showLate }: { rows: Dash["overdue"]; lang: string; tx: Record<string, string>; showLate?: boolean }) {
  return (
    <TableWrap min={480}>
      <thead>
        <tr><th style={th}>{tx.title}</th><th style={th}>{tx.module}</th><th style={th}>{showLate ? tx.due : tx.updated}</th>{showLate && <th style={th}>{tx.late}</th>}</tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={`${r.module}-${r.id}`}>
            <td style={td}>
              <Link href={`/dashboard/sector/${r.module}?q=${encodeURIComponent(r.reference)}`} className="font-semibold text-[var(--theme-primary,#4f46e5)] no-underline">{r.title}</Link>
              <div className="text-xs text-[var(--theme-text-secondary)]">{r.reference}{r.party ? ` · ${r.party}` : ""}</div>
            </td>
            <td style={td}>{pick(r.moduleLabel, lang)}</td>
            <td style={td}>{showLate ? fmtDate(r.dueDate) : fmtDate(r.updatedAt)}</td>
            {showLate && <td style={td}><Badge tone="red">{r.late} {tx.days}</Badge></td>}
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

/**
 * Tableau de bord d'un secteur : indicateurs du métier et de l'entreprise, tendance sur 6 mois, répartition par statut,
 * échéances dépassées et dernières saisies. `compact` : indicateurs seulement (aperçu sur le tableau de bord général).
 */
export function SectorDashboardView({ compact = false, initial }: { compact?: boolean; initial?: Dash }) {
  const { language, locale } = useLanguage();
  const tx = T[language] || T.fr;
  const { data, error, loading, reload } = useLoad<Dash>(() => (initial ? Promise.resolve(initial) : sectorApi.dashboard()), [initial]);

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return null;

  const records = data.trend.records;
  const labels = data.trend.months.map((m) => monthLabel(m, locale));
  const recValues = records ? (records.hasAmount ? records.amounts : records.counts) : [];
  const breakdown = data.breakdown;
  const totalBreak = breakdown ? breakdown.items.reduce((t, i) => t + i.count, 0) : 0;

  return (
    <div className="flex flex-col gap-[18px]">
      <section>
        <h2 className={SECTION_TITLE}>{tx.sector}</h2>
        <div className="flex flex-wrap gap-3">{data.kpis.map((k) => <Tile key={k.id} k={k} lang={language} />)}</div>
      </section>

      {data.core.length > 0 && (
        <section>
          <h2 className={SECTION_TITLE}>{tx.core}</h2>
          <div className="flex flex-wrap gap-3">{data.core.map((k) => <Tile key={k.id} k={k} lang={language} />)}</div>
        </section>
      )}

      {!compact && (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4">
            {records && (
              <Card title={`${pick(records.label, language)} · ${tx.trend}`} right={<span className="text-xs text-[var(--theme-text-secondary)]">{records.hasAmount ? tx.amount : tx.count}</span>}>
                {recValues.every((v) => !v) ? <Empty>{tx.noData}</Empty> : <Bars labels={labels} values={recValues} format={(n) => (records.hasAmount ? money(n) : qty(n))} short={records.hasAmount ? shortAmount : undefined} color="var(--theme-primary, #4f46e5)" />}
              </Card>
            )}
            {data.trend.revenue && (
              <Card title={`${tx.revenue} · ${tx.trend}`}>
                {data.trend.revenue.every((v) => !v) ? <Empty>{tx.noData}</Empty> : <Bars labels={labels} values={data.trend.revenue} format={(n) => money(n)} short={shortAmount} color="#10b981" />}
              </Card>
            )}
            {breakdown && (
            <Card title={`${pick(breakdown.label, language)} · ${tx.breakdown}`}>
              {totalBreak === 0 ? <Empty>{tx.noData}</Empty> : (
                <div className="flex flex-col gap-2.5">
                  {breakdown.items.map((s) => (
                    <div key={s.status}>
                      <div className="mb-[3px] flex justify-between text-[13px]">
                        <span>{pick(s.label, language)}</span>
                        <span className="tabular-nums text-[var(--theme-text-secondary)]">{s.count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--theme-surface-hover)]">
                        <div className="h-full" style={shareStyle(s.count, totalBreak, TONE_COLOR[s.tone])} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            )}
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-4">
            <Card title={tx.overdue} pad={false}>{data.overdue.length === 0 ? <Empty>{tx.none}</Empty> : <RowsTable rows={data.overdue} lang={language} tx={tx} showLate />}</Card>
            <Card title={tx.recent} pad={false}>{data.recent.length === 0 ? <Empty>{tx.noRecent}</Empty> : <RowsTable rows={data.recent} lang={language} tx={tx} />}</Card>
          </div>
        </>
      )}
    </div>
  );
}
