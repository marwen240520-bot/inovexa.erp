import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Invoice } from './entities/invoice.entity';
import { Client } from '../clients/entities/client.entity';
import { Supplier } from '../suppliers/supplier.entity';

import { normalizePaymentMethod, pick, toText, toNumber, toDate, normalizeStatus, ACTIVE_STATUS, isEmptyRow, buildImportResult, errorMessage, ImportErrorDetail } from '../../common/import-utils';
import { CompanyService } from '../company/company.service';
import { localYear, startOfLocalDay, wallClock } from '../../common/local-date';
@Injectable()
export class InvoicesService {
  constructor(
    @InjectRepository(Invoice)
    private invoiceRepository: Repository<Invoice>,
    @InjectRepository(Client)
    private clientRepository: Repository<Client>,
    @InjectRepository(Supplier)
    private supplierRepository: Repository<Supplier>,
    private readonly company: CompanyService,
  ) {}

  private toIntOrNull(value: any): number | null {
    if (value === null || value === undefined || value === '') return null;
    const n = parseInt(String(value), 10);
    return isNaN(n) ? null : n;
  }

  /** Trouve un client par nom (insensible à la casse) ou le crée s'il n'existe pas. */
  private async findOrCreateClient(userId: number, name: string, extra: any = {}): Promise<Client> {
    const trimmed = (name || '').trim();
    const existing = await this.clientRepository
      .createQueryBuilder('c')
      .where('c.userId = :userId', { userId })
      .andWhere('LOWER(c.name) = LOWER(:name)', { name: trimmed })
      .getOne();
    if (existing) return existing;
    const client = this.clientRepository.create({
      userId,
      name: trimmed,
      email: extra.email || '',
      phone: extra.phone || null,
      address: extra.address || null,
    });
    return this.clientRepository.save(client);
  }

  /** Trouve un fournisseur par nom (insensible à la casse) ou le crée s'il n'existe pas. */
  private async findOrCreateSupplier(userId: number, name: string): Promise<Supplier> {
    const trimmed = (name || '').trim();
    const existing = await this.supplierRepository
      .createQueryBuilder('s')
      .where('s.userId = :userId', { userId })
      .andWhere('LOWER(s.name) = LOWER(:name)', { name: trimmed })
      .getOne();
    if (existing) return existing;
    const supplier = this.supplierRepository.create({
      userId,
      name: trimmed,
      email: '',
    });
    return this.supplierRepository.save(supplier);
  }

  private getValidDate(date: any): Date | null {
    if (!date) return null;
    try {
      const d = new Date(date);
      if (isNaN(d.getTime())) return null;
      return d;
    } catch {
      return null;
    }
  }

  async findAll(userId: number) {
    return this.invoiceRepository.find({ 
      where: { userId },
      order: { createdAt: 'DESC' }
    });
  }

  async findByOperationNumber(operationNumber: string, userId: number) {
    const invoice = await this.invoiceRepository.findOne({ 
      where: { operationNumber, userId } 
    });
    if (!invoice) throw new NotFoundException('Facture non trouvée');
    return invoice;
  }

  async findOne(id: number, userId: number) {
    const invoice = await this.invoiceRepository.findOne({ where: { id, userId } });
    if (!invoice) throw new NotFoundException('Facture non trouvée');
    return invoice;
  }

  async create(userId: number, data: any) {
    const dueDate = this.getValidDate(data.dueDate);
    // Historique importé d'Excel : la date de la facture d'origine devient la date de création (reprise dans Documents).
    const createdAt = this.getValidDate(data.createdAt);
    const type = data.type || 'debit';

    let clientId = this.toIntOrNull(data.clientId);
    let supplierId = this.toIntOrNull(data.supplierId);
    let clientName = (data.clientName || '').trim();
    let supplierName = (data.supplierName || '').trim();

    // Facture débit : un client est requis (sélectionné ou saisi)
    if (type === 'debit') {
      if (!clientId && !clientName) {
        throw new BadRequestException('Veuillez sélectionner un client ou saisir son nom');
      }
      if (!clientId && clientName) {
        // Auto-création du client s'il n'existe pas
        const client = await this.findOrCreateClient(userId, clientName, {
          email: data.clientEmail,
          phone: data.clientPhone,
          address: data.clientAddress,
        });
        clientId = client.id;
        clientName = client.name;
      }
    }

    // Facture crédit : un fournisseur est requis (sélectionné ou saisi)
    if (type === 'credit') {
      if (!supplierId && !supplierName) {
        throw new BadRequestException('Veuillez sélectionner un fournisseur ou saisir son nom');
      }
      if (!supplierId && supplierName) {
        // Auto-création du fournisseur s'il n'existe pas
        const supplier = await this.findOrCreateSupplier(userId, supplierName);
        supplierId = supplier.id;
        supplierName = supplier.name;
      }
    }

    const invoice = this.invoiceRepository.create({
      userId,
      operationNumber: data.operationNumber,
      reference: data.reference,
      type,
      clientId,
      supplierId,
      clientName,
      supplierName,
      clientEmail: data.clientEmail || '',
      clientAddress: data.clientAddress || '',
      clientPhone: data.clientPhone || '',
      clientSiret: data.clientSiret || '',
      description: data.description || '',
      items: data.items || [],
      subtotalHT: data.subtotalHT || 0,
      amount: data.amount || 0,
      taxRate: data.taxRate || 20,
      taxAmount: data.taxAmount || 0,
      dueDate: dueDate,
      paymentTerms: data.paymentTerms || 'Net 30',
      paymentMethod: normalizePaymentMethod(data.paymentMethod),
      notes: data.notes || '',
      status: data.status || 'pending',
      ...(createdAt && createdAt.getTime() <= Date.now() ? { createdAt } : {}),
    });
    
    try {
      return await this.invoiceRepository.save(invoice);
    } catch (e: any) {
      if (e?.code === '23505') {
        throw new BadRequestException('Ce numéro d\'opération existe déjà');
      }
      throw new BadRequestException(
        `Erreur lors de la création de la facture: ${e?.detail || e?.message || 'données invalides'}`,
      );
    }
  }

  async update(id: number, userId: number, data: any) {
    const invoice = await this.findOne(id, userId);
    
    if (data.reference !== undefined) invoice.reference = data.reference;
    if (data.type !== undefined) invoice.type = data.type;
    if (data.clientId !== undefined) invoice.clientId = this.toIntOrNull(data.clientId);
    if (data.supplierId !== undefined) invoice.supplierId = this.toIntOrNull(data.supplierId);
    if (data.clientName !== undefined) invoice.clientName = data.clientName;
    if (data.supplierName !== undefined) invoice.supplierName = data.supplierName;

    // Si un nom est saisi sans ID, résoudre ou créer le client/fournisseur (évite les 500)
    const type = invoice.type || 'debit';
    if (type === 'debit' && !invoice.clientId && (invoice.clientName || '').trim()) {
      const client = await this.findOrCreateClient(userId, invoice.clientName, {
        email: data.clientEmail,
        phone: data.clientPhone,
        address: data.clientAddress,
      });
      invoice.clientId = client.id;
      invoice.clientName = client.name;
    }
    if (type === 'credit' && !invoice.supplierId && (invoice.supplierName || '').trim()) {
      const supplier = await this.findOrCreateSupplier(userId, invoice.supplierName);
      invoice.supplierId = supplier.id;
      invoice.supplierName = supplier.name;
    }

    if (data.clientEmail !== undefined) invoice.clientEmail = data.clientEmail;
    if (data.clientAddress !== undefined) invoice.clientAddress = data.clientAddress;
    if (data.clientPhone !== undefined) invoice.clientPhone = data.clientPhone;
    if (data.clientSiret !== undefined) invoice.clientSiret = data.clientSiret;
    if (data.description !== undefined) invoice.description = data.description;
    if (data.items !== undefined) invoice.items = data.items;
    if (data.subtotalHT !== undefined) invoice.subtotalHT = data.subtotalHT;
    if (data.amount !== undefined) invoice.amount = data.amount;
    if (data.taxRate !== undefined) invoice.taxRate = data.taxRate;
    if (data.taxAmount !== undefined) invoice.taxAmount = data.taxAmount;
    if (data.dueDate !== undefined) invoice.dueDate = this.getValidDate(data.dueDate);
    if (data.paymentTerms !== undefined) invoice.paymentTerms = data.paymentTerms;
    if (data.paymentMethod !== undefined) invoice.paymentMethod = normalizePaymentMethod(data.paymentMethod);
    if (data.notes !== undefined) invoice.notes = data.notes;
    if (data.status !== undefined) invoice.status = data.status;
    
    try {
      return await this.invoiceRepository.save(invoice);
    } catch (e: any) {
      throw new BadRequestException(
        `Erreur lors de la modification de la facture: ${e?.detail || e?.message || 'données invalides'}`,
      );
    }
  }

  async markAsPaid(id: number, userId: number, paymentMethod?: string) {
    const invoice = await this.findOne(id, userId);
    invoice.status = 'paid';
    if (paymentMethod) invoice.paymentMethod = normalizePaymentMethod(paymentMethod);
    return this.invoiceRepository.save(invoice);
  }

  async markAsPaidByOperationNumber(operationNumber: string, userId: number, paymentMethod?: string) {
    const invoice = await this.findByOperationNumber(operationNumber, userId);
    invoice.status = 'paid';
    if (paymentMethod) invoice.paymentMethod = normalizePaymentMethod(paymentMethod);
    return this.invoiceRepository.save(invoice);
  }

  async delete(id: number, userId: number) {
    const invoice = await this.findOne(id, userId);
    await this.invoiceRepository.delete(id);
    return { success: true };
  }

  /**
   * Totaux calculés par la base (un seul passage) : on ne charge plus toutes les factures en mémoire pour les additionner.
   * Mois, trimestre et année en cours : calendrier de la SOCIÉTÉ (son fuseau, pas celui du serveur : le 1er du mois à 00:30 à Tunis, il est encore
   * le dernier jour du mois précédent à Greenwich), bornes calculées ici et passées en paramètres.
   */
  async getStats(userId: number) {
    const zone = await this.company.timeZoneForUser(userId);
    const { year, month: month1 } = wallClock(zone);
    const month = month1 - 1;
    const quarter = Math.floor(month / 3);
    const startOf = (y: number, m: number) => startOfLocalDay(zone, `${String(y + Math.floor(m / 12)).padStart(4, '0')}-${String((((m % 12) + 12) % 12) + 1).padStart(2, '0')}-01`);
    const bounds = [
      startOf(year, month), startOf(year, month + 1),
      startOf(year, quarter * 3), startOf(year, quarter * 3 + 3),
      startOf(year, 0), startOf(year + 1, 0),
    ];
    const [r] = await this.invoiceRepository.query(
      `SELECT COUNT(*)::int AS total,
              (COUNT(*) FILTER (WHERE status = 'paid'))::int AS paid,
              (COUNT(*) FILTER (WHERE status IS DISTINCT FROM 'paid'))::int AS pending,
              COALESCE(SUM(amount), 0) AS "totalAmount",
              COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0) AS "paidAmount",
              COALESCE(SUM("taxAmount"), 0) AS "totalTax",
              COALESCE(SUM(amount) FILTER (WHERE type = 'debit'), 0) AS "debitTotal",
              COALESCE(SUM(amount) FILTER (WHERE type = 'credit'), 0) AS "creditTotal",
              COALESCE(SUM(amount) FILTER (WHERE "createdAt" >= $2 AND "createdAt" < $3), 0) AS "monthlyTotal",
              COALESCE(SUM(amount) FILTER (WHERE "createdAt" >= $4 AND "createdAt" < $5), 0) AS "quarterlyTotal",
              COALESCE(SUM(amount) FILTER (WHERE "createdAt" >= $6 AND "createdAt" < $7), 0) AS "yearlyTotal"
         FROM invoices WHERE "userId" = $1`,
      [userId, ...bounds],
    );
    // Les colonnes décimales arrivent de la base sous forme de texte (« 20.00 ») : Number() avant tout calcul.
    const n = (v: unknown) => Number(v) || 0;
    const totalAmount = n(r.totalAmount);
    const paidAmount = n(r.paidAmount);
    return {
      total: r.total,
      paid: r.paid,
      pending: r.pending,
      totalAmount,
      paidAmount,
      pendingAmount: totalAmount - paidAmount,
      totalTax: n(r.totalTax),
      debitTotal: n(r.debitTotal),
      creditTotal: n(r.creditTotal),
      monthlyTotal: n(r.monthlyTotal),
      quarterlyTotal: n(r.quarterlyTotal),
      yearlyTotal: n(r.yearlyTotal),
    };
  }

  /** `allowPaid` = false : les lignes marquées « payée » sont refusées (elles créeraient un règlement sans le droit documents:pay). */
  async importInvoices(userId: number, rows: any[], opts: { allowPaid?: boolean } = {}) {
    if (!Array.isArray(rows) || rows.length === 0) throw new BadRequestException('Aucune facture à importer');
    const details: ImportErrorDetail[] = [];
    let success = 0;
    let processed = 0;
    const batch = Date.now().toString(36).toUpperCase();
    const importYear = localYear(await this.company.timeZoneForUser(userId)); // année de la société, pour les références générées

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (isEmptyRow(row)) continue;
      processed++;
      try {
        const typeLabel = normalizeStatus(
          pick(row, ['type', 'sens', 'nature']),
          { debit: ['vente', 'client', 'sale', 'debit', 'débit'], credit: ['achat', 'fournisseur', 'purchase', 'credit', 'crédit'] },
          'debit',
        );
        const taxRate = toNumber(pick(row, ['taxRate', 'tax rate', 'tva', 'taux tva', 'taux de tva']), 20);
        let subtotalHT = toNumber(pick(row, ['subtotalHT', 'subtotal', 'montant ht', 'total ht', 'ht']), NaN);
        let amount = toNumber(pick(row, ['amount', 'montant', 'total ttc', 'ttc', 'total', 'montant ttc']), NaN);
        if (!Number.isFinite(subtotalHT) && !Number.isFinite(amount)) throw new Error('Montant manquant (colonne « amount », « montant » ou « total »)');
        if (!Number.isFinite(subtotalHT)) subtotalHT = Math.round((amount / (1 + taxRate / 100)) * 100) / 100;
        const taxAmount = Math.round(subtotalHT * taxRate) / 100;
        if (!Number.isFinite(amount)) amount = Math.round((subtotalHT + taxAmount) * 100) / 100;

        const description = toText(pick(row, ['description', 'libelle', 'objet', 'designation']));
        const data = {
          operationNumber: toText(pick(row, ['operationNumber', 'operation number', 'numero operation', 'n operation'])) || `OP-${userId}-${batch}-${i + 1}`,
          reference: toText(pick(row, ['reference', 'ref', 'numero', 'numero facture', 'n facture', 'invoice number'])) || `FAC-${importYear}-${batch}-${i + 1}`,
          type: typeLabel,
          clientName: toText(pick(row, ['clientName', 'client name', 'client', 'nom client', 'customer'])) || '',
          supplierName: toText(pick(row, ['supplierName', 'supplier name', 'fournisseur', 'nom fournisseur', 'supplier'])) || '',
          clientEmail: toText(pick(row, ['clientEmail', 'email client', 'email'])) || '',
          clientPhone: toText(pick(row, ['clientPhone', 'telephone client', 'telephone', 'tel'])) || '',
          clientAddress: toText(pick(row, ['clientAddress', 'adresse client', 'adresse'])) || '',
          description: description || '',
          items: [{ description: description || 'Prestation / marchandises', quantity: 1, unitPriceHT: subtotalHT, totalHT: subtotalHT, totalTTC: amount }],
          subtotalHT,
          taxRate,
          taxAmount,
          amount,
          dueDate: toDate(pick(row, ['dueDate', 'due date', 'echeance', 'date echeance', "date d'echeance"])),
          createdAt: toDate(pick(row, ['date', 'date facture', 'invoice date', 'issueDate', 'date emission', "date d'emission"])),
          paymentTerms: toText(pick(row, ['paymentTerms', 'payment terms', 'conditions de paiement', 'conditions de reglement', 'delai de paiement'])) || 'Net 30',
          paymentMethod: pick(row, ['paymentMethod', 'payment method', 'moyen de paiement', 'mode de paiement', 'mode de reglement', 'reglement', 'paiement']),
          notes: toText(pick(row, ['notes', 'note', 'remarque', 'commentaire'])) || '',
          status: normalizeStatus(
            pick(row, ['status', 'statut', 'etat']),
            { paid: ['payee', 'payée', 'paye', 'payé', 'reglee', 'réglée', 'paid'], pending: ['en attente', 'impayee', 'impayée', 'pending'], overdue: ['en retard', 'overdue'] },
            'pending',
          ),
        };
        if (data.status === 'paid' && opts.allowPaid === false) throw new Error('Facture marquée payée : le droit d’enregistrer des règlements (documents:pay) est nécessaire pour l’importer');
        await this.create(userId, data);
        success++;
      } catch (e) {
        details.push({ row: i + 2, error: errorMessage(e) });
      }
    }
    return buildImportResult('facture(s)', processed, success, details);
  }

}