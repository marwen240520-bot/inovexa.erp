"use client";
/**
 * Règlements et créances : journal des règlements, créances clients et dettes fournisseurs (balance âgée). Chaque page a
 * son adresse (/dashboard/documents/payments, /clients, /suppliers) et s'ouvre depuis la barre latérale (pages du module
 * Factures & devis, voir lib/moduleNav.ts). L'écran est monté par layout.tsx et reste en place d'une page à l'autre.
 */
import React, { useState } from "react";
import Link from "next/link";
import { api, Badge, Btn, Card, Empty, ErrorBox, fetchFile, fmtDate, inputStyle, Loading, money, moneyDT, num, Page, Row, Stat, TableWrap, td, th, todayISO, addDaysISO, useLoad, useRequireAuth, useNotice } from "@/components/erp/kit";
import { useRouteTab } from "@/lib/useRouteTab";
import { PAYMENT_PATHS } from "@/lib/moduleNav";
import { useDocText } from "@/lib/documentsText";

export default function PaymentsApp() {
  useRequireAuth();
  const [tab] = useRouteTab(PAYMENT_PATHS, "journal");
  const [from, setFrom] = useState(addDaysISO(-30));
  const [to, setTo] = useState(todayISO());
  const [partyType, setPartyType] = useState("");
  const [notice, notify] = useNotice();
  const L = useDocText();
  const P = L.payments;

  const payments = useLoad(() => api<any[]>("/documents/payments", { query: { from, to, partyType, limit: 500 } }), [from, to, partyType]);
  const aging = useLoad(() => api<any>("/documents/reports/aging", { query: { side: tab === "suppliers" ? "supplier" : "client" } }), [tab]);

  const total = (payments.data || []).filter((p) => !p.voidedAt && p.method !== "credit_note").reduce((s, p) => s + (p.partyType === "client" ? p.amount : -p.amount), 0);

  return (
    <Page eyebrow={P.eyebrow} title={P.title[tab]} subtitle={P.subtitle}
      actions={tab !== "journal" ? <Btn onClick={() => fetchFile(`/reports/business/export/${tab === "clients" ? "aging-clients" : "aging-suppliers"}`).catch((e) => notify(e.message, "err"))}>{P.export}</Btn> : undefined}>
      {notice}
      {tab === "journal" ? (
        <>
          <Card>
            <Row>
              <label style={{ fontSize: 12, fontWeight: 600 }}>{P.from}<br /><input type="date" style={inputStyle} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>{P.to}<br /><input type="date" style={inputStyle} value={to} onChange={(e) => setTo(e.target.value)} /></label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>{P.direction}<br />
                <select style={inputStyle} value={partyType} onChange={(e) => setPartyType(e.target.value)}><option value="">{P.all}</option><option value="client">{P.receipts}</option><option value="supplier">{P.disbursements}</option></select>
              </label>
              <Stat label={P.periodBalance} value={moneyDT(total)} tone={total >= 0 ? "good" : "bad"} />
            </Row>
          </Card>
          {payments.error && <ErrorBox message={payments.error} onRetry={payments.reload} />}
          <Card pad={false}>
            {payments.loading && !payments.data ? <Loading /> : !payments.data?.length ? <Empty>{P.empty}</Empty> : (
              <TableWrap>
                <thead><tr><th style={th}>{L.common.date}</th><th style={th}>{P.payment}</th><th style={th}>{P.document}</th><th style={th}>{P.party}</th><th style={th}>{P.method}</th><th style={{ ...th, ...num }}>{L.common.amount}</th></tr></thead>
                <tbody>{payments.data.map((p) => (
                  <tr key={p.id} style={p.voidedAt ? { opacity: 0.55, textDecoration: "line-through" } : undefined}>
                    <td style={td}>{fmtDate(p.date)}</td><td style={td}>{p.number || p.id}</td>
                    <td style={td}><Link href={`/dashboard/documents/${p.documentId}`} style={{ color: "var(--theme-primary, #4f46e5)" }}>{p.documentNumber}</Link></td>
                    <td style={td}>{p.partyName} {p.partyType === "supplier" && <Badge>{L.common.supplier}</Badge>}</td><td style={td}>{L.method[p.method] || p.method}</td>
                    <td style={{ ...td, ...num }}>{money(p.amount)}</td>
                  </tr>
                ))}</tbody>
              </TableWrap>
            )}
          </Card>
        </>
      ) : (
        <>
          {aging.error && <ErrorBox message={aging.error} onRetry={aging.reload} />}
          {aging.data && (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
                <Stat label={P.current} value={money(aging.data.totals.current)} />
                <Stat label={P.d1_30} value={money(aging.data.totals.d1_30)} />
                <Stat label={P.d31_60} value={money(aging.data.totals.d31_60)} />
                <Stat label={P.d61_90} value={money(aging.data.totals.d61_90)} tone={aging.data.totals.d61_90 > 0 ? "bad" : undefined} />
                <Stat label={P.d90} value={money(aging.data.totals.d90plus)} tone={aging.data.totals.d90plus > 0 ? "bad" : undefined} />
                <Stat label={P.netDue} value={moneyDT(aging.data.totals.net)} />
              </div>
              <Card pad={false}>
                {!aging.data.parties.length ? <Empty>{P.noBalance}</Empty> : (
                  <TableWrap>
                    <thead><tr><th style={th}>{tab === "clients" ? L.common.client : L.common.supplier}</th><th style={{ ...th, ...num }}>{P.current}</th><th style={{ ...th, ...num }}>1–30</th><th style={{ ...th, ...num }}>31–60</th><th style={{ ...th, ...num }}>61–90</th><th style={{ ...th, ...num }}>&gt; 90</th><th style={{ ...th, ...num }}>{P.credits}</th><th style={{ ...th, ...num }}>{P.net}</th></tr></thead>
                    <tbody>{aging.data.parties.map((p: any) => (
                      <tr key={p.key}><td style={{ ...td, fontWeight: 600 }}>{p.partyName}</td>
                        {["current", "d1_30", "d31_60", "d61_90", "d90plus", "credits", "net"].map((k) => <td key={k} style={{ ...td, ...num, color: (k === "d61_90" || k === "d90plus") && p[k] > 0 ? "var(--theme-danger, #ef4444)" : undefined, fontWeight: k === "net" ? 700 : 400 }}>{p[k] ? money(p[k]) : "—"}</td>)}
                      </tr>
                    ))}</tbody>
                  </TableWrap>
                )}
              </Card>
            </>
          )}
        </>
      )}
    </Page>
  );
}
