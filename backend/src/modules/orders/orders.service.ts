import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { listOrPage, periodStart, PeriodPageQuery } from '../../common/pagination';
import { DataSource, Repository, Between } from 'typeorm';
import { Order } from './entities/order.entity';
import { DocumentsService, Actor } from '../documents/documents.service';
import { Product } from '../products/product.entity';
import { stripProtected } from '../saas/admin.guard';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly documents: DocumentsService,
  ) {}

  /**
   * Transforme la commande en document commercial (brouillon) : devis, bon de livraison ou facture.
   * La ligne reprend le produit, la quantité et le prix de la commande ; la TVA est celle du produit.
   * Une commande ne donne qu'un seul document (voir `documentId`), qui suit ensuite le circuit habituel
   * (validation → numéro légal, stock, comptabilité).
   */
  async convert(actor: Actor, id: number, type: 'quote' | 'delivery_note' | 'invoice') {
    if (!['quote', 'delivery_note', 'invoice'].includes(type)) throw new BadRequestException('Type attendu : quote, delivery_note ou invoice.');
    const order = await this.findOne(id, actor.userId);
    if (order.documentId) throw new ConflictException(`Un document a déjà été créé pour cette commande (#${order.documentId}).`);
    if (order.status === 'cancelled') throw new BadRequestException('Commande annulée.');
    const product = order.productId ? await this.ds.getRepository(Product).findOne({ where: { id: order.productId, userId: actor.userId } }) : null;
    const [client] = order.clientId ? await this.ds.query(`SELECT "id" FROM "clients" WHERE "id" = $1 AND "userId" = $2`, [order.clientId, actor.userId]) : [null];
    const doc = await this.documents.create(actor, {
      type,
      partyId: client ? order.clientId : undefined,
      partyName: client ? undefined : order.clientName || 'Client',
      externalRef: `CMD-${order.id}`,
      notes: `Commande n° ${order.id} du ${new Date(order.createdAt).toLocaleDateString('fr-FR')}`,
      lines: [{
        productId: product ? product.id : undefined,
        description: order.productName || product?.name || 'Article',
        quantity: Number(order.quantity) || 1,
        unitPriceHT: Number(order.unitPrice) || 0,
        vatRate: product ? Number(product.vatRate) : undefined,
      }],
    } as any);
    order.documentId = doc.id;
    if (order.status === 'pending') order.status = 'processing';
    await this.orderRepository.save(order);
    return { order, document: doc };
  }

  async findAll(userId: number, period?: string) {
    return this.list(userId, { period } as PeriodPageQuery) as Promise<Order[]>;
  }

  /** Liste filtrée par période : tableau complet comme avant, ou page { total, limit, offset, items } quand `limit` est fourni. */
  async list(userId: number, q: PeriodPageQuery) {
    const where: any = { userId };
    const since = periodStart(q.period, true);
    if (since) where.createdAt = Between(since, new Date());
    return listOrPage(this.orderRepository, {
      where, order: { createdAt: 'DESC' }, q, searchFields: ['clientName', 'productName'],
    });
  }

  async findOne(id: number, userId: number) {
    const order = await this.orderRepository.findOne({ where: { id, userId } });
    if (!order) throw new NotFoundException('Commande non trouvée');
    return order;
  }

  async create(userId: number, data: Partial<Order>) {
    const order = this.orderRepository.create({
      ...stripProtected(data as any, ['documentId']),
      userId,
      total: (data.unitPrice || 0) * (data.quantity || 1)
    });
    return this.orderRepository.save(order);
  }

  async update(id: number, userId: number, data: Partial<Order>) {
    const order = await this.findOne(id, userId);
    // Le total se recalcule toujours ici ; le lien vers le document commercial n'est posé que par la conversion.
    Object.assign(order, stripProtected(data as any, ['createdAt', 'updatedAt', 'documentId', 'total']));
    if (data.unitPrice !== undefined || data.quantity !== undefined) {
      order.total = (order.unitPrice || 0) * (order.quantity || 1);
    }
    return this.orderRepository.save(order);
  }

  async updateStatus(id: number, userId: number, status: string) {
    const order = await this.findOne(id, userId);
    order.status = status;
    return this.orderRepository.save(order);
  }

  async delete(id: number, userId: number) {
    await this.findOne(id, userId);
    // Le lien commande → document est à sens unique (le document ne référence pas la commande) : rien ne devient orphelin.
    await this.orderRepository.delete({ id, userId });
    return { success: true };
  }

  /** Totaux calculés par la base (un seul passage) : on ne charge plus toutes les commandes en mémoire pour les compter. */
  async getStats(userId: number) {
    const [r] = await this.orderRepository.query(
      `SELECT COUNT(*)::int AS total, COALESCE(SUM(total), 0) AS "totalAmount",
              (COUNT(*) FILTER (WHERE status = 'pending'))::int AS pending,
              (COUNT(*) FILTER (WHERE status = 'processing'))::int AS processing,
              (COUNT(*) FILTER (WHERE status = 'delivered'))::int AS delivered,
              (COUNT(*) FILTER (WHERE status = 'cancelled'))::int AS cancelled
         FROM orders WHERE "userId" = $1`,
      [userId],
    );
    // Les colonnes décimales arrivent de la base sous forme de texte (« 20.00 ») : Number() avant tout calcul.
    return { total: r.total, pending: r.pending, processing: r.processing, delivered: r.delivered, cancelled: r.cancelled, totalAmount: Number(r.totalAmount) || 0 };
  }
}
