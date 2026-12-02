"use client";
/**
 * Administration › Comptes : toutes les sociétés inscrites, leur état (actif, suspendu, fermé), leur secteur et leur
 * équipe, avec les actions de l'administrateur. Inovexa ERP est gratuit : pas de formule, d'échéance ni de paiement.
 */
import Link from "next/link";
import React, { Suspense, memo, useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, Card, Empty, ErrorBox, inputStyle, Loading, Page, Row, TableWrap, num, td, th, useLoad, useNotice } from "@/components/erp/kit";
import { FormField, Pager, mutedStyle, useDebounced } from "@/components/admin/config/shared";
import { AccountMenu } from "@/components/admin/core/AccountMenu";
import {
  AccountStatusBadge, AccountsResponse, SOURCE_LABELS, STATUS_META, STATUS_ORDER, dateFr, dateTimeFr, effectiveStatus, isModuleOn, linkStyle,
} from "@/components/admin/core/shared";
import { SELECTABLE_MODULES, formatPhone, type Sector } from "@/lib/saas";

const LIMIT = 25;

/**
 * Une ligne du tableau. Mémoïsée : taper dans la recherche ou changer un filtre ne refait pas le rendu des lignes
 * dont les données n'ont pas changé (25 lignes avec leur menu d'actions à chaque frappe pesaient sur la réactivité).
 */
const AccountRow = memo(function AccountRow({ row, sector, onDone }: { row: AccountsResponse["items"][number]; sector: string; onDone: (message: string) => void }) {
  const shown = effectiveStatus(row.account.status, row.isActive);
  const opened = SELECTABLE_MODULES.filter((key) => isModuleOn(row.modules, key)).length;
  return (
    <tr>
      <td style={{ ...td, minWidth: 250 }}>
        <Link href={`/admin/accounts/${row.id}`} style={linkStyle}>{row.companyName || row.name || row.email}</Link>
        <div style={{ ...mutedStyle, overflowWrap: "anywhere" }}>{row.name} · {row.email}</div>
        {row.phone ? <div style={mutedStyle} dir="ltr">{formatPhone(row.phone)}</div> : null}
        <div style={mutedStyle}>Inscrit le {dateFr(row.createdAt)}</div>
      </td>
      <td style={td}>
        <AccountStatusBadge status={shown} />
        {row.account.emailVerified ? null : <div style={mutedStyle}>email non confirmé</div>}
      </td>
      <td style={td}>{sector}<div style={mutedStyle}>{opened} module(s) ouvert(s) sur {SELECTABLE_MODULES.length}</div></td>
      <td style={{ ...td, ...num }}>{row.users}</td>
      <td style={td}>{row.lastLoginAt ? dateTimeFr(row.lastLoginAt) : <span style={mutedStyle}>Jamais</span>}</td>
      <td style={{ ...td, minWidth: 200 }}>
        <AccountMenu compact target={{ id: row.id, label: row.companyName || row.name || row.email, account: row.account }} onDone={onDone} />
      </td>
    </tr>
  );
});

function AccountsScreen() {
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") || "");
  const [status, setStatus] = useState(params.get("status") || "");
  const [sector, setSector] = useState("");
  const [source, setSource] = useState("");
  const [sort, setSort] = useState("");
  const [offset, setOffset] = useState(0);
  const search = useDebounced(q, 300);
  const [notice, notify] = useNotice();

  const lookups = useLoad(() => api<Sector[]>("/admin/sectors"), []);
  const { data, error, loading, reload } = useLoad(
    () => api<AccountsResponse>("/admin/accounts", { query: { q: search.trim() || undefined, status: status || undefined, sector: sector || undefined, source: source || undefined, sort: sort || undefined, limit: LIMIT, offset } }),
    [search, status, sector, source, sort, offset],
  );
  const onDone = useCallback((message: string) => { notify(message); reload(); }, [notify, reload]);
  const sectors = lookups.data ?? [];
  const sectorName = (code: string | null) => (code ? sectors.find((s) => s.code === code)?.name || code : "—");
  const filter = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setOffset(0); };

  return (
    <Page title="Comptes" subtitle={data ? `${data.total} compte(s) pour ces critères.` : "Sociétés inscrites sur la plateforme (ERP gratuit · 100 % en ligne)."}>
      {notice}
      <Card>
        <Row>
          <FormField label="Recherche (société, nom, email, téléphone)" basis={260}><input type="search" value={q} onChange={(e) => filter(setQ)(e.target.value)} style={inputStyle} /></FormField>
          <FormField label="État" basis={150}>
            <select value={status} onChange={(e) => filter(setStatus)(e.target.value)} style={inputStyle}>
              <option value="">Tous</option>
              {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
            </select>
          </FormField>
          <FormField label="Secteur" basis={170}>
            <select value={sector} onChange={(e) => filter(setSector)(e.target.value)} style={inputStyle}>
              <option value="">Tous</option>
              {sectors.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
              <option value="none">Sans secteur</option>
            </select>
          </FormField>
          <FormField label="Origine" basis={170}>
            <select value={source} onChange={(e) => filter(setSource)(e.target.value)} style={inputStyle}>
              <option value="">Toutes</option>
              {Object.entries(SOURCE_LABELS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </FormField>
          <FormField label="Tri" basis={170}>
            <select value={sort} onChange={(e) => filter(setSort)(e.target.value)} style={inputStyle}>
              <option value="">Inscription la plus récente</option>
              <option value="name">Nom de la société</option>
              <option value="login">Dernière connexion</option>
            </select>
          </FormField>
        </Row>
      </Card>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      <Card pad={false}>
        {!data ? (loading ? <Loading /> : null) : data.items.length === 0 ? <Empty>Aucun compte ne correspond à ces critères.</Empty> : (
          <>
            <TableWrap min={1020}>
              <thead>
                <tr><th style={th}>Société</th><th style={th}>État</th><th style={th}>Secteur et modules</th><th style={{ ...th, ...num }}>Utilisateurs</th><th style={th}>Dernière connexion</th><th style={th}>Actions</th></tr>
              </thead>
              <tbody>
                {data.items.map((row) => (
                  <AccountRow key={row.id} row={row} sector={sectorName(row.sector)} onDone={onDone} />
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

export default function AdminAccountsPage() {
  return <Suspense fallback={<Loading />}><AccountsScreen /></Suspense>;
}
