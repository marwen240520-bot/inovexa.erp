"use client";
/**
 * Liste des documents commerciaux d'un type : factures, devis, bons de livraison, avoirs, et leurs équivalents fournisseurs.
 * Chaque type a sa page (/dashboard/documents, /quotes, /delivery-notes…, voir DOCUMENT_LIST_PATHS dans lib/moduleNav.ts),
 * ouverte depuis la barre latérale (pages du module Factures & devis).
 */
import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, Btn, Card, Empty, ErrorBox, fmtDate, inputStyle, Loading, money, num, Page, Row, StatusBadge, TableWrap, td, th, useLoad, useNotice, useRequireAuth } from "@/components/erp/kit";
import ImportButton from "@/components/ui/ImportButton";

export type DocumentType =
  | "invoice" | "quote" | "delivery_note" | "credit_note"
  | "supplier_invoice" | "purchase_order" | "goods_receipt" | "supplier_credit_note";

/** Titre de la page de chaque type (le même libellé que dans la barre latérale). */
const PLURAL: Record<DocumentType, string> = {
  invoice: "Factures", quote: "Devis", delivery_note: "Bons de livraison", credit_note: "Avoirs",
  supplier_invoice: "Factures fournisseurs", purchase_order: "Bons de commande", goods_receipt: "Réceptions", supplier_credit_note: "Avoirs fournisseurs",
};
const PURCHASE_TYPES = new Set<string>(["supplier_invoice", "purchase_order", "goods_receipt", "supplier_credit_note"]);
const SETTLES = new Set(["invoice", "credit_note", "supplier_invoice", "supplier_credit_note"]);
const SINGULAR: Record<string, string> = {
  invoice: "facture", quote: "devis", delivery_note: "bon de livraison", credit_note: "avoir",
  supplier_invoice: "facture fournisseur", purchase_order: "bon de commande", goods_receipt: "bon de réception", supplier_credit_note: "avoir fournisseur",
};
// Libellé du bouton de création, accordé au genre du mot (« Nouvelle facture », « Nouvel avoir »…).
const NEW_LABEL: Record<string, string> = {
  invoice: "+ Nouvelle facture", quote: "+ Nouveau devis", delivery_note: "+ Nouveau bon de livraison", credit_note: "+ Nouvel avoir",
  supplier_invoice: "+ Nouvelle facture fournisseur", purchase_order: "+ Nouveau bon de commande", goods_receipt: "+ Nouveau bon de réception", supplier_credit_note: "+ Nouvel avoir fournisseur",
};

export default function DocumentsList({ type }: { type: DocumentType }) {
  useRequireAuth();
  const router = useRouter();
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
      notify(`${n} facture(s) reprise(s)${failed ? `, ${failed} ligne(s) ignorée(s)` : ""}.`, failed && !n ? "err" : "ok");
      list.reload();
    } catch (e: any) { notify(e.message, "err"); }
  }

  const list = useLoad(
    () => api<{ total: number; items: any[] }>("/documents", { query: { type, search: search.trim(), status, overdue: overdue || undefined, limit } }),
    [type, search, status, overdue, limit],
  );

  return (
    <Page
      eyebrow={side === "sales" ? "Documents commerciaux · Ventes" : "Documents commerciaux · Achats"}
      title={PLURAL[type]}
      subtitle="Devis, livraisons, factures et avoirs — achats et ventes, numérotation légale sans trou"
      actions={
        <>
          {settles && !SINGULAR[type].includes("avoir") && <ImportButton onImport={importHistory} label="Importer un historique (Excel)" />}
          <Link href="/dashboard/documents/payments"><Btn>Règlements</Btn></Link>
          <Btn variant="primary" onClick={() => router.push(`/dashboard/documents/new?type=${type}`)}>{NEW_LABEL[type] || `+ Nouveau ${SINGULAR[type]}`}</Btn>
        </>
      }
    >
      {notice}
      <Card pad>
        <Row>
          <input aria-label="Rechercher" style={{ ...inputStyle, flex: "1 1 240px" }} placeholder="Numéro, tiers, référence…" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(50); }} />
          <select aria-label="Statut" style={{ ...inputStyle, width: 190 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tous les statuts</option><option value="draft">Brouillons</option><option value="validated">Validés</option>
            <option value="sent">Envoyés</option><option value="cancelled">Annulés</option>
          </select>
          {settles && (
            <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 14, whiteSpace: "nowrap", flex: "0 0 auto" }}>
              <input type="checkbox" style={{ width: "auto", margin: 0 }} checked={overdue} onChange={(e) => setOverdue(e.target.checked)} /> En retard uniquement
            </label>
          )}
        </Row>
      </Card>

      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      <Card pad={false}>
        {list.loading && !list.data ? <Loading /> : !list.data?.items.length ? <Empty>Aucun {SINGULAR[type]} pour ces critères.</Empty> : (
          <TableWrap>
            <thead>
              <tr>
                <th style={th}>Numéro</th><th style={th}>{side === "sales" ? "Client" : "Fournisseur"}</th><th style={th}>Date</th>
                {settles && <th style={th}>Échéance</th>}<th style={{ ...th, ...num }}>Total TTC</th>
                {settles && <th style={{ ...th, ...num }}>Reste dû</th>}<th style={th}>Statut</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((d) => (
                <tr key={d.id} onClick={() => router.push(`/dashboard/documents/${d.id}`)} style={{ cursor: "pointer" }}>
                  <td style={{ ...td, fontWeight: 600 }}><Link href={`/dashboard/documents/${d.id}`} style={{ color: "inherit" }}>{d.number || "Brouillon"}</Link></td>
                  <td style={td}>{d.partyName}</td>
                  <td style={td}>{fmtDate(d.issueDate)}</td>
                  {settles && <td style={{ ...td, color: d.overdue ? "var(--theme-danger, #ef4444)" : undefined, fontWeight: d.overdue ? 700 : 400 }}>{fmtDate(d.dueDate)}</td>}
                  <td style={{ ...td, ...num }}>{money(d.totalTTC)}</td>
                  {settles && <td style={{ ...td, ...num }}>{d.lockedAt ? money(d.balanceDue) : "—"}</td>}
                  <td style={td}>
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
          <div style={{ padding: 12, textAlign: "center" }}><Btn onClick={() => setLimit(limit + 50)}>Afficher plus ({list.data.items.length}/{list.data.total})</Btn></div>
        )}
      </Card>
    </Page>
  );
}
