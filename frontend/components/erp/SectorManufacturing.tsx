"use client";
import React, { useEffect, useState } from "react";
import { Btn, ErrorBox, Field, Loading, Modal, inputStyle } from "@/components/erp/kit";
import { SectorLinkPicker } from "@/components/erp/SectorLinkPicker";
import { SectorRecord, sectorApi } from "@/lib/sectorModules";

type Row = { productId: number | null; name: string | null; quantity: string };

/** Composants d'une nomenclature : produits du stock × quantité pour un lot ; le coût estimé est recalculé par le serveur. */
export function BomEditor({ moduleKey, record, tx, onClose, onSaved }: { moduleKey: string; record: SectorRecord; tx: Record<string, string>; onClose: () => void; onSaved: (message: string) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [cost, setCost] = useState<number>(Number(record.amount));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    sectorApi.lines(moduleKey, record.id).then(
      (d) => { if (alive) { setRows(d.items.map((i) => ({ productId: i.productId, name: i.name, quantity: String(i.quantity) }))); setCost(d.estimatedCost); } },
      (e) => { if (alive) setError(e instanceof Error ? e.message : "Erreur"); },
    );
    return () => { alive = false; };
  }, [moduleKey, record.id]);

  const search = (q: string) => sectorApi.lookup("product", q).then((rs) => rs.map((r) => ({ id: r.id, label: r.name })));
  const save = async () => {
    if (!rows) return;
    setBusy(true); setError(null);
    try {
      const lines = rows.filter((r) => r.productId).map((r) => ({ productId: r.productId as number, quantity: Number(r.quantity.replace(",", ".")) }));
      const out = await sectorApi.setLines(moduleKey, record.id, lines);
      setCost(out.estimatedCost);
      onSaved(tx.compsSaved);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`${tx.comps} · ${record.reference}`} onClose={onClose} width={640} footer={<><Btn onClick={onClose}>{tx.close}</Btn><Btn variant="primary" busy={busy} onClick={save}>{tx.saveComps}</Btn></>}>
      {error && <ErrorBox message={error} />}
      {!rows ? <Loading /> : (
        <div className="flex flex-col gap-2">
          {rows.map((r, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="grow">
                <SectorLinkPicker label={i === 0 ? tx.comps : ""} valueId={r.productId} valueLabel={r.name} search={search} tx={{ search: tx.searchProd, none: "—", remove: tx.del }}
                  onChange={(id, label) => setRows(rows.map((x, j) => (j === i ? { ...x, productId: id, name: label } : x)))} />
              </div>
              <input aria-label="quantité" inputMode="decimal" value={r.quantity} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} className="w-24" style={inputStyle} />
              <Btn variant="danger" onClick={() => setRows(rows.filter((_, j) => j !== i))}>×</Btn>
            </div>
          ))}
          <div><Btn onClick={() => setRows([...rows, { productId: null, name: null, quantity: "1" }])}>+ {tx.addComp}</Btn></div>
          <div className="text-sm text-[var(--theme-text-secondary)]">{tx.bomCost} : <strong>{cost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
        </div>
      )}
    </Modal>
  );
}

/** Terminer un ordre de fabrication : quantité produite et rebuts ; le serveur sort les matières et entre le produit fini. */
export function FinishDialog({ moduleKey, record, tx, onClose, onDone }: { moduleKey: string; record: SectorRecord; tx: Record<string, string>; onClose: () => void; onDone: (r: { consumed: number; unitCost: number }) => void }) {
  const [produced, setProduced] = useState(String(record.quantity || ""));
  const [scrap, setScrap] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setError(null);
    try {
      const out = await sectorApi.complete(moduleKey, record.id, { produced: Number(produced.replace(",", ".")), ...(scrap ? { scrap: Number(scrap.replace(",", ".")) } : {}) });
      onDone({ consumed: out.consumed.length, unitCost: out.unitCost });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`${tx.finish} · ${record.reference}`} onClose={onClose} footer={<><Btn onClick={onClose}>{tx.close}</Btn><Btn variant="primary" busy={busy} onClick={run}>{tx.confirm}</Btn></>}>
      {error && <ErrorBox message={error} />}
      <p className="mt-0 text-sm text-[var(--theme-text-secondary)]">{tx.finHelp}</p>
      <div className="flex gap-3">
        <Field label={tx.finProduced} grow><input inputMode="decimal" value={produced} onChange={(e) => setProduced(e.target.value)} style={inputStyle} /></Field>
        <Field label={tx.finScrap} grow><input inputMode="decimal" value={scrap} onChange={(e) => setScrap(e.target.value)} style={inputStyle} /></Field>
      </div>
    </Modal>
  );
}
