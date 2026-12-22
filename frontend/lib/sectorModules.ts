// lib/sectorModules.ts
// Modules métier par secteur : types de l'API (/sector/…) et petits outils d'affichage.
// Le serveur envoie les définitions (champs, statuts, indicateurs) dans les trois langues : l'écran n'en connaît aucune.
import { api, fetchFile } from "@/lib/api";

export type Localized = { fr: string; en: string; es: string };
export type Tone = "gray" | "blue" | "green" | "amber" | "red";
export type FieldType = "text" | "longtext" | "number" | "money" | "date" | "select" | "bool";

export type LinkKind = "client" | "supplier" | "product" | "employee";
export const LINK_COLUMN: Record<LinkKind, "clientId" | "supplierId" | "productId" | "employeeId"> = { client: "clientId", supplier: "supplierId", product: "productId", employee: "employeeId" };
export interface Lookup { id: number; name: string }

export interface FieldDef { key: string; type: FieldType; label: Localized; required?: boolean; options?: Array<{ value: string; label: Localized }> }
export interface StatusDef { value: string; label: Localized; tone: Tone; done?: boolean; void?: boolean }
export interface ModuleDef {
  key: string; code: string; sector: string; label: Localized; one: Localized; refPrefix: string; titleLabel?: Localized;
  party?: Localized; amount?: Localized; quantity?: Localized; date?: Localized; due?: Localized;
  /** Le module peut produire un brouillon de facture (bouton « Facturer »). */
  billable?: boolean;
  /** Nomenclature : composants (produits du stock × quantités). */
  hasLines?: boolean;
  /** Bail : génère les loyers à venir. */
  schedulable?: boolean;
  /** Mouvement de stock unique : « in » (entrée) ou « out » (sortie). */
  stockPosting?: "in" | "out" | null;
  /** Ordre de fabrication : « Terminer » sort les matières et entre le produit fini. */
  completes?: boolean;
  fields: FieldDef[]; statuses: StatusDef[];
  /** Relations proposées (déjà filtrées par les droits de la personne) et transitions de statut permises (null : cycle libre). */
  links?: { kinds: LinkKind[]; parent?: string };
  workflow?: Record<string, string[]> | null;
}
export interface SectorPackInfo { sector: string; edition: Localized; tagline: Localized; chart: string | null; modules: ModuleDef[] }

export interface SectorRecord {
  id: number; module: string; reference: string; title: string; party: string | null; status: string;
  amount: number | string; quantity: number | string; recordDate: string | null; dueDate: string | null;
  clientId?: number | null; supplierId?: number | null; productId?: number | null; employeeId?: number | null; parentId?: number | null;
  links?: Partial<Record<LinkKind, { id: number; name: string | null }>> & { parent?: { id: number; reference: string; title: string; module: string } };
  data: Record<string, unknown>; archivedAt?: string | null; documentId?: number | null; stockPostedAt?: string | null; createdAt: string; updatedAt: string;
}
export interface RecordList { items: SectorRecord[]; total: number; page: number; pageSize: number; archived: boolean; archivedCount: number; byStatus: Array<{ status: string; count: number }> }

export type KpiTone = "good" | "bad" | "warn" | "info";
export interface DashKpi { id: string; label: Localized; module?: string; value: number | null; format: "number" | "money"; tone: KpiTone; href?: string }
export interface DashRow { id: number; module: string; moduleLabel: Localized; reference: string; title: string; party: string | null; status: string; amount: number; dueDate?: string; late?: number; updatedAt?: string }
export interface RecordEvent { id: number; recordId: number; action: "create" | "update" | "status" | "archive" | "restore" | "invoice" | "stock"; actorId: number | null; actorRole: string | null; changes: Record<string, [unknown, unknown]>; createdAt: string }
export interface BomLines { recordId: number; output: number; estimatedCost: number; items: Array<{ id: number; productId: number; name: string | null; sku: string | null; unit: string | null; quantity: number; unitCost: number }> }
export interface RecordHistory { record: { id: number; reference: string; title: string; archivedAt: string | null }; items: RecordEvent[] }

export interface SectorDashboard {
  sector: string; edition: Localized; tagline: Localized; generatedAt: string;
  kpis: DashKpi[]; core: DashKpi[];
  trend: { months: string[]; revenue: number[] | null; records: { module: string; label: Localized; hasAmount: boolean; counts: number[]; amounts: number[] } | null };
  breakdown: { module: string; label: Localized; items: Array<{ status: string; label: Localized; tone: Tone; done: boolean; count: number; amount: number }> } | null;
  overdue: DashRow[]; recent: DashRow[];
}

/** Texte dans la langue de l'écran (français si la langue est inconnue). */
export const pick = (text: Localized | undefined | null, lang: string): string => (text ? text[lang as keyof Localized] || text.fr : "");

export interface TraceItem { id: number; module: string; reference: string; title: string; party: string | null; status: string; quantity: number; date: string | null }

export const sectorApi = {
  /** `fresh` : lecture envoyée au serveur même si la même vient d'être reçue (bouton « Actualiser » du tableau de bord). */
  pack: (fresh = false) => api<SectorPackInfo>("/sector/pack", { fresh }),
  dashboard: (fresh = false) => api<SectorDashboard>("/sector/dashboard", { fresh }),
  list: (module: string, query: Record<string, string | number | undefined>) => api<RecordList>(`/sector/records/${module}`, { query }),
  create: (module: string, body: unknown) => api<SectorRecord>(`/sector/records/${module}`, { method: "POST", body }),
  update: (module: string, id: number, body: unknown) => api<SectorRecord>(`/sector/records/${module}/${id}`, { method: "PUT", body }),
  /** « Supprimer » archive : rien n'est effacé, l'enregistrement se restaure. */
  lookup: (kind: LinkKind, q?: string) => api<Lookup[]>(`/sector/lookup/${kind}`, { query: { q: q || undefined } }),
  archive: (module: string, id: number) => api<{ archived: boolean; id: number }>(`/sector/records/${module}/${id}`, { method: "DELETE" }),
  restore: (module: string, id: number) => api<SectorRecord>(`/sector/records/${module}/${id}/restore`, { method: "POST" }),
  /** Crée un BROUILLON de facture (module Documents) : rien n'est comptabilisé tant qu'il n'est pas validé. */
  invoice: (module: string, id: number) => api<{ documentId: number; amountHT: number; status: string }>(`/sector/records/${module}/${id}/invoice`, { method: "POST" }),
  lines: (module: string, id: number) => api<BomLines>(`/sector/records/${module}/${id}/lines`),
  setLines: (module: string, id: number, lines: Array<{ productId: number; quantity: number }>) => api<{ recordId: number; count: number; estimatedCost: number }>(`/sector/records/${module}/${id}/lines`, { method: "PUT", body: { lines } }),
  /** Termine l'ordre : sort les matières, entre le produit fini, une seule fois. */
  complete: (module: string, id: number, body: { produced?: number; scrap?: number }) => api<{ produced: number; scrap: number; unitCost: number; totalCost: number; consumed: Array<{ productId: number; name: string; quantity: number }> }>(`/sector/records/${module}/${id}/complete`, { method: "POST", body }),
  pdf: (module: string, id: number, lang: string) => fetchFile(`/sector/records/${module}/${id}/pdf`, { query: { lang } }),
  scheduleRent: (module: string, id: number, months: number) => api<{ created: number; skipped: number }>(`/sector/records/${module}/${id}/schedule`, { method: "POST", body: { months } }),
  postStock: (module: string, id: number) => api<{ direction: "in" | "out"; product: string; quantity: number }>(`/sector/records/${module}/${id}/stock`, { method: "POST", body: {} }),
  availability: (from: string, to: string) => api<{ from: string; to: string; nights: number; free: number; total: number; items: Array<{ id: number; room: string; free: boolean; blocked: boolean; bookings: Array<{ reference: string; from: string; to: string }> }> }>("/sector/availability", { query: { from, to } }),
  serve: (module: string, id: number, portions: number) => api<{ portions: number; consumed: Array<{ productId: number; name: string; quantity: number }> }>(`/sector/records/${module}/${id}/serve`, { method: "POST", body: { portions } }),
  trace: (lot: string) => api<{ lot: string; intakes: TraceItem[]; batches: TraceItem[]; exports: TraceItem[] }>("/sector/trace", { query: { lot } }),
  budget: () => api<{ claimsIncluded: boolean; items: Array<{ site: string; budget: number; executed: number; claimed: number; remaining: number; progress: number | null; overrun: boolean; unbudgeted: boolean }> }>("/sector/construction/budget"),
  needs: (module: string, id: number) => api<{ orderId: number; model: string; pieces: number; totalCost: number; items: Array<{ productId: number; name: string | null; unit: string | null; needed: number; available: number; shortage: number; cost: number }> }>(`/sector/records/${module}/${id}/needs`),
  exportXlsx: (module: string, query: Record<string, string | undefined>) => fetchFile(`/sector/records/${module}/export`, { query }),
  alerts: (fresh = false) => api<{ total: number; items: Array<{ id: string; severity: "bad" | "warn"; label: Record<"fr" | "en" | "es", string>; count: number; href: string }> }>("/sector/alerts", { fresh }),
  history: (module: string, id: number) => api<RecordHistory>(`/sector/records/${module}/${id}/history`),
};

/** « 2026-07 » → « juil. 2026 » (dans la langue de l'écran). */
export function monthLabel(ym: string, locale: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(locale, { month: "short", year: "2-digit", timeZone: "UTC" });
}

/** Jours de retard → texte court (« 3 j »). */
export const lateText = (days: number | undefined, lang: string) => (days ? `${days} ${lang === "fr" ? "j" : lang === "es" ? "d" : "d"}` : "");
