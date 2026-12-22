"use client";
/**
 * Administration › Vue d'ensemble.
 * Indicateurs calculés par le serveur sur les comptes réels (aucun chiffre saisi à la main) et l'état des connexions
 * de la plateforme. Inovexa ERP est GRATUIT et 100 % en ligne : pas de formule, de revenu ni de paiement à suivre —
 * les clients s'inscrivent et travaillent seuls, l'administrateur n'a rien à valider.
 */
import Link from "next/link";
import React, { useMemo, useState } from "react";
import { api, Badge, Card, ErrorBox, Loading, Page, Stat, TableWrap, num, td, th, useLoad } from "@/components/erp/kit";
import { AdminSettings, linkStyle, mutedStyle } from "@/components/admin/config/shared";
import { STATUS_META, STATUS_ORDER, sourceLabel, type AccountStatus } from "@/components/admin/core/shared";
import { MODULE_LABELS } from "@/lib/saas";
import { useDeviceHint } from "@/contexts/DeviceContext";

interface Overview {
  range: { from: string; to: string };
  customers: { total: number; active: number; suspended: number; closed: number; unverified: number; activeLast30Days: number };
  newRegistrations: number;
  registrationsByMonth: Array<{ month: string; count: number }>;
  /** Comptes suspendus ou fermés sur la période. */
  closures: number;
  modules: Array<{ key: string; count: number }>;
  sectors: Array<{ code: string | null; name: string; count: number }>;
  sources: Array<{ source: string; count: number }>;
}

const RANGES = [{ days: 30, label: "30 jours" }, { days: 90, label: "90 jours" }, { days: 365, label: "12 mois" }];
const monthLabel = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit" }).format(new Date(Date.UTC(y, (m || 1) - 1, 1)));
};

/** Barres horizontales : une ligne par mois, largeur proportionnelle à la plus grande valeur. */
function Bars({ rows, format }: { rows: Array<{ label: string; value: number; sub?: string }>; format: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p style={mutedStyle}>Aucune donnée sur la période.</p>;
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {rows.map((row) => (
        <div key={row.label} style={{ display: "grid", gridTemplateColumns: "72px minmax(0, 1fr) auto", gap: 10, alignItems: "center", fontSize: 13 }}>
          <span style={{ color: "var(--theme-text-secondary)" }}>{row.label}</span>
          <span style={{ height: 10, borderRadius: 999, background: "var(--theme-surface-hover)", overflow: "hidden" }}>
            <span style={{ display: "block", height: "100%", width: `${Math.round((row.value / max) * 100)}%`, minWidth: row.value > 0 ? 4 : 0, borderRadius: 999, background: "var(--theme-primary, #4f46e5)" }} />
          </span>
          <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{format(row.value)}{row.sub ? <span style={{ ...mutedStyle, fontWeight: 400 }}> · {row.sub}</span> : null}</span>
        </div>
      ))}
    </div>
  );
}

function Todo({ ok, children, href, action }: { ok: boolean; children: React.ReactNode; href?: string; action?: string }) {
  return (
    <li style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 10px", padding: "9px 0", borderTop: "1px solid var(--theme-border)", fontSize: 14 }}>
      <Badge tone={ok ? "green" : "gray"}>{ok ? "Fait" : "Facultatif"}</Badge>
      <span style={{ flex: "1 1 260px", minWidth: 0 }}>{children}</span>
      {!ok && href ? <Link href={href} className="m-tap" style={linkStyle}>{action || "Régler"} →</Link> : null}
    </li>
  );
}

/** Hauteur de la carte « La plateforme est ouverte » (marge comprise), réservée pendant que les réglages se chargent : sans
 *  cela la carte s'insérait au-dessus des chiffres et tout le contenu descendait d'un coup (décalage mesuré par le CLS). */
const SETUP_CARD_HEIGHT = { desktop: 252, mobile: 481 };

export default function AdminOverviewPage() {
  const isMobile = useDeviceHint();
  const [days, setDays] = useState(30);
  const range = useMemo(() => {
    const to = new Date();
    return { from: new Date(to.getTime() - days * 86_400_000).toISOString(), to: to.toISOString() };
  }, [days]);

  const overview = useLoad(() => api<Overview>("/admin/overview", { query: range }), [range]);
  const setup = useLoad(() => api<AdminSettings>("/admin/settings"), []);

  const o = overview.data;
  const settings = setup.data;
  const supportOk = !!settings && !!(settings.supportEmail || settings.supportPhone || settings.supportWhatsapp);
  const byStatus: Record<AccountStatus, number> = o ? { ACTIVE: o.customers.active, SUSPENDED: o.customers.suspended, CANCELLED: o.customers.closed } : { ACTIVE: 0, SUSPENDED: 0, CANCELLED: 0 };

  return (
    <Page
      title="Vue d’ensemble"
      subtitle="Comptes et inscriptions de la plateforme — ERP gratuit · 100 % en ligne."
      actions={(
        <div role="radiogroup" aria-label="Période" style={{ display: "inline-flex", padding: 3, borderRadius: 10, border: "1px solid var(--theme-border)", background: "var(--theme-surface)" }}>
          {RANGES.map((r) => (
            <button key={r.days} type="button" role="radio" aria-checked={days === r.days} onClick={() => setDays(r.days)}
              style={{ padding: "6px 12px", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 13, fontWeight: 700, background: days === r.days ? "var(--theme-primary, #4f46e5)" : "transparent", color: days === r.days ? "#fff" : "var(--theme-text-secondary)" }}>
              {r.label}
            </button>
          ))}
        </div>
      )}
    >
      {settings ? (
        <Card title="La plateforme est ouverte : l’inscription et l’ERP sont gratuits">
          <ul style={{ listStyle: "none", margin: "-9px 0 0", padding: 0 }}>
            <Todo ok={supportOk} href="/admin/settings" action="Renseigner">
              <strong>Contact de support</strong> — email, téléphone ou WhatsApp affiché aux clients dans « Mon compte » (et à ceux dont l’accès est fermé).
            </Todo>
            <Todo ok={!!settings.mailConfigured}>
              <strong>Envoi d’emails</strong> — {settings.mailConfigured
                ? `configuré : le code de vérification à 6 chiffres${settings.requireEmailVerification ? " est demandé à chaque inscription" : " (désactivé dans les réglages)"} et le mot de passe oublié partent par email.`
                : "non configuré (variables SMTP du serveur) : sans envoi d’emails, le code de vérification n’est pas demandé et le mot de passe oublié ne part pas."}
            </Todo>
            <Todo ok={!!settings.googleConfigured}>
              <strong>Connexion avec Google</strong> — {settings.googleConfigured ? "le bouton est affiché." : "bouton masqué tant que GOOGLE_CLIENT_ID n’est pas défini sur le serveur."}
            </Todo>
          </ul>
        </Card>
      ) : setup.error ? <ErrorBox message={setup.error} onRetry={setup.reload} />
        : setup.loading ? <div aria-hidden="true" style={{ minHeight: isMobile ? SETUP_CARD_HEIGHT.mobile : SETUP_CARD_HEIGHT.desktop }} /> : null}

      {overview.error ? <ErrorBox message={overview.error} onRetry={overview.reload} /> : null}
      {!o ? (overview.loading ? <Loading /> : null) : (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
            <Stat label="Comptes" value={o.customers.total} sub={`${o.newRegistrations} inscription(s) sur la période`} />
            <Stat label="Comptes actifs" value={o.customers.active} tone="good" />
            <Stat label="Connectés ces 30 jours" value={o.customers.activeLast30Days} />
            <Stat label="Email non confirmé" value={o.customers.unverified} />
            <Stat label="Suspendus ou fermés (période)" value={o.closures} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
            <Card title="Inscriptions par mois">
              <Bars rows={o.registrationsByMonth.map((r) => ({ label: monthLabel(r.month), value: r.count }))} format={(n) => String(n)} />
            </Card>
            <Card title="Comptes par état" pad={false}>
              <TableWrap min={0}>
                <tbody>
                  {STATUS_ORDER.map((status) => (
                    <tr key={status}>
                      <td style={td}><Link href={`/admin/accounts?status=${status}`} style={linkStyle}>{STATUS_META[status].label}</Link></td>
                      <td style={{ ...td, ...num }}>{byStatus[status]}</td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </Card>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
            <Card title="Secteurs des comptes" pad={false}>
              {o.sectors.length === 0 ? <p style={{ ...mutedStyle, padding: 16, margin: 0 }}>Aucun compte pour le moment.</p> : (
                <TableWrap min={0}>
                  <tbody>{o.sectors.map((s) => <tr key={s.code ?? "none"}><td style={td}>{s.name}</td><td style={{ ...td, ...num }}>{s.count}</td></tr>)}</tbody>
                </TableWrap>
              )}
            </Card>
            <Card title="Origine des inscriptions" pad={false}>
              {o.sources.length === 0 ? <p style={{ ...mutedStyle, padding: 16, margin: 0 }}>Aucun compte pour le moment.</p> : (
                <TableWrap min={0}>
                  <thead><tr><th style={th}>Origine</th><th style={{ ...th, ...num }}>Comptes</th></tr></thead>
                  <tbody>{o.sources.map((s) => <tr key={s.source}><td style={td}>{sourceLabel(s.source)}</td><td style={{ ...td, ...num }}>{s.count}</td></tr>)}</tbody>
                </TableWrap>
              )}
            </Card>
          </div>

          <Card title="Modules activés (nombre de comptes actifs)">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {o.modules.filter((m) => !["dashboard", "profile", "settings"].includes(m.key)).map((m) => (
                <span key={m.key} style={{ padding: "4px 10px", borderRadius: 999, background: "var(--theme-surface-hover)", fontSize: 13 }}>
                  {MODULE_LABELS[m.key] || m.key} <strong style={{ fontVariantNumeric: "tabular-nums" }}>{m.count}</strong>
                </span>
              ))}
            </div>
          </Card>
          <p style={mutedStyle}>Tous les modules sont gratuits : chaque client ouvre lui-même ceux qui lui sont utiles.</p>
        </>
      )}
    </Page>
  );
}
