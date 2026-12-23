"use client";
import React, { useEffect } from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { Badge, Card, Empty, Loading, TableWrap, fmtDate, money, qty, td, th, useLoad } from "@/components/erp/kit";
import { SectorIcon } from "@/components/site/SectorIcon";
import { SectorDashboard as Dash, DashKpi, KpiTone, Tone, monthLabel, pick, sectorApi } from "@/lib/sectorModules";
import { ANCHOR } from "@/lib/homeLayout";
import { SCROLL_MARGIN } from "@/components/dashboard/styles";

const T: Record<string, Record<string, string>> = {
  fr: {
    sector: "Indicateurs du métier", trend: "6 derniers mois", count: "Nombre", amount: "Montant", revenue: "Chiffre d'affaires", breakdown: "Répartition par statut",
    overdue: "Échéances dépassées", recent: "Dernières saisies", none: "Rien à signaler.", noRecent: "Aucune saisie pour le moment : ouvrez un module du métier pour commencer.",
    title: "Titre", module: "Module", due: "Échéance", late: "Retard", updated: "Modifié", days: "j", noData: "Pas encore de données",
    alerts: "Alertes", modules: "Modules du métier", open: "Ouvrir",
  },
  en: {
    sector: "Sector indicators", trend: "Last 6 months", count: "Count", amount: "Amount", revenue: "Revenue", breakdown: "Breakdown by status",
    overdue: "Overdue", recent: "Latest entries", none: "Nothing to report.", noRecent: "No entries yet: open one of the sector modules to start.",
    title: "Title", module: "Module", due: "Due", late: "Late", updated: "Updated", days: "d", noData: "No data yet",
    alerts: "Alerts", modules: "Sector modules", open: "Open",
  },
  es: {
    sector: "Indicadores del sector", trend: "Últimos 6 meses", count: "Número", amount: "Importe", revenue: "Ingresos", breakdown: "Reparto por estado",
    overdue: "Vencidos", recent: "Últimos registros", none: "Nada que señalar.", noRecent: "Aún no hay registros: abra un módulo del sector para empezar.",
    title: "Título", module: "Módulo", due: "Vence", late: "Retraso", updated: "Modificado", days: "d", noData: "Aún no hay datos",
    alerts: "Alertas", modules: "Módulos del sector", open: "Abrir",
  },
};

const KPI_COLOR: Record<KpiTone, string> = {
  good: "text-[var(--theme-success,#10b981)]", bad: "text-[var(--theme-danger,#ef4444)]", warn: "text-[#d97706]", info: "text-[var(--theme-text)]",
};
const TONE_COLOR: Record<Tone, string> = { gray: "#9ca3af", blue: "#3b82f6", green: "#10b981", amber: "#f59e0b", red: "#ef4444" };
const SECTION_TITLE = "m-0 mb-2 text-sm font-bold text-[var(--theme-text-secondary)]";
const TILE_BOX = "flex min-w-[150px] flex-[1_1_170px]";
const NO_MARGIN: React.CSSProperties = { marginBottom: 0 };

function Tile({ k, lang }: { k: DashKpi; lang: string }) {
  const value = k.value === null ? "—" : k.format === "money" ? money(k.value) : qty(k.value);
  const body = (
    <div className="h-full w-full rounded-xl border border-[var(--theme-border)] bg-[var(--theme-surface)] px-3.5 py-3">
      <div className="text-xs font-semibold text-[var(--theme-text-secondary)]">{pick(k.label, lang)}</div>
      <div className={`mt-0.5 text-[22px] font-extrabold ${KPI_COLOR[k.tone]}`}>{value}</div>
    </div>
  );
  const href = k.href || (k.module ? `/dashboard/sector/${k.module}` : null);
  return href ? <Link href={href} prefetch={false} data-sector-kpi={k.id} className={`${TILE_BOX} text-inherit no-underline`}>{body}</Link> : <div className={TILE_BOX}>{body}</div>;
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
              <Link href={`/dashboard/sector/${r.module}?q=${encodeURIComponent(r.reference)}`} prefetch={false} className="font-semibold text-[var(--theme-primary,#4f46e5)] no-underline">{r.title}</Link>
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
 * Le tableau de bord du métier (secteur de la société : « Inovexa ERP Industrie », « Inovexa ERP Commerce »…), à l'intérieur du tableau de
 * bord unique : indicateurs du métier, alertes, tendance sur 6 mois, répartition par statut, modules du métier, échéances dépassées et
 * dernières saisies. Les indicateurs généraux de l'entreprise (ventes, achats, stock…) ne sont PAS repris ici : ils ont leur bloc par module.
 * Discret en cas de souci (droits du métier refusés, serveur ancien) : rien ne s'affiche plutôt qu'une erreur au milieu de la page.
 */
export default function MetierDashboard({ refreshKey, onPresence }: { refreshKey: number; onPresence?: (present: boolean) => void }) {
  const { language, locale } = useLanguage();
  const tx = T[language] || T.fr;
  const fresh = refreshKey > 0;
  const dash = useLoad<Dash | null>(() => sectorApi.dashboard(fresh).catch(() => null), [refreshKey]);
  const alerts = useLoad(() => sectorApi.alerts(fresh).catch(() => null), [refreshKey]);
  const pack = useLoad(() => sectorApi.pack(fresh).catch(() => null), [refreshKey]);

  const data = dash.data;
  // La barre du haut de la page n'a une pastille « métier » que si le bloc est affiché (société avec un métier et droits de lecture).
  const present = Boolean(data);
  useEffect(() => { onPresence?.(present); }, [present, onPresence]);
  if (!data) return dash.loading ? <section id={ANCHOR.metier} data-section="metier" className={SCROLL_MARGIN}><Loading /></section> : null;

  const records = data.trend.records;
  const labels = data.trend.months.map((m) => monthLabel(m, locale));
  const recValues = records ? (records.hasAmount ? records.amounts : records.counts) : [];
  const breakdown = data.breakdown;
  const totalBreak = breakdown ? breakdown.items.reduce((total, i) => total + i.count, 0) : 0;
  const alertList = alerts.data?.items ?? [];
  const modules = pack.data?.modules ?? [];

  return (
    <section id={ANCHOR.metier} data-section="metier" aria-labelledby="ix-metier-title" className={SCROLL_MARGIN}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--theme-primary)_12%,transparent)] text-[var(--theme-primary)]">
          <SectorIcon code={data.sector || "other"} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="ix-metier-title" className="m-0 text-lg font-bold">{pick(data.edition, language)}</h2>
          {data.tagline && <p className="m-0 mt-0.5 text-[13px] text-[var(--theme-text-secondary)]">{pick(data.tagline, language)}</p>}
        </div>
        {alerts.data && alerts.data.total > 0 && (
          <span data-metier-alerts className="rounded-full bg-[rgba(245,158,11,.18)] px-3 py-1 text-xs font-bold text-[#b45309]">{tx.alerts} · {alerts.data.total}</span>
        )}
      </div>

      <div className="flex flex-col gap-[18px]">
        <div>
          <h3 className={SECTION_TITLE}>{tx.sector}</h3>
          <div className="flex flex-wrap gap-3">{data.kpis.map((k) => <Tile key={k.id} k={k} lang={language} />)}</div>
        </div>

        {alertList.length > 0 && (
          <Card level={3} title={`${tx.alerts} (${alerts.data?.total ?? alertList.length})`} style={NO_MARGIN}>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {alertList.map((a) => (
                <li key={a.id}>
                  <Link href={a.href} prefetch={false} className={`text-sm no-underline ${a.severity === "bad" ? "text-red-600" : "text-amber-600"}`}>
                    <strong>{a.count}</strong> · {pick(a.label, language)} →
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-4">
          {records && (
            <Card level={3} title={`${pick(records.label, language)} · ${tx.trend}`} right={<span className="text-xs text-[var(--theme-text-secondary)]">{records.hasAmount ? tx.amount : tx.count}</span>} style={NO_MARGIN}>
              {recValues.every((v) => !v) ? <Empty>{tx.noData}</Empty> : <Bars labels={labels} values={recValues} format={(n) => (records.hasAmount ? money(n) : qty(n))} short={records.hasAmount ? shortAmount : undefined} color="var(--theme-primary, #4f46e5)" />}
            </Card>
          )}
          {data.trend.revenue && (
            <Card level={3} title={`${tx.revenue} · ${tx.trend}`} style={NO_MARGIN}>
              {data.trend.revenue.every((v) => !v) ? <Empty>{tx.noData}</Empty> : <Bars labels={labels} values={data.trend.revenue} format={(n) => money(n)} short={shortAmount} color="#10b981" />}
            </Card>
          )}
          {breakdown && (
            <Card level={3} title={`${pick(breakdown.label, language)} · ${tx.breakdown}`} style={NO_MARGIN}>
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

        {modules.length > 0 && (
          <Card level={3} title={tx.modules} style={NO_MARGIN}>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(200px,100%),1fr))] gap-2.5">
              {modules.map((m) => (
                <Link key={m.key} href={`/dashboard/sector/${m.key}`} prefetch={false} data-sector-module={m.key} className="block rounded-[10px] border border-[var(--theme-border)] bg-[var(--theme-surface)] px-3 py-2.5 text-[var(--theme-text)] no-underline hover:border-[var(--theme-primary)]">
                  <div className="text-sm font-bold">{pick(m.label, language)}</div>
                  <div className="mt-0.5 text-xs text-[var(--theme-text-secondary)]">{tx.open} →</div>
                </Link>
              ))}
            </div>
          </Card>
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(340px,100%),1fr))] gap-4">
          <Card level={3} title={tx.overdue} pad={false} style={NO_MARGIN} fill>{data.overdue.length === 0 ? <div className="flex flex-1 items-center justify-center"><Empty>{tx.none}</Empty></div> : <RowsTable rows={data.overdue} lang={language} tx={tx} showLate />}</Card>
          <Card level={3} title={tx.recent} pad={false} style={NO_MARGIN} fill>{data.recent.length === 0 ? <div className="flex flex-1 items-center justify-center"><Empty>{tx.noRecent}</Empty></div> : <RowsTable rows={data.recent} lang={language} tx={tx} />}</Card>
        </div>
      </div>
    </section>
  );
}
