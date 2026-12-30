import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as ExcelJS from 'exceljs';
import { DataSource, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import type { AuthUser } from '../../common/authed-request';
import { SequenceService } from '../../common/sequences/sequence.service';
import { missingPermissionMessage, PermissionsService } from '../auth/permissions.service';
import { isModuleEnabled } from '../saas/account-access';
import { SectorRecord } from './entities/sector-record.entity';
import { SectorRecordEvent } from './entities/sector-record-event.entity';
import { missingFor, SectorAction } from './sector-modules.access';
import { nightsBetween } from './sector-modules.tools';
import { stockPostingOf } from './sector-modules.stock';
import { LINE_MODULE_CODES } from './sector-modules.manufacturing';
import { billingOf } from './sector-modules.billing';
import { MODULE_RULES, RuleState } from './sector-modules.rules';
import { DocumentsService } from '../documents/documents.service';
import { CompanyService } from '../company/company.service';
import { LINK_INFO, LINK_KINDS, LinkKind, linksOf, transitionError, workflowOf } from './sector-modules.links';
import { findModule, packFor } from './sector-modules.defs';
import { plainText } from '../../common/plain-text';
import {
  CoreKpiId, FieldDef, KpiFormat, KpiTone, Localized, L, ModuleDef, RecordKpi, SectorPack, StatusDef,
} from './sector-modules.types';

// ─── Validation d'une saisie d'après la définition du module ──────────────────

const MAX_AMOUNT = 99_999_999_999;
const MAX_NUMBER = 1_000_000_000_000;
const round = (n: number, digits: number) => Math.round((n + Number.EPSILON) * 10 ** digits) / 10 ** digits;

/** Date AAAA-MM-JJ qui existe réellement (le 31 février est refusé). */
export function isIsoDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export interface CleanRecord {
  reference?: string;
  title?: string;
  party?: string | null;
  status?: string;
  amount?: number;
  quantity?: number;
  recordDate?: string | null;
  dueDate?: string | null;
  /** Champs du module fournis (une valeur `null` retire le champ de l'enregistrement). */
  data?: Record<string, unknown>;
}

/** Ces champs existent dans tous les modules (zone « Notes » du formulaire). */
const NOTES_FIELD: FieldDef = { key: 'notes', type: 'longtext', label: L('Notes', 'Notes', 'Notas') };

function cleanFieldValue(field: FieldDef, raw: unknown): unknown {
  const name = field.label.fr;
  switch (field.type) {
    case 'text':
    case 'longtext': {
      const s = plainText(raw, name).trim();
      const max = field.type === 'text' ? 200 : 4000;
      if (s.length > max) throw new BadRequestException(`« ${name} » : ${max} caractères maximum.`);
      return s;
    }
    case 'number':
    case 'money': {
      const n = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
      const cap = field.type === 'money' ? MAX_AMOUNT : MAX_NUMBER;
      if (!Number.isFinite(n) || Math.abs(n) > cap) throw new BadRequestException(`« ${name} » : nombre invalide.`);
      // Par défaut un nombre ou un montant ne peut pas être négatif ; les taux sont bornés (0–100) ; seuls les champs
      // `signed` (température, écart) acceptent une valeur négative.
      const min = field.min ?? (field.signed ? -cap : 0);
      const max = field.max ?? cap;
      if (n < min) throw new BadRequestException(`« ${name} » : doit être supérieur ou égal à ${min}.`);
      if (n > max) throw new BadRequestException(`« ${name} » : doit être inférieur ou égal à ${max}.`);
      return round(n, field.type === 'money' ? 2 : 3);
    }
    case 'date': {
      if (!isIsoDate(raw)) throw new BadRequestException(`« ${name} » : date invalide (AAAA-MM-JJ).`);
      return raw;
    }
    case 'select': {
      const v = String(raw);
      if (!field.options?.some((o) => o.value === v)) throw new BadRequestException(`« ${name} » : choix invalide.`);
      return v;
    }
    case 'bool': {
      if (raw === true || raw === 'true' || raw === 1) return true;
      if (raw === false || raw === 'false' || raw === 0) return false;
      throw new BadRequestException(`« ${name} » : oui ou non attendu.`);
    }
  }
}

/** L'échéance ne peut pas précéder la date de l'opération (les deux dates ISO se comparent comme du texte). */
export function assertDateOrder(def: ModuleDef, recordDate: string | null | undefined, dueDate: string | null | undefined) {
  if (def.date && def.due && recordDate && dueDate && dueDate < recordDate) {
    throw new BadRequestException(`${def.due.fr} : ne peut pas précéder « ${def.date.fr} ».`);
  }
}

const isEmpty = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');

/**
 * Valide une saisie (création ou modification) d'après la définition du module : champs inconnus ignorés, valeurs
 * contrôlées, colonnes absentes du module laissées de côté. Ne touche pas à la base : fonction pure, testée seule.
 * En modification (`partial`), seuls les champs fournis sont renvoyés.
 */
export function cleanRecordInput(def: ModuleDef, body: unknown, partial: boolean): CleanRecord {
  const b: Record<string, unknown> = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(b, k);
  const out: CleanRecord = {};
  const text = (v: unknown, max: number, label: string) => {
    const s = plainText(v, label).trim();
    if (s.length > max) throw new BadRequestException(`${label} : ${max} caractères maximum.`);
    return s;
  };

  if (!partial || has('title')) {
    const title = text(b.title, 200, 'Titre');
    if (!title) throw new BadRequestException(`${def.titleLabel?.fr || 'Titre'} : champ obligatoire.`);
    out.title = title;
  }
  if (has('reference') && !isEmpty(b.reference)) out.reference = text(b.reference, 40, 'Référence');
  if (def.party && has('party')) out.party = text(b.party, 160, def.party.fr) || null;

  if (!partial || has('status')) {
    const status = has('status') ? String(b.status) : def.statuses[0].value;
    if (!def.statuses.some((s) => s.value === status)) throw new BadRequestException('Statut invalide pour ce module.');
    out.status = status;
  }

  const num = (key: 'amount' | 'quantity', max: number, digits: number, label: string, signed: boolean) => {
    if (!has(key)) return;
    const raw = b[key];
    const n = isEmpty(raw) ? 0 : typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
    if (!Number.isFinite(n) || Math.abs(n) > max) throw new BadRequestException(`${label} : nombre invalide.`);
    if (n < 0 && !signed) throw new BadRequestException(`${label} : ne peut pas être négatif.`);
    out[key] = round(n, digits);
  };
  if (def.amount) num('amount', MAX_AMOUNT, 2, def.amount.fr, !!def.signedAmount);
  if (def.quantity) num('quantity', MAX_NUMBER, 3, def.quantity.fr, !!def.signedQuantity);

  const day = (key: 'recordDate' | 'dueDate', label: Localized | undefined) => {
    if (!label || !has(key)) return;
    const raw = b[key];
    if (isEmpty(raw)) { out[key] = null; return; }
    if (!isIsoDate(raw)) throw new BadRequestException(`${label.fr} : date invalide (AAAA-MM-JJ).`);
    out[key] = raw;
  };
  day('recordDate', def.date);
  day('dueDate', def.due);
  assertDateOrder(def, out.recordDate, out.dueDate);

  const rawData: Record<string, unknown> = b.data && typeof b.data === 'object' && !Array.isArray(b.data) ? (b.data as Record<string, unknown>) : {};
  const data: Record<string, unknown> = {};
  for (const field of [...def.fields, NOTES_FIELD]) {
    const provided = Object.prototype.hasOwnProperty.call(rawData, field.key);
    if (!provided) {
      if (!partial && field.required) throw new BadRequestException(`« ${field.label.fr} » : champ obligatoire.`);
      continue;
    }
    const v = rawData[field.key];
    if (isEmpty(v)) {
      if (field.required) throw new BadRequestException(`« ${field.label.fr} » : champ obligatoire.`);
      data[field.key] = null;
      continue;
    }
    data[field.key] = cleanFieldValue(field, v);
  }
  if (!partial || Object.keys(data).length) out.data = data;
  return out;
}

// ─── Indicateurs du tableau de bord ───────────────────────────────────────────

interface CoreMeta {
  label: Localized;
  /** Module de l'ERP dont l'indicateur dépend : s'il est désactivé pour la société, l'indicateur n'est pas affiché. */
  module: string;
  /** Droit de lecture exigé sur les données du socle que l'indicateur résume (un lecteur sans accès aux ventes ne voit pas le chiffre d'affaires). */
  perm: string;
  format: KpiFormat;
  tone: KpiTone;
  href: string;
  sql: string;
}

const MONTH_START = `date_trunc('month', CURRENT_DATE)`;

/** Indicateurs du socle : chacun lit les modules génériques de l'ERP, pour la société seulement ($1 = société). */
export const CORE_META: Record<CoreKpiId, CoreMeta> = {
  revenue_month: {
    label: L('Chiffre d’affaires du mois', 'Revenue this month', 'Ingresos del mes'), module: 'sales', perm: 'sales:view', format: 'money', tone: 'good', href: '/dashboard/sales',
    sql: `SELECT COALESCE(SUM("total"), 0)::float8 AS v FROM "sales" WHERE "userId" = $1 AND "createdAt" >= ${MONTH_START}`,
  },
  sales_month: {
    label: L('Ventes du mois', 'Sales this month', 'Ventas del mes'), module: 'sales', perm: 'sales:view', format: 'number', tone: 'info', href: '/dashboard/sales',
    sql: `SELECT COUNT(*)::float8 AS v FROM "sales" WHERE "userId" = $1 AND "createdAt" >= ${MONTH_START}`,
  },
  purchases_month: {
    label: L('Achats du mois', 'Purchases this month', 'Compras del mes'), module: 'purchases', perm: 'purchases:view', format: 'money', tone: 'info', href: '/dashboard/purchases',
    sql: `SELECT COALESCE(SUM("total"), 0)::float8 AS v FROM "purchases" WHERE "userId" = $1 AND "createdAt" >= ${MONTH_START}`,
  },
  receivables: {
    label: L('Créances clients', 'Customer receivables', 'Cuentas por cobrar'), module: 'invoices', perm: 'documents:view', format: 'money', tone: 'warn', href: '/dashboard/documents/payments/clients',
    sql: `SELECT COALESCE(SUM("balanceDue"), 0)::float8 AS v FROM "documents" WHERE "userId" = $1 AND "partyType" = 'client' AND "type" = 'invoice' AND "lockedAt" IS NOT NULL AND "paymentStatus" IN ('unpaid','partial')`,
  },
  stock_alerts: {
    label: L('Produits sous le seuil d’alerte', 'Products below alert level', 'Productos bajo el umbral'), module: 'stock', perm: 'stock:view', format: 'number', tone: 'warn', href: '/dashboard/stock/alerts',
    sql: `SELECT COUNT(*)::float8 AS v FROM "products" WHERE "userId" = $1 AND "isStockable" = true AND "minStock" > 0 AND "quantity" <= "minStock"`,
  },
  lots_expiring: {
    label: L('Lots qui périment sous 30 jours', 'Lots expiring within 30 days', 'Lotes que caducan en 30 días'), module: 'stock', perm: 'stock:view', format: 'number', tone: 'bad', href: '/dashboard/stock/lots',
    sql: `SELECT COUNT(*)::float8 AS v FROM "stock_lots" WHERE "userId" = $1 AND "quantity" > 0 AND "expiryDate" IS NOT NULL AND "expiryDate" <= CURRENT_DATE + 30`,
  },
  clients: {
    label: L('Clients', 'Customers', 'Clientes'), module: 'clients', perm: 'clients:view', format: 'number', tone: 'info', href: '/dashboard/clients',
    sql: `SELECT COUNT(*)::float8 AS v FROM "clients" WHERE "userId" = $1`,
  },
  products: {
    label: L('Produits et services', 'Products and services', 'Productos y servicios'), module: 'products', perm: 'products:view', format: 'number', tone: 'info', href: '/dashboard/products',
    sql: `SELECT COUNT(*)::float8 AS v FROM "products" WHERE "userId" = $1`,
  },
  employees: {
    label: L('Employés', 'Employees', 'Empleados'), module: 'hr', perm: 'hr:view', format: 'number', tone: 'info', href: '/dashboard/hr',
    sql: `SELECT COUNT(*)::float8 AS v FROM "employees" WHERE "userId" = $1 AND "status" = 'active'`,
  },
  shipments_active: {
    label: L('Livraisons en cours', 'Deliveries in progress', 'Entregas en curso'), module: 'logistics', perm: 'logistics:view', format: 'number', tone: 'info', href: '/dashboard/logistics',
    sql: `SELECT COUNT(*)::float8 AS v FROM "shipments" WHERE "clientId" = $1 AND "status" NOT IN ('delivered','cancelled','returned')`,
  },
  appointments_today: {
    label: L('Rendez-vous aujourd’hui', 'Appointments today', 'Citas de hoy'), module: 'appointments', perm: 'appointments:view', format: 'number', tone: 'info', href: '/dashboard/appointments',
    sql: `SELECT COUNT(*)::float8 AS v FROM "appointments" WHERE "userId" = $1 AND "startAt" >= CURRENT_DATE AND "startAt" < CURRENT_DATE + 1 AND "status" <> 'cancelled'`,
  },
  projects_active: {
    label: L('Projets actifs', 'Active projects', 'Proyectos activos'), module: 'projects', perm: 'projects:view', format: 'number', tone: 'info', href: '/dashboard/projects',
    sql: `SELECT COUNT(*)::float8 AS v FROM "projects" WHERE "userId" = $1 AND "status" = 'active'`,
  },
};

interface AggRow {
  module: string; status: string;
  n: number; a: number; q: number;
  on: number; oa: number; oq: number;
  mn: number; ma: number; mq: number;
}

/** Valeur d'un indicateur du secteur, calculée à partir des lignes agrégées par (module, statut). */
export function evalKpi(kpi: RecordKpi, pack: SectorPack, rows: AggRow[]): number {
  const def = findModule(pack, kpi.module);
  if (!def) return 0;
  const done = new Set(def.statuses.filter((s) => s.done).map((s) => s.value));
  // Un statut neutralisé (annulé, refusé, perdu, absent…) ne compte nulle part, sauf si l'indicateur le nomme expressément.
  const voided = new Set(def.statuses.filter((s) => s.void).map((s) => s.value));
  const named = typeof kpi.scope === 'object' ? new Set(kpi.scope.status) : null;
  let total = 0;
  for (const r of rows) {
    if (r.module !== def.code) continue;
    if (voided.has(r.status) && !named?.has(r.status)) continue;
    if (kpi.counted && !kpi.counted.includes(r.status)) continue;
    const isDone = done.has(r.status);
    const pick = (all: number, overdue: number, month: number): number => {
      const s = kpi.scope;
      if (s === 'all') return all;
      if (s === 'open') return isDone ? 0 : all;
      if (s === 'done') return isDone ? all : 0;
      if (s === 'overdue') return isDone ? 0 : overdue;
      if (s === 'month') return month;
      return s.status.includes(r.status) ? all : 0;
    };
    total += kpi.metric === 'count' ? pick(r.n, r.on, r.mn) : kpi.metric === 'amount' ? pick(r.a, r.oa, r.ma) : pick(r.q, r.oq, r.mq);
  }
  return kpi.metric === 'count' ? Math.round(total) : round(total, kpi.metric === 'amount' ? 2 : 3);
}

/** Les n derniers mois (le mois en cours inclus), au format AAAA-MM. */
export function lastMonths(n = 6, now = new Date()): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

interface ListedRow { id: number; module: string; reference: string; title: string; party: string | null; status: string; amount: number }

export interface ListQuery { q?: string; parent?: string | number; status?: string; overdue?: string | boolean; archived?: string | boolean; page?: string | number; pageSize?: string | number }

/** La personne qui agit : `req.user` (société, personne connectée, rôle et droits). */
export type Actor = Pick<AuthUser, 'userId' | 'actorId' | 'role' | 'isTeamMember' | 'permissions'>;

type LinkColumn = 'clientId' | 'supplierId' | 'productId' | 'employeeId' | 'parentId';
const SAME = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Différences { champ: [avant, après] } entre deux états d'un enregistrement (colonnes communes et champs du module). */
export function diffRecord(
  before: Pick<SectorRecord, 'title' | 'party' | 'status' | 'amount' | 'quantity' | 'recordDate' | 'dueDate' | 'data'> & Partial<Pick<SectorRecord, LinkColumn>>,
  after: Pick<SectorRecord, 'title' | 'party' | 'status' | 'amount' | 'quantity' | 'recordDate' | 'dueDate' | 'data'> & Partial<Pick<SectorRecord, LinkColumn>>,
): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  for (const k of ['title', 'party', 'status', 'amount', 'quantity', 'recordDate', 'dueDate', 'clientId', 'supplierId', 'productId', 'employeeId', 'parentId'] as const) {
    if (!SAME(before[k], after[k])) out[k] = [before[k] ?? null, after[k] ?? null];
  }
  const keys = new Set([...Object.keys(before.data ?? {}), ...Object.keys(after.data ?? {})]);
  for (const k of keys) {
    if (!SAME(before.data?.[k], after.data?.[k])) out[`data.${k}`] = [before.data?.[k] ?? null, after.data?.[k] ?? null];
  }
  return out;
}

@Injectable()
export class SectorModulesService {
  constructor(
    @InjectRepository(SectorRecord) private readonly repo: Repository<SectorRecord>,
    @InjectRepository(SectorRecordEvent) private readonly events: Repository<SectorRecordEvent>,
    private readonly ds: DataSource,
    private readonly sequences: SequenceService,
    private readonly permissions: PermissionsService,
    private readonly documents: DocumentsService,
    private readonly company: CompanyService,
  ) {}

  /** Secteur de la société (null pour un ancien compte sans secteur). */
  private async sectorOf(companyId: number): Promise<string | null> {
    const rows: Array<{ sector: string | null }> = await this.ds.query(`SELECT "sector" FROM "users" WHERE "id" = $1`, [companyId]);
    return rows[0]?.sector ?? null;
  }

  private can(actor: Actor, moduleCode: string, action: SectorAction): boolean {
    return missingFor((h, p) => this.permissions.allows(h, p), actor, moduleCode, action) === null;
  }

  /** Refuse (403) si la personne n'a pas le droit `action` sur ce module (droit général + droit de la famille de données). */
  private assertCan(actor: Actor, moduleCode: string, action: SectorAction) {
    const missing = missingFor((h, p) => this.permissions.allows(h, p), actor, moduleCode, action);
    if (missing) throw new ForbiddenException(missingPermissionMessage(missing));
  }

  /** @internal partagé avec ManufacturingService */
  async resolve(actor: Actor, key: string, action: SectorAction): Promise<{ pack: SectorPack; def: ModuleDef }> {
    const pack = packFor(await this.sectorOf(actor.userId));
    const def = findModule(pack, key);
    if (!def) throw new NotFoundException('Ce module n’existe pas pour votre secteur d’activité.');
    this.assertCan(actor, def.code, action);
    return { pack, def };
  }

  /** @internal partagé avec ManufacturingService */
  async log(em: EntityManager, actor: Actor, record: Pick<SectorRecord, 'id' | 'module'>, action: string, changes: Record<string, [unknown, unknown]> = {}) {
    await em.insert(SectorRecordEvent, { userId: actor.userId, recordId: record.id, module: record.module, action, actorId: actor.actorId ?? null, actorRole: actor.role ?? null, changes });
  }

  /** Définitions des modules du secteur que la personne a le droit de voir (libellés dans les trois langues) : l'écran s'en construit. */
  async definitions(actor: Actor) {
    const pack = packFor(await this.sectorOf(actor.userId));
    const modules = pack.modules.filter((m) => this.can(actor, m.code, 'view')).map((m) => {
      const links = linksOf(m.code);
      // Seuls les liens vers des fiches que la personne a le droit de lire sont proposés.
      const kinds = links.kinds.filter((k) => this.permissions.allows(actor, LINK_INFO[k].permission));
      const flow = workflowOf(m.code);
      return { ...m, billable: !!billingOf(m.code), hasLines: LINE_MODULE_CODES.includes(m.code), schedulable: m.code === 'realestate.leases', stockPosting: stockPostingOf(m.code)?.direction ?? null, completes: m.code === 'manufacturing.work_orders', links: { kinds, parent: links.parent && pack.modules.some((x) => x.key === links.parent && this.can(actor, x.code, 'view')) ? links.parent : undefined }, workflow: flow };
    });
    const chart = modules.find((m) => m.key === pack.chart) ?? modules[0];
    return { sector: pack.code, edition: pack.edition, tagline: pack.tagline, chart: chart?.key ?? null, modules };
  }

  /** Filtres communs à la liste et à l'export : société, module, archives, statut, parent, retard, recherche. */
  private filtered(def: ModuleDef, companyId: number, query: ListQuery): SelectQueryBuilder<SectorRecord> {
    const done = def.statuses.filter((s) => s.done).map((s) => s.value);
    const archived = String(query.archived) === 'true';
    const qb = this.repo.createQueryBuilder('r').where('r.userId = :companyId AND r.module = :module', { companyId, module: def.code })
      .andWhere(archived ? 'r.archivedAt IS NOT NULL' : 'r.archivedAt IS NULL');
    if (query.status) {
      if (!def.statuses.some((s) => s.value === query.status)) throw new BadRequestException('Statut inconnu.');
      qb.andWhere('r.status = :status', { status: query.status });
    }
    if (query.parent !== undefined && query.parent !== '') qb.andWhere('r.parentId = :parent', { parent: Math.floor(Number(query.parent)) || 0 });
    if (String(query.overdue) === 'true' && done.length) qb.andWhere('r.dueDate < CURRENT_DATE AND r.status NOT IN (:...done)', { done });
    const q = String(query.q ?? '').trim().slice(0, 100);
    if (q) qb.andWhere(`(r.title ILIKE :q OR r.party ILIKE :q OR r.reference ILIKE :q)`, { q: `%${likeEscape(q)}%` });
    return qb;
  }

  async list(actor: Actor, key: string, query: ListQuery) {
    const { def } = await this.resolve(actor, key, 'view');
    const companyId = actor.userId;
    const archived = String(query.archived) === 'true';
    const page = Math.max(1, Math.floor(Number(query.page) || 1));
    const pageSize = Math.min(200, Math.max(1, Math.floor(Number(query.pageSize) || 50)));

    const qb = this.filtered(def, companyId, query);
    const [items, total] = await qb.orderBy('r.createdAt', 'DESC').addOrderBy('r.id', 'DESC').skip((page - 1) * pageSize).take(pageSize).getManyAndCount();
    const counts: Array<{ status: string; n: number }> = await this.ds.query(
      `SELECT "status", COUNT(*)::int AS n FROM "sector_records" WHERE "userId" = $1 AND "module" = $2 AND ("archivedAt" IS NOT NULL) = $3 GROUP BY "status"`, [companyId, def.code, archived]);
    const archivedCount: Array<{ n: number }> = await this.ds.query(
      `SELECT COUNT(*)::int AS n FROM "sector_records" WHERE "userId" = $1 AND "module" = $2 AND "archivedAt" IS NOT NULL`, [companyId, def.code]);
    return { items: await this.withLinks(actor, def, items), total, page, pageSize, archived, archivedCount: archivedCount[0]?.n ?? 0, byStatus: counts.map((c) => ({ status: c.status, count: c.n })) };
  }


  /** Noms des fiches du cœur et de l'enregistrement parent, pour l'affichage (une requête par type, pas par ligne). */
  /** @internal partagé avec SectorToolsService */
  async withLinks(actor: Actor, def: ModuleDef, items: SectorRecord[]) {
    const kinds = linksOf(def.code).kinds.filter((k) => this.permissions.allows(actor, LINK_INFO[k].permission));
    const names = new Map<string, string>();
    for (const kind of kinds) {
      const info = LINK_INFO[kind];
      const ids = [...new Set(items.map((i) => i[info.column]).filter((v): v is number => !!v))];
      if (!ids.length) continue;
      const rows: Array<{ id: number; name: string }> = await this.ds.query(`SELECT "id", "name" FROM "${info.table}" WHERE "userId" = $1 AND "id" = ANY($2::int[])`, [actor.userId, ids]);
      for (const row of rows) names.set(`${kind}:${row.id}`, row.name);
    }
    const parentIds = [...new Set(items.map((i) => i.parentId).filter((v): v is number => !!v))];
    const parents = new Map<number, { id: number; reference: string; title: string; module: string }>();
    if (parentIds.length) {
      const rows: Array<{ id: number; reference: string; title: string; module: string }> = await this.ds.query(
        `SELECT "id", "reference", "title", "module" FROM "sector_records" WHERE "userId" = $1 AND "id" = ANY($2::int[])`, [actor.userId, parentIds]);
      for (const row of rows) parents.set(row.id, row);
    }
    return items.map((item) => ({
      ...item,
      links: {
        ...Object.fromEntries(kinds.filter((k) => item[LINK_INFO[k].column]).map((k) => [k, { id: item[LINK_INFO[k].column], name: names.get(`${k}:${item[LINK_INFO[k].column]}`) ?? null }])),
        ...(item.parentId ? { parent: parents.get(item.parentId) ?? { id: item.parentId, reference: '', title: '', module: '' } } : {}),
      },
    }));
  }

  /**
   * Relations demandées dans la saisie : chaque identifiant est vérifié DANS LA SOCIÉTÉ (jamais une fiche d'une autre société), le
   * droit de lecture de la fiche est exigé, le parent doit être un enregistrement actif du bon module. Renvoie les colonnes à écrire
   * et le nom de la fiche liée (qui renseigne « client/fournisseur » quand il est vide).
   */
  private async resolveLinks(em: EntityManager, actor: Actor, pack: SectorPack, def: ModuleDef, body: unknown, selfId?: number) {
    const b: Record<string, unknown> = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
    const has = (k: string) => Object.prototype.hasOwnProperty.call(b, k);
    const links = linksOf(def.code);
    const cols: Partial<Record<'clientId' | 'supplierId' | 'productId' | 'employeeId' | 'parentId', number | null>> = {};
    const names: Partial<Record<LinkKind, string>> = {};
    const idOf = (v: unknown, label: string): number | null => {
      if (v === null || v === undefined || v === '' || v === 0 || v === '0') return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1) throw new BadRequestException(`${label} : identifiant invalide.`);
      return n;
    };
    for (const kind of links.kinds) {
      const info = LINK_INFO[kind];
      if (!has(info.column)) continue;
      const id = idOf(b[info.column], info.column);
      if (id === null) { cols[info.column] = null; continue; }
      if (!this.permissions.allows(actor, info.permission)) throw new ForbiddenException(missingPermissionMessage(info.permission));
      const rows: Array<{ id: number; name: string }> = await em.query(`SELECT "id", "name" FROM "${info.table}" WHERE "id" = $1 AND "userId" = $2`, [id, actor.userId]);
      if (!rows.length) throw new BadRequestException(`${kind === 'client' ? 'Client' : kind === 'supplier' ? 'Fournisseur' : kind === 'product' ? 'Produit' : 'Employé'} introuvable.`);
      cols[info.column] = id;
      names[kind] = rows[0].name;
    }
    if (links.parent && has('parentId')) {
      const id = idOf(b.parentId, 'parentId');
      if (id === null) cols.parentId = null;
      else {
        const parentDef = findModule(pack, links.parent)!;
        if (id === selfId) throw new BadRequestException('Un enregistrement ne peut pas être son propre parent.');
        this.assertCan(actor, parentDef.code, 'view');
        const rows: Array<{ id: number }> = await em.query(
          `SELECT "id" FROM "sector_records" WHERE "id" = $1 AND "userId" = $2 AND "module" = $3 AND "archivedAt" IS NULL`, [id, actor.userId, parentDef.code]);
        if (!rows.length) throw new BadRequestException(`${parentDef.one.fr[0].toUpperCase()}${parentDef.one.fr.slice(1)} parent introuvable (ou archivé).`);
        cols.parentId = id;
      }
    }
    return { cols, names };
  }

  /** Droit de FORCER un statut hors workflow (corrections) : le droit de restauration, et une demande explicite `forceStatus`. */
  private canForce(actor: Actor, def: ModuleDef, body: unknown): boolean {
    const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    return (b.forceStatus === true || b.forceStatus === 'true') && this.can(actor, def.code, 'restore');
  }

  /** Recherche (nom) dans le cœur pour remplir un sélecteur : limitée aux fiches que la personne a le droit de lire. */
  async lookup(actor: Actor, kindRaw: string, q?: string) {
    const kind = LINK_KINDS.find((k) => k === kindRaw);
    if (!kind) throw new NotFoundException('Type de fiche inconnu.');
    const info = LINK_INFO[kind];
    if (!this.permissions.allows(actor, info.permission)) throw new ForbiddenException(missingPermissionMessage(info.permission));
    const term = String(q ?? '').trim().slice(0, 100);
    const rows: Array<{ id: number; name: string }> = await this.ds.query(
      `SELECT "id", "name" FROM "${info.table}" WHERE "userId" = $1 ${term ? `AND "name" ILIKE $2` : ''} ORDER BY "name" ASC LIMIT 20`,
      term ? [actor.userId, `%${likeEscape(term)}%`] : [actor.userId]);
    return rows;
  }

  /**
   * Unicité des champs `unique` (n° de série, VIN, lot, carte…) parmi les enregistrements ACTIFS du module. Le verrou de
   * transaction empêche deux saisies simultanées de la même valeur.
   */
  /**
   * Règles métier croisées, vérifiées sur l'état FINAL de l'enregistrement (dans la transaction) :
   *  - hôtellerie : une chambre ne peut pas être réservée deux fois sur des nuits qui se chevauchent (départ = nuit libre) ;
   *  - BTP : l'avancement cumulé d'un chantier ne recule pas d'une situation à l'autre, et un n° de situation n'est utilisé qu'une fois.
   */
  private async assertBusinessRules(em: EntityManager, actor: Actor, def: ModuleDef, r: Pick<SectorRecord, 'title' | 'status' | 'recordDate' | 'dueDate' | 'data'>, exceptId?: number) {
    if (def.code === 'hospitality.bookings') {
      const room = String(r.data?.room ?? '').trim();
      const live = ['option', 'confirmed', 'checked_in'];
      if (!room || !live.includes(r.status) || !r.recordDate || !r.dueDate) return;
      await em.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`sr:${actor.userId}:room:${room.toLowerCase()}`]);
      const clash: Array<{ reference: string; recordDate: string; dueDate: string }> = await em.query(
        `SELECT "reference", "recordDate"::text, "dueDate"::text FROM "sector_records"
          WHERE "userId" = $1 AND "module" = $2 AND "archivedAt" IS NULL AND "status" = ANY($3::text[]) AND lower(trim("data"->>'room')) = lower($4)
            AND "recordDate" < $6::date AND "dueDate" > $5::date AND ($7::int IS NULL OR "id" <> $7) LIMIT 1`,
        [actor.userId, def.code, live, room, r.recordDate, r.dueDate, exceptId ?? null]);
      if (clash.length) throw new ConflictException(`La chambre ${room} est déjà réservée du ${clash[0].recordDate.slice(0, 10)} au ${clash[0].dueDate.slice(0, 10)} (${clash[0].reference}).`);
    }
    if (def.code === 'construction.progress_claims') {
      const n = Number(r.data?.number);
      const p = Number(r.data?.progress);
      const site = (r.title ?? '').trim();
      if (!site) return;
      await em.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`sr:${actor.userId}:claims:${site.toLowerCase()}`]);
      const others: Array<{ reference: string; n: string | null; p: string | null }> = await em.query(
        `SELECT "reference", "data"->>'number' AS n, "data"->>'progress' AS p FROM "sector_records"
          WHERE "userId" = $1 AND "module" = $2 AND "archivedAt" IS NULL AND lower(trim("title")) = lower($3) AND ($4::int IS NULL OR "id" <> $4)`,
        [actor.userId, def.code, site, exceptId ?? null]);
      if (Number.isFinite(n) && n > 0) {
        const dup = others.find((o) => Number(o.n) === n);
        if (dup) throw new ConflictException(`Le n° de situation ${n} existe déjà pour ce chantier (${dup.reference}).`);
      }
      if (Number.isFinite(n) && n > 0 && Number.isFinite(p)) {
        const before = others.filter((o) => Number(o.n) < n && o.p !== null && Number.isFinite(Number(o.p)));
        const max = before.reduce((m, o) => Math.max(m, Number(o.p)), 0);
        if (p < max) throw new BadRequestException(`L’avancement cumulé (${p} %) ne peut pas être inférieur à celui de la situation précédente (${max} %).`);
        const after = others.filter((o) => Number(o.n) > n && o.p !== null && Number.isFinite(Number(o.p)));
        const min = after.reduce((m, o) => Math.min(m, Number(o.p)), 100);
        if (after.length && p > min) throw new BadRequestException(`L’avancement cumulé (${p} %) dépasse celui d’une situation suivante (${min} %).`);
      }
    }
  }

  /**
   * Calculs automatiques à l'enregistrement :
   *  - réservation : nuits = départ − arrivée, et montant = nuits × tarif de la chambre quand il est laissé à 0 ;
   *  - loyer : n° de quittance (QUI-AAAA-NNNN) attribué au passage à « Payé », une seule fois.
   */
  private async autoFill(em: EntityManager, actor: Actor, def: ModuleDef, r: SectorRecord, previousStatus: string | null, before: RuleState | null = null) {
    if (def.code === 'hospitality.bookings' && r.recordDate && r.dueDate) {
      const nights = nightsBetween(String(r.recordDate), String(r.dueDate));
      if (nights > 0 && !(r.quantity > 0)) r.quantity = nights;
      const room = String(r.data?.room ?? '').trim();
      if (nights > 0 && room && !(r.amount > 0)) {
        const rows: Array<{ amount: string }> = await em.query(
          `SELECT "amount" FROM "sector_records" WHERE "userId" = $1 AND "module" = 'hospitality.rooms' AND "archivedAt" IS NULL AND lower(trim("title")) = lower($2) LIMIT 1`, [actor.userId, room]);
        const rate = Number(rows[0]?.amount ?? 0);
        if (rate > 0) r.amount = round(rate * nights, 2);
      }
    }
    if (def.code === 'construction.quantities') {
      const price = Number(r.data?.unit_price ?? 0);
      if (price > 0 && r.quantity > 0) r.amount = round(r.quantity * price, 2);
    }
    if (def.code === 'realestate.rent' && r.status === 'paid' && previousStatus !== 'paid' && !String(r.data?.receipt_no ?? '').trim()) {
      const year = new Date().getUTCFullYear();
      const next = await this.sequences.next(em, actor.userId, 'sr:receipt', year);
      r.data = { ...r.data, receipt_no: this.sequences.format('QUI', year, next, 4) };
    }
    // Règles métier du niveau 3 (sector-modules.rules.ts) : valeurs calculées par le serveur, ou refus (400).
    const rule = MODULE_RULES[def.code];
    if (rule) {
      const snap = (x: { status: string; amount: number; quantity: number; recordDate: string | null; dueDate: string | null; data: Record<string, unknown> }): RuleState => ({
        status: x.status, amount: Number(x.amount) || 0, quantity: Number(x.quantity) || 0,
        recordDate: x.recordDate ? String(x.recordDate).slice(0, 10) : null, dueDate: x.dueDate ? String(x.dueDate).slice(0, 10) : null, data: x.data ?? {},
      });
      const out = rule.apply(snap(r), before ? snap(before) : null);
      if (out?.error) throw new BadRequestException(out.error);
      if (out) {
        if (out.status !== undefined) r.status = out.status;
        if (out.amount !== undefined) r.amount = out.amount;
        if (out.quantity !== undefined) r.quantity = out.quantity;
        if (out.data) r.data = { ...r.data, ...out.data };
      }
    }
  }

  private async assertUnique(em: EntityManager, actor: Actor, def: ModuleDef, data: Record<string, unknown> | undefined, exceptId?: number) {
    for (const f of def.fields.filter((x) => x.unique)) {
      const v = data?.[f.key];
      if (v === null || v === undefined || String(v).trim() === '') continue;
      await em.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`sr:${actor.userId}:${def.code}:${f.key}:${String(v).toLowerCase()}`]);
      const dup: Array<{ reference: string }> = await em.query(
        `SELECT "reference" FROM "sector_records" WHERE "userId" = $1 AND "module" = $2 AND "archivedAt" IS NULL AND lower("data"->>$3) = lower($4) AND ($5::int IS NULL OR "id" <> $5) LIMIT 1`,
        [actor.userId, def.code, f.key, String(v), exceptId ?? null]);
      if (dup.length) throw new ConflictException(`« ${f.label.fr} » ${String(v)} existe déjà (${dup[0].reference}).`);
    }
  }

  async create(actor: Actor, key: string, body: unknown) {
    const { pack, def } = await this.resolve(actor, key, 'create');
    const companyId = actor.userId;
    const clean = cleanRecordInput(def, body, false);
    const forced = this.canForce(actor, def, body);
    // Un module à workflow démarre à son premier statut ; un autre point de départ est une correction explicite.
    if (workflowOf(def.code) && clean.status !== def.statuses[0].value && !forced) {
      throw new BadRequestException(`Un nouvel enregistrement démarre à « ${def.statuses[0].label.fr} ». Faites-le avancer ensuite.`);
    }
    return this.ds.transaction(async (em) => {
      await this.assertUnique(em, actor, def, clean.data);
      await this.assertBusinessRules(em, actor, def, { title: clean.title!, status: clean.status!, recordDate: clean.recordDate ?? null, dueDate: clean.dueDate ?? null, data: clean.data ?? {} });
      const { cols, names } = await this.resolveLinks(em, actor, pack, def, body);
      if (def.party && !clean.party) clean.party = names.client ?? names.supplier ?? null;
      let reference = clean.reference;
      if (!reference) {
        const year = new Date().getUTCFullYear();
        const next = await this.sequences.next(em, companyId, `sr:${def.code}`.slice(0, 40), year);
        reference = this.sequences.format(def.refPrefix, year, next, 4);
      }
      const record = em.create(SectorRecord, {
        userId: companyId, module: def.code, reference, title: clean.title!, party: clean.party ?? null, status: clean.status!,
        amount: clean.amount ?? 0, quantity: clean.quantity ?? 0, recordDate: clean.recordDate ?? null, dueDate: clean.dueDate ?? null,
        data: stripNulls(clean.data ?? {}), ...cols,
      });
      await this.autoFill(em, actor, def, record, null);
      const saved = await em.save(record);
      await this.log(em, actor, saved, 'create', forced && workflowOf(def.code) && clean.status !== def.statuses[0].value ? { workflowOverride: [false, true] } : {});
      return saved;
    });
  }

  async update(actor: Actor, key: string, id: number, body: unknown) {
    const { pack, def } = await this.resolve(actor, key, 'edit');
    const clean = cleanRecordInput(def, body, true);
    return this.ds.transaction(async (em) => {
      const record = await em.findOne(SectorRecord, { where: { id, userId: actor.userId, module: def.code } });
      if (!record) throw new NotFoundException('Enregistrement introuvable.');
      if (record.archivedAt) throw new ConflictException('Enregistrement archivé : restaurez-le avant de le modifier.');
      if (record.stockPostedAt && clean.status && clean.status !== record.status) {
        throw new ConflictException('Le stock a déjà été mouvementé pour cet enregistrement : son statut ne peut plus changer.');
      }
      const before = {
        title: record.title, party: record.party, status: record.status, amount: record.amount, quantity: record.quantity, recordDate: record.recordDate, dueDate: record.dueDate, data: { ...record.data },
        clientId: record.clientId, supplierId: record.supplierId, productId: record.productId, employeeId: record.employeeId, parentId: record.parentId,
      };
      // Workflow : le statut ne change que selon les transitions du module (ou en correction explicite, tracée).
      let overridden = false;
      if (clean.status && clean.status !== record.status) {
        const refused = transitionError(def, record.status, clean.status);
        if (refused) {
          if (!this.canForce(actor, def, body)) throw new BadRequestException(refused);
          overridden = true;
        }
      }
      const { cols, names } = await this.resolveLinks(em, actor, pack, def, body, record.id);
      const { data, ...columns } = clean;
      Object.assign(record, columns, cols);
      if (def.party && !record.party) record.party = names.client ?? names.supplier ?? null;
      if (data) record.data = stripNulls({ ...record.data, ...data });
      // L'ordre des dates se vérifie sur l'état FINAL (une modification partielle ne doit pas le contourner).
      assertDateOrder(def, record.recordDate, record.dueDate);
      await this.assertUnique(em, actor, def, data, record.id);
      await this.assertBusinessRules(em, actor, def, record, record.id);
      await this.autoFill(em, actor, def, record, before.status, before);
      const changes = diffRecord(before, record);
      if (!Object.keys(changes).length) return record;
      if (overridden) changes.workflowOverride = [false, true];
      const saved = await em.save(record);
      await this.log(em, actor, saved, changes.status ? 'status' : 'update', changes);
      return saved;
    });
  }

  /** « Supprimer » ARCHIVE : l'enregistrement quitte les listes, les totaux et les indicateurs, mais reste en base et restaurable. */
  async remove(actor: Actor, key: string, id: number) {
    const { def } = await this.resolve(actor, key, 'delete');
    return this.ds.transaction(async (em) => {
      const record = await em.findOne(SectorRecord, { where: { id, userId: actor.userId, module: def.code } });
      if (!record) throw new NotFoundException('Enregistrement introuvable.');
      if (record.archivedAt) return { archived: true, id: record.id };
      const children: Array<{ n: number }> = await em.query(`SELECT COUNT(*)::int AS n FROM "sector_records" WHERE "userId" = $1 AND "parentId" = $2 AND "archivedAt" IS NULL`, [actor.userId, record.id]);
      if (children[0]?.n) throw new ConflictException(`${children[0].n} enregistrement(s) actif(s) dépendent de celui-ci : archivez-les d'abord.`);
      record.archivedAt = new Date();
      record.archivedBy = actor.actorId ?? null;
      await em.save(record);
      await this.log(em, actor, record, 'archive');
      return { archived: true, id: record.id };
    });
  }

  async restore(actor: Actor, key: string, id: number) {
    const { def } = await this.resolve(actor, key, 'restore');
    return this.ds.transaction(async (em) => {
      const record = await em.findOne(SectorRecord, { where: { id, userId: actor.userId, module: def.code } });
      if (!record) throw new NotFoundException('Enregistrement introuvable.');
      if (!record.archivedAt) return record;
      // Une valeur unique reprise entre-temps par un autre enregistrement actif bloque la restauration.
      await this.assertUnique(em, actor, def, record.data, record.id);
      record.archivedAt = null;
      record.archivedBy = null;
      const saved = await em.save(record);
      await this.log(em, actor, saved, 'restore');
      return saved;
    });
  }

  /**
   * « Facturer » : crée un BROUILLON de facture client (module Documents) pour l'enregistrement, avec une ligne HT au montant du
   * module. Le brouillon n'a ni numéro, ni mouvement de stock, ni écriture comptable : la personne habilitée le vérifie puis le
   * valide dans Documents. Une seule facture par enregistrement.
   */
  async invoice(actor: Actor, key: string, id: number) {
    const { def } = await this.resolve(actor, key, 'edit');
    const billing = billingOf(def.code);
    if (!billing) throw new BadRequestException('Ce module ne se facture pas.');
    if (!this.permissions.allows(actor, 'documents:create')) throw new ForbiddenException(missingPermissionMessage('documents:create'));
    return this.ds.transaction(async (em) => {
      const record = await em.findOne(SectorRecord, { where: { id, userId: actor.userId, module: def.code }, lock: { mode: 'pessimistic_write' } });
      if (!record) throw new NotFoundException('Enregistrement introuvable.');
      if (record.archivedAt) throw new ConflictException('Enregistrement archivé : restaurez-le avant de le facturer.');
      if (record.documentId) throw new ConflictException(`Déjà facturé (brouillon de facture n° interne ${record.documentId}).`);
      const label = (v: string) => def.statuses.find((s) => s.value === v)?.label.fr ?? v;
      if (!billing.statuses.includes(record.status)) {
        throw new BadRequestException(`Facturation possible à partir de : ${billing.statuses.map(label).join(', ')} (état actuel : ${label(record.status)}).`);
      }
      if (!(record.amount > 0)) throw new BadRequestException(`Renseignez « ${def.amount?.fr ?? 'le montant'} » (supérieur à 0) avant de facturer.`);
      if (!record.clientId && !record.party) throw new BadRequestException('Rattachez un client (ou renseignez le nom du tiers) avant de facturer.');
      if (record.clientId && !this.permissions.allows(actor, 'clients:view')) throw new ForbiddenException(missingPermissionMessage('clients:view'));
      const draft = await this.documents.create(
        { userId: actor.userId, actorId: actor.actorId, role: actor.role, isTeamMember: actor.isTeamMember, permissions: actor.permissions },
        {
          type: 'invoice', ...(record.clientId ? { partyId: record.clientId } : { partyName: record.party! }),
          externalRef: record.reference.slice(0, 80), // pas de date d'émission : celle du jour de la société (DocumentsService.create)
          notes: `Généré depuis ${def.label.fr} ${record.reference}.`,
          lines: [{ description: billing.line(def, record.title).slice(0, 1000), quantity: 1, unitPriceHT: record.amount }],
        } as never,
      );
      const before = { status: record.status };
      record.documentId = draft.id;
      if (billing.then && record.status !== billing.then && !transitionError(def, record.status, billing.then)) record.status = billing.then;
      await em.save(record);
      await this.log(em, actor, record, 'invoice', { documentId: [null, draft.id], ...(record.status !== before.status ? { status: [before.status, record.status] } : {}) });
      return { documentId: draft.id, amountHT: record.amount, status: record.status };
    });
  }


  /**
   * Export Excel d'un module : mêmes filtres que la liste (recherche, statut, retard, archives), mêmes droits (module + famille de
   * données), colonnes du module dans la langue demandée, fiches liées par leur NOM. Le total exclut les statuts neutralisés
   * (annulé, refusé…) comme les indicateurs. 5 000 lignes au plus.
   */
  async exportXlsx(actor: Actor, key: string, query: ListQuery & { lang?: string }) {
    const { pack, def } = await this.resolve(actor, key, 'view');
    const lang = (['fr', 'en', 'es'] as const).find((l) => l === query.lang) ?? 'fr';
    const t = (x: Localized | undefined) => (x ? x[lang] || x.fr : '');
    const MAX = 5000;
    const items = await this.filtered(def, actor.userId, query).orderBy('r.createdAt', 'DESC').addOrderBy('r.id', 'DESC').take(MAX + 1).getMany();
    const truncated = items.length > MAX;
    const rows = await this.withLinks(actor, def, items.slice(0, MAX));
    const label = (v: string) => { const s = def.statuses.find((x) => x.value === v); return s ? t(s.label) : v; };
    const voided = new Set(def.statuses.filter((s) => s.void).map((s) => s.value));
    const linkKinds = linksOf(def.code).kinds.filter((k) => this.permissions.allows(actor, LINK_INFO[k].permission));
    const KIND_LABEL: Record<LinkKind, Localized> = { client: L('Client', 'Customer', 'Cliente'), supplier: L('Fournisseur', 'Supplier', 'Proveedor'), product: L('Produit', 'Product', 'Producto'), employee: L('Employé', 'Employee', 'Empleado') };
    const cols: Array<{ header: string; width: number; money?: boolean; value: (r: (typeof rows)[number]) => unknown }> = [
      { header: lang === 'en' ? 'Reference' : lang === 'es' ? 'Referencia' : 'Référence', width: 18, value: (r) => r.reference },
      { header: t(def.titleLabel) || (lang === 'en' ? 'Title' : lang === 'es' ? 'Título' : 'Titre'), width: 34, value: (r) => r.title },
      ...(def.party ? [{ header: t(def.party), width: 26, value: (r: (typeof rows)[number]) => r.party ?? '' }] : []),
      { header: lang === 'en' ? 'Status' : lang === 'es' ? 'Estado' : 'Statut', width: 18, value: (r) => label(r.status) },
      ...(def.quantity ? [{ header: t(def.quantity), width: 14, value: (r: (typeof rows)[number]) => Number(r.quantity) }] : []),
      ...(def.amount ? [{ header: t(def.amount), width: 16, money: true, value: (r: (typeof rows)[number]) => Number(r.amount) }] : []),
      ...(def.date ? [{ header: t(def.date), width: 14, value: (r: (typeof rows)[number]) => r.recordDate ?? '' }] : []),
      ...(def.due ? [{ header: t(def.due), width: 14, value: (r: (typeof rows)[number]) => r.dueDate ?? '' }] : []),
      ...linkKinds.map((k) => ({ header: t(KIND_LABEL[k]), width: 24, value: (r: (typeof rows)[number]) => (r.links as Record<string, { name: string | null } | undefined>)[k]?.name ?? '' })),
      ...def.fields.map((f) => ({
        header: t(f.label), width: 20, money: f.type === 'money',
        value: (r: (typeof rows)[number]) => {
          const v = r.data?.[f.key];
          if (v === undefined || v === null || v === '') return '';
          if (f.type === 'select') return t(f.options?.find((o) => o.value === v)?.label) || String(v);
          if (f.type === 'bool') return v === true ? (lang === 'fr' ? 'Oui' : lang === 'es' ? 'Sí' : 'Yes') : (lang === 'fr' ? 'Non' : lang === 'es' ? 'No' : 'No');
          return f.type === 'number' || f.type === 'money' ? Number(v) : String(v);
        },
      })),
    ];
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Inovexa ERP';
    wb.created = new Date();
    const ws = wb.addWorksheet(t(def.label).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Export');
    ws.columns = cols.map((c) => ({ header: c.header, width: c.width }));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    for (const r of rows) ws.addRow(cols.map((c) => c.value(r)));
    cols.forEach((c, i) => { if (c.money) ws.getColumn(i + 1).numFmt = '#,##0.00'; });
    const amountIdx = cols.findIndex((c) => def.amount && c.header === t(def.amount));
    if (amountIdx >= 0 && rows.length) {
      const total = rows.filter((r) => !voided.has(r.status)).reduce((s, r) => s + Number(r.amount), 0);
      const tr = ws.addRow([]);
      tr.getCell(1).value = lang === 'en' ? 'Total (excl. cancelled)' : lang === 'es' ? 'Total (sin anulados)' : 'Total (hors annulés)';
      tr.getCell(amountIdx + 1).value = round(total, 2);
      tr.font = { bold: true };
    }
    if (truncated) ws.addRow([lang === 'en' ? `Export limited to ${MAX} rows: narrow the filters.` : lang === 'es' ? `Exportación limitada a ${MAX} filas: afine los filtros.` : `Export limité à ${MAX} lignes : affinez les filtres.`]);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    return { buffer, filename: `${pack.code}-${def.key}-${await this.company.today(actor.userId)}.xlsx`, rows: rows.length, truncated };
  }

  /**
   * Alertes du secteur : par module visible, les enregistrements en retard et ceux qui arrivent à échéance sous 7 jours (statuts
   * finaux et neutralisés exclus, archives exclues), plus les alertes de stock du socle si la personne peut les lire.
   */
  async alerts(actor: Actor, modules: Record<string, boolean> | null | undefined) {
    const companyId = actor.userId;
    const pack = packFor(await this.sectorOf(companyId));
    const visible = pack.modules.filter((m) => m.due && this.can(actor, m.code, 'view'));
    const closed = visible.flatMap((m) => m.statuses.filter((s) => s.done || s.void).map((s) => `${m.code}|${s.value}`));
    const rows: Array<{ module: string; late: number; soon: number }> = visible.length ? await this.ds.query(
      `SELECT "module", COUNT(*) FILTER (WHERE "dueDate" < CURRENT_DATE)::int AS late,
              COUNT(*) FILTER (WHERE "dueDate" >= CURRENT_DATE AND "dueDate" <= CURRENT_DATE + 7)::int AS soon
       FROM "sector_records" WHERE "userId" = $1 AND "archivedAt" IS NULL AND "module" = ANY($2::text[]) AND "dueDate" IS NOT NULL
         AND ("module" || '|' || "status") <> ALL($3::text[]) GROUP BY "module"`, [companyId, visible.map((m) => m.code), closed]) : [];
    const items: Array<{ id: string; severity: 'bad' | 'warn'; module?: string; label: Localized; count: number; href: string }> = [];
    for (const r of rows) {
      const m = visible.find((x) => x.code === r.module)!;
      if (r.late) items.push({ id: `late:${m.key}`, severity: 'bad', module: m.key, label: L(`${m.label.fr} en retard`, `${m.label.en} overdue`, `${m.label.es} vencidos`), count: r.late, href: `/dashboard/sector/${m.key}` });
      if (r.soon) items.push({ id: `soon:${m.key}`, severity: 'warn', module: m.key, label: L(`${m.label.fr} à échéance sous 7 jours`, `${m.label.en} due within 7 days`, `${m.label.es} con vencimiento en 7 días`), count: r.soon, href: `/dashboard/sector/${m.key}` });
    }
    for (const id of pack.core.filter((c) => c === 'stock_alerts' || c === 'lots_expiring')) {
      const meta = CORE_META[id];
      if (!isModuleEnabled(modules, meta.module) || !this.permissions.allows(actor, meta.perm)) continue;
      const v = await this.ds.query(meta.sql, [companyId]).then((r: Array<{ v: number }>) => Number(r[0]?.v ?? 0), () => 0);
      if (v > 0) items.push({ id: `core:${id}`, severity: id === 'lots_expiring' ? 'bad' : 'warn', label: meta.label, count: v, href: meta.href });
    }
    items.sort((a, b) => (a.severity === b.severity ? b.count - a.count : a.severity === 'bad' ? -1 : 1));
    return { generatedAt: new Date().toISOString(), total: items.reduce((t, i) => t + i.count, 0), items };
  }

  /** Historique d'un enregistrement (le plus récent d'abord), même archivé. */
  async history(actor: Actor, key: string, id: number) {
    const { def } = await this.resolve(actor, key, 'view');
    const record = await this.repo.findOne({ where: { id, userId: actor.userId, module: def.code } });
    if (!record) throw new NotFoundException('Enregistrement introuvable.');
    const items = await this.events.find({ where: { userId: actor.userId, recordId: id, module: def.code }, order: { createdAt: 'DESC', id: 'DESC' }, take: 200 });
    return { record: { id: record.id, reference: record.reference, title: record.title, archivedAt: record.archivedAt }, items };
  }

  /**
   * Tableau de bord du secteur : indicateurs du secteur et du socle, tendance sur 6 mois, répartition par statut du module
   * principal, échéances dépassées et dernières saisies — limités aux modules (et au socle) que la personne a le droit de voir,
   * sans les enregistrements archivés. Les libellés partent dans les trois langues : l'écran choisit.
   */
  async dashboard(actor: Actor, modules: Record<string, boolean> | null | undefined) {
    const companyId = actor.userId;
    const pack = packFor(await this.sectorOf(companyId));
    const visible = pack.modules.filter((m) => this.can(actor, m.code, 'view'));
    const codes = visible.map((m) => m.code);
    const doneKeys = visible.flatMap((m) => m.statuses.filter((s) => s.done).map((s) => `${m.code}|${s.value}`));
    const chart = visible.find((m) => m.key === pack.chart) ?? visible[0] ?? null;
    const months = lastMonths(6);
    const day = `COALESCE("recordDate", "createdAt"::date)`;
    const inMonth = `${day} >= date_trunc('month', CURRENT_DATE)::date AND ${day} < (date_trunc('month', CURRENT_DATE) + interval '1 month')::date`;

    const [rows, trend, overdue, recent]: [AggRow[], Array<{ m: string; n: number; a: number }>, ListedRow[], ListedRow[]] = await Promise.all([
      this.ds.query(
        `SELECT "module", "status", COUNT(*)::int AS n, COALESCE(SUM("amount"), 0)::float8 AS a, COALESCE(SUM("quantity"), 0)::float8 AS q,
                COUNT(*) FILTER (WHERE "dueDate" < CURRENT_DATE)::int AS "on",
                COALESCE(SUM("amount") FILTER (WHERE "dueDate" < CURRENT_DATE), 0)::float8 AS oa,
                COALESCE(SUM("quantity") FILTER (WHERE "dueDate" < CURRENT_DATE), 0)::float8 AS oq,
                COUNT(*) FILTER (WHERE ${inMonth})::int AS mn,
                COALESCE(SUM("amount") FILTER (WHERE ${inMonth}), 0)::float8 AS ma,
                COALESCE(SUM("quantity") FILTER (WHERE ${inMonth}), 0)::float8 AS mq
         FROM "sector_records" WHERE "userId" = $1 AND "archivedAt" IS NULL AND "module" = ANY($2::text[]) GROUP BY "module", "status"`, [companyId, codes]) as Promise<AggRow[]>,
      chart ? this.ds.query(
        `SELECT to_char(date_trunc('month', ${day}), 'YYYY-MM') AS m, COUNT(*)::int AS n, COALESCE(SUM("amount"), 0)::float8 AS a
         FROM "sector_records" WHERE "userId" = $1 AND "module" = $2 AND "archivedAt" IS NULL AND ${day} >= (date_trunc('month', CURRENT_DATE) - interval '5 months')::date
         AND "status" <> ALL($3::text[]) GROUP BY 1`, [companyId, chart.code, chart.statuses.filter((s) => s.void).map((s) => s.value)]) as Promise<Array<{ m: string; n: number; a: number }>> : Promise.resolve([]),
      this.ds.query(
        `SELECT "id", "module", "reference", "title", "party", "status", "amount"::float8 AS amount, to_char("dueDate", 'YYYY-MM-DD') AS "dueDate", (CURRENT_DATE - "dueDate")::int AS late
         FROM "sector_records" WHERE "userId" = $1 AND "archivedAt" IS NULL AND "module" = ANY($2::text[]) AND "dueDate" < CURRENT_DATE AND ("module" || '|' || "status") <> ALL($3::text[])
         AND ("module" || '|' || "status") <> ALL($4::text[])
         ORDER BY "dueDate" ASC LIMIT 8`, [companyId, codes, doneKeys, visible.flatMap((m) => m.statuses.filter((s) => s.void).map((s) => `${m.code}|${s.value}`))]),
      this.ds.query(
        `SELECT "id", "module", "reference", "title", "party", "status", "amount"::float8 AS amount, to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS') AS "updatedAt"
         FROM "sector_records" WHERE "userId" = $1 AND "archivedAt" IS NULL AND "module" = ANY($2::text[]) ORDER BY "updatedAt" DESC LIMIT 8`, [companyId, codes]),
    ]);

    const label = (code: string): { key: string; label: Localized } => {
      const m = pack.modules.find((x) => x.code === code);
      return { key: m?.key ?? code, label: m?.label ?? L(code, code, code) };
    };

    // Indicateurs du socle : seulement ceux dont le module est ouvert pour la société ET que la personne a le droit de lire ;
    // une lecture qui échoue n'efface pas le tableau.
    const coreIds = pack.core.filter((id) => isModuleEnabled(modules, CORE_META[id].module) && this.permissions.allows(actor, CORE_META[id].perm));
    const core = await Promise.all(coreIds.map(async (id) => {
      const meta = CORE_META[id];
      const value = await this.ds.query(meta.sql, [companyId]).then((r: Array<{ v: number }>) => Number(r[0]?.v ?? 0), () => null);
      return { id, label: meta.label, value, format: meta.format, tone: meta.tone, href: meta.href };
    }));

    const revenue = isModuleEnabled(modules, 'sales') && this.permissions.allows(actor, 'sales:view') ? await this.revenueTrend(companyId, months) : null;
    const byMonth = new Map(trend.map((t) => [t.m, t]));
    const breakdown = chart ? chart.statuses.map((s: StatusDef) => {
      const row = rows.filter((r) => r.module === chart.code && r.status === s.value);
      return { status: s.value, label: s.label, tone: s.tone, done: !!s.done, count: row.reduce((t, r) => t + r.n, 0), amount: round(row.reduce((t, r) => t + r.a, 0), 2) };
    }) : [];

    return {
      sector: pack.code, edition: pack.edition, tagline: pack.tagline, generatedAt: new Date().toISOString(),
      kpis: pack.kpis.filter((k) => codes.includes(findModule(pack, k.module)?.code ?? '')).map((k) => ({
        id: k.id, label: k.label, module: k.module, value: evalKpi(k, pack, rows), format: k.format ?? (k.metric === 'amount' ? 'money' : 'number'), tone: k.tone ?? 'info',
      })),
      core,
      trend: {
        months,
        revenue,
        records: chart ? { module: chart.key, label: chart.label, hasAmount: !!chart.amount, counts: months.map((m) => byMonth.get(m)?.n ?? 0), amounts: months.map((m) => round(byMonth.get(m)?.a ?? 0, 2)) } : null,
      },
      breakdown: chart ? { module: chart.key, label: chart.label, items: breakdown } : null,
      overdue: overdue.map((r: ListedRow) => ({ ...r, module: label(r.module).key, moduleLabel: label(r.module).label })),
      recent: recent.map((r: ListedRow) => ({ ...r, module: label(r.module).key, moduleLabel: label(r.module).label })),
    };
  }

  private async revenueTrend(companyId: number, months: string[]): Promise<number[] | null> {
    try {
      const rows: Array<{ m: string; v: number }> = await this.ds.query(
        `SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS m, COALESCE(SUM("total"), 0)::float8 AS v FROM "sales"
         WHERE "userId" = $1 AND "createdAt" >= date_trunc('month', CURRENT_DATE) - interval '5 months' GROUP BY 1`, [companyId]);
      const by = new Map(rows.map((r) => [r.m, r.v]));
      return months.map((m) => round(by.get(m) ?? 0, 2));
    } catch { return null; }
  }
}

function stripNulls(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== null && v !== undefined));
}
