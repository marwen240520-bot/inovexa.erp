/**
 * Modules métier par secteur — types et petits constructeurs.
 *
 * Chaque secteur (commerce, industrie, santé…) a SON jeu de modules métier (« Ordres de fabrication », « Retours et échanges »,
 * « Baux et loyers »…) et SON tableau de bord. Tous reposent sur une seule table, `sector_records`, protégée par RLS comme les
 * autres tables de l'ERP : un module n'est donc qu'une DÉFINITION (champs, statuts, indicateurs), pas une nouvelle table.
 *
 * Colonnes communes à tous les modules (donc agrégables par le tableau de bord) :
 *   référence, titre, tiers (client, fournisseur, personne…), statut, montant, quantité, date, échéance.
 * Les champs propres à un module (immatriculation, version de nomenclature…) sont rangés dans `data` et validés
 * d'après la définition (voir SectorModulesService.cleanInput).
 */

export type Lang = 'fr' | 'en' | 'es';
export type Localized = Record<Lang, string>;
export const LANGS: readonly Lang[] = ['fr', 'en', 'es'];

/** Texte dans les trois langues de l'interface. */
export const L = (fr: string, en: string, es: string): Localized => ({ fr, en, es });

export type FieldType = 'text' | 'longtext' | 'number' | 'money' | 'date' | 'select' | 'bool';

export interface FieldOption { value: string; label: Localized }

export interface FieldDef {
  key: string;
  type: FieldType;
  label: Localized;
  required?: boolean;
  /** Pour `select` uniquement. */
  options?: FieldOption[];
  /** Bornes d'un nombre (taux : 0–100). Par défaut, un nombre ou un montant ne peut pas être négatif (sauf `signed`). */
  min?: number;
  max?: number;
  /** Valeur négative permise (température, écart). */
  signed?: boolean;
  /** Deux enregistrements actifs du même module ne peuvent pas porter la même valeur (n° de série, VIN, n° de lot…). */
  unique?: boolean;
}

export type Tone = 'gray' | 'blue' | 'green' | 'amber' | 'red';

export interface StatusDef {
  value: string;
  label: Localized;
  tone: Tone;
  /** État final : l'enregistrement n'est plus « ouvert » (ni en retard, même après son échéance). */
  done?: boolean;
  /**
   * État « neutralisé » (annulé, refusé, perdu, absent…) : l'enregistrement ne compte dans AUCUN total ni indicateur
   * (sauf un indicateur qui nomme explicitement ce statut). Il reste visible dans la liste et la répartition par statut.
   */
  void?: boolean;
}

export interface ModuleDef {
  /** Clé courte dans le secteur (« work_orders ») ; le code complet est « manufacturing.work_orders ». */
  key: string;
  /** Code complet, stocké dans sector_records.module. */
  code: string;
  sector: string;
  label: Localized;
  /** Un enregistrement, au singulier et en minuscules (« ordre de fabrication »). */
  one: Localized;
  /** Préfixe de la référence automatique (« OF » → OF-2026-0001). */
  refPrefix: string;
  /** Intitulé du titre (par défaut « Titre »). */
  titleLabel?: Localized;
  /** Colonnes facultatives : présentes seulement si le module en a l'usage, avec leur sens métier. */
  party?: Localized;
  amount?: Localized;
  quantity?: Localized;
  date?: Localized;
  due?: Localized;
  fields: FieldDef[];
  statuses: StatusDef[];
  /** Montant / quantité négatifs permis (écart de caisse, température). */
  signedAmount?: boolean;
  signedQuantity?: boolean;
}

// ─── Indicateurs du tableau de bord ───────────────────────────────────────────

export type KpiFormat = 'number' | 'money';
export type KpiTone = 'good' | 'bad' | 'warn' | 'info';
/** « open » = pas dans un état final ; « overdue » = ouvert et échéance dépassée ; « month » = daté du mois en cours. */
export type KpiScope = 'all' | 'open' | 'done' | 'overdue' | 'month' | { status: string[] };
export type KpiMetric = 'count' | 'amount' | 'quantity';

export interface RecordKpi {
  id: string;
  label: Localized;
  /** Clé du module (« work_orders »). */
  module: string;
  metric: KpiMetric;
  scope: KpiScope;
  format?: KpiFormat;
  tone?: KpiTone;
  /**
   * Seuls ces statuts comptent (en plus de la portée). Sert aux montants « réalisés » : dons REÇUS (pas les promesses),
   * remboursements EFFECTUÉS (pas les demandes), réparations acceptées (pas les devis).
   */
  counted?: string[];
}

/** Indicateurs du socle (ventes, stock, créances…), lus dans les modules génériques de l'ERP. */
export const CORE_KPIS = [
  'revenue_month', 'sales_month', 'purchases_month', 'receivables', 'stock_alerts', 'lots_expiring', 'clients',
  'products', 'employees', 'shipments_active', 'appointments_today', 'projects_active',
] as const;
export type CoreKpiId = (typeof CORE_KPIS)[number];

export interface SectorPack {
  code: string;
  /** « Inovexa ERP Industrie » : nom de l'édition du secteur. */
  edition: Localized;
  tagline: Localized;
  modules: ModuleDef[];
  /** Indicateurs du secteur (3 à 6). */
  kpis: RecordKpi[];
  /** Indicateurs du socle à afficher (3 à 4). */
  core: CoreKpiId[];
  /** Module dont la courbe sur 6 mois et la répartition par statut sont affichées. */
  chart: string;
}

// ─── Constructeurs de champs ──────────────────────────────────────────────────

type FieldOpts = { required?: boolean; min?: number; max?: number; signed?: boolean; unique?: boolean };
export const txt = (key: string, label: Localized, o: FieldOpts = {}): FieldDef => ({ key, type: 'text', label, ...o });
export const memo = (key: string, label: Localized, o: FieldOpts = {}): FieldDef => ({ key, type: 'longtext', label, ...o });
export const nb = (key: string, label: Localized, o: FieldOpts = {}): FieldDef => ({ key, type: 'number', label, ...o });
export const mny = (key: string, label: Localized, o: FieldOpts = {}): FieldDef => ({ key, type: 'money', label, ...o });
export const dt = (key: string, label: Localized, o: FieldOpts = {}): FieldDef => ({ key, type: 'date', label, ...o });
export const flag = (key: string, label: Localized): FieldDef => ({ key, type: 'bool', label });
/** Liste de choix : sel('type', label, [['pv', L(...)], ['heater', L(...)]]). */
export const sel = (key: string, label: Localized, options: Array<[string, Localized]>, o: FieldOpts = {}): FieldDef => ({
  key, type: 'select', label, options: options.map(([value, text]) => ({ value, label: text })), ...o,
});

// ─── États réutilisables ──────────────────────────────────────────────────────

export const st = (value: string, label: Localized, tone: Tone, done = false, voided = false): StatusDef => ({
  value, label, tone, ...(done ? { done } : {}), ...(voided ? { void: true } : {}),
});

export const S = {
  draft: st('draft', L('Brouillon', 'Draft', 'Borrador'), 'gray'),
  planned: st('planned', L('Planifié', 'Planned', 'Planificado'), 'gray'),
  pending: st('pending', L('En attente', 'Pending', 'Pendiente'), 'amber'),
  confirmed: st('confirmed', L('Confirmé', 'Confirmed', 'Confirmado'), 'blue'),
  inProgress: st('in_progress', L('En cours', 'In progress', 'En curso'), 'blue'),
  active: st('active', L('Actif', 'Active', 'Activo'), 'green'),
  onHold: st('on_hold', L('En pause', 'On hold', 'En pausa'), 'amber'),
  done: st('done', L('Terminé', 'Done', 'Terminado'), 'green', true),
  delivered: st('delivered', L('Livré', 'Delivered', 'Entregado'), 'green', true),
  received: st('received', L('Reçu', 'Received', 'Recibido'), 'green', true),
  paid: st('paid', L('Payé', 'Paid', 'Pagado'), 'green', true),
  closed: st('closed', L('Clôturé', 'Closed', 'Cerrado'), 'gray', true),
  cancelled: st('cancelled', L('Annulé', 'Cancelled', 'Cancelado'), 'red', true, true),
  rejected: st('rejected', L('Refusé', 'Rejected', 'Rechazado'), 'red', true, true),
  expired: st('expired', L('Expiré', 'Expired', 'Caducado'), 'gray', true),
  ended: st('ended', L('Terminé', 'Ended', 'Finalizado'), 'gray', true),
  open: st('open', L('Ouvert', 'Open', 'Abierto'), 'amber'),
  submitted: st('submitted', L('Soumis', 'Submitted', 'Presentado'), 'blue'),
  approved: st('approved', L('Approuvé', 'Approved', 'Aprobado'), 'green'),
  ordered: st('ordered', L('Commandé', 'Ordered', 'Pedido'), 'blue'),
  shipped: st('shipped', L('Expédié', 'Shipped', 'Enviado'), 'blue'),
  inactive: st('inactive', L('Inactif', 'Inactive', 'Inactivo'), 'gray', true),
};

// ─── Constructeurs de modules et d'indicateurs ───────────────────────────────

export type ModuleOpts = Omit<ModuleDef, 'key' | 'code' | 'sector' | 'label' | 'one' | 'refPrefix'>;

/** mod('manufacturing')('work_orders', 'OF', label, one, { … }) */
export const modules = (sector: string) => (key: string, refPrefix: string, label: Localized, one: Localized, o: ModuleOpts): ModuleDef => ({
  key, code: `${sector}.${key}`, sector, label, one, refPrefix, ...o,
});

export const kpi = (
  id: string, label: Localized, module: string, metric: KpiMetric, scope: KpiScope = 'open', extra: { format?: KpiFormat; tone?: KpiTone; counted?: string[] } = {},
): RecordKpi => ({ id, label, module, metric, scope, ...extra });
