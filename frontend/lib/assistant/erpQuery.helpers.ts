// Aides pures du moteur de requêtes (nombres, dates, statuts, noms). Extrait de erpQuery.ts.
import type { ModuleName } from "./erpQuery";
import { Period, toIso } from "./period";

export const DAY = 86400000;

export function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  const n = Number(String(v).replace(/[\s\u00a0]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}
export const firstNum = (...vals: unknown[]) => {
  for (const v of vals) {
    if (v === null || v === undefined || v === "") continue;
    const n = num(v);
    if (n !== 0 || v === 0 || v === "0") return n;
  }
  return 0;
};
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
// min / max sans « ... » : Math.min(...tableau) plante au-delà de ~100 000 éléments
export const minOf = (xs: number[]) => {
  let m = Infinity;
  for (const x of xs) if (x < m) m = x;
  return m;
};
export const maxOf = (xs: number[]) => {
  let m = -Infinity;
  for (const x of xs) if (x > m) m = x;
  return m;
};
export const arr = (x: unknown): any[] => (Array.isArray(x) ? x : []);
export const isoDay = (d: Date | null) => (d ? toIso(d) : null);
export const parseDate = (raw: unknown): Date | null => {
  if (raw === null || raw === undefined || raw === "") return null;
  const d = new Date(raw as any);
  return isNaN(d.getTime()) ? null : d;
};

/** Date de référence d'un enregistrement (création par défaut). */
export function recordDate(r: any): Date | null {
  return parseDate(r?.saleDate ?? r?.date ?? r?.invoiceDate ?? r?.orderDate ?? r?.createdAt ?? r?.created_at);
}

/** Date de référence selon le module (embauche pour les employés, date de dépense…). */
export function moduleDate(mod: ModuleName, r: any): Date | null {
  if (mod === "employees") return parseDate(r?.hireDate) ?? recordDate(r);
  if (mod === "expenses") return parseDate(r?.date) ?? recordDate(r);
  return recordDate(r);
}

export const inPeriodOf = (mod: ModuleName) => (r: any, p?: Period | null) => {
  if (!p) return true;
  const d = moduleDate(mod, r);
  return !!d && d >= p.start && d < p.end;
};
export const inPeriod = inPeriodOf("sales");

export const periodOut = (p: Period | null) =>
  p ? { start: toIso(p.start), end: toIso(new Date(p.end.getTime() - DAY)) } : { start: "all", end: "all" };

// ── Statuts (FR / EN / ES) ──────────────────────────────────
export const isCancelled = (status: unknown) => /cancel|annul|refund|rembours|void|rejet|reject|anulad|devuel/i.test(String(status ?? ""));
export const isPaid = (status: unknown) =>
  /^(paid|payee?s?|pagad[oa]s?|cobrad[oa]s?|settled|regle?e?s?|acquitte?e?s?|encaisse?e?s?)$/i.test(stripAccents(String(status ?? "").trim()));
export const isPendingStatus = (status: unknown) => /pending|attente|pendiente|process|en cours|cours|draft|brouillon|nouveau|new|confirm/i.test(String(status ?? ""));

export function stripAccents(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Statut canonique : permet de filtrer « payé », « paid », « pagado » indifféremment. */
export function canonStatus(s: unknown): string {
  const v = stripAccents(String(s ?? "").toLowerCase()).trim();
  if (!v) return "";
  if (/cancel|annul|anulad|void|rejet|reject|refus/.test(v)) return "cancelled";
  if (/refund|rembours|devuel/.test(v)) return "refunded";
  if (/overdue|retard|vencid|echu/.test(v)) return "overdue";
  if (/unpaid|impay|impagad|non paye|no pagad/.test(v)) return "unpaid";
  if (/partial|partiel/.test(v)) return "partial";
  if (/^(paid|payee?s?|pagad[oa]s?|cobrad[oa]s?|settled|regle?e?s?|acquitte?e?s?|encaisse?e?s?)$/.test(v)) return "paid";
  if (/deliver|livr|entregad/.test(v)) return "delivered";
  if (/ship|expedi|envoy|enviad|transit|route/.test(v)) return "shipped";
  if (/complet|termin|finish|done|clotur|cerrad|finaliz|valid/.test(v)) return "completed";
  if (/progress|en cours|curso|process|traitement/.test(v)) return "in_progress";
  if (/pending|attente|pendiente|waiting/.test(v)) return "pending";
  if (/draft|brouillon|borrador/.test(v)) return "draft";
  if (/inactiv|inactif|desactiv|suspend|archiv/.test(v)) return "inactive";
  if (/^(active|actif|active?s?|activo|activa|enabled)$/.test(v)) return "active";
  return v;
}

// ── Montants ────────────────────────────────────────────────
export function saleAmount(s: any): number {
  const t = firstNum(s?.total, s?.amount, s?.totalTTC);
  if (t) return t;
  return num(s?.quantity || 1) * num(s?.unitPrice ?? s?.price);
}
export function invoiceAmount(iv: any): number {
  return firstNum(iv?.amount, iv?.totalTTC, iv?.total, iv?.subtotalHT);
}
export const purchaseAmount = (p: any) => firstNum(p?.total, p?.amount) || num(p?.quantity || 1) * num(p?.unitPrice);
export const isCreditNote = (iv: any) => /credit|avoir|nota de credito|abono/i.test(String(iv?.type ?? ""));
/** Facture fournisseur (et non client). */
export const isSupplierInvoice = (iv: any) =>
  /supplier|fournisseur|proveedor|achat|purchase|compra/i.test(String(iv?.type ?? "")) || (!!iv?.supplierId && !iv?.clientId) || (!!String(iv?.supplierName ?? "").trim() && !String(iv?.clientName ?? "").trim());

export const productNameOf = (s: any) => String(s?.productName ?? s?.product?.name ?? (typeof s?.product === "string" ? s.product : "") ?? "").trim() || "—";
export const clientNameOf = (r: any) => String(r?.clientName ?? r?.client?.name ?? r?.customerName ?? "").trim();
export const supplierNameOf = (r: any) => String(r?.supplierName ?? r?.supplier?.name ?? (typeof r?.supplier === "string" ? r.supplier : "") ?? r?.vendor ?? "").trim();
export const employeeName = (e: any) => String(e?.name ?? `${e?.firstName ?? ""} ${e?.lastName ?? ""}`).trim();
export const stockQty = (p: any) => num(p?.quantity ?? p?.stock);

// ── Correspondance de noms tolérante (accents, ordre, fautes) ──
// Mémoïsation : les mêmes noms (clients, produits, statuts) reviennent des milliers de fois.
export const normCache = new Map<string, string>();
export const sortedCache = new Map<string, string>();
export function normName(s: unknown): string {
  const raw = String(s ?? "");
  const hit = normCache.get(raw);
  if (hit !== undefined) return hit;
  const v = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .trim();
  if (normCache.size > 50000) normCache.clear();
  normCache.set(raw, v);
  return v;
}
/** Forme normalisée et triée (« Ouni Ahmed » ≡ « ahmed ouni »). */
export function sortedName(s: unknown): string {
  const n = normName(s);
  const hit = sortedCache.get(n);
  if (hit !== undefined) return hit;
  const v = n.split(" ").sort().join(" ");
  if (sortedCache.size > 50000) sortedCache.clear();
  sortedCache.set(n, v);
  return v;
}
export function lev(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}
export const tokenMatch = (qt: string, nt: string) =>
  nt === qt || (qt.length >= 3 && nt.startsWith(qt)) || (qt.length >= 4 && nt.length >= 4 && lev(qt, nt) <= 1);

/** Score 0..1.2 : ≥ 1 = tous les mots de la requête retrouvés dans le nom. */
export function nameScore(query: string, name: string): number {
  const q = normName(query);
  const n = normName(name);
  if (!q || !n) return 0;
  if (q === n) return 1.2;
  const qt = q.split(" ").filter((t) => t.length >= 2);
  const nt = n.split(" ");
  if (!qt.length) return 0;
  const hits = qt.filter((t) => nt.some((x) => tokenMatch(t, x))).length;
  let score = hits / qt.length;
  // Bonus si le nom complet est couvert (« ahmed ouni » ↔ « Ouni Ahmed »)
  if (hits === qt.length && nt.every((x) => qt.some((t) => tokenMatch(t, x)))) score += 0.1;
  return score;
}
export const sameName = (a: string, b: string) => {
  const x = normName(a);
  const y = normName(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return sortedName(x) === sortedName(y);
};
