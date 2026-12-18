"use client";
/**
 * Liste des documents commerciaux d'un type : factures, devis, bons de livraison, avoirs, et leurs équivalents fournisseurs.
 * Chaque type a sa page (/dashboard/documents, /quotes, /delivery-notes…, voir DOCUMENT_LIST_PATHS dans lib/moduleNav.ts),
 * ouverte depuis la barre latérale (pages du module Factures & devis). Textes en FR/EN/ES : lib/documentsText.ts.
 */
import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, Btn, Card, Empty, ErrorBox, fmtDate, inputStyle, Loading, money, num, Page, Row, StatusBadge, TableWrap, td, th, useLoad, useNotice, useRequireAuth } from "@/components/erp/kit";
import ImportButton from "@/components/ui/ImportButton";
import { useResponsive } from "@/hooks/useResponsive";
import { useDocText, type DocType } from "@/lib/documentsText";

export type { DocType as DocumentType };

const PURCHASE_TYPES = new Set<string>(["supplier_invoice", "purchase_order", "goods_receipt", "supplier_credit_note"]);
const SETTLES = new Set(["invoice", "credit_note", "supplier_invoice", "supplier_credit_note"]);
const CREDIT_TYPES = new Set(["credit_note", "supplier_credit_note"]);

export default function DocumentsList({ type }: { type: DocType }) {
  useRequireAuth();
  const L = useDocText();
  const router = useRouter();
  const { isMobile } = useResponsive();
  /** Sur téléphone : cellules plus compactes, pour que Numéro / Tiers / Total / Statut tiennent sans défiler horizontalement. */
  const cell = (base: React.CSSProperties): React.CSSProperties => (isMobile ? { ...base, padding: "9px 7px", fontSize: base.fontSize === 12 ? 11 : 13 } : base);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [limit, setLimit] = useState(50);
  const side = PURCHASE_TYPES.has(type) ? "purchases" : "sales";
  const settles = SETTLES.has(type);
  const [notice, notify] = useNotice();

  /** Reprise d'un historique Excel (ancien format « Factures ») : les lignes deviennent des factures validées. */
  async function importHistory(rows: any[]) {
    try {
      const r = await api<any>("/invoices/import", { method: "POST", body: { invoices: rows } });
      const n = Number(r?.migrated?.imported ?? r?.success ?? 0);
      const failed = Number(r?.errors ?? 0) + Number(r?.migrated?.skipped?.length ?? 0);
      notify(L.list.imported(n, failed), failed && !n ? "err" : "ok");
      list.reload();
    } catch (e: any) { notify(e.message, "err"); }
  }

  const list = useLoad(
    () => api<{ total: number; items: any[] }>("/documents", { query: { type, search: search.trim(), status, overdue: overdue || undefined, limit } }),
    [type, search, status, overdue, limit],
  );

  return (
    <Page
      eyebrow={side === "sales" ? L.list.eyebrowSales : L.list.eyebrowPurchases}
      title={L.plural[type]}
      subtitle={L.list.subtitle}
      actions={
        <>
          {settles && !CREDIT_TYPES.has(type) && <ImportButton onImport={importHistory} label={L.list.importHistory} />}
          <Link href="/dashboard/documents/payments"><Btn>{L.list.payments}</Btn></Link>
          <Btn variant="primary" onClick={() => router.push(`/dashboard/documents/new?type=${type}`)}>+ {L.newDoc[type]}</Btn>
        </>
      }
    >
      {notice}
      <Card pad>
        <Row>
          <input aria-label={L.list.search} style={{ ...inputStyle, flex: "1 1 240px" }} placeholder={L.list.searchPlaceholder} value={search} onChange={(e) => { setSearch(e.target.value); setLimit(50); }} />
          <select aria-label={L.common.status} style={{ ...inputStyle, width: 190 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{L.list.allStatuses}</option><option value="draft">{L.list.drafts}</option><option value="validated">{L.list.validated}</option>
            <option value="sent">{L.list.sent}</option><option value="cancelled">{L.list.cancelled}</option>
          </select>
          {settles && (
            <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 14, whiteSpace: "nowrap", flex: "0 0 auto" }}>
              <input type="checkbox" style={{ width: "auto", margin: 0 }} checked={overdue} onChange={(e) => setOverdue(e.target.checked)} /> {L.list.overdueOnly}
            </label>
          )}
        </Row>
      </Card>

      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      <Card pad={false}>
        {list.loading && !list.data ? <Loading /> : !list.data?.items.length ? <Empty>{L.list.empty}</Empty> : (
          <TableWrap min={isMobile ? 0 : 560}>
            <thead>
              <tr>
                <th style={cell(th)}>{L.common.number}</th><th style={cell(th)}>{side === "sales" ? L.common.client : L.common.supplier}</th>
                {!isMobile && <th style={th}>{L.common.date}</th>}
                {settles && !isMobile && <th style={th}>{L.common.due}</th>}<th style={{ ...cell(th), ...num }}>{L.common.totalTTC}</th>
                {settles && !isMobile && <th style={{ ...th, ...num }}>{L.list.balanceDue}</th>}<th style={cell(th)}>{L.common.status}</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((d) => (
                <tr key={d.id} onClick={() => router.push(`/dashboard/documents/${d.id}`)} style={{ cursor: "pointer" }}>
                  <td style={{ ...cell(td), fontWeight: 600 }}>
                    <Link href={`/dashboard/documents/${d.id}`} style={{ color: "inherit", whiteSpace: "nowrap" }}>{d.number || L.common.draft}</Link>
                    {isMobile && <div style={{ fontSize: 11, fontWeight: 400, color: d.overdue ? "var(--theme-danger, #ef4444)" : "var(--theme-text-secondary)" }}>{fmtDate(d.issueDate)}</div>}
                  </td>
                  <td style={cell(td)}>{d.partyName}</td>
                  {!isMobile && <td style={td}>{fmtDate(d.issueDate)}</td>}
                  {settles && !isMobile && <td style={{ ...td, color: d.overdue ? "var(--theme-danger, #ef4444)" : undefined, fontWeight: d.overdue ? 700 : 400 }}>{fmtDate(d.dueDate)}</td>}
                  <td style={{ ...cell(td), ...num }}>{money(d.totalTTC)}</td>
                  {settles && !isMobile && <td style={{ ...td, ...num }}>{d.lockedAt ? money(d.balanceDue) : L.common.none}</td>}
                  <td style={cell(td)}>
                    <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                      <StatusBadge status={d.status} />{d.lockedAt && settles && <StatusBadge status={d.paymentStatus} />}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        {list.data && list.data.total > list.data.items.length && (
          <div style={{ padding: 12, textAlign: "center" }}><Btn onClick={() => setLimit(limit + 50)}>{L.list.showMore(list.data.items.length, list.data.total)}</Btn></div>
        )}
      </Card>
    </Page>
  );
}
