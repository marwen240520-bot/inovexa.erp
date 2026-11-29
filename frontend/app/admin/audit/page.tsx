"use client";
/** Administration › Journal : inscriptions, connexions, changements d'état des comptes et actions des administrateurs. */
import Link from "next/link";
import React, { useState } from "react";
import { api, Card, Empty, ErrorBox, inputStyle, Loading, Page, Row, TableWrap, td, th, useLoad } from "@/components/erp/kit";
import { FormField, Paged, Pager, codeStyle, linkStyle, mutedStyle } from "@/components/admin/config/shared";
import { dateTimeFr, endOfDayTunisISO } from "@/components/admin/core/shared";

interface AuditEntry {
  id: number; userId: number | null; actorId: number | null; actorEmail: string | null; action: string; entity: string | null; entityId: string | null;
  status: number | null; ip: string | null; details: Record<string, unknown> | null; createdAt: string;
}

const LIMIT = 50;
/** Événements enregistrés aujourd'hui (proposés dans le filtre). */
const ACTIONS: Record<string, string> = {
  account_registered: "Inscription", account_suspended: "Compte suspendu", account_reactivated: "Compte réactivé", account_closed: "Compte fermé",
  modules_changed: "Modules modifiés", sector_changed: "Secteur modifié",
  login: "Connexion", login_failed: "Connexion refusée", login_2fa_failed: "Code de double authentification refusé",
  login_google: "Connexion avec Google", login_google_failed: "Connexion Google refusée",
  login_apple: "Connexion avec Apple", login_apple_failed: "Connexion Apple refusée",
  email_verified: "Adresse email confirmée", email_verified_by_admin: "Adresse confirmée par l’administrateur", email_code_sent_by_admin: "Code renvoyé par l’administrateur",
  email_code_failed: "Code de vérification refusé", email_changed: "Adresse email modifiée", email_change_failed: "Changement d’adresse refusé",
  "2fa_enabled": "Double authentification activée", "2fa_disabled": "Double authentification désactivée", two_factor_reset_by_admin: "Double authentification réinitialisée",
  password_reset_requested: "Mot de passe oublié", password_reset: "Mot de passe réinitialisé", social_link_credentials_reset: "Connexion sociale réinitialisée",
};
/**
 * Événements de l'ancien modèle payant (essais, abonnements, paiements) : Inovexa ERP est désormais gratuit, ils ne sont
 * plus enregistrés, mais les lignes déjà présentes dans le journal gardent un libellé lisible.
 */
const HISTORY_ACTIONS: Record<string, string> = {
  account_expired: "Accès arrivé à échéance (historique)", account_activated: "Compte activé (historique)", account_cancelled: "Abonnement résilié (historique)",
  trial_extended: "Essai prolongé (historique)", subscription_updated: "Abonnement modifié (historique)",
  payment_declared: "Paiement déclaré (historique)", payment_validated: "Paiement validé (historique)", payment_rejected: "Paiement refusé (historique)", payment_cancelled: "Déclaration annulée (historique)",
};
const actionLabel = (action: string) => ACTIONS[action] || HISTORY_ACTIONS[action] || action.replace(/_/g, " ");
const detailsText = (details: Record<string, unknown> | null) => {
  if (!details) return "";
  return Object.entries(details).filter(([, v]) => v !== null && v !== "" && !(typeof v === "object" && v && !Object.keys(v).length))
    .map(([k, v]) => `${k} : ${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join(" · ");
};

export default function AdminAuditPage() {
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [offset, setOffset] = useState(0);
  const { data, error, loading, reload } = useLoad(
    () => api<Paged<AuditEntry>>("/admin/audit", { query: { action: action || undefined, from: from ? new Date(`${from}T00:00:00+01:00`).toISOString() : undefined, to: to ? endOfDayTunisISO(to) : undefined, limit: LIMIT, offset } }),
    [action, from, to, offset],
  );
  const reset = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setOffset(0); };

  return (
    <Page title="Journal" subtitle="Qui a fait quoi, et quand : inscriptions, connexions et changements d’état des comptes.">
      <Card>
        <Row>
          <FormField label="Événement">
            <select value={action} onChange={(e) => reset(setAction)(e.target.value)} style={inputStyle}>
              <option value="">Tous</option>
              {Object.entries(ACTIONS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </FormField>
          <FormField label="Du"><input type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} style={inputStyle} /></FormField>
          <FormField label="Au"><input type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} style={inputStyle} /></FormField>
        </Row>
      </Card>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      <Card pad={false}>
        {!data ? (loading ? <Loading /> : null) : data.items.length === 0 ? <Empty>Aucun événement pour ces critères.</Empty> : (
          <>
            <TableWrap min={820}>
              <thead><tr><th style={th}>Date</th><th style={th}>Événement</th><th style={th}>Par</th><th style={th}>Compte</th><th style={th}>Détails</th></tr></thead>
              <tbody>
                {data.items.map((entry) => (
                  <tr key={entry.id}>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{dateTimeFr(entry.createdAt)}</td>
                    <td style={td}><strong>{actionLabel(entry.action)}</strong></td>
                    <td style={{ ...td, overflowWrap: "anywhere" }}>{entry.actorEmail || "—"}{entry.ip ? <div style={{ ...mutedStyle, ...codeStyle }}>{entry.ip}</div> : null}</td>
                    <td style={td}>{entry.userId ? <Link href={`/admin/accounts/${entry.userId}`} style={linkStyle}>Compte n° {entry.userId}</Link> : "—"}</td>
                    <td style={{ ...td, ...mutedStyle, overflowWrap: "anywhere", maxWidth: 380 }}>{detailsText(entry.details)}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} busy={loading} />
          </>
        )}
      </Card>
    </Page>
  );
}
