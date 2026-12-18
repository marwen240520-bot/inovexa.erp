"use client";
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, addDaysISO, Btn, Card, Field, Row, inputStyle, money, moneyDT, num, td, th, TableWrap, todayISO, useLoad, Notice } from "./kit";
import { useCompanyProfile } from "@/lib/company-profile";
import { useDocText } from "@/lib/documentsText";
import { useResponsive } from "@/hooks/useResponsive";

export interface DocMetaType {
  type: string;
  label: string;
  plural: string;
  party: "client" | "supplier";
  settles: boolean;
  stamp: boolean;
  isCredit: boolean;
}

interface EditorLine {
  key: number;
  productId: number | "";
  description: string;
  quantity: string;
  unitPriceHT: string;
  discountPct: string;
  vatRate: string;
}

/** Champ d'une ligne en mode carte (téléphone) : légende visible au-dessus du contrôle ; le nom accessible reste l'aria-label du contrôle. */
function MobileField({ label, full, children }: { label: string; full?: boolean; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, gridColumn: full ? "1 / -1" : undefined }}>
      <span aria-hidden="true" style={{ fontSize: 12, fontWeight: 600, color: "var(--theme-text-secondary)" }}>{label}</span>
      {children}
    </div>
  );
}

const emptyLine = (key: number): EditorLine => ({ key, productId: "", description: "", quantity: "1", unitPriceHT: "", discountPct: "", vatRate: "" });
const numOrUndef = (s: string) => (s.trim() === "" || Number.isNaN(Number(s)) ? undefined : Number(s));

/**
 * Éditeur de brouillon (création ou modification) pour les 8 types de documents.
 * Les montants affichés sont indicatifs : le calcul définitif (arrondis, et en Tunisie timbre et retenue) est fait par le serveur à l'enregistrement.
 */
export default function DocumentEditor({ type, initial, onNotify }: { type: string; initial?: any; onNotify: (msg: string, tone?: "ok" | "err") => void }) {
  const router = useRouter();
  const L = useDocText();
  const { isMobile } = useResponsive();
  // Taux de TVA, taux par défaut et droit de timbre dépendent du pays de la société.
  const profile = useCompanyProfile();
  const meta = useLoad(() => api<{ types: DocMetaType[]; vatRates: number[] }>("/documents/meta"), []);
  const docMeta = meta.data?.types.find((t) => t.type === type);
  const partyKind = docMeta?.party || (["purchase_order", "goods_receipt", "supplier_invoice", "supplier_credit_note"].includes(type) ? "supplier" : "client");
  const vatRates = meta.data?.vatRates || profile.vatRates;

  const parties = useLoad(() => api<any[]>(partyKind === "client" ? "/clients" : "/suppliers"), [partyKind]);
  const products = useLoad(() => api<any[]>("/products"), []);

  const [partyId, setPartyId] = useState<number | "">(initial?.partyId ?? "");
  const [partyName, setPartyName] = useState<string>(initial?.partyId ? "" : initial?.partyName ?? "");
  const [issueDate, setIssueDate] = useState<string>(initial?.issueDate ? String(initial.issueDate).slice(0, 10) : todayISO());
  const [dueDate, setDueDate] = useState<string>(initial?.dueDate ? String(initial.dueDate).slice(0, 10) : "");
  const [validUntil, setValidUntil] = useState<string>(initial?.validUntil ? String(initial.validUntil).slice(0, 10) : type === "quote" ? addDaysISO(30) : "");
  const [externalRef, setExternalRef] = useState<string>(initial?.externalRef ?? "");
  const [notes, setNotes] = useState<string>(initial?.notes ?? "");
  const [globalDiscountPct, setGlobalDiscountPct] = useState<string>(initial?.globalDiscountPct ? String(initial.globalDiscountPct) : "");
  const [applyStamp, setApplyStamp] = useState<"auto" | "yes" | "no">("auto");
  const [seq, setSeq] = useState(1);
  const [lines, setLines] = useState<EditorLine[]>(() =>
    initial?.lines?.length
      ? initial.lines.map((l: any, i: number) => ({
          key: i + 1, productId: l.productId ?? "", description: l.description ?? "", quantity: String(l.quantity), unitPriceHT: String(l.unitPriceHT),
          discountPct: l.discountPct ? String(l.discountPct) : "", vatRate: String(l.vatRate),
        }))
      : [emptyLine(0)],
  );
  const [saving, setSaving] = useState(false);

  const setLine = (key: number, patch: Partial<EditorLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const pickProduct = (key: number, id: string) => {
    if (!id) return setLine(key, { productId: "" });
    const p = products.data?.find((x) => String(x.id) === id);
    setLine(key, { productId: Number(id), description: p?.name ?? "", unitPriceHT: partyKind === "client" ? String(p?.price ?? "") : "", vatRate: p?.vatRate !== undefined ? String(p.vatRate) : "" });
  };

  const preview = useMemo(() => {
    const g = Number(globalDiscountPct) || 0;
    let ht = 0;
    const byRate = new Map<number, number>();
    for (const l of lines) {
      const q = Number(l.quantity) || 0;
      const price = Number(l.unitPriceHT) || 0;
      const d = Number(l.discountPct) || 0;
      const net = q * price * (1 - d / 100) * (1 - g / 100);
      const rate = l.vatRate === "" ? profile.defaultVatRate : Number(l.vatRate);
      ht += net;
      byRate.set(rate, (byRate.get(rate) || 0) + net);
    }
    let vat = 0;
    byRate.forEach((base, rate) => { vat += (base * rate) / 100; });
    return { ht, vat, ttc: ht + vat };
  }, [lines, globalDiscountPct, profile.defaultVatRate]);

  const save = async () => {
    const body: any = {
      partyId: partyId === "" ? undefined : Number(partyId),
      partyName: partyId === "" ? partyName.trim() || undefined : undefined,
      issueDate, dueDate: dueDate || undefined, validUntil: type === "quote" ? validUntil || undefined : undefined,
      externalRef: externalRef.trim() || undefined, notes: notes.trim() || undefined,
      globalDiscountPct: numOrUndef(globalDiscountPct) ?? 0,
      applyStamp: applyStamp === "auto" ? undefined : applyStamp === "yes",
      lines: lines
        .filter((l) => l.productId !== "" || l.description.trim() !== "")
        .map((l) => ({
          productId: l.productId === "" ? undefined : l.productId,
          description: l.description.trim() || undefined,
          quantity: Number(l.quantity),
          unitPriceHT: numOrUndef(l.unitPriceHT),
          discountPct: numOrUndef(l.discountPct),
          vatRate: numOrUndef(l.vatRate),
        })),
    };
    if (!body.lines.length) return onNotify(L.editor.needLine, "err");
    if (partyId === "" && !body.partyName) return onNotify(partyKind === "client" ? L.editor.needClient : L.editor.needSupplier, "err");
    setSaving(true);
    try {
      const saved = initial?.id
        ? await api(`/documents/${initial.id}`, { method: "PUT", body })
        : await api("/documents", { method: "POST", body: { ...body, type } });
      onNotify(L.editor.draftSaved);
      router.push(`/dashboard/documents/${saved.id}`);
    } catch (e: any) {
      onNotify(e.message, "err");
    } finally {
      setSaving(false);
    }
  };

  const partyLabel = partyKind === "client" ? L.common.client : L.common.supplier;

  // Contrôles d'une ligne, communs au tableau (ordinateur) et aux cartes (téléphone).
  const productSelect = (l: EditorLine) => (
    <select aria-label={L.editor.product} style={inputStyle} value={l.productId} onChange={(e) => pickProduct(l.key, e.target.value)}>
      <option value="">{L.editor.free}</option>
      {(products.data || []).map((p) => <option key={p.id} value={p.id}>{p.sku ? `${p.sku} · ` : ""}{p.name}</option>)}
    </select>
  );
  const descriptionInput = (l: EditorLine) => (
    <input aria-label={L.editor.description} style={inputStyle} value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} />
  );
  const quantityInput = (l: EditorLine) => (
    <input aria-label={L.editor.quantity} inputMode="decimal" style={{ ...inputStyle, ...num }} value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
  );
  const priceInput = (l: EditorLine) => (
    <input aria-label={L.editor.unitPriceHT} inputMode="decimal" style={{ ...inputStyle, ...num }} value={l.unitPriceHT} placeholder={L.editor.catalog} onChange={(e) => setLine(l.key, { unitPriceHT: e.target.value })} />
  );
  const discountInput = (l: EditorLine) => (
    <input aria-label={L.editor.discount} inputMode="decimal" style={{ ...inputStyle, ...num }} value={l.discountPct} onChange={(e) => setLine(l.key, { discountPct: e.target.value })} />
  );
  const vatSelect = (l: EditorLine) => (
    <select aria-label={L.common.vat} style={inputStyle} value={l.vatRate} onChange={(e) => setLine(l.key, { vatRate: e.target.value })}>
      <option value="">{L.editor.auto}</option>
      {vatRates.map((r) => <option key={r} value={r}>{r}</option>)}
    </select>
  );
  const removeButton = (l: EditorLine) => (
    <Btn aria-label={L.editor.removeLine} variant="danger" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>×</Btn>
  );

  return (
    <>
      <Card title={L.common.info}>
        <Row>
          <Field label={partyLabel} grow>
            <select style={inputStyle} value={partyId} onChange={(e) => setPartyId(e.target.value === "" ? "" : Number(e.target.value))}>
              <option value="">{partyKind === "client" ? L.editor.walkIn : L.editor.choose}</option>
              {(parties.data || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          {partyId === "" && partyKind === "client" && (
            <Field label={L.editor.clientName} grow><input style={inputStyle} value={partyName} onChange={(e) => setPartyName(e.target.value)} placeholder={L.editor.companyName} /></Field>
          )}
          <Field label={L.common.date}><input type="date" style={inputStyle} value={issueDate} onChange={(e) => setIssueDate(e.target.value)} /></Field>
          {docMeta?.settles && <Field label={L.common.due} hint={L.editor.dueHint}><input type="date" style={inputStyle} value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>}
          {type === "quote" && <Field label={L.editor.validUntil}><input type="date" style={inputStyle} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></Field>}
          <Field label={partyKind === "client" ? L.editor.clientPo : L.editor.supplierInvoiceNo} grow><input style={inputStyle} value={externalRef} onChange={(e) => setExternalRef(e.target.value)} /></Field>
        </Row>
      </Card>

      <Card title={L.common.lines} pad={false}>
        {isMobile ? (
          // Téléphone : une carte par ligne, champs empilés (le tableau à 7 colonnes obligeait à défiler horizontalement pour saisir
          // la quantité ou le prix). Mêmes champs, mêmes libellés d'accessibilité (aria-label) que le tableau.
          <div>
            {lines.map((l, i) => (
              <div key={l.key} data-testid="editor-line" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: 12, borderTop: i ? "1px solid var(--theme-border)" : undefined }}>
                <MobileField label={L.editor.product} full>{productSelect(l)}</MobileField>
                <MobileField label={L.editor.description} full>{descriptionInput(l)}</MobileField>
                <MobileField label={L.editor.qty}>{quantityInput(l)}</MobileField>
                <MobileField label={L.editor.priceHT}>{priceInput(l)}</MobileField>
                <MobileField label={L.editor.discountPct}>{discountInput(l)}</MobileField>
                <MobileField label={L.editor.vatPct}>{vatSelect(l)}</MobileField>
                <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end" }}>{removeButton(l)}</div>
              </div>
            ))}
          </div>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th style={{ ...th, minWidth: 190 }}>{L.editor.product}</th><th style={{ ...th, minWidth: 180 }}>{L.editor.description}</th>
                <th style={{ ...th, ...num }}>{L.editor.qty}</th><th style={{ ...th, ...num }}>{L.editor.priceHT}</th><th style={{ ...th, ...num }}>{L.editor.discountPct}</th><th style={{ ...th, ...num }}>{L.editor.vatPct}</th><th style={th} />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.key}>
                  <td style={td}>{productSelect(l)}</td>
                  <td style={td}>{descriptionInput(l)}</td>
                  <td style={{ ...td, width: 90 }}>{quantityInput(l)}</td>
                  <td style={{ ...td, width: 120 }}>{priceInput(l)}</td>
                  <td style={{ ...td, width: 90 }}>{discountInput(l)}</td>
                  <td style={{ ...td, width: 110 }}>{vatSelect(l)}</td>
                  <td style={td}>{removeButton(l)}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        <div style={{ padding: 12 }}><Btn onClick={() => { setLines((ls) => [...ls, emptyLine(seq)]); setSeq(seq + 1); }}>{L.editor.addLine}</Btn></div>
      </Card>

      <Card title={L.editor.totalsOptions}>
        <Row gap={24}>
          <div style={{ flex: "1 1 300px", display: "flex", flexDirection: "column", gap: 12 }}>
            <Field label={L.editor.globalDiscount}><input inputMode="decimal" style={{ ...inputStyle, maxWidth: 140 }} value={globalDiscountPct} onChange={(e) => setGlobalDiscountPct(e.target.value)} /></Field>
            {docMeta?.stamp && profile.features.stampDuty && (
              <Field label={L.editor.stampDuty}>
                <select style={{ ...inputStyle, maxWidth: 260 }} value={applyStamp} onChange={(e) => setApplyStamp(e.target.value as any)}>
                  <option value="auto">{L.editor.stampAuto}</option><option value="yes">{L.editor.stampYes}</option><option value="no">{L.editor.stampNo}</option>
                </select>
              </Field>
            )}
            <Field label={L.common.notes}><textarea style={{ ...inputStyle, minHeight: 70, resize: "vertical" }} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          </div>
          <div style={{ flex: "0 1 300px", minWidth: 240, fontVariantNumeric: "tabular-nums" }}>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}><span>{L.common.totalHT}</span><strong>{money(preview.ht)}</strong></div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}><span>{L.common.vat}</span><strong>{money(preview.vat)}</strong></div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderTop: "1px solid var(--theme-border)", fontSize: 18 }}><span>{L.common.totalTTC}</span><strong>{moneyDT(preview.ttc)}</strong></div>
            <Notice tone="blue">{profile.features.stampDuty ? L.editor.previewTn : L.editor.preview}</Notice>
          </div>
        </Row>
      </Card>

      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <Btn onClick={() => router.back()}>{L.common.cancel}</Btn>
        <Btn variant="primary" busy={saving} onClick={save}>{L.editor.saveDraft}</Btn>
      </div>
    </>
  );
}
