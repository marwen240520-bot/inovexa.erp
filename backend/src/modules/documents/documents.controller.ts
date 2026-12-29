import {
  BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Request, Res, UseGuards, UsePipes, ValidationPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Actor, DocumentsService } from './documents.service';
import { PaymentsService } from './payments.service';
import { LegacyImportService } from './legacy-import.service';
import { DOC_META } from './documents.types';
import { PAYMENT_METHODS } from './entities/payment.entity';
import { DOCUMENT_TYPES } from './entities/document.entity';
import { WITHHOLDING_PRESETS, vatRatesFor } from '../../common/fiscal';
import { localFeatures } from '../../common/countries';
import { CompanyService } from '../company/company.service';
import {
  ApplyCreditDto, CancelDto, ConvertDto, CreateDocumentDto, InstallmentsDto, PaymentDto, RemindDto, SendDto, TtnDto, UpdateDocumentDto, VoidPaymentDto,
} from './documents.dto';
import type { AuthedRequest } from '../../common/authed-request';
import { DocumentListQuery, PaymentsListQuery } from '../../common/query-dtos';

export const actorOf = (req: AuthedRequest): Actor => ({
  userId: req.user.userId,
  actorId: req.user.actorId ?? req.user.userId,
  role: req.user.role,
  isTeamMember: !!req.user.isTeamMember,
  permissions: req.user.permissions,
  email: req.user.email,
});

const int = (v: any) => (v === undefined || v === '' ? undefined : Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : undefined);

/**
 * Cycle de vente et d'achat : devis, bons de livraison, factures, avoirs / bons de commande, réceptions, factures fournisseurs.
 * Un document validé est figé (numéro légal) : toute correction passe par un avoir.
 */
@ApiTags('Documents commerciaux')
@ApiBearerAuth()
@Controller('documents')
@UseGuards(JwtAuthGuard)
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class DocumentsController {
  constructor(private readonly docs: DocumentsService, private readonly payments: PaymentsService, private readonly legacyImport: LegacyImportService, private readonly company: CompanyService) {}

  // ── Routes statiques d'abord (avant « :id ») ──

  @Get('meta')
  @ApiOperation({ summary: 'Types de documents, moyens de paiement, taux de TVA et de retenue' })
  async meta(@Request() req: AuthedRequest) {
    const company = await this.company.getOrCreate(req.user.userId);
    const features = localFeatures(company.countryCode);
    return {
      types: DOCUMENT_TYPES.map((t) => ({ type: t, ...DOC_META[t] })),
      paymentMethods: PAYMENT_METHODS,
      vatRates: vatRatesFor(company),
      withholdingPresets: features.withholding ? WITHHOLDING_PRESETS : [],
      features,
    };
  }

  @Get('payments')
  @ApiOperation({ summary: 'Journal des règlements' })
  listPayments(@Request() req: AuthedRequest, @Query() q: PaymentsListQuery) {
    return this.payments.listPayments(req.user.userId, { documentId: int(q.documentId), partyType: q.partyType, from: q.from, to: q.to, method: q.method, limit: int(q.limit) });
  }

  @Post('payments/:paymentId/void')
  @ApiOperation({ summary: 'Annule un règlement (contre-passation comptable)' })
  voidPayment(@Request() req: AuthedRequest, @Param('paymentId', ParseIntPipe) paymentId: number, @Body() body: VoidPaymentDto) {
    return this.payments.voidPayment(actorOf(req), paymentId, body.reason);
  }

  @Get('reports/aging')
  @ApiOperation({ summary: 'Balance âgée des créances clients (side=client) ou des dettes fournisseurs (side=supplier)' })
  aging(@Request() req: AuthedRequest, @Query('side') side: string, @Query('asOf') asOf?: string) {
    if (side !== 'client' && side !== 'supplier') throw new BadRequestException('side doit valoir client ou supplier.');
    return this.payments.aging(req.user.userId, side, asOf);
  }

  @Get('reports/statement')
  @ApiOperation({ summary: 'Relevé de compte d’un client ou fournisseur' })
  statement(@Request() req: AuthedRequest, @Query('partyType') partyType: string, @Query('partyId') partyId: string) {
    if (partyType !== 'client' && partyType !== 'supplier') throw new BadRequestException('partyType doit valoir client ou supplier.');
    const id = int(partyId);
    if (!id) throw new BadRequestException('partyId requis.');
    return this.payments.statement(req.user.userId, partyType, id);
  }

  // ── Documents ──

  @Get()
  @ApiOperation({ summary: 'Liste filtrée des documents (type, statut, tiers, période, retard, recherche)' })
  list(@Request() req: AuthedRequest, @Query() q: DocumentListQuery) {
    return this.docs.list(req.user.userId, {
      type: q.type, status: q.status, paymentStatus: q.paymentStatus, partyId: int(q.partyId), from: q.from, to: q.to,
      search: q.search, overdue: q.overdue === 'true' || q.overdue === '1', limit: int(q.limit), offset: int(q.offset),
    });
  }

  @Post('import-legacy')
  @ApiOperation({ summary: 'Reprend les factures de l’ancien module (sans documentId) comme documents validés ; idempotent' })
  importLegacy(@Request() req: AuthedRequest) {
    return this.legacyImport.importAll(req.user.userId);
  }

  @Post()
  @ApiOperation({ summary: 'Crée un brouillon' })
  create(@Request() req: AuthedRequest, @Body() body: CreateDocumentDto) {
    return this.docs.create(actorOf(req), body);
  }

  @Get(':id')
  get(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.docs.get(req.user.userId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Modifie un brouillon (un document validé est figé)' })
  update(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: UpdateDocumentDto) {
    return this.docs.update(actorOf(req), id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Supprime un brouillon' })
  remove(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.docs.remove(actorOf(req), id);
  }

  @Post(':id/validate')
  @ApiOperation({ summary: 'Valide : numéro légal, stock, comptabilité — le document est figé' })
  validate(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.docs.validate(actorOf(req), id);
  }

  @Post(':id/convert')
  @ApiOperation({ summary: 'Convertit en un autre document (devis → BL / facture, BL → facture, facture → avoir…)' })
  convert(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: ConvertDto) {
    return this.docs.convert(actorOf(req), id, body);
  }

  @Post(':id/duplicate')
  duplicate(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.docs.duplicate(actorOf(req), id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Annule un devis, bon de commande, de livraison ou de réception (une facture se corrige par un avoir)' })
  cancel(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: CancelDto) {
    return this.docs.cancel(actorOf(req), id, body?.reason);
  }

  @Post(':id/accept')
  accept(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.docs.decideQuote(actorOf(req), id, 'accepted');
  }

  @Post(':id/reject')
  reject(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.docs.decideQuote(actorOf(req), id, 'rejected');
  }

  @Post(':id/send')
  @ApiOperation({ summary: 'Envoie le document en PDF par email' })
  send(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: SendDto) {
    return this.docs.send(actorOf(req), id, body || {});
  }

  @Put(':id/ttn')
  @ApiOperation({ summary: 'Enregistre la référence El Fatoora (TTN) attestant la certification ; référence vide = non certifiée' })
  setTtn(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: TtnDto) {
    return this.docs.setTtnReference(actorOf(req), id, body.reference, body.validatedAt);
  }

  @Get(':id/teif')
  @ApiOperation({ summary: 'Facture électronique TEIF 1.8.8 (El Fatoora / TTN), non signée ; ?check=1 renvoie seulement les manques' })
  async teif(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Query('check') check: string, @Res() res: Response) {
    const out = await this.docs.renderTeif(req.user.userId, id);
    if (check === '1') { res.json({ ok: out.problems.length === 0, problems: out.problems, filename: out.filename }); return; }
    const xml = out.xml();
    res.set({
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="${out.filename}"`,
      'Cache-Control': 'private, no-store',
    });
    res.end(xml);
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'Télécharge le PDF (mentions légales, TVA par taux, timbre, retenue, montant en lettres en français) ; ?lang=fr|en|es choisit la langue des libellés, sinon celle de la société' })
  async pdf(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Query('download') download: string, @Query('lang') lang: string, @Res() res: Response) {
    const { buffer, filename } = await this.docs.renderPdf(req.user.userId, id, lang);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Length': String(buffer.length),
      'Content-Disposition': `${download === '1' ? 'attachment' : 'inline'}; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    });
    res.end(buffer);
  }

  @Get(':id/einvoice')
  @ApiOperation({ summary: 'Données structurées pour la facturation électronique (non certifié TTN)' })
  einvoice(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.docs.einvoice(req.user.userId, id);
  }

  // ── Règlements, échéancier, relances ──

  @Post(':id/payments')
  @ApiOperation({ summary: 'Enregistre un règlement (acompte, partiel ou solde)' })
  pay(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: PaymentDto) {
    return this.payments.addPayment(actorOf(req), id, body);
  }

  @Post(':id/installments')
  @ApiOperation({ summary: 'Définit l’échéancier de paiement' })
  installments(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: InstallmentsDto) {
    return this.docs.setInstallments(actorOf(req), id, body.installments);
  }

  @Post(':id/apply')
  @ApiOperation({ summary: 'Impute un avoir (id dans l’URL) sur une facture du même tiers' })
  apply(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: ApplyCreditDto) {
    return this.payments.applyCreditNote(actorOf(req), id, body);
  }

  @Post(':id/remind')
  @ApiOperation({ summary: 'Relance une facture impayée (email + historique CRM)' })
  remind(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: RemindDto) {
    return this.payments.remind(actorOf(req), id, body || {});
  }
}
