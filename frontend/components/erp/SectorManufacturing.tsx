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

type Avail = Awaited<ReturnType<typeof sectorApi.availability>>;

/** Chambres libres ou occupées sur une période (hôtellerie). */
export function AvailabilityDialog({ tx, onClose }: { tx: Record<string, string>; onClose: () => void }) {
  const [from, setFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date(new Date().getTime() + 86400000).toISOString().slice(0, 10));
  const [data, setData] = useState<Avail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setError(null);
    try { setData(await sectorApi.availability(from, to)); } catch (e) { setData(null); setError(e instanceof Error ? e.message : "Erreur"); } finally { setBusy(false); }
  };
  return (
    <Modal title={tx.availability} onClose={onClose} width={640} footer={<Btn onClick={onClose}>{tx.close}</Btn>}>
      <div className="flex items-end gap-3">
        <Field label={tx.availFrom}><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={inputStyle} /></Field>
        <Field label={tx.availTo}><input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={inputStyle} /></Field>
        <div className="pb-1"><Btn variant="primary" busy={busy} onClick={run}>{tx.availCheck}</Btn></div>
      </div>
      {error && <ErrorBox message={error} />}
      {data && (
        <div className="mt-3">
          <p className="text-sm">{tx.availSummary.replace("{free}", String(data.free)).replace("{total}", String(data.total)).replace("{nights}", String(data.nights))}</p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {data.items.map((i) => (
              <li key={i.id}>
                <strong>{i.room}</strong> · {i.free ? tx.availFree : i.blocked ? tx.availBlocked : `${tx.availBusy} (${i.bookings.map((b) => `${b.from} → ${b.to}`).join(", ")})`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}

/** Vente de plats : nombre de portions servies ; le serveur sort les ingrédients du stock. */
export function ServeDialog({ moduleKey, record, tx, onClose, onDone }: { moduleKey: string; record: SectorRecord; tx: Record<string, string>; onClose: () => void; onDone: (message: string) => void }) {
  const [portions, setPortions] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setError(null);
    try {
      const out = await sectorApi.serve(moduleKey, record.id, Number(portions.replace(",", ".")));
      onDone(tx.served.replace("{n}", String(out.portions)).replace("{k}", String(out.consumed.length)));
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); } finally { setBusy(false); }
  };
  return (
    <Modal title={`${tx.serve} · ${record.reference}`} onClose={onClose} footer={<><Btn onClick={onClose}>{tx.close}</Btn><Btn variant="primary" busy={busy} onClick={run}>{tx.confirm}</Btn></>}>
      {error && <ErrorBox message={error} />}
      <p className="mt-0 text-sm text-[var(--theme-text-secondary)]">{tx.serveHelp}</p>
      <Field label={tx.portions}><input inputMode="decimal" value={portions} onChange={(e) => setPortions(e.target.value)} style={inputStyle} /></Field>
    </Modal>
  );
}

type Trace = Awaited<ReturnType<typeof sectorApi.trace>>;
type Budget = Awaited<ReturnType<typeof sectorApi.budget>>;
type Needs = Awaited<ReturnType<typeof sectorApi.needs>>;

/** Traçabilité d'un lot : apports → lots de transformation → expéditions. */
export function TraceDialog({ tx, initialLot, onClose }: { tx: Record<string, string>; initialLot: string; onClose: () => void }) {
  const [lot, setLot] = useState(initialLot);
  const [data, setData] = useState<Trace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setError(null);
    try { setData(await sectorApi.trace(lot.trim())); } catch (e) { setData(null); setError(e instanceof Error ? e.message : "Erreur"); } finally { setBusy(false); }
  };
  const block = (title: string, rows: Trace["intakes"]) => (
    <div className="mt-3">
      <strong className="text-sm">{title} ({rows.length})</strong>
      {rows.length === 0 ? <p className="m-0 text-sm text-[var(--theme-text-secondary)]">{tx.traceNone}</p> : (
        <ul className="m-0 list-none p-0 text-sm">{rows.map((r) => <li key={r.id}>{r.reference} · {r.title}{r.party ? ` · ${r.party}` : ""} · {r.quantity}{r.date ? ` · ${r.date}` : ""}</li>)}</ul>
      )}
    </div>
  );
  return (
    <Modal title={tx.trace} onClose={onClose} width={640} footer={<Btn onClick={onClose}>{tx.close}</Btn>}>
      <div className="flex items-end gap-3">
        <Field label={tx.traceLot}><input value={lot} onChange={(e) => setLot(e.target.value)} style={inputStyle} /></Field>
        <div className="pb-1"><Btn variant="primary" busy={busy} onClick={run}>{tx.availCheck}</Btn></div>
      </div>
      {error && <ErrorBox message={error} />}
      {data && <>{block(tx.traceIntakes, data.intakes)}{block(tx.traceBatches, data.batches)}{block(tx.traceExports, data.exports)}</>}
    </Modal>
  );
}

/** BTP : budget approuvé, métrés validés et situations par chantier. */
export function BudgetDialog({ tx, onClose }: { tx: Record<string, string>; onClose: () => void }) {
  const [data, setData] = useState<Budget | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { sectorApi.budget().then(setData).catch((e) => setError(e instanceof Error ? e.message : "Erreur")); }, []);
  const n = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <Modal title={tx.budgetSummary} onClose={onClose} width={720} footer={<Btn onClick={onClose}>{tx.close}</Btn>}>
      {error && <ErrorBox message={error} />}
      {data && data.items.length === 0 && <p className="text-sm">{tx.traceNone}</p>}
      {data && data.items.length > 0 && (
        <table className="w-full text-sm">
          <thead><tr><th align="left">{tx.site}</th><th align="right">{tx.budgetCol}</th><th align="right">{tx.executedCol}</th><th align="right">{tx.remainingCol}</th>{data.claimsIncluded && <th align="right">{tx.claimedCol}</th>}</tr></thead>
          <tbody>
            {data.items.map((i) => (
              <tr key={i.site}>
                <td>{i.site}{i.overrun ? ` ⚠ ${tx.overrun}` : i.unbudgeted ? ` ⚠ ${tx.unbudgeted}` : ""}</td>
                <td align="right">{n(i.budget)}</td><td align="right">{n(i.executed)}{i.progress !== null ? ` (${i.progress}%)` : ""}</td><td align="right">{n(i.remaining)}</td>
                {data.claimsIncluded && <td align="right">{n(i.claimed)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}

/** Textile : matières à prévoir pour un ordre de production. */
export function NeedsDialog({ moduleKey, record, tx, onClose }: { moduleKey: string; record: SectorRecord; tx: Record<string, string>; onClose: () => void }) {
  const [data, setData] = useState<Needs | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { sectorApi.needs(moduleKey, record.id).then(setData).catch((e) => setError(e instanceof Error ? e.message : "Erreur")); }, [moduleKey, record.id]);
  return (
    <Modal title={`${tx.needs} · ${record.reference}`} onClose={onClose} width={680} footer={<Btn onClick={onClose}>{tx.close}</Btn>}>
      {error && <ErrorBox message={error} />}
      {data && (
        <>
          <p className="mt-0 text-sm">{data.model} × {data.pieces} · {tx.totalCost} : {data.totalCost.toFixed(2)}</p>
          <ul className="m-0 list-none p-0 text-sm">
            {data.items.map((i) => <li key={i.productId}>{i.name} : {i.needed} {i.unit ?? ""} · {tx.stockCol} {i.available}{i.shortage > 0 ? ` · ⚠ ${tx.shortage} ${i.shortage}` : ""}</li>)}
          </ul>
        </>
      )}
    </Modal>
  );
}
