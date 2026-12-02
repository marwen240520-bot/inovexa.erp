import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, DataSource } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { StockService } from '../stock/stock.service';
import { Sale } from './entities/sale.entity';
import { Product } from '../products/product.entity';
import { Client } from '../clients/entities/client.entity';

import { pick, toText, toNumber, toDate, normalizeStatus, ACTIVE_STATUS, isEmptyRow, buildImportResult, errorMessage, ImportErrorDetail } from '../../common/import-utils';
import { stripProtected } from '../saas/admin.guard';
@Injectable()
export class SalesService {
  constructor(
    @InjectRepository(Sale)
    private saleRepository: Repository<Sale>,
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectRepository(Client)
    private clientRepository: Repository<Client>,
    @InjectDataSource()
    private dataSource: DataSource,
    private stock: StockService,
  ) {}

  /** Si un nom de client est saisi et n'existe pas encore, le crée dans le module Clients. */
  private async ensureClientExists(userId: number, clientName?: string): Promise<Client | null> {
    const name = (clientName || '').trim();
    if (!name) return null;
    const existing = await this.clientRepository
      .createQueryBuilder('c')
      .where('c.userId = :userId', { userId })
      .andWhere('LOWER(c.name) = LOWER(:name)', { name })
      .getOne();
    if (existing) return existing;
    const client = this.clientRepository.create({ userId, name, email: '' });
    return this.clientRepository.save(client);
  }

  async findAll(userId: number, period?: string) {
    const where: any = { userId };
    
    if (period === 'week') {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 7);
      where.createdAt = Between(startDate, new Date());
    } else if (period === 'month') {
      const startDate = new Date();
      startDate.setMonth(startDate.getMonth() - 1);
      where.createdAt = Between(startDate, new Date());
    }
    
    return this.saleRepository.find({ 
      where, 
      order: { createdAt: 'DESC' } 
    });
  }

  async findOne(id: number, userId: number) {
    const sale = await this.saleRepository.findOne({ where: { id, userId } });
    if (!sale) throw new NotFoundException('Vente non trouvée');
    return sale;
  }

  async create(userId: number, data: any) {
    const quantity = Number(data?.quantity || 0);
    if (!(quantity > 0)) throw new BadRequestException('La quantité doit être supérieure à 0');
    if (Number(data?.unitPrice || 0) < 0) throw new BadRequestException('Le prix unitaire ne peut pas être négatif');
    // Sans identifiant de produit valide, la recherche ci-dessous ignorerait le filtre et prendrait le premier produit du compte.
    if (!Number.isInteger(Number(data?.productId)) || Number(data.productId) < 1) throw new BadRequestException('Produit obligatoire.');
    // Auto-création du client si le nom saisi n'existe pas dans le module Clients
    const client = await this.ensureClientExists(userId, data.clientName);

    // Une seule transaction : la vente et son mouvement de stock réussissent ou échouent ensemble.
    return this.dataSource.transaction(async (em) => {
      const product = await em.findOne(Product, { where: { id: data.productId, userId } });
      if (!product) {
        throw new NotFoundException('Produit non trouvé');
      }
      if (product.isStockable !== false && Number(product.quantity || 0) < quantity) {
        throw new BadRequestException(`Stock insuffisant pour ${product.name}. Disponible: ${product.quantity || 0}, Demandé: ${data.quantity}`);
      }

      const { documentId: _ignored, ...input } = stripProtected(data || {});
      const sale = em.create(Sale, {
        ...input,
        clientName: client ? client.name : (data.clientName || null),
        userId,
        total: (data.unitPrice || 0) * (data.quantity || 1),
      } as any) as unknown as Sale;
      const savedSale = await em.save(Sale, sale);

      await this.stock.move(em, {
        userId, productId: product.id, quantity: -quantity, reason: 'sale', refType: 'sale', refId: savedSale.id,
        note: `Vente #${savedSale.id}${savedSale.clientName ? ' — ' + savedSale.clientName : ''}`,
      });
      const fresh = await em.findOne(Product, { where: { id: product.id } });

      return {
        ...savedSale,
        newStock: fresh ? fresh.quantity : product.quantity,
      };
    });
  }

  async updateStatus(id: number, userId: number, status: string) {
    const sale = await this.findOne(id, userId);
    sale.status = status;
    return this.saleRepository.save(sale);
  }

  async delete(id: number, userId: number) {
    const sale = await this.findOne(id, userId);
    if (sale.documentId) {
      throw new BadRequestException('Cette ligne vient d’un document commercial validé : corrigez-la par un avoir, pas en la supprimant.');
    }

    await this.dataSource.transaction(async (em) => {
      const product = await em.findOne(Product, { where: { id: sale.productId, userId } });
      if (product) {
        await this.stock.move(em, {
          userId, productId: product.id, quantity: Number(sale.quantity || 0), reason: 'sale_cancel', refType: 'sale', refId: sale.id,
          note: `Annulation de la vente #${sale.id}`,
        });
      }
      await em.delete(Sale, id);
    });
    return { success: true, message: 'Vente supprimée, stock rétabli' };
  }

  async getStats(userId: number) {
    const sales = await this.findAll(userId);
    // Les colonnes décimales arrivent de la base sous forme de texte (« 20.00 ») : sans Number(), « + » les concaténerait.
    const total = sales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    // Une vente de la caisse (« completed ») est encaissée : elle compte comme payée.
    const paid = sales.filter(s => s.status === 'paid' || s.status === 'completed').length;
    const pending = sales.filter(s => s.status === 'pending').length;
    const cancelled = sales.filter(s => s.status === 'cancelled').length;
    
    return {
      total: sales.length,
      totalAmount: total,
      averageAmount: sales.length > 0 ? total / sales.length : 0,
      paid,
      pending,
      cancelled
    };
  }

  async importSales(userId: number, rows: any[]) {
    if (!Array.isArray(rows) || rows.length === 0) throw new BadRequestException('Aucune vente à importer');
    const details: ImportErrorDetail[] = [];
    let success = 0;
    let processed = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (isEmptyRow(row)) continue;
      processed++;
      try {
        const quantity = toNumber(pick(row, ['quantity', 'quantite', 'qty', 'qte']), 1);
        if (quantity <= 0) throw new Error('Quantité invalide (doit être supérieure à 0)');

        // Le produit peut être désigné par son id, son SKU/référence ou son nom
        const productId = toNumber(pick(row, ['productId', 'product id', 'id produit', 'produit id']), 0);
        const sku = toText(pick(row, ['sku', 'reference', 'ref', 'code']));
        const productName = toText(pick(row, ['productName', 'product name', 'product', 'produit', 'nom produit', 'article', 'designation', 'libelle']));
        let product: Product | null = null;
        if (productId) product = await this.productRepository.findOne({ where: { id: productId, userId } });
        if (!product && sku) product = await this.productRepository.findOne({ where: { sku, userId } });
        if (!product && productName) {
          product = await this.productRepository
            .createQueryBuilder('p')
            .where('p.userId = :userId', { userId })
            .andWhere('LOWER(p.name) = LOWER(:name)', { name: productName })
            .getOne();
        }
        if (!product) {
          throw new Error(`Produit introuvable (${productName || sku || productId || 'non renseigné'}). Importez ou créez d'abord vos produits.`);
        }
        if ((product.quantity || 0) < quantity) {
          throw new Error(`Stock insuffisant pour « ${product.name} » (disponible : ${product.quantity || 0}, demandé : ${quantity}). Enregistrez d'abord vos achats.`);
        }

        const unitPrice = toNumber(pick(row, ['unitPrice', 'unit price', 'prix unitaire', 'pu', 'prix', 'price']), Number(product.price) || 0);
        const clientName = toText(pick(row, ['clientName', 'client name', 'client', 'nom client', 'customer']));
        const client = await this.ensureClientExists(userId, clientName || undefined);
        const date = toDate(pick(row, ['createdAt', 'date', 'date vente', 'sale date']));

        const sale = this.saleRepository.create({
          userId,
          productId: product.id,
          productName: product.name,
          clientName: client ? client.name : clientName || undefined,
          quantity,
          unitPrice,
          total: Math.round(unitPrice * quantity * 100) / 100,
          status: normalizeStatus(
            pick(row, ['status', 'statut', 'etat']),
            { completed: ['terminee', 'terminé', 'payee', 'payée', 'livree', 'livrée', 'completed', 'paid', 'delivered'], pending: ['en attente', 'pending'], cancelled: ['annulee', 'annulée', 'cancelled', 'canceled'] },
            'pending',
          ),
          ...(date ? { createdAt: date } : {}),
        });
        await this.dataSource.transaction(async (em) => {
          const saved = await em.save(Sale, sale);
          await this.stock.move(em, { userId, productId: product!.id, quantity: -quantity, reason: 'sale', refType: 'sale', refId: saved.id, note: 'Import de ventes' });
        });
        success++;
      } catch (e) {
        details.push({ row: i + 2, error: errorMessage(e) });
      }
    }
    return buildImportResult('vente(s)', processed, success, details);
  }
}
