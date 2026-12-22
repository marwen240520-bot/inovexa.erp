// lib/homeOverview.ts
// Tableau de bord unique (page /dashboard) : types des réponses de GET /home/overview et GET /home/activity, et petites règles
// d'affichage. Le serveur agrège et filtre (modules ouverts de la société, droits de la personne) ; ici il n'y a ni appel réseau ni
// composant, pour que ces règles se testent seules (tests/home-overview.test.ts). Les appels sont dans lib/homeApi.ts.

export type Localized = { fr: string; en: string; es: string };
export type HomeKpiFormat = "number" | "money" | "percent";
export type HomeKpiTone = "good" | "bad" | "warn" | "info";

/** Un indicateur d'une page d'un module : la page qu'il résume (`href`), le module qui doit être ouvert (`module`), l'entrée du menu (`entry`). */
export interface HomeKpi {
  id: string;
  /** Entrée du menu principal (identifiant de la barre latérale : « sales », « documents », « business-reports »…). */
  entry: string;
  /** Module de l'ERP (users.modules) qui doit être ouvert. */
  module: string;
  label: Localized;
  format: HomeKpiFormat;
  tone: HomeKpiTone;
  /** Page résumée : cliquer sur l'indicateur l'ouvre. */
  href: string;
  /** `null` : la lecture de cet indicateur a échoué (le serveur ne l'invente jamais). */
  value: number | null;
  /** Même indicateur le mois précédent (quand une évolution a un sens), sinon `null`. */
  previous: number | null;
  /** Réservé à une fonction locale de la société (paie en Tunisie) : masqué sans elle. */
  feature?: "payroll";
}

export interface HomeOverview { generatedAt: string; kpis: HomeKpi[] }

export const ACTIVITY_PERIODS = ["day", "week", "month", "quarter", "year"] as const;
export type ActivityPeriod = (typeof ACTIVITY_PERIODS)[number];

export type RecentKind = "order" | "document" | "sale";
export interface HomeRecent { kind: RecentKind; id: number; at: string; amount: number; party: string | null; status: string | null; ref: string | null; type: string | null }
export interface RankedAmount { name: string; amount: number }

/** Activité de la période : un bloc vaut `null` quand son module est fermé ou que la personne n'a pas le droit de le lire. */
export interface HomeActivity {
  generatedAt: string;
  period: ActivityPeriod;
  buckets: Array<{ from: string; to: string }> | null;
  sales: number[] | null;
  purchases: number[] | null;
  topProducts: RankedAmount[] | null;
  topClients: RankedAmount[] | null;
  recent: HomeRecent[] | null;
}

/** Texte dans la langue de l'écran (français si la langue est inconnue). */
export const pickText = (text: Localized | null | undefined, lang: string): string => (text ? text[lang as keyof Localized] || text.fr : "");

// ───────────── Regroupement ─────────────

/**
 * Indicateurs rangés par entrée du menu, dans l'ordre reçu. Un indicateur réservé à une fonction locale que la société n'a pas
 * (paie hors Tunisie) est écarté : une page qui n'existe pas pour elle n'a pas à y afficher de chiffre.
 */
export function kpisByEntry(kpis: readonly HomeKpi[], features?: { payroll?: boolean } | null): Map<string, HomeKpi[]> {
  const byEntry = new Map<string, HomeKpi[]>();
  for (const k of kpis) {
    if (k.feature && features?.[k.feature] !== true) continue;
    const list = byEntry.get(k.entry);
    if (list) list.push(k); else byEntry.set(k.entry, [k]);
  }
  return byEntry;
}

/** Nombre d'indicateurs montrés d'emblée sur la carte d'un module ; les autres s'ouvrent d'un clic. */
export const LEAD_COUNT = 2;
export function splitLead<T>(list: readonly T[], lead = LEAD_COUNT): { lead: T[]; rest: T[] } {
  return { lead: list.slice(0, lead), rest: list.slice(lead) };
}

// ───────────── Chiffres clés ─────────────

/** Ordre de préférence des chiffres clés du haut de page : les premiers qui existent pour la société sont montrés. */
export const HEADLINE_PRIORITY = [
  "revenue_month", "purchases_month", "result_month", "cash_balance", "receivables", "orders_pending", "stock_alerts", "clients",
  "products", "employees", "appointments_today", "projects_active", "shipments_active", "objectives_progress", "reports_month",
] as const;

/** Les `count` premiers chiffres clés disponibles (lecture réussie) parmi les indicateurs des modules ouverts. */
export function pickHeadline(kpis: readonly HomeKpi[], count = 4): HomeKpi[] {
  const byId = new Map(kpis.map((k) => [k.id, k] as const));
  const out: HomeKpi[] = [];
  for (const id of HEADLINE_PRIORITY) {
    const k = byId.get(id);
    if (k && k.value !== null) out.push(k);
    if (out.length >= count) break;
  }
  return out;
}

// ───────────── Valeurs et évolutions ─────────────

/** Valeur affichée d'un indicateur : « — » quand la lecture a échoué. Le montant est formaté par la société (devise, décimales). */
export function formatKpiValue(k: Pick<HomeKpi, "value" | "format">, money: (n: number) => string, locale = "fr-FR"): string {
  if (k.value === null || !Number.isFinite(k.value)) return "—";
  if (k.format === "money") return money(k.value);
  if (k.format === "percent") return `${k.value.toLocaleString(locale, { maximumFractionDigits: 1 })} %`;
  return k.value.toLocaleString(locale, { maximumFractionDigits: 2 });
}

export interface KpiDelta { percent: number; direction: "up" | "down" | "flat" }

/** Évolution par rapport au mois précédent, en %, ou `null` quand elle n'a pas de sens (pas de mois précédent, ou mois précédent à zéro). */
export function kpiDelta(k: Pick<HomeKpi, "value" | "previous" | "format">): KpiDelta | null {
  if (k.format === "percent" || k.value === null || k.previous === null || k.previous === undefined || k.previous === 0) return null;
  const percent = Math.round(((k.value - k.previous) / Math.abs(k.previous)) * 1000) / 10;
  return { percent, direction: percent > 0 ? "up" : percent < 0 ? "down" : "flat" };
}

/** Indicateurs dont la hausse est une bonne nouvelle sans ambiguïté (les autres : flèche neutre, un achat qui monte n'est ni bon ni mauvais). */
const HIGHER_IS_BETTER = new Set([
  "revenue_month", "sales_month", "result_month", "cashflow_month", "invoiced_month", "payments_month", "br_margin_month", "orders_month", "clients_new_month",
]);

export type DeltaTone = "good" | "bad" | "neutral";
export function deltaTone(id: string, delta: KpiDelta): DeltaTone {
  if (delta.direction === "flat" || !HIGHER_IS_BETTER.has(id)) return "neutral";
  return delta.direction === "up" ? "good" : "bad";
}

/** « +12,5 % », « −8 % », « 0 % » (signe moins typographique). */
export function formatDelta(delta: KpiDelta, locale = "fr-FR"): string {
  const abs = Math.abs(delta.percent).toLocaleString(locale, { maximumFractionDigits: 1 });
  if (delta.direction === "up") return `+${abs} %`;
  if (delta.direction === "down") return `−${abs} %`;
  return `${abs} %`;
}

// ───────────── Activité ─────────────

/** Montant abrégé pour l'axe d'un graphique (« 12,3 k »). */
export function compactNumber(n: number, locale = "fr-FR"): string {
  return new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** Étiquette d'une tranche (jour, semaine, mois, trimestre, année) d'après sa date de début (« 2026-07-01 ») ; `narrow` : version étroite pour un téléphone. */
export function bucketLabel(period: ActivityPeriod, from: string, locale = "fr-FR", lang = "fr"): { short: string; narrow: string } {
  const [y, m, d] = from.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...o }).format(date);
  switch (period) {
    case "day": return { short: fmt({ weekday: "short", day: "numeric" }), narrow: fmt({ weekday: "narrow", day: "numeric" }) };
    case "week": return { short: fmt({ day: "2-digit", month: "2-digit" }), narrow: fmt({ day: "numeric", month: "numeric" }) };
    case "month": return { short: fmt({ month: "short" }), narrow: fmt({ month: "narrow" }) };
    case "quarter": {
      const label = `${lang === "en" ? "Q" : "T"}${Math.floor(date.getUTCMonth() / 3) + 1}`;
      return { short: label, narrow: label };
    }
    default: {
      const year = String(date.getUTCFullYear());
      return { short: year, narrow: `’${year.slice(2)}` };
    }
  }
}

export const sum = (values: readonly number[] | null | undefined): number => (values ?? []).reduce((total, v) => total + (Number(v) || 0), 0);

/** Part (0 à 100) d'une valeur par rapport au maximum ; au moins 3 % pour qu'une petite valeur reste visible. */
export function barPercent(value: number, max: number): number {
  if (!(max > 0) || !(value > 0)) return 0;
  return Math.max(3, Math.min(100, (value / max) * 100));
}

/** Libellés (fr, en, es) des statuts d'une commande, d'une vente ou d'une pièce, et couleur du badge. */
export const RECENT_STATUS: Record<string, { text: Localized; tone: "gray" | "blue" | "green" | "amber" | "red" | "violet" }> = {
  draft: { text: { fr: "Brouillon", en: "Draft", es: "Borrador" }, tone: "gray" },
  sent: { text: { fr: "Envoyé", en: "Sent", es: "Enviado" }, tone: "blue" },
  accepted: { text: { fr: "Accepté", en: "Accepted", es: "Aceptado" }, tone: "green" },
  rejected: { text: { fr: "Refusé", en: "Rejected", es: "Rechazado" }, tone: "red" },
  expired: { text: { fr: "Expiré", en: "Expired", es: "Caducado" }, tone: "amber" },
  converted: { text: { fr: "Converti", en: "Converted", es: "Convertido" }, tone: "violet" },
  validated: { text: { fr: "Validé", en: "Validated", es: "Validado" }, tone: "blue" },
  confirmed: { text: { fr: "Confirmé", en: "Confirmed", es: "Confirmado" }, tone: "blue" },
  partially_received: { text: { fr: "Reçu en partie", en: "Partly received", es: "Recibido en parte" }, tone: "amber" },
  received: { text: { fr: "Reçu", en: "Received", es: "Recibido" }, tone: "green" },
  delivered: { text: { fr: "Livré", en: "Delivered", es: "Entregado" }, tone: "green" },
  invoiced: { text: { fr: "Facturé", en: "Invoiced", es: "Facturado" }, tone: "violet" },
  cancelled: { text: { fr: "Annulé", en: "Cancelled", es: "Anulado" }, tone: "red" },
  credited: { text: { fr: "Crédité", en: "Credited", es: "Abonado" }, tone: "violet" },
  paid: { text: { fr: "Payé", en: "Paid", es: "Pagado" }, tone: "green" },
  partial: { text: { fr: "Partiel", en: "Partly paid", es: "Pago parcial" }, tone: "amber" },
  unpaid: { text: { fr: "Impayé", en: "Unpaid", es: "Impagado" }, tone: "red" },
  pending: { text: { fr: "En attente", en: "Pending", es: "Pendiente" }, tone: "amber" },
  processing: { text: { fr: "En cours", en: "Processing", es: "En curso" }, tone: "blue" },
  completed: { text: { fr: "Terminé", en: "Completed", es: "Completado" }, tone: "green" },
};
