// products.service.ts
import { vatRatesFor } from '../../common/fiscal';
import { CompanyService } from '../company/company.service';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { Product } from './product.entity';
import { StockService } from '../stock/stock.service';
import { assertUnused } from '../../common/integrity/usage';
import { listOrPage } from '../../common/pagination';
import { ProductListQuery } from './products.dto';

import { toNumber } from '../../common/import-utils';
@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectDataSource()
    private dataSource: DataSource,
    private stock: StockService,
    private company: CompanyService,
  ) {}

  /** Crée le produit ; son stock de départ entre dans le journal des mouvements (type « opening »). */
  private async createWithOpeningStock(userId: number, productData: any, costPrice?: number) {
    const openingQty = this.parseNumber(productData.quantity);
    return this.dataSource.transaction(async (em) => {
      const saved = await em.save(Product, em.create(Product, { ...productData, quantity: 0, avgCost: 0 }) as unknown as Product);
      if (openingQty > 0) {
        await this.stock.move(em, {
          userId, productId: saved.id, quantity: openingQty, reason: 'opening', type: 'opening',
          unitCost: costPrice !== undefined && Number.isFinite(costPrice) ? costPrice : undefined, note: 'Stock initial',
        });
      }
      return (await em.findOne(Product, { where: { id: saved.id } })) as Product;
    });
  }

  async findAll(userId: number) {
    return this.productRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Liste du catalogue. Par défaut : produits ACTIFS (un produit archivé n'est plus proposé à la vente) ;
   * `archived=true` : archivés seulement ; `archived=all` : tous. Tableau complet comme avant, ou page
   * { total, limit, offset, items } quand `limit` est fourni (voir common/pagination.ts).
   */
  async list(userId: number, q: ProductListQuery) {
    const where: any = { userId };
    if (q.archived === 'true') where.isActive = false;
    else if (q.archived !== 'all') where.isActive = true;
    return listOrPage(this.productRepository, {
      where, order: { createdAt: 'DESC' }, q, searchFields: ['name', 'sku', 'barcode'],
    });
  }

  /** Archive (`false`) ou restaure (`true`) : jamais de perte de données, le stock et les documents ne bougent pas. */
  async setActive(id: number, userId: number, isActive: boolean) {
    await this.findOne(id, userId);
    await this.productRepository.update({ id, userId }, { isActive });
    return this.findOne(id, userId);
  }

  async findOne(id: number, userId: number) {
    const product = await this.productRepository.findOne({
      where: { id, userId },
    });
    if (!product) throw new NotFoundException('Produit non trouvé');
    return product;
  }

  async create(userId: number, data: any) {
    const productData = {
      name: data.name,
      sku: data.sku || '',
      price: this.parseNumber(data.price),
      quantity: this.parseNumber(data.quantity),
      categoryId: await this.ownCategoryId(userId, data.categoryId),
      imageUrl: this.cleanImage(data.imageUrl),
      ...(await this.erpFields(userId, data)),
      userId: userId,
    };
    return this.createWithOpeningStock(userId, productData, this.optionalCost(data));
  }

  /** Champs ERP d'un produit (TVA, unité, seuil d'alerte, code-barres, service/stockable, lots), validés. */
  private async erpFields(userId: number, data: any): Promise<Record<string, any>> {
    const out: Record<string, any> = {};
    if (!data || typeof data !== 'object') return out;
    if (data.vatRate !== undefined && data.vatRate !== null && data.vatRate !== '') {
      const v = Number(data.vatRate);
      // Les taux admis sont ceux de la société (Paramètres > Société) : 0, 7, 13 et 19 % pour une société tunisienne.
      const allowed = vatRatesFor(await this.company.getOrCreate(userId));
      if (!allowed.includes(v)) throw new BadRequestException(`Taux de TVA invalide (${allowed.join(', ')} %).`);
      out.vatRate = v;
    }
    if (data.minStock !== undefined && data.minStock !== null && data.minStock !== '') {
      const m = Number(data.minStock);
      if (!Number.isFinite(m) || m < 0) throw new BadRequestException('Seuil d’alerte invalide.');
      out.minStock = m;
    }
    if (data.unit !== undefined) out.unit = String(data.unit || 'pce').slice(0, 20);
    if (data.barcode !== undefined) out.barcode = data.barcode ? String(data.barcode).slice(0, 60) : null;
    if (data.isStockable !== undefined) out.isStockable = data.isStockable === true || data.isStockable === 'true';
    if (data.trackLots !== undefined) out.trackLots = data.trackLots === true || data.trackLots === 'true';
    return out;
  }

  async importProducts(userId: number, products: any[]) {
    if (!Array.isArray(products) || products.length === 0) {
      throw new BadRequestException('Aucun produit à importer');
    }

    // Log de debug : afficher la première ligne reçue
    console.log('[ProductsService] Premier produit reçu:', JSON.stringify(products[0]));

    let success = 0;
    let errors = 0;
    const errorDetails: any[] = [];

    for (let i = 0; i < products.length; i++) {
      const data = products[i];

      try {
        if (!data || typeof data !== 'object') {
          throw new Error('Ligne invalide');
        }

        // Chercher le nom même si la casse est différente
        const name = this.findField(data, ['name', 'Name', 'NAME', 'nom', 'Nom', 'NOM', 'libelle', 'libellé']);
        if (!name || String(name).trim() === '') {
          throw new Error(
            `Nom du produit manquant (clés reçues: ${Object.keys(data).join(', ')})`
          );
        }

        const sku = this.findField(data, ['sku', 'SKU', 'Sku', 'reference', 'référence', 'ref']);
        const price = this.findField(data, ['price', 'Price', 'PRICE', 'prix', 'Prix', 'PRIX']);
        const quantity = this.findField(data, ['quantity', 'Quantity', 'QUANTITY', 'quantite', 'quantité', 'stock', 'qty']);
        const categoryId = this.findField(data, ['categoryId', 'category_id', 'categorieId', 'categorie_id']);
        const image = this.findField(data, ['imageUrl', 'image_url', 'image', 'photo', 'picture', 'url image', 'lien image', 'image url']);

        const productData = {
          name: String(name).trim(),
          sku: sku ? String(sku).trim() : '',
          price: this.parseNumber(price),
          quantity: this.parseNumber(quantity),
          // Import : une catégorie inconnue (ou d'une autre société) est simplement laissée vide, la ligne reste importée.
          categoryId: await this.ownCategoryId(userId, categoryId, false),
          imageUrl: this.cleanImage(image),
          userId: userId,
        };

        await this.createWithOpeningStock(userId, productData, this.optionalCost(data));
        success++;
      } catch (error) {
        errors++;
        errorDetails.push({
          row: i + 2,
          name: data?.name || data?.Name || data?.nom || '',
          sku: data?.sku || data?.SKU || '',
          error: error instanceof Error ? error.message : 'Erreur inconnue',
        });
      }
    }

    return {
      success,
      errors,
      total: products.length,
      errorDetails: errorDetails.slice(0, 10),
      message: `${success} produit(s) importé(s), ${errors} erreur(s)`,
    };
  }

  async update(id: number, userId: number, data: any) {
    const product = await this.findOne(id, userId);
    // On n'autorise pas la modification de l'identité / du propriétaire ni du stock (calculé par achats et ventes)
    // Le coût moyen (avgCost) est calculé par le module Stock : il ne se modifie pas ici.
    const { quantity, avgCost: _avg, id: _id, userId: _userId, user: _user, category: _category, createdAt: _c, updatedAt: _u, vatRate: _v, minStock: _m, unit: _un, barcode: _b, isStockable: _s, trackLots: _t, ...updateData } = data || {};
    if ('imageUrl' in updateData) updateData.imageUrl = this.cleanImage(updateData.imageUrl);
    if ('categoryId' in updateData) updateData.categoryId = await this.ownCategoryId(userId, updateData.categoryId);
    Object.assign(product, updateData, await this.erpFields(userId, data));
    return this.productRepository.save(product);
  }

  /**
   * Supprime un produit SANS historique (créé par erreur : au plus son stock initial). Dès qu'un document, une vente, un
   * achat, un lot, un inventaire ou un mouvement de stock le référence : 409 avec le détail, et on propose de l'archiver.
   * Le stock initial d'un produit supprimé est retiré avec lui (aucune ligne orpheline dans le journal des mouvements).
   */
  async delete(id: number, userId: number) {
    await this.findOne(id, userId);
    await this.dataSource.transaction(async (em) => {
      await assertUnused(em, userId, 'product', id);
      await em.query(`DELETE FROM stock_movements WHERE "userId" = $1 AND "productId" = $2 AND type = 'opening'`, [userId, id]);
      await em.query(`DELETE FROM stock_levels WHERE "userId" = $1 AND "productId" = $2`, [userId, id]);
      await em.delete(Product, { id, userId });
    });
    return { success: true };
  }

  // ==================== Helpers privés ====================

  /**
   * Cherche un champ dans l'objet en essayant plusieurs noms possibles
   * (insensible à la casse en plus).
   */
  private findField(data: any, candidates: string[]): any {
    if (!data || typeof data !== 'object') return undefined;

    // 1) Correspondance exacte
    for (const c of candidates) {
      if (data[c] !== undefined) return data[c];
    }

    // 2) Correspondance insensible à la casse
    const lowerCandidates = candidates.map(c => c.toLowerCase());
    for (const key of Object.keys(data)) {
      if (lowerCandidates.includes(key.toLowerCase())) {
        return data[key];
      }
    }

    return undefined;
  }

  /** Taille maximale d'une photo stockée (en caractères) : ~1,4 Mo en base64 */
  private static readonly MAX_IMAGE_LENGTH = 1_900_000;

  /**
   * Accepte uniquement une image encodée (data:image/png|jpeg|webp|gif;base64,…) ou un lien http(s).
   * Tout le reste (javascript:, data:text/html, fichier, trop volumineux…) est refusé.
   * Valeur vide -> null (suppression de la photo).
   */
  private cleanImage(value: any): string | null {
    if (value === null || value === undefined) return null;
    const v = String(value).trim();
    if (v === '' || v === 'null' || v === 'undefined') return null;
    if (v.length > ProductsService.MAX_IMAGE_LENGTH) {
      throw new BadRequestException('Image trop volumineuse (réduisez-la avant l\'envoi)');
    }
    if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(v)) return v;
    if (/^https?:\/\/[^\s<>"']+$/i.test(v)) return v;
    throw new BadRequestException('Format d\'image non pris en charge (utilisez PNG, JPEG, WebP ou GIF)');
  }

  /** Prix d'achat facultatif fourni à la création (« costPrice » / « prix d'achat ») : coût initial du stock. */
  private optionalCost(data: any): number | undefined {
    const raw = this.findField(data, ['costPrice', 'cost_price', 'cost', "prix d'achat", 'prix achat', 'prix_achat', 'cout', 'coût']);
    if (raw === undefined || raw === null || raw === '') return undefined;
    const n = toNumber(raw, NaN);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  }

  private parseNumber(value: any): number {
    // Tolère « 1 200,50 € », « 12,5 », « 1.200,50 »...
    return toNumber(value, 0);
  }

  /**
   * Catégorie d'un produit : elle doit appartenir à la MÊME société. Sans ce contrôle, un produit pouvait pointer vers
   * la catégorie d'une autre société (dont le nom ressortait dans la valorisation du stock, et qui devenait impossible à
   * supprimer pour son propriétaire). `strict` : refuse (400) ; sinon rend null.
   */
  private async ownCategoryId(userId: number, value: any, strict = true): Promise<number | null> {
    const id = this.parseCategoryId(value);
    if (id === null) return null;
    const rows = Number.isInteger(id) && id > 0 ? await this.dataSource.query(`SELECT 1 FROM "categories" WHERE "id" = $1 AND "userId" = $2`, [id, userId]) : [];
    if (rows.length) return id;
    if (strict) throw new BadRequestException('Catégorie inconnue.');
    return null;
  }

  private parseCategoryId(value: any): number | null {
    if (
      value === null || value === undefined || value === '' ||
      value === 'null' || value === 'undefined'
    ) {
      return null;
    }
    const num = Number(value);
    return isNaN(num) ? null : num;
  }
}