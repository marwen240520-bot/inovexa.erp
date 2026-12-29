"use client";
import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  api, Badge, Btn, Card, ErrorBox, fetchFile, Field, fmtDate, inputStyle, Loading, Modal, money, moneyDT, num, Page, qty, Row, StatusBadge, TableWrap, td, th,
  todayISO, useLoad, useNotice, useRequireAuth, Notice,
} from "@/components/erp/kit";
import { DOCUMENT_LANGUAGES, DOCUMENT_LANGUAGE_NAMES, isDocumentLanguage, useCompanyProfile } from "@/lib/company-profile";
import { documentListPath } from "@/lib/moduleNav";
import { typeName, useDocText, type DocType } from "@/lib/documentsText";

/** Moyens de paiement proposés (l'avoir n'est pas un moyen que l'on choisit : il vient d'une imputation). */
const METHOD_KEYS = ["cash", "card", "transfer", "check", "draft", "mobile", "other"] as const;

type ModalKind = null | "pay" | "send" | "cancel" | "credit" | "remind" | "void";

/** Liste de la langue du PDF, à côté du bouton « PDF » : plus étroite qu'un champ de formulaire. */
const pdfLanguageSelectStyle: React.CSSProperties = { ...inputStyle, width: "auto", minWidth: 0, padding: "6px 8px" };

export default function DocumentDetail() {
  useRequireAuth();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const L = useDocText();
  const T = L.detail;
  const [notice, notify] = useNotice();
  const doc = useLoad(() => api<any>(`/documents/${id}`), [id]);
  const [modal, setModal] = useState<ModalKind>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const d = doc.data;
  // Pays de la société : libellé de l'identifiant fiscal, facture électronique TEIF (Tunisie uniquement).
  const profile = useCompanyProfile();
  const teif = profile.features.teif;
  // Langue du PDF : celle des documents de la société, sauf choix contraire pour ce téléchargement.
  const [pdfLangChoice, setPdfLangChoice] = useState("");
  const pdfLang = isDocumentLanguage(pdfLangChoice) ? pdfLangChoice : profile.documentLanguage;

  // Formulaires des fenêtres
  const [pay, setPay] = useState({ amount: "", method: "transfer", date: todayISO(), reference: "" });
  const [send, setSend] = useState({ to: "", subject: "", message: "" });
  const [reason, setReason] = useState("");
  const [voidTarget, setVoidTarget] = useState<any>(null);
  const [fullCredit, setFullCredit] = useState(true);
  const [creditQty, setCreditQty] = useState<Record<number, string>>({});
  const [creditReturn, setCreditReturn] = useState<Record<number, boolean>>({});
  const [level, setLevel] = useState("1");

  const run = async (key: string, fn: () => Promise<any>, ok: string, then?: (r: any) => void) => {
    setBusy(key);
    try {
      const r = await fn();
      notify(ok);
      setModal(null);
      if (then) then(r); else await doc.reload();
    } catch (e: any) {
      notify(e.message, "err");
    } finally {
      setBusy(null);
    }
  };

  if (doc.loading && !d) return <Page title={T.document}><Loading /></Page>;
  if (!d) return <Page title={T.document}>{doc.error && <ErrorBox message={doc.error} onRetry={doc.reload} />}</Page>;

  const a = d.allowedActions || {};
  const settles = ["invoice", "credit_note", "supplier_invoice", "supplier_credit_note"].includes(d.type);
  const isCredit = d.type === "credit_note" || d.type === "supplier_credit_note";
  const label = typeName(L, d.type, d.typeLabel);
  const title = `${label} ${d.number || L.common.draftParen}`;

  const openPay = () => { setPay({ amount: String(d.balanceDue), method: "transfer", date: todayISO(), reference: "" }); setModal("pay"); };
  const openSend = () => { setSend({ to: d.partyEmail || "", subject: `${label} ${d.number}`, message: "" }); setModal("send"); };
  const openCredit = () => {
    const q: Record<number, string> = {}; const r: Record<number, boolean> = {};
    d.lines.forEach((l: any) => { q[l.id] = ""; r[l.id] = true; });
    setCreditQty(q); setCreditReturn(r); setFullCredit(true); setModal("credit");
  };

  const submitCredit = () => {
    const body: any = { to: d.type === "invoice" ? "credit_note" : "supplier_credit_note" };
    if (!fullCredit) {
      const creditLines = d.lines.filter((l: any) => Number(creditQty[l.id]) > 0).map((l: any) => ({ lineId: l.id, quantity: Number(creditQty[l.id]), returnToStock: creditReturn[l.id] }));
      if (!creditLines.length) return notify(T.creditNeedQty, "err");
      body.creditLines = creditLines;
    }
    run("credit", () => api(`/documents/${d.id}/convert`, { method: "POST", body }), L.createdDraft[body.to as DocType], (r) => router.push(`/dashboard/documents/${r.id}`));
  };

  return (
    <Page
      title={title}
      subtitle={`${d.partyName}${d.partyTaxId ? ` · ${profile.countryCode === "TN" ? T.taxIdTn : T.taxId} ${d.partyTaxId}` : ""}`}
      actions={
        <>
          <Btn onClick={() => router.push(documentListPath(d.type))}>{T.backToList}</Btn>
          {a.edit && <Link href={`/dashboard/documents/${d.id}/edit`}><Btn>{T.edit}</Btn></Link>}
          {a.validate && <Btn variant="primary" busy={busy === "validate"} onClick={() => run("validate", () => api(`/documents/${d.id}/validate`, { method: "POST" }), T.validated)}>{T.validate}</Btn>}
          {a.decide && <Btn variant="success" busy={busy === "accept"} onClick={() => run("accept", () => api(`/documents/${d.id}/accept`, { method: "POST" }), T.accepted)}>{T.acceptQuote}</Btn>}
          {a.decide && <Btn variant="danger" busy={busy === "reject"} onClick={() => run("reject", () => api(`/documents/${d.id}/reject`, { method: "POST" }), T.rejected)}>{T.reject}</Btn>}
          {(a.convertTo || []).filter((t: string) => t !== "credit_note" && t !== "supplier_credit_note").map((t: string) => (
            <Btn key={t} variant="primary" busy={busy === `conv-${t}`} onClick={() => run(`conv-${t}`, () => api(`/documents/${d.id}/convert`, { method: "POST", body: { to: t } }), L.createdDraft[t as DocType] ?? L.common.draft, (r) => router.push(`/dashboard/documents/${r.id}`))}>
              {L.convertTo[t as DocType] ?? t}
            </Btn>
          ))}
          {(a.convertTo || []).some((t: string) => t.endsWith("credit_note")) && <Btn onClick={openCredit}>{T.createCredit}</Btn>}
          {a.pay && <Btn variant="success" onClick={openPay}>{d.partyType === "client" ? T.collect : T.pay}</Btn>}
          {a.pay && d.type === "invoice" && d.overdue && <Btn onClick={() => setModal("remind")}>{T.remind}</Btn>}
          {a.send && <Btn onClick={openSend}>{T.send}</Btn>}
          {d.lockedAt && (
            <select aria-label={T.pdfLanguage} title={T.pdfLanguage} value={pdfLang} onChange={(e) => setPdfLangChoice(e.target.value)}
              style={pdfLanguageSelectStyle}>
              {DOCUMENT_LANGUAGES.map((l) => <option key={l} value={l}>{DOCUMENT_LANGUAGE_NAMES[l]}</option>)}
            </select>
          )}
          {d.lockedAt && <Btn onClick={() => fetchFile(`/documents/${d.id}/pdf`, { open: true, query: { lang: pdfLang } }).catch((e) => notify(e.message, "err"))}>{T.pdf}</Btn>}

          <Btn busy={busy === "dup"} onClick={() => run("dup", () => api(`/documents/${d.id}/duplicate`, { method: "POST" }), T.duplicated, (r) => router.push(`/dashboard/documents/${r.id}`))}>{T.duplicate}</Btn>
          {a.cancel && <Btn variant="danger" onClick={() => { setReason(""); setModal("cancel"); }}>{T.cancel}</Btn>}
          {a.delete && <Btn variant="danger" busy={busy === "del"} onClick={() => { if (confirm(T.confirmDelete)) run("del", () => api(`/documents/${d.id}`, { method: "DELETE" }), T.deleted, () => router.push(documentListPath(d.type))); }}>{T.delete}</Btn>}
        </>
      }
    >
      {notice}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        <StatusBadge status={d.status} />
        {d.lockedAt && settles && <StatusBadge status={d.paymentStatus} />}
        {d.overdue && <Badge tone="red">{T.overdue}</Badge>}
        {d.lockedAt && <Badge tone="violet">{T.locked}</Badge>}
        {teif && d.lockedAt && d.status !== "cancelled" && (d.type === "invoice" || d.type === "credit_note") && (
          d.ttnReference
            ? <Badge tone="green">{T.ttnCertified(d.ttnReference, d.ttnValidatedAt ? fmtDate(d.ttnValidatedAt) : "")}</Badge>
            : <Badge tone="amber">{T.ttnNotCertified}</Badge>
        )}
      </div>

      {teif && d.lockedAt && d.status !== "cancelled" && (d.type === "invoice" || d.type === "credit_note") && (
        <Card title={T.einvoiceTitle}>
          <p style={{ margin: "0 0 10px", fontSize: 14, color: "var(--theme-text-secondary)" }}>
            {d.ttnReference ? T.ttnDone : T.ttnTodo}
          </p>
          <Row>
            <Btn onClick={() => fetchFile(`/documents/${d.id}/teif`).catch((e) => notify(e.message, "err"))}>{T.ttnDownload}</Btn>
            <Btn variant={d.ttnReference ? undefined : "primary"} busy={busy === "ttn"} onClick={() => {
              const reference = prompt(T.ttnPrompt, d.ttnReference || "");
              if (reference === null) return;
              run("ttn", () => api(`/documents/${d.id}/ttn`, { method: "PUT", body: { reference } }), reference.trim() ? T.ttnSaved : T.ttnCleared);
            }}>{d.ttnReference ? T.ttnEdit : T.ttnEnter}</Btn>
          </Row>
        </Card>
      )}

      {!d.lockedAt && <Notice tone="blue">{T.draftNotice}</Notice>}

      <Card title={L.common.info}>
        <Row gap={28}>
          <Info k={L.common.date} v={fmtDate(d.issueDate)} />
          {d.dueDate && <Info k={L.common.due} v={fmtDate(d.dueDate)} />}
          {d.validUntil && <Info k={T.validUntil} v={fmtDate(d.validUntil)} />}
          {d.externalRef && <Info k={L.common.reference} v={d.externalRef} />}
          {d.partyAddress && <Info k={T.address} v={d.partyAddress} />}
          {d.partyEmail && <Info k={T.email} v={d.partyEmail} />}
          {d.paymentTerms && <Info k={T.terms} v={d.paymentTerms} />}
        </Row>
        {d.notes && <p style={{ margin: "12px 0 0", fontSize: 14, whiteSpace: "pre-wrap" }}>{d.notes}</p>}
      </Card>

      <Card title={L.common.lines} pad={false}>
        <TableWrap>
          <thead><tr><th style={th}>{L.editor.description}</th><th style={{ ...th, ...num }}>{L.editor.qty}</th><th style={{ ...th, ...num }}>{T.unitPriceHT}</th><th style={{ ...th, ...num }}>{L.editor.discount}</th><th style={{ ...th, ...num }}>{L.common.vat}</th><th style={{ ...th, ...num }}>{L.common.totalHT}</th><th style={{ ...th, ...num }}>{L.common.totalTTC}</th></tr></thead>
          <tbody>
            {d.lines.map((l: any) => (
              <tr key={l.id}>
                <td style={td}>{l.description}{l.sku && <div style={{ fontSize: 12, color: "var(--theme-text-secondary)" }}>{l.sku}</div>}</td>
                <td style={{ ...td, ...num }}>{qty(l.quantity)}{l.processedQty > 0 && <div style={{ fontSize: 11, color: "var(--theme-text-secondary)" }}>{T.processed} {qty(l.processedQty)}</div>}</td>
                <td style={{ ...td, ...num }}>{money(l.unitPriceHT)}</td>
                <td style={{ ...td, ...num }}>{l.discountPct ? `${l.discountPct} %` : "—"}</td>
                <td style={{ ...td, ...num }}>{l.vatRate} %</td>
                <td style={{ ...td, ...num }}>{money(l.netHT)}</td>
                <td style={{ ...td, ...num }}>{money(l.totalTTC)}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 360px", minWidth: 0 }}>
          {d.linkedDocuments?.length > 0 && (
            <Card title={T.linked}>
              {d.linkedDocuments.map((l: any) => (
                <div key={l.id} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", fontSize: 14 }}>
                  <Link href={`/dashboard/documents/${l.id}`} style={{ color: "var(--theme-primary, #4f46e5)", fontWeight: 600 }}>{typeName(L, l.type, l.label)} {l.number || L.common.draftParen}</Link>
                  <span>{moneyDT(l.totalTTC)}</span>
                </div>
              ))}
            </Card>
          )}
          {d.installments?.length > 0 && (
            <Card title={T.schedule} pad={false}>
              <TableWrap>
                <thead><tr><th style={th}>{L.common.due}</th><th style={th}>{T.label}</th><th style={{ ...th, ...num }}>{L.common.amount}</th><th style={{ ...th, ...num }}>{T.settled}</th><th style={th}>{L.common.status}</th></tr></thead>
                <tbody>{d.installments.map((i: any) => (
                  <tr key={i.id}><td style={td}>{fmtDate(i.dueDate)}</td><td style={td}>{i.label || "—"}</td><td style={{ ...td, ...num }}>{money(i.amount)}</td><td style={{ ...td, ...num }}>{money(i.paidAmount)}</td>
                    <td style={td}><StatusBadge status={Number(i.paidAmount) + 0.0005 >= Number(i.amount) ? "paid" : Number(i.paidAmount) > 0 ? "partial" : String(i.dueDate).slice(0, 10) < todayISO() ? "unpaid" : "none"} /></td></tr>
                ))}</tbody>
              </TableWrap>
            </Card>
          )}
        </div>

        <Card title={d.currency ? `${T.totals} (${d.currency})` : T.totals} style={{ flex: "0 1 380px", minWidth: 290 }}>
          <div style={{ fontVariantNumeric: "tabular-nums", fontSize: 14 }}>
            <Total k={L.common.totalHT} v={d.totalHT} />
            {Number(d.discountTotal) > 0 && <Total k={T.discounts} v={-d.discountTotal} muted />}
            {(d.vatBreakdown || []).map((g: any) => <Total key={g.rate} k={T.vatLine(g.rate, money(g.baseHT))} v={g.vatAmount} muted />)}
            <Total k={L.common.totalTTC} v={d.totalTTC} strong />
            {Number(d.stampDuty) > 0 && <Total k={T.stampDuty} v={d.stampDuty} />}
            {Number(d.withholdingAmount) > 0 && <Total k={T.withholding(d.withholdingRate)} v={-d.withholdingAmount} />}
            {settles && <Total k={isCredit ? T.netCredit : T.netToPay} v={d.netToPay} strong />}
            {settles && d.lockedAt && <Total k={T.alreadyPaid} v={d.paidAmount} muted />}
            {settles && d.lockedAt && <Total k={T.balanceDue} v={d.balanceDue} strong tone={Number(d.balanceDue) > 0 ? "bad" : "good"} />}
            {d.amountInWords ? <p style={{ margin: "10px 0 0", fontSize: 12, color: "var(--theme-text-secondary)", fontStyle: "italic" }}>{d.amountInWords}</p> : null}
          </div>
        </Card>
      </div>

      {d.payments?.length > 0 && (
        <Card title={T.payments} pad={false}>
          <TableWrap>
            <thead><tr><th style={th}>{T.no}</th><th style={th}>{L.common.date}</th><th style={th}>{T.method}</th><th style={th}>{L.common.reference}</th><th style={{ ...th, ...num }}>{L.common.amount}</th><th style={th} /></tr></thead>
            <tbody>
              {d.payments.map((p: any) => (
                <tr key={p.id} style={p.voidedAt ? { opacity: 0.55, textDecoration: "line-through" } : undefined}>
                  <td style={td}>{p.number || p.id}</td><td style={td}>{fmtDate(p.date)}</td><td style={td}>{L.method[p.method] || p.method}</td><td style={td}>{p.reference || L.common.none}</td>
                  <td style={{ ...td, ...num }}>{money(p.amount)}</td>
                  <td style={td}>{p.voidedAt ? <Badge tone="red">{T.voided}</Badge> : p.method !== "credit_note" && <Btn variant="danger" onClick={() => { setVoidTarget(p); setReason(""); setModal("void"); }}>{T.cancel}</Btn>}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}

      {modal === "pay" && (
        <Modal title={d.partyType === "client" ? T.payTitleClient : T.payTitleSupplier} onClose={() => setModal(null)}
          footer={<><Btn onClick={() => setModal(null)}>{L.common.close}</Btn><Btn variant="success" busy={busy === "pay"} onClick={() => run("pay", () => api(`/documents/${d.id}/payments`, { method: "POST", body: { amount: Number(pay.amount), method: pay.method, date: pay.date, reference: pay.reference || undefined } }), T.paymentSaved)}>{L.common.save}</Btn></>}>
          <Row>
            <Field label={T.amountLeft(money(d.balanceDue))} grow><input inputMode="decimal" style={inputStyle} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
            <Field label={L.common.date}><input type="date" style={inputStyle} value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} /></Field>
          </Row>
          <Row>
            <Field label={T.paymentMethod} grow>
              <select style={inputStyle} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                {METHOD_KEYS.map((k) => <option key={k} value={k}>{L.method[k]}</option>)}
              </select>
            </Field>
            <Field label={T.paymentRef} grow><input style={inputStyle} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></Field>
          </Row>
          <Notice tone="blue">{T.payNotice}</Notice>
        </Modal>
      )}

      {modal === "send" && (
        <Modal title={T.sendTitle} onClose={() => setModal(null)}
          footer={<><Btn onClick={() => setModal(null)}>{L.common.close}</Btn><Btn variant="primary" busy={busy === "send"} onClick={() => run("send", () => api(`/documents/${d.id}/send`, { method: "POST", body: { to: send.to || undefined, subject: send.subject || undefined, message: send.message || undefined } }), T.sent)}>{L.common.send}</Btn></>}>
          <Field label={T.to}><input type="email" style={inputStyle} value={send.to} onChange={(e) => setSend({ ...send, to: e.target.value })} /></Field>
          <Field label={T.subject}><input style={inputStyle} value={send.subject} onChange={(e) => setSend({ ...send, subject: e.target.value })} /></Field>
          <Field label={T.message}><textarea style={{ ...inputStyle, minHeight: 90 }} value={send.message} onChange={(e) => setSend({ ...send, message: e.target.value })} /></Field>
        </Modal>
      )}

      {modal === "cancel" && (
        <Modal title={T.cancelTitle} onClose={() => setModal(null)}
          footer={<><Btn onClick={() => setModal(null)}>{L.common.close}</Btn><Btn variant="danger" busy={busy === "cancel"} onClick={() => run("cancel", () => api(`/documents/${d.id}/cancel`, { method: "POST", body: { reason: reason || undefined } }), T.cancelled)}>{T.confirmCancel}</Btn></>}>
          <Field label={T.reason}><input style={inputStyle} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        </Modal>
      )}

      {modal === "void" && voidTarget && (
        <Modal title={T.voidTitle(String(voidTarget.number || voidTarget.id))} onClose={() => setModal(null)}
          footer={<><Btn onClick={() => setModal(null)}>{L.common.close}</Btn><Btn variant="danger" busy={busy === "void"} onClick={() => { if (!reason.trim()) return notify(T.reasonRequired, "err"); run("void", () => api(`/documents/payments/${voidTarget.id}/void`, { method: "POST", body: { reason } }), T.voided2); }}>{T.voidButton}</Btn></>}>
          <Field label={T.voidReason}><input style={inputStyle} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <Notice>{T.voidNotice}</Notice>
        </Modal>
      )}

      {modal === "remind" && (
        <Modal title={T.remindTitle} onClose={() => setModal(null)}
          footer={<><Btn onClick={() => setModal(null)}>{L.common.close}</Btn><Btn variant="primary" busy={busy === "remind"} onClick={() => run("remind", () => api(`/documents/${d.id}/remind`, { method: "POST", body: { level: Number(level), sendEmail: true } }), T.reminded)}>{T.remindSend}</Btn></>}>
          <Field label={T.remindLevel}>
            <select style={inputStyle} value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="1">{T.level1}</option><option value="2">{T.level2}</option><option value="3">{T.level3}</option>
            </select>
          </Field>
        </Modal>
      )}

      {modal === "credit" && (
        <Modal title={T.creditTitle} width={680} onClose={() => setModal(null)}
          footer={<><Btn onClick={() => setModal(null)}>{L.common.close}</Btn><Btn variant="primary" busy={busy === "credit"} onClick={submitCredit}>{T.creditCreate}</Btn></>}>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
            <input type="checkbox" checked={fullCredit} onChange={(e) => setFullCredit(e.target.checked)} /> {T.creditFull}
          </label>
          {!fullCredit && (
            <TableWrap>
              <thead><tr><th style={th}>{T.line}</th><th style={{ ...th, ...num }}>{T.invoiced}</th><th style={{ ...th, ...num }}>{T.toCredit}</th><th style={th}>{T.restock}</th></tr></thead>
              <tbody>
                {d.lines.map((l: any) => (
                  <tr key={l.id}>
                    <td style={td}>{l.description}</td><td style={{ ...td, ...num }}>{qty(l.quantity)}</td>
                    <td style={{ ...td, width: 110 }}><input aria-label={T.qtyToCredit(l.description)} inputMode="decimal" style={{ ...inputStyle, ...num }} value={creditQty[l.id] ?? ""} onChange={(e) => setCreditQty({ ...creditQty, [l.id]: e.target.value })} /></td>
                    <td style={td}><input type="checkbox" aria-label={T.restockAria} checked={!!creditReturn[l.id]} onChange={(e) => setCreditReturn({ ...creditReturn, [l.id]: e.target.checked })} /></td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
          <Notice tone="blue">{T.creditNotice}</Notice>
        </Modal>
      )}
    </Page>
  );
}

function Info({ k, v }: { k: string; v: React.ReactNode }) {
  return <div><div style={{ fontSize: 12, color: "var(--theme-text-secondary)", fontWeight: 600 }}>{k}</div><div style={{ fontSize: 14 }}>{v}</div></div>;
}

function Total({ k, v, strong, muted, tone }: { k: string; v: number; strong?: boolean; muted?: boolean; tone?: "good" | "bad" }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: strong ? "7px 0" : "3px 0", borderTop: strong ? "1px solid var(--theme-border)" : undefined, fontWeight: strong ? 800 : 500, color: tone === "bad" ? "var(--theme-danger, #ef4444)" : tone === "good" ? "var(--theme-success, #10b981)" : muted ? "var(--theme-text-secondary)" : undefined }}>
      <span>{k}</span><span>{money(v)}</span>
    </div>
  );
}
