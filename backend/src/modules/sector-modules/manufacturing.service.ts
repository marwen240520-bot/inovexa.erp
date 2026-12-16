import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { missingPermissionMessage, PermissionsService } from '../auth/permissions.service';
import { Product } from '../products/product.entity';
import { StockService } from '../stock/stock.service';
import { SectorRecordLine } from './entities/sector-record-line.entity';
import { SectorRecord } from './entities/sector-record.entity';
import { Actor, SectorModulesService } from './sector-modules.service';
import { stockPostingOf, unitCostFrom } from './sector-modules.stock';
import { bomCost, LINE_MODULE_CODES, planConsumption, unitCostOf } from './sector-modules.manufacturing';

const BOM = 'manufacturing.bom';
const RECIPES = 'restaurant.recipes';
/** Modules qui ont des lignes de composants/ingrédients (produits du stock × quantité). */
const TEXTILE_MODEL = 'textile.collections';
const LINE_MODULES = LINE_MODULE_CODES;
const WORK_ORDERS = 'manufacturing.work_orders';
const MAX_LINES = 200;

/**
 * Industrie : composants des nomenclatures et clôture des ordres de fabrication avec mouvements de stock réels.
 * Tout se fait dans UNE transaction : si une matière manque, rien n'est sorti, rien n'est entré, le statut ne change pas.
 */
@Injectable()
export class ManufacturingService {
  constructor(
    private readonly ds: DataSource,
    private readonly sector: SectorModulesService,
    private readonly stock: StockService,
    private readonly permissions: PermissionsService,
  ) {}

  private need(actor: Actor, permission: string) {
    if (!this.permissions.allows(actor, permission)) throw new ForbiddenException(missingPermissionMessage(permission));
  }

  /** Composants d'une nomenclature, avec nom, référence, unité et coût moyen du produit. */
  async lines(actor: Actor, key: string, id: number) {
    const { def } = await this.sector.resolve(actor, key, 'view');
    if (!LINE_MODULES.includes(def.code)) throw new BadRequestException('Ce module n’a pas de lignes de composants.');
    this.need(actor, 'products:view');
    const record = await this.ds.getRepository(SectorRecord).findOne({ where: { id, userId: actor.userId, module: def.code } });
    if (!record) throw new NotFoundException('Enregistrement introuvable.');
    const lines = await this.ds.getRepository(SectorRecordLine).find({ where: { userId: actor.userId, recordId: id }, order: { position: 'ASC', id: 'ASC' } });
    const products = lines.length ? await this.ds.getRepository(Product).find({ where: { userId: actor.userId, id: In(lines.map((l) => l.productId)) } }) : [];
    const byId = new Map(products.map((p) => [p.id, p]));
    return {
      recordId: id, output: record.quantity, estimatedCost: record.amount,
      ...(def.code === RECIPES ? { costPerPortion: record.quantity > 0 ? Math.round((record.amount / record.quantity) * 100) / 100 : null, sellingPrice: Number(record.data?.selling_price ?? 0) || null } : {}),
      items: lines.map((l) => { const p = byId.get(l.productId); return { id: l.id, productId: l.productId, name: p?.name ?? null, sku: p?.sku ?? null, unit: p?.unit ?? null, quantity: l.quantity, unitCost: p?.avgCost ?? 0 }; }),
    };
  }

  /** Remplace les composants d'une nomenclature et recalcule son coût estimé. */
  async setLines(actor: Actor, key: string, id: number, body: unknown) {
    const { def } = await this.sector.resolve(actor, key, 'edit');
    if (!LINE_MODULES.includes(def.code)) throw new BadRequestException('Ce module n’a pas de lignes de composants.');
    this.need(actor, 'products:view');
    const raw = (body && typeof body === 'object' ? (body as { lines?: unknown }).lines : undefined);
    if (!Array.isArray(raw)) throw new BadRequestException('Envoyez { lines: [{ productId, quantity }] }.');
    if (raw.length > MAX_LINES) throw new BadRequestException(`Au plus ${MAX_LINES} composants par nomenclature.`);
    const lines = raw.map((l, i) => {
      const productId = Number((l as { productId?: unknown })?.productId);
      const quantity = Number((l as { quantity?: unknown })?.quantity);
      if (!Number.isInteger(productId) || productId < 1) throw new BadRequestException(`Ligne ${i + 1} : produit invalide.`);
      if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1e9) throw new BadRequestException(`Ligne ${i + 1} : la quantité doit être supérieure à 0.`);
      return { productId, quantity: Math.round(quantity * 1000) / 1000 };
    });
    if (new Set(lines.map((l) => l.productId)).size !== lines.length) throw new BadRequestException('Un même produit ne peut figurer qu’une fois : additionnez les quantités.');

    return this.ds.transaction(async (em) => {
      const record = await em.findOne(SectorRecord, { where: { id, userId: actor.userId, module: def.code }, lock: { mode: 'pessimistic_write' } });
      if (!record) throw new NotFoundException('Enregistrement introuvable.');
      if (record.archivedAt) throw new ConflictException('Fiche archivée : restaurez-la avant de la modifier.');
      const products = lines.length ? await em.find(Product, { where: { userId: actor.userId, id: In(lines.map((l) => l.productId)) } }) : [];
      const byId = new Map(products.map((p) => [p.id, p]));
      for (const l of lines) {
        const p = byId.get(l.productId);
        if (!p) throw new BadRequestException(`Produit n° ${l.productId} introuvable dans votre société.`);
        if (p.isStockable === false) throw new BadRequestException(`« ${p.name} » est un service : il n'a pas de stock à consommer.`);
        if (record.productId && p.id === record.productId) throw new BadRequestException('Le produit fini ne peut pas être son propre composant.');
      }
      const before = await em.count(SectorRecordLine, { where: { userId: actor.userId, recordId: id } });
      await em.delete(SectorRecordLine, { userId: actor.userId, recordId: id });
      if (lines.length) await em.insert(SectorRecordLine, lines.map((l, i) => ({ userId: actor.userId, recordId: id, productId: l.productId, quantity: l.quantity, position: i })));
      const cost = bomCost(lines, (pid) => byId.get(pid)?.avgCost ?? 0);
      const oldCost = record.amount;
      record.amount = cost;
      await em.save(record);
      await this.sector.log(em, actor, record, 'update', { composants: [before, lines.length], ...(oldCost !== cost ? { amount: [oldCost, cost] } : {}) });
      return { recordId: id, count: lines.length, estimatedCost: cost };
    });
  }

  /**
   * Termine un ordre de fabrication : sort les composants de la nomenclature rattachée (au prorata de la production et des
   * rebuts), entre le produit fini au coût de revient, passe l'ordre à « Terminé » et trace l'opération. Une seule fois.
   */
  async complete(actor: Actor, key: string, id: number, body: unknown) {
    const { def } = await this.sector.resolve(actor, key, 'edit');
    if (def.code !== WORK_ORDERS) throw new BadRequestException('Seuls les ordres de fabrication se terminent ainsi.');
    this.need(actor, 'stock:edit');
    this.need(actor, 'products:view');
    const b = (body && typeof body === 'object' ? body : {}) as { produced?: unknown; scrap?: unknown; warehouseId?: unknown };
    const num = (v: unknown, label: string, min: number) => {
      if (v === undefined || v === null || v === '') return undefined;
      const n = Number(v);
      if (!Number.isFinite(n) || n < min || n > 1e9) throw new BadRequestException(`${label} invalide.`);
      return n;
    };
    const producedIn = num(b.produced, 'Quantité produite', 0);
    const scrap = num(b.scrap, 'Rebuts', 0) ?? 0;
    const warehouseId = b.warehouseId === undefined || b.warehouseId === null || b.warehouseId === '' ? null : Number(b.warehouseId);
    if (warehouseId !== null && (!Number.isInteger(warehouseId) || warehouseId < 1)) throw new BadRequestException('Dépôt invalide.');

    return this.ds.transaction(async (em) => {
      const wo = await em.findOne(SectorRecord, { where: { id, userId: actor.userId, module: WORK_ORDERS }, lock: { mode: 'pessimistic_write' } });
      if (!wo) throw new NotFoundException('Enregistrement introuvable.');
      if (wo.archivedAt) throw new ConflictException('Ordre archivé : restaurez-le avant de le terminer.');
      if (wo.stockPostedAt) throw new ConflictException('Cet ordre a déjà été terminé : le stock a déjà été mouvementé.');
      if (!['released', 'in_progress'].includes(wo.status)) throw new BadRequestException('Lancez l’ordre de fabrication avant de le terminer.');
      if (!wo.productId) throw new BadRequestException('Rattachez le produit fini (fiche produit) à l’ordre de fabrication.');
      if (!wo.parentId) throw new BadRequestException('Rattachez une nomenclature à l’ordre de fabrication.');
      const bom = await em.findOne(SectorRecord, { where: { id: wo.parentId, userId: actor.userId, module: BOM } });
      if (!bom || bom.archivedAt) throw new BadRequestException('La nomenclature rattachée est introuvable ou archivée.');
      if (bom.status !== 'active') throw new BadRequestException('La nomenclature rattachée doit être active.');
      const bomLines = await em.find(SectorRecordLine, { where: { userId: actor.userId, recordId: bom.id }, order: { position: 'ASC', id: 'ASC' } });
      if (!bomLines.length) throw new BadRequestException('La nomenclature rattachée n’a aucun composant.');
      const produced = producedIn ?? wo.quantity;
      let plan;
      try { plan = planConsumption(bomLines, bom.quantity > 0 ? bom.quantity : 1, produced, scrap); } catch (e) { throw new BadRequestException((e as Error).message); }

      const finished = await em.findOne(Product, { where: { id: wo.productId, userId: actor.userId } });
      if (!finished) throw new BadRequestException('Produit fini introuvable.');
      if (finished.isStockable === false) throw new BadRequestException(`« ${finished.name} » est un service : il ne se stocke pas.`);
      const products = await em.find(Product, { where: { userId: actor.userId, id: In(plan.map((p) => p.productId)) } });
      const byId = new Map(products.map((p) => [p.id, p]));
      const consumed: Array<{ productId: number; name: string; quantity: number; unitCost: number }> = [];
      for (const p of plan) {
        const prod = byId.get(p.productId);
        if (!prod) throw new BadRequestException('Un composant de la nomenclature n’existe plus : corrigez la nomenclature.');
        // Coût lu AVANT la sortie : la sortie n'altère pas le CMUP, mais on fige la valeur utilisée pour le coût de revient.
        consumed.push({ productId: prod.id, name: prod.name, quantity: p.quantity, unitCost: prod.avgCost ?? 0 });
        await this.stock.move(em, {
          userId: actor.userId, productId: prod.id, quantity: -p.quantity, warehouseId, actorId: actor.actorId ?? null,
          type: 'out', reason: 'production', note: `Consommation OF ${wo.reference}`.slice(0, 300), refType: 'sector_work_order', refId: wo.id,
        });
      }
      const cost = unitCostOf(consumed, produced);
      await this.stock.move(em, {
        userId: actor.userId, productId: finished.id, quantity: produced, warehouseId, actorId: actor.actorId ?? null,
        type: 'in', reason: 'production', note: `Production OF ${wo.reference}`.slice(0, 300), unitCost: cost.unit, refType: 'sector_work_order', refId: wo.id,
      });

      const previous = wo.status;
      wo.status = 'done';
      wo.stockPostedAt = new Date();
      wo.data = { ...wo.data, produced, scrap, actual_cost: cost.total };
      await em.save(wo);
      await this.sector.log(em, actor, wo, 'stock', {
        status: [previous, 'done'], produced: [null, produced], scrap: [null, scrap], actual_cost: [null, cost.total], composantsConsommes: [null, consumed.length],
      });
      return { workOrderId: wo.id, produced, scrap, unitCost: cost.unit, totalCost: cost.total, consumed: consumed.map(({ productId, name, quantity }) => ({ productId, name, quantity })) };
    });
  }

  /**
   * Mouvemente le stock une seule fois pour un enregistrement (réception, retour remis en stock, perte, produit périmé retiré).
   * Le produit lié et la quantité sont obligatoires ; une sortie ne peut pas rendre le stock négatif ; tout ou rien.
   */
  async postStock(actor: Actor, key: string, id: number, body: unknown) {
    const { def } = await this.sector.resolve(actor, key, 'edit');
    const rule = stockPostingOf(def.code);
    if (!rule) throw new BadRequestException('Ce module ne mouvemente pas le stock.');
    this.need(actor, 'stock:edit');
    this.need(actor, 'products:view');
    const w = (body && typeof body === 'object' ? (body as { warehouseId?: unknown }).warehouseId : undefined);
    const warehouseId = w === undefined || w === null || w === '' ? null : Number(w);
    if (warehouseId !== null && (!Number.isInteger(warehouseId) || warehouseId < 1)) throw new BadRequestException('Dépôt invalide.');
    return this.ds.transaction(async (em) => {
      const rec = await em.findOne(SectorRecord, { where: { id, userId: actor.userId, module: def.code }, lock: { mode: 'pessimistic_write' } });
      if (!rec) throw new NotFoundException('Enregistrement introuvable.');
      if (rec.archivedAt) throw new ConflictException('Enregistrement archivé : restaurez-le avant de mouvementer le stock.');
      if (rec.stockPostedAt) throw new ConflictException('Le stock a déjà été mouvementé pour cet enregistrement.');
      if (!rule.statuses.includes(rec.status)) {
        const label = (v: string) => def.statuses.find((s) => s.value === v)?.label.fr ?? v;
        throw new BadRequestException(`Mouvement de stock possible à partir de : ${rule.statuses.map(label).join(', ')} (état actuel : ${label(rec.status)}).`);
      }
      if (!rec.productId) throw new BadRequestException('Rattachez la fiche produit avant de mouvementer le stock.');
      if (!(rec.quantity > 0)) throw new BadRequestException(`Renseignez « ${def.quantity?.fr ?? 'la quantité'} » (supérieure à 0).`);
      let units = rec.quantity;
      if (rule.unitsField) {
        const per = Number(rec.data?.[rule.unitsField]);
        if (!Number.isFinite(per) || per <= 0) throw new BadRequestException('Renseignez « Unités par colis » (supérieur à 0) : le stock se tient en unités.');
        units = Math.round(rec.quantity * per * 1000) / 1000;
      }
      const product = await em.findOne(Product, { where: { id: rec.productId, userId: actor.userId } });
      if (!product) throw new BadRequestException('Produit introuvable.');
      if (product.isStockable === false) throw new BadRequestException(`« ${product.name} » est un service : il ne se stocke pas.`);
      await this.stock.move(em, {
        userId: actor.userId, productId: product.id, quantity: rule.direction === 'in' ? units : -units, warehouseId, actorId: actor.actorId ?? null,
        type: rule.direction, reason: rule.reason, note: `${rule.label} ${rec.reference}`.slice(0, 300), refType: 'sector_record', refId: rec.id,
        ...(rule.direction === 'in' && rule.costFromAmount ? { unitCost: unitCostFrom(rec.amount, units) } : {}),
      });
      rec.stockPostedAt = new Date();
      await em.save(rec);
      await this.sector.log(em, actor, rec, 'stock', { stock: [null, `${rule.direction === 'in' ? '+' : '−'}${units} ${product.name}`] });
      return { recordId: rec.id, direction: rule.direction, productId: product.id, product: product.name, quantity: units };
    });
  }

  /**
   * Vente de plats : sort du stock les ingrédients de la fiche technique au prorata des portions servies (portions ÷ portions de la
   * fiche). Rejouable (chaque service est un mouvement), jamais de stock négatif, tout ou rien. Fiche active uniquement.
   */
  async serve(actor: Actor, key: string, id: number, body: unknown) {
    const { def } = await this.sector.resolve(actor, key, 'edit');
    if (def.code !== RECIPES) throw new BadRequestException('Seules les fiches techniques se servent ainsi.');
    this.need(actor, 'stock:edit');
    this.need(actor, 'products:view');
    const b = (body && typeof body === 'object' ? body : {}) as { portions?: unknown; warehouseId?: unknown };
    const portions = Number(b.portions);
    if (!Number.isFinite(portions) || portions <= 0 || portions > 100000) throw new BadRequestException('Nombre de portions invalide (supérieur à 0).');
    const warehouseId = b.warehouseId === undefined || b.warehouseId === null || b.warehouseId === '' ? null : Number(b.warehouseId);
    if (warehouseId !== null && (!Number.isInteger(warehouseId) || warehouseId < 1)) throw new BadRequestException('Dépôt invalide.');
    return this.ds.transaction(async (em) => {
      const rec = await em.findOne(SectorRecord, { where: { id, userId: actor.userId, module: RECIPES } });
      if (!rec) throw new NotFoundException('Enregistrement introuvable.');
      if (rec.archivedAt) throw new ConflictException('Fiche archivée.');
      if (rec.status !== 'active') throw new BadRequestException('Seule une fiche technique active peut être servie.');
      if (!(rec.quantity > 0)) throw new BadRequestException('Renseignez le nombre de portions de la fiche (supérieur à 0).');
      const lines = await em.find(SectorRecordLine, { where: { userId: actor.userId, recordId: rec.id }, order: { position: 'ASC', id: 'ASC' } });
      if (!lines.length) throw new BadRequestException('La fiche n’a aucun ingrédient.');
      const plan = planConsumption(lines, rec.quantity, portions, 0);
      const names = new Map((await em.find(Product, { where: { userId: actor.userId, id: In(plan.map((p) => p.productId)) } })).map((p) => [p.id, p.name]));
      for (const p of plan) {
        if (!names.has(p.productId)) throw new BadRequestException('Un ingrédient de la fiche n’existe plus : corrigez la fiche.');
        await this.stock.move(em, { userId: actor.userId, productId: p.productId, quantity: -p.quantity, warehouseId, actorId: actor.actorId ?? null, type: 'out', reason: 'production', note: `Service ${rec.reference} × ${portions}`.slice(0, 300), refType: 'sector_recipe', refId: rec.id });
      }
      await this.sector.log(em, actor, rec, 'stock', { portionsServies: [null, portions], ingredientsSortis: [null, plan.length] });
      return { recipeId: rec.id, portions, consumed: plan.map((p) => ({ productId: p.productId, name: names.get(p.productId)!, quantity: p.quantity })) };
    });
  }

  /**
   * Textile : matières nécessaires à un ordre de production = nomenclature du modèle (parent) × pièces de l'ordre, avec le stock
   * disponible et le manque éventuel. Lecture seule.
   */
  async needs(actor: Actor, key: string, id: number) {
    const { def } = await this.sector.resolve(actor, key, 'view');
    if (def.code !== 'textile.production_orders') throw new BadRequestException('Seuls les ordres de production textile ont des besoins matières.');
    this.need(actor, 'products:view');
    const order = await this.ds.getRepository(SectorRecord).findOne({ where: { id, userId: actor.userId, module: def.code } });
    if (!order) throw new NotFoundException('Enregistrement introuvable.');
    if (!order.parentId) throw new BadRequestException('Rattachez d’abord le modèle (nomenclature) à cet ordre de production.');
    if (!(order.quantity > 0)) throw new BadRequestException('Renseignez le nombre de pièces (supérieur à 0).');
    const model = await this.ds.getRepository(SectorRecord).findOne({ where: { id: order.parentId, userId: actor.userId, module: TEXTILE_MODEL } });
    if (!model) throw new BadRequestException('Modèle introuvable.');
    const lines = await this.ds.getRepository(SectorRecordLine).find({ where: { userId: actor.userId, recordId: model.id }, order: { position: 'ASC', id: 'ASC' } });
    if (!lines.length) throw new BadRequestException('Le modèle n’a pas encore de nomenclature (composants).');
    const plan = planConsumption(lines, 1, order.quantity, 0);
    const products = await this.ds.getRepository(Product).find({ where: { userId: actor.userId, id: In(plan.map((p) => p.productId)) } });
    const byId = new Map(products.map((p) => [p.id, p]));
    const items = plan.map((p) => {
      const pr = byId.get(p.productId);
      const available = Number(pr?.quantity ?? 0);
      return { productId: p.productId, name: pr?.name ?? null, unit: pr?.unit ?? null, needed: p.quantity, available, shortage: Math.max(0, Math.round((p.quantity - available) * 1000) / 1000), cost: Math.round(p.quantity * Number(pr?.avgCost ?? 0) * 100) / 100 };
    });
    return { orderId: order.id, model: model.title, pieces: order.quantity, totalCost: Math.round(items.reduce((a, b) => a + b.cost, 0) * 100) / 100, items };
  }
}
