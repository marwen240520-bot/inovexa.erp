import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { missingPermissionMessage, PermissionsService } from '../auth/permissions.service';
import { DataSource } from 'typeorm';
import PDFDocument = require('pdfkit');
import { SectorRecord } from './entities/sector-record.entity';
import { Actor, SectorModulesService } from './sector-modules.service';
import { nextMonth, nightsBetween, rentSchedule, traceChain, TraceRow } from './sector-modules.tools';
import type { Localized } from './sector-modules.types';
import { localDate } from '../../common/local-date';
import { resolveTimeZone } from '../../common/timezones';

const LEASES = 'realestate.leases';
const MAX_MONTHS = 24;
const LANGS = ['fr', 'en', 'es'] as const;
type Lang = (typeof LANGS)[number];

/** Outils métier : fiche PDF d'un enregistrement, échéancier de loyers d'un bail, disponibilités des chambres. */
@Injectable()
export class SectorToolsService {
  constructor(private readonly ds: DataSource, private readonly sector: SectorModulesService, private readonly perms: PermissionsService) {}

  /** Fiche PDF d'un enregistrement (quittance, situation, réservation…) : mêmes droits que la lecture. */
  async pdf(actor: Actor, key: string, id: number, langIn?: string) {
    const { def } = await this.sector.resolve(actor, key, 'view');
    const lang: Lang = LANGS.find((l) => l === langIn) ?? 'fr';
    const t = (x?: Localized) => (x ? x[lang] || x.fr : '');
    const record = await this.ds.getRepository(SectorRecord).findOne({ where: { id, userId: actor.userId, module: def.code } });
    if (!record) throw new NotFoundException('Enregistrement introuvable.');
    const [row] = await this.sector.withLinks(actor, def, [record]);
    const company: Array<{ legalName: string | null; timezone: string | null; countryCode: string | null }> = await this.ds.query(`SELECT "legalName", "timezone", "countryCode" FROM "companies" WHERE "userId" = $1 LIMIT 1`, [actor.userId]).catch(() => []);
    const status = def.statuses.find((s) => s.value === record.status);
    const lines: Array<[string, string]> = [];
    const L = {
      ref: lang === 'en' ? 'Reference' : lang === 'es' ? 'Referencia' : 'Référence', status: lang === 'en' ? 'Status' : lang === 'es' ? 'Estado' : 'Statut',
    };
    lines.push([L.ref, record.reference], [t(def.titleLabel) || 'Titre', record.title]);
    if (def.party && record.party) lines.push([t(def.party), record.party]);
    lines.push([L.status, status ? t(status.label) : record.status]);
    const money = (n: number) => n.toLocaleString(lang === 'fr' ? 'fr-FR' : lang === 'es' ? 'es-ES' : 'en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (def.amount) lines.push([t(def.amount), money(Number(record.amount))]);
    if (def.quantity) lines.push([t(def.quantity), String(Number(record.quantity))]);
    if (def.date && record.recordDate) lines.push([t(def.date), String(record.recordDate).slice(0, 10)]);
    if (def.due && record.dueDate) lines.push([t(def.due), String(record.dueDate).slice(0, 10)]);
    const links = row.links as Record<string, { name: string | null } | undefined>;
    for (const [k, v] of Object.entries(links ?? {})) if (v?.name) lines.push([k, v.name]);
    for (const f of def.fields) {
      const v = record.data?.[f.key];
      if (v === undefined || v === null || v === '') continue;
      const shown = f.type === 'select' ? t(f.options?.find((o) => o.value === v)?.label) || String(v) : f.type === 'bool' ? (v ? '✓' : '—') : f.type === 'money' ? money(Number(v)) : String(v);
      lines.push([t(f.label), shown]);
    }
    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const pdf = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `${t(def.label)} ${record.reference}`, Producer: 'Inovexa ERP' } });
      const chunks: Buffer[] = [];
      pdf.on('data', (c: Buffer) => chunks.push(c)); pdf.on('end', () => resolve(Buffer.concat(chunks))); pdf.on('error', reject);
      pdf.fontSize(10).fillColor('#666').text(company[0]?.legalName || 'Inovexa ERP');
      pdf.moveDown(0.5).fontSize(20).fillColor('#111').text(`${t(def.one).replace(/^./, (c) => c.toUpperCase())} ${record.reference}`);
      pdf.moveDown(1);
      for (const [label, value] of lines) {
        pdf.fontSize(9).fillColor('#666').text(label.toUpperCase(), { continued: false });
        pdf.fontSize(12).fillColor('#111').text(value || '—').moveDown(0.4);
      }
      pdf.moveDown(1).fontSize(8).fillColor('#999').text(`${localDate(resolveTimeZone(company[0]))} · Inovexa ERP`);
      pdf.end();
    });
    return { buffer, filename: `${def.key}-${record.reference}.pdf`.replace(/[^A-Za-z0-9._-]/g, '_') };
  }

  /**
   * Génère les loyers à venir d'un bail : un enregistrement « À encaisser » par mois, rattaché au bail, au montant du loyer mensuel.
   * Rejouable sans doublon : un mois déjà généré est sauté ; on repart du mois suivant le dernier loyer existant (ou du mois courant).
   */
  async scheduleRent(actor: Actor, key: string, id: number, body: unknown) {
    const { def } = await this.sector.resolve(actor, key, 'view');
    if (def.code !== LEASES) throw new BadRequestException('L’échéancier se génère depuis un bail.');
    const rent = (await this.sector.definitions(actor)).modules.find((m) => m.code === 'realestate.rent');
    if (!rent) throw new BadRequestException('Vous n’avez pas accès au module Loyers.');
    const months = Number((body as { months?: unknown } | null)?.months ?? 12);
    if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) throw new BadRequestException(`Nombre de mois : de 1 à ${MAX_MONTHS}.`);
    const lease = await this.ds.getRepository(SectorRecord).findOne({ where: { id, userId: actor.userId, module: LEASES } });
    if (!lease) throw new NotFoundException('Enregistrement introuvable.');
    if (lease.archivedAt) throw new ConflictException('Bail archivé : restaurez-le avant de générer des loyers.');
    if (!['active', 'to_renew'].includes(lease.status)) throw new BadRequestException('Seul un bail actif ou à renouveler a un échéancier.');
    if (!(lease.amount > 0)) throw new BadRequestException('Renseignez le loyer mensuel du bail (supérieur à 0).');
    if (!lease.recordDate) throw new BadRequestException('Renseignez la date de début du bail.');
    const existing: Array<{ title: string }> = await this.ds.query(
      `SELECT "title" FROM "sector_records" WHERE "userId" = $1 AND "module" = 'realestate.rent' AND "parentId" = $2 AND "archivedAt" IS NULL`, [actor.userId, lease.id]);
    const periods = existing.map((e) => /(\d{4}-\d{2})$/.exec(e.title)?.[1]).filter((x): x is string => !!x).sort();
    // Mois courant de la société (son fuseau), pas celui de Greenwich : le 1er du mois à 00:30 à Tunis, on est déjà dans le nouveau mois.
    const company: Array<{ timezone: string | null; countryCode: string | null }> = await this.ds.query(`SELECT "timezone", "countryCode" FROM "companies" WHERE "userId" = $1 LIMIT 1`, [actor.userId]).catch(() => []);
    const thisMonth = localDate(resolveTimeZone(company[0])).slice(0, 7);
    const from = periods.length ? nextMonth(periods[periods.length - 1]) : thisMonth;
    const plan = rentSchedule(String(lease.recordDate), lease.dueDate ? String(lease.dueDate) : null, from, months);
    const created: string[] = [];
    for (const p of plan) {
      const row = await this.sector.create(actor, rent.key, {
        title: `${lease.title} · ${p.period}`, party: lease.party ?? undefined, amount: lease.amount, dueDate: p.dueDate, status: 'due',
        parentId: lease.id, ...(lease.clientId ? { clientId: lease.clientId } : {}), data: { property: lease.title },
      });
      created.push(row.reference);
    }
    return { leaseId: lease.id, created: created.length, references: created, skipped: months - plan.length };
  }

  /** Chambres libres ou occupées sur une période [du, au[ ; une chambre « en travaux » n'est jamais libre. */
  async availability(actor: Actor, query: { from?: string; to?: string }) {
    const pack = await this.sector.definitions(actor);
    const rooms = pack.modules.find((m) => m.code === 'hospitality.rooms');
    const bookings = pack.modules.find((m) => m.code === 'hospitality.bookings');
    if (!rooms || !bookings) throw new NotFoundException('Ce module n’existe pas pour votre secteur ou vous n’y avez pas accès.');
    const ok = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
    if (!ok(query.from) || !ok(query.to)) throw new BadRequestException('Période invalide : from et to au format AAAA-MM-JJ.');
    const nights = nightsBetween(query.from!, query.to!);
    if (!nights) throw new BadRequestException('La date de fin doit être après la date de début.');
    if (nights > 366) throw new BadRequestException('Période trop longue (366 nuits au plus).');
    const list: Array<{ id: number; title: string; status: string; quantity: string; amount: string }> = await this.ds.query(
      `SELECT "id","title","status","quantity","amount" FROM "sector_records" WHERE "userId" = $1 AND "module" = 'hospitality.rooms' AND "archivedAt" IS NULL ORDER BY "title"`, [actor.userId]);
    const taken: Array<{ room: string; reference: string; from: string; to: string }> = await this.ds.query(
      `SELECT lower(trim("data"->>'room')) AS room, "reference", "recordDate"::text AS "from", "dueDate"::text AS "to" FROM "sector_records"
        WHERE "userId" = $1 AND "module" = 'hospitality.bookings' AND "archivedAt" IS NULL AND "status" IN ('option','confirmed','checked_in')
          AND "recordDate" < $3::date AND "dueDate" > $2::date AND coalesce(trim("data"->>'room'), '') <> ''`, [actor.userId, query.from, query.to]);
    const items = list.map((r) => {
      const b = taken.filter((x) => x.room === r.title.trim().toLowerCase());
      const blocked = r.status === 'maintenance';
      return { id: r.id, room: r.title, status: r.status, capacity: Number(r.quantity), rate: Number(r.amount), free: !blocked && b.length === 0, blocked, bookings: b.map((x) => ({ reference: x.reference, from: x.from.slice(0, 10), to: x.to.slice(0, 10) })) };
    });
    return { from: query.from, to: query.to, nights, free: items.filter((i) => i.free).length, total: items.length, items };
  }

  /**
   * Rapprochement avec la facturation : pour chaque enregistrement facturé depuis un module de secteur, vérifie que le document existe,
   * n'est pas annulé et que son total HT égale le montant de l'enregistrement. Lecture seule ; réservé à qui peut lire les documents.
   */
  async reconciliation(actor: Actor) {
    if (!this.perms.allows(actor, 'documents:view')) throw new ForbiddenException(missingPermissionMessage('documents:view'));
    const pack = await this.sector.definitions(actor);
    const visible = pack.modules.filter((m) => m.billable).map((m) => m.code);
    if (!visible.length) return { checked: 0, ok: 0, issues: [] as Array<{ reference: string; module: string; problem: string }> };
    const rows: Array<{ reference: string; module: string; amount: string; documentId: number; docStatus: string | null; docTotal: string | null; docNumber: string | null }> = await this.ds.query(
      `SELECT r."reference", r."module", r."amount", r."documentId", d."status" AS "docStatus", d."totalHT" AS "docTotal", d."number" AS "docNumber"
         FROM "sector_records" r LEFT JOIN "documents" d ON d."id" = r."documentId" AND d."userId" = r."userId"
        WHERE r."userId" = $1 AND r."documentId" IS NOT NULL AND r."module" = ANY($2::text[]) ORDER BY r."id"`, [actor.userId, visible]);
    const issues: Array<{ reference: string; module: string; problem: string }> = [];
    for (const r of rows) {
      if (r.docStatus === null) issues.push({ reference: r.reference, module: r.module, problem: 'Le document de facturation n’existe plus.' });
      else if (r.docStatus === 'cancelled') issues.push({ reference: r.reference, module: r.module, problem: `Le document ${r.docNumber ?? r.documentId} est annulé : l’enregistrement n’est plus facturé.` });
      else if (Math.abs(Number(r.docTotal) - Number(r.amount)) > 0.005) issues.push({ reference: r.reference, module: r.module, problem: `Écart : enregistrement ${Number(r.amount).toFixed(2)} ≠ document ${Number(r.docTotal).toFixed(2)} HT.` });
    }
    return { checked: rows.length, ok: rows.length - issues.length, issues };
  }

  /**
   * BTP : budget approuvé, métrés validés et situations acceptées, par chantier. Lecture seule ; il faut pouvoir lire les budgets
   * et les métrés (données financières).
   */
  async budgetSummary(actor: Actor) {
    const pack = await this.sector.definitions(actor);
    const codes = new Set(pack.modules.map((m) => m.code));
    if (!codes.has('construction.budgets') || !codes.has('construction.quantities')) throw new ForbiddenException('Droits insuffisants : budgets et métrés de chantier requis.');
    const claimsVisible = codes.has('construction.progress_claims');
    const one = (module: string, siteExpr: string, statuses: string[]) => this.ds.query(
      `SELECT lower(trim(${siteExpr})) AS k, min(trim(${siteExpr})) AS site, COALESCE(sum("amount"),0) AS total FROM "sector_records"
        WHERE "userId" = $1 AND "module" = $2 AND "archivedAt" IS NULL AND "status" = ANY($3::text[]) AND trim(${siteExpr}) <> '' GROUP BY lower(trim(${siteExpr}))`, [actor.userId, module, statuses]) as Promise<Array<{ k: string; site: string; total: string }>>;
    const [budgets, done, claims] = await Promise.all([
      one('construction.budgets', '"title"', ['approved']),
      one('construction.quantities', `"data"->>'site'`, ['validated']),
      claimsVisible ? one('construction.progress_claims', '"title"', ['approved', 'invoiced', 'paid']) : Promise.resolve([]),
    ]);
    const sites = new Map<string, { site: string; budget: number; executed: number; claimed: number }>();
    const row = (k: string, site: string) => { if (!sites.has(k)) sites.set(k, { site, budget: 0, executed: 0, claimed: 0 }); return sites.get(k)!; };
    for (const b of budgets) row(b.k, b.site).budget = Number(b.total);
    for (const d of done) row(d.k, d.site).executed = Number(d.total);
    for (const c of claims) row(c.k, c.site).claimed = Number(c.total);
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const items = [...sites.values()].map((x) => ({ ...x, budget: r2(x.budget), executed: r2(x.executed), claimed: r2(x.claimed), remaining: r2(x.budget - x.executed), progress: x.budget > 0 ? r2((x.executed / x.budget) * 100) : null, overrun: x.executed > x.budget && x.budget > 0, unbudgeted: x.budget === 0 && x.executed > 0 }))
      .sort((a, b) => a.site.localeCompare(b.site));
    return { items, claimsIncluded: claimsVisible };
  }

  /** Traçabilité d'un lot (apports → transformation → export), limitée aux modules que la personne peut lire. */
  async trace(actor: Actor, lot: string) {
    const clean = String(lot ?? '').trim();
    if (!clean || clean.length > 80) throw new BadRequestException('Indiquez un numéro de lot (80 caractères au plus).');
    const pack = await this.sector.definitions(actor);
    const codes = pack.modules.map((m) => m.code).filter((c) => c.startsWith('agrifood.'));
    if (!codes.length) throw new ForbiddenException('Droits insuffisants : modules agroalimentaires requis.');
    const rows: TraceRow[] = await this.ds.query(
      `SELECT "id", "module", "reference", "title", "party", "status", "quantity", to_char("recordDate",'YYYY-MM-DD') AS "recordDate", "data" FROM "sector_records"
        WHERE "userId" = $1 AND "module" = ANY($2::text[]) AND "archivedAt" IS NULL ORDER BY "id" LIMIT 5000`, [actor.userId, codes]);
    const strip = (r: TraceRow) => ({ id: r.id, module: r.module.split('.')[1], reference: r.reference, title: r.title, party: r.party, status: r.status, quantity: Number(r.quantity), date: r.recordDate });
    const chain = traceChain(rows.map((r) => ({ ...r, quantity: Number(r.quantity) })), clean);
    return { lot: clean, intakes: chain.intakes.map(strip), batches: chain.batches.map(strip), exports: chain.exports.map(strip) };
  }
}
