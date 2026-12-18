import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { listOrPage, PageQuery } from '../../common/pagination';
import { Repository } from 'typeorm';
import { assertUnused } from '../../common/integrity/usage';
import { Client } from './entities/client.entity';

import { pick, toText, toNumber, toDate, normalizeStatus, ACTIVE_STATUS, isEmptyRow, buildImportResult, errorMessage, ImportErrorDetail } from '../../common/import-utils';
import { stripProtected } from '../saas/admin.guard';
@Injectable()
export class ClientsService {
  constructor(
    @InjectRepository(Client)
    private clientRepository: Repository<Client>,
  ) {}

  /**
   * Somme des ventes par client (clé = nom du client en minuscules). `names` (minuscules) : ne calcule que ces clients — la page de
   * 50 lignes n'a pas besoin des totaux des 20 000 autres.
   */
  private async getSalesTotalsByClientName(userId: number, names?: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    try {
      const rows: Array<{ name: string; total: string }> =
        await this.clientRepository.manager.query(
          `SELECT LOWER("clientName") AS name, COALESCE(SUM(total), 0) AS total
           FROM sales
           WHERE "userId" = $1 AND "clientName" IS NOT NULL AND status != 'cancelled'${names ? ' AND LOWER("clientName") = ANY($2::text[])' : ''}
           GROUP BY LOWER("clientName")`,
          names ? [userId, names] : [userId],
        );
      for (const row of rows) {
        if (row.name) map.set(row.name, Number(row.total) || 0);
      }
    } catch (e) {
      // En cas d'erreur SQL, on retombe sur les valeurs stockées
    }
    return map;
  }

  async findAll(userId: number) {
    const clients = await this.clientRepository.find({ 
      where: { userId },
      order: { createdAt: 'DESC' }
    });
    // Total dépensé dynamique : calculé en temps réel depuis la page Ventes
    const totals = await this.getSalesTotalsByClientName(userId);
    return clients.map(c => ({
      ...c,
      totalSpent: totals.get((c.name || '').toLowerCase()) ?? 0,
    }));
  }

  /** Liste : tableau complet comme avant, ou page { total, limit, offset, items } quand `limit` est fourni (voir common/pagination.ts). */
  async list(userId: number, q: PageQuery) {
    if (q.limit === undefined && !q.search) return this.findAll(userId);
    return listOrPage(this.clientRepository, {
      where: { userId }, order: { createdAt: 'DESC' }, q, searchFields: ['name', 'email', 'phone'],
      decorate: async (items) => {
        const totals = await this.getSalesTotalsByClientName(userId, [...new Set(items.map((c) => (c.name || '').toLowerCase()))]);
        return items.map((c) => ({ ...c, totalSpent: totals.get((c.name || '').toLowerCase()) ?? 0 }));
      },
    });
  }

  async findOne(id: number, userId: number) {
    const client = await this.clientRepository.findOne({ where: { id, userId } });
    if (!client) throw new NotFoundException('Client non trouvé');
    return client;
  }

  /** Une liste de prix ne peut être rattachée à un client que si elle appartient à la même société. */
  private async assertOwnPriceList(userId: number, priceListId: unknown) {
    if (priceListId === undefined || priceListId === null || (priceListId as any) === '') return;
    const rows = await this.clientRepository.manager.query(`SELECT 1 FROM "price_lists" WHERE "id" = $1 AND "userId" = $2`, [Number(priceListId) || 0, userId]);
    if (!rows.length) throw new NotFoundException('Liste de prix introuvable');
  }

  async create(userId: number, data: Partial<Client>) {
    const input = stripProtected(data as any) as Partial<Client>;
    await this.assertOwnPriceList(userId, (input as any).priceListId);
    // La colonne email est obligatoire en base : un client de passage (nom + téléphone) est enregistré avec une adresse vide.
    const client = this.clientRepository.create({ email: '', ...input, userId });
    return this.clientRepository.save(client);
  }

  async update(id: number, userId: number, data: Partial<Client>) {
    const client = await this.findOne(id, userId);
    const input = stripProtected(data as any, ['createdAt', 'updatedAt']) as Partial<Client>;
    await this.assertOwnPriceList(userId, (input as any).priceListId);
    Object.assign(client, input);
    return this.clientRepository.save(client);
  }

  async updateStatus(id: number, userId: number, status: string) {
    const client = await this.findOne(id, userId);
    client.status = status;
    return this.clientRepository.save(client);
  }

  async importClients(userId: number, rows: any[]) {
    if (!Array.isArray(rows) || rows.length === 0) throw new BadRequestException('Aucun client à importer');
    const details: ImportErrorDetail[] = [];
    let success = 0;
    let processed = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (isEmptyRow(row)) continue;
      processed++;
      try {
        const name = toText(pick(row, ['name', 'nom', 'client', 'nom client', 'raison sociale', 'societe', 'entreprise', 'company', 'full name']));
        if (!name) throw new Error(`Nom du client manquant (colonnes reçues : ${Object.keys(row).join(', ')})`);
        const entity = this.clientRepository.create({
          userId,
          name,
          email: toText(pick(row, ['email', 'e-mail', 'mail', 'courriel', 'adresse email'])) || '',
          phone: toText(pick(row, ['phone', 'telephone', 'tel', 'mobile', 'gsm', 'portable'])) || undefined,
          address: toText(pick(row, ['address', 'adresse', 'ville'])) || undefined,
          totalSpent: toNumber(pick(row, ['totalSpent', 'total spent', 'total depense', 'montant total', 'total'])),
          status: normalizeStatus(pick(row, ['status', 'statut', 'etat']), ACTIVE_STATUS, 'active'),
        });
        await this.clientRepository.save(entity);
        success++;
      } catch (e) {
        details.push({ row: i + 2, error: errorMessage(e) });
      }
    }
    return buildImportResult('client(s)', processed, success, details);
  }

  async delete(id: number, userId: number) {
    await this.findOne(id, userId);
    // Refus (409) tant qu'un document, une écriture, un projet… référence ce client : voir common/integrity/usage.ts.
    await assertUnused(this.clientRepository.manager, userId, 'client', id);
    await this.clientRepository.delete({ id, userId });
    return { success: true };
  }

  async getStats(userId: number) {
    const clients = await this.findAll(userId);
    const total = clients.length;
    const active = clients.filter(c => c.status === 'active').length;
    const inactive = clients.filter(c => c.status === 'inactive').length;
    const totalSpent = clients.reduce((sum, c) => sum + (c.totalSpent || 0), 0);
    
    return { total, active, inactive, totalSpent };
  }
}
