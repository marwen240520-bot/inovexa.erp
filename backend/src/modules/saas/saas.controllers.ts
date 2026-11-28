import {
  BadGatewayException, BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Patch, Post, Put, Query, Request, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { User } from '../users/entities/user.entity';
import { AuditLog } from '../../common/audit/audit-log.entity';
import { AuditService } from '../../common/audit/audit.service';
import { MailService } from '../../common/mail/mail.service';
import { pickMailLang, testMail } from '../../common/mail/auth-mails';
import { AuthService } from '../auth/auth.service';
import { PADDLE_PROVIDER, PaddleGatewayService } from './paddle-gateway.service';
import { PaddleBillingService } from './paddle-billing.service';
import { SubscriptionPayment } from './entities/saas.entity';
import { AdminGuard } from './admin.guard';
import { ContactMessageDto } from './contact.dto';
import { SaasSettingsService } from './saas-settings.service';
import { SubscriptionService } from './subscription.service';
import { SectorsService } from './sectors.service';
import { MODULE_KEYS, effectiveModules } from './account-access';
import { PAYMENT_METHODS } from './saas-defaults';
import { securityChecks, securitySummary } from '../../common/security/security-report';
import { buildSecurityFacts } from '../../common/security/security-facts';

const actorId = (req: any): number => req.user.actorId ?? req.user.userId;

// ═════════════════════════════ Site public (sans connexion) ═════════════════════════════

/** Données affichées sur le site public : essai, formules publiées, secteurs, suggestions, prestations. Lecture seule. */
@ApiTags('Site public')
@Controller('public')
@Throttle({ default: { limit: 60, ttl: 60_000 } })
export class PublicController {
  constructor(
    private readonly settings: SaasSettingsService,
    private readonly subscriptions: SubscriptionService,
    private readonly sectors: SectorsService,
    private readonly mail: MailService,
  ) {}

  /**
   * Formulaire « Écrivez-nous » : le message part par email à l'équipe (adresse de support des paramètres, sinon CONTACT_EMAIL,
   * sinon contact@inovexa-erp.com) ; « répondre » écrit au visiteur. Aucune réponse automatique n'est envoyée au visiteur : cette
   * route sans connexion ne doit pas pouvoir servir à inonder la boîte de quelqu'un d'autre. 503 quand l'envoi d'emails n'est pas
   * configuré : le site propose alors d'écrire par sa messagerie.
   */
  @Post('contact')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @ApiOperation({ summary: 'Envoie le message du formulaire de contact à l’équipe (503 si les emails ne sont pas configurés)' })
  async contact(@Body() body: ContactMessageDto) {
    if (body.website) return { sent: true }; // robot : on fait comme si, sans rien envoyer
    const s = await this.settings.get();
    const to = s.supportEmail || process.env.CONTACT_EMAIL || 'contact@inovexa-erp.com';
    const oneLine = (v: string) => String(v).replace(/[\r\n]+/g, ' ').trim();
    const esc = (v: string) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
    // Champs d'une seule ligne : un retour à la ligne glissé dans un nom ne doit pas fabriquer de fausses lignes dans le message.
    const rows: Array<[string, string]> = ([
      ['Prénom', body.firstName], ['Nom', body.lastName], ['Société', body.company], ['Email', body.email],
      ['Téléphone', body.phone || '-'], ['Taille', body.size || '-'], ['Langue du site', body.language || '-'],
    ] as Array<[string, string]>).map(([k, v]) => [k, oneLine(v)]);
    const text = `${rows.map(([k, v]) => `${k} : ${v}`).join('\n')}\n\n${body.message || '(pas de message)'}\n`;
    const html = `<table cellpadding="4" style="font-family:sans-serif;font-size:14px">${rows.map(([k, v]) => `<tr><td><b>${k}</b></td><td>${esc(v)}</td></tr>`).join('')}</table><p style="font-family:sans-serif;font-size:14px;white-space:pre-wrap">${esc(body.message || '(pas de message)')}</p>`;
    await this.mail.send({ to, subject: oneLine(`[Contact du site] ${body.company} — ${body.firstName} ${body.lastName}`), text, html, replyTo: body.email });
    return { sent: true };
  }

  @Get('config')
  @ApiOperation({ summary: 'Durée de l’essai, devise, contacts, identifiants Google et Apple (s’ils sont configurés)' })
  async config() {
    const s = await this.settings.get();
    const online = this.subscriptions.onlinePayment(s);
    // Le paiement se fait en ligne (Paddle, code « card ») ; les moyens hors ligne ne s'ajoutent que si l'administrateur les a activés.
    const offline = s.manualPayments ? (s.paymentMethods?.length ? s.paymentMethods : ['bank_transfer']) : [];
    return {
      trialHours: s.trialHours, currency: s.currency, vatRate: s.vatRate,
      // true = un code à 6 chiffres est envoyé par email à l'inscription, et demandé avant d'ouvrir l'ERP.
      requireEmailVerification: this.settings.verificationRequired(s),
      supportEmail: s.supportEmail, supportPhone: s.supportPhone, supportWhatsapp: s.supportWhatsapp,
      googleClientId: this.settings.googleClientId(), appleClientId: this.settings.appleClientId(), modules: MODULE_KEYS,
      paymentMethods: Array.from(new Set([...online.methods, ...offline])),
      onlinePayment: online.enabled,
    };
  }

  @Get('plans')
  @ApiOperation({ summary: 'Formules publiées (prix hors taxes ; null = sur devis)' })
  async plans() {
    const s = await this.settings.get();
    return { currency: s.currency, vatRate: s.vatRate, trialHours: s.trialHours, plans: await this.subscriptions.plans('public') };
  }

  @Get('sectors')
  sectorsList() {
    return this.sectors.list('public');
  }

  @Get('sectors/:code')
  @ApiOperation({ summary: 'Catalogue de suggestions d’un secteur (valeurs indicatives)' })
  sector(@Param('code') code: string) {
    return this.sectors.detail(String(code).toLowerCase(), 'public');
  }

  @Get('service-offers')
  offers(@Query('sector') sector?: string) {
    return this.sectors.offers('public', sector || null);
  }
}

// ═════════════════════════════ Abonnement de la société connectée ═════════════════════════════

/** Accessible même quand le compte est bloqué (essai terminé, suspension) : voir isAllowedWhenBlocked. */
@ApiTags('Abonnement')
@ApiBearerAuth()
@Controller('billing')
@UseGuards(JwtAuthGuard)
export class BillingController {
  constructor(
    private readonly settings: SaasSettingsService,
    private readonly subscriptions: SubscriptionService,
    private readonly sectors: SectorsService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(SubscriptionPayment) private readonly paymentRows: Repository<SubscriptionPayment>,
    private readonly mail: MailService,
    private readonly paddle: PaddleBillingService,
  ) {}

  /** Seul le propriétaire du compte engage la société (paiement, résiliation). */
  private assertOwner(req: any) {
    if (req.user.isTeamMember || req.user.role !== 'client') throw new ForbiddenException('Seul le propriétaire du compte gère l’abonnement.');
  }

  @Get('subscription')
  @ApiOperation({ summary: 'État du compte, temps d’essai restant (horloge du serveur), formule, paiement en ligne' })
  async subscription(@Request() req: any) {
    const s = await this.settings.get();
    // Rien n'est relu chez le prestataire ici : un paiement Paddle n'est validé que par la notification signée de Paddle.
    const owner = await this.subscriptions.owner(req.user.userId);
    const payments = await this.subscriptions.paymentsOf(owner.id);
    const teamCount = await this.users.count({ where: { ownerId: owner.id, isActive: true } });
    const plans = await this.subscriptions.plans('public');
    const online = this.subscriptions.onlinePayment(s);
    return {
      account: this.subscriptions.view(owner, s),
      company: { name: owner.companyName, email: owner.email },
      plan: plans.find((p) => p.code === owner.planCode) || null,
      users: { used: 1 + teamCount, limit: owner.userLimit ?? null },
      modules: effectiveModules(owner.modules, await this.subscriptions.allowedModules(owner.planCode)),
      pendingPayment: payments.find((p) => p.status === 'pending') || null,
      // Paiement par carte encore ouvert (à reprendre plutôt que d'en ouvrir un autre).
      checkout: await this.subscriptions.openCheckout(owner.id),
      payment: {
        currency: s.currency, vatRate: s.vatRate,
        // Paiement en ligne (Paddle) : l'accès s'ouvre tout seul dès que Paddle confirme l'encaissement (notification signée).
        // charge : toujours null (Paddle débite dans la devise des formules) ; la clé est gardée pour le site.
        online: { enabled: online.enabled, provider: online.provider, test: online.mode === 'sandbox', methods: online.methods, charge: online.charge, paddle: online.paddle },
        onlinePayment: online.enabled,
        // Paiement hors ligne (virement, chèque…) : seulement si l'administrateur l'a activé ; il le valide alors lui-même.
        manual: s.manualPayments === true,
        instructions: s.manualPayments ? s.paymentInstructions : null,
        methods: s.manualPayments ? (s.paymentMethods?.length ? s.paymentMethods : ['bank_transfer']) : [],
        link: s.manualPayments ? s.paymentLink || null : null,
      },
      support: { email: s.supportEmail, phone: s.supportPhone, whatsapp: s.supportWhatsapp },
      // Renouvellement automatique par Paddle : état, prochaine échéance, résiliation programmée (null si aucun).
      renewal: await this.paddle.summary(owner.id),
      canManage: !req.user.isTeamMember,
      // Sans serveur d'envoi, proposer « renvoyer le code » ne mènerait nulle part.
      emailEnabled: this.mail.isConfigured(),
    };
  }

  @Post('checkout')
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Ouvre un paiement en ligne (Paddle) pour une formule : renvoie l’identifiant de la transaction à passer à la fenêtre de paiement' })
  checkout(@Request() req: any, @Body() body: any) {
    this.assertOwner(req);
    if (!body?.planCode) throw new BadRequestException('Formule requise.');
    // Le serveur crée la transaction Paddle et ne renvoie que son identifiant ; le prix n'est jamais lu dans la requête.
    return this.paddle.startCheckout(req.user.userId, { planCode: body.planCode, billingCycle: body.billingCycle }, { actorId: actorId(req) });
  }

  @Post('checkout/:id/verify')
  @HttpCode(200)
  @Throttle({ default: { limit: 120, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Quand la fenêtre de paiement se referme : état ENREGISTRÉ du paiement (aucun prestataire n’est appelé, rien n’est activé ici)' })
  async verifyCheckout(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    // Seul l'état enregistré est renvoyé. Paddle : il ne passe à « paid » qu'à la notification signée. Paiement en ligne
    // d'un ancien prestataire (historique) : payé s'il avait été validé, sinon refermé — il ne peut plus être confirmé.
    // (Une déclaration hors ligne n'est pas un paiement en ligne : « unknown », comme un paiement d'une autre société.)
    const row = await this.paymentRows.findOne({ where: { id, userId: req.user.userId } });
    const out: { status: 'paid' | 'pending' | 'expired' | 'unknown'; payment: SubscriptionPayment | null } =
      row?.provider === PADDLE_PROVIDER ? await this.paddle.localStatus(id, req.user.userId)
      : !row || row.provider === 'manual' ? { status: 'unknown', payment: null }
      : { status: row.status === 'validated' ? 'paid' : 'expired', payment: row };
    const p = out.payment;
    return {
      status: out.status,
      payment: p ? { id: p.id, status: p.status, planName: p.planName, billingCycle: p.billingCycle, amountTTC: p.amountTTC, currency: p.currency, chargedAmount: p.chargedAmount ?? null, chargedCurrency: p.chargedCurrency ?? null, receiptNumber: p.receiptNumber, periodEnd: p.periodEnd } : null,
      account: this.subscriptions.view(await this.subscriptions.owner(req.user.userId), await this.settings.get()),
    };
  }

  // ── Secteur et modules : le client choisit lui-même ──

  @Get('modules')
  @ApiOperation({ summary: 'Secteur, modules ouverts, modules inclus dans la formule et modules conseillés pour le secteur' })
  modules(@Request() req: any) {
    return this.subscriptions.modulesView(req.user.userId);
  }

  @Put('modules')
  @ApiOperation({ summary: 'Le propriétaire ouvre ou ferme ses modules (dans la limite de sa formule)' })
  setModules(@Request() req: any, @Body() body: any) {
    this.assertOwner(req);
    return this.subscriptions.setModules(req.user.userId, body?.modules, actorId(req));
  }

  @Put('sector')
  @ApiOperation({ summary: 'Le propriétaire change de secteur d’activité (applyModules = true : reprend les modules conseillés)' })
  setSector(@Request() req: any, @Body() body: any) {
    this.assertOwner(req);
    return this.subscriptions.setSector(req.user.userId, body?.sector, body?.applyModules === true, actorId(req));
  }

  @Get('plans')
  async plans() {
    const s = await this.settings.get();
    return { currency: s.currency, vatRate: s.vatRate, plans: await this.subscriptions.plans('public') };
  }

  @Get('payments')
  payments(@Request() req: any) {
    return this.subscriptions.paymentsOf(req.user.userId);
  }

  @Post('payments')
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Déclare un paiement hors ligne à faire valider par l’administrateur (403 si les paiements hors ligne ne sont pas activés)' })
  declare(@Request() req: any, @Body() body: any) {
    this.assertOwner(req);
    if (!body?.planCode || !(PAYMENT_METHODS as readonly string[]).includes(body?.method)) throw new BadRequestException('Formule et moyen de paiement requis.');
    return this.subscriptions.declarePayment(req.user.userId, body, { role: 'client', actorId: actorId(req) });
  }

  @Delete('payments/:id')
  cancelPayment(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    this.assertOwner(req);
    return this.subscriptions.cancelOwnPayment(req.user.userId, id);
  }

  @Get('payments/:id/receipt')
  receipt(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.subscriptions.receipt(req.user.userId, id);
  }

  @Post('cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Résilie l’abonnement (mot de passe requis). Les données sont conservées.' })
  async cancel(@Request() req: any, @Body() body: any) {
    this.assertOwner(req);
    const owner = await this.subscriptions.owner(req.user.userId);
    if (!(await bcrypt.compare(String(body?.password || ''), owner.password))) throw new ForbiddenException('Mot de passe incorrect.');
    // Abonnement renouvelé automatiquement par Paddle : on arrête le renouvellement (plus aucun prélèvement) et l'accès
    // reste ouvert jusqu'à la fin de la période déjà payée. Sans abonnement Paddle, la résiliation est immédiate, comme avant.
    const stopped = await this.paddle.stopRenewal(owner.id, actorId(req));
    if (stopped.stopped) return { ...this.subscriptions.view(await this.subscriptions.owner(owner.id), await this.settings.get()), renewalStopped: true };
    return this.subscriptions.cancel(owner.id, body?.reason, actorId(req));
  }

  @Get('suggestions')
  @ApiOperation({ summary: 'Suggestions du secteur de la société (ou d’un autre secteur avec ?sector=)' })
  async suggestions(@Request() req: any, @Query('sector') sector?: string) {
    const owner = await this.subscriptions.owner(req.user.userId);
    const list = await this.sectors.list('public');
    const code = (sector || owner.sector || list[0]?.code || '').toLowerCase();
    return { sectors: list.map((s) => ({ code: s.code, name: s.name, nameEn: s.nameEn, itemCount: s.itemCount })), current: code, ...(code ? await this.sectors.detail(code, 'public') : {}) };
  }
}

/** Copie de suggestions dans les produits de la société : c'est une écriture dans l'ERP, donc fermée aux comptes bloqués. */
@ApiTags('Suggestions par secteur')
@ApiBearerAuth()
@Controller('products/suggestions')
@UseGuards(JwtAuthGuard)
export class SuggestionsController {
  constructor(private readonly sectors: SectorsService) {}

  @Post('import')
  @ApiOperation({ summary: 'Crée dans la société les produits correspondant aux suggestions choisies' })
  import(@Request() req: any, @Body() body: any) {
    return this.sectors.importToCompany(req.user.userId, body);
  }
}

// ═════════════════════════════ Administration de la plateforme ═════════════════════════════

@ApiTags('Administration plateforme')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminSaasController {
  constructor(
    private readonly settings: SaasSettingsService,
    private readonly subscriptions: SubscriptionService,
    private readonly sectors: SectorsService,
    @InjectRepository(AuditLog) private readonly audit: Repository<AuditLog>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly mail: MailService,
    private readonly auth: AuthService,
    private readonly audits: AuditService,
    private readonly paddleGateway: PaddleGatewayService,
    private readonly paddle: PaddleBillingService,
    @InjectRepository(SubscriptionPayment) private readonly paymentRows: Repository<SubscriptionPayment>,
  ) {}

  /** Prestataire enregistré sur un paiement (« paddle », « manual », ou un ancien prestataire) ; null si le paiement n'existe pas. */
  private async providerOf(id: number): Promise<string | null> {
    const row = await this.paymentRows.findOne({ where: { id }, select: ['id', 'provider'] });
    return row ? row.provider : null;
  }

  // ── Tableau de bord ──
  @Get('overview')
  @ApiOperation({ summary: 'Indicateurs SaaS calculés sur les comptes et les paiements validés (?from=&to=)' })
  overview(@Query('from') from?: string, @Query('to') to?: string) {
    return this.subscriptions.overview({ from, to });
  }

  // ── Comptes ──
  @Get('accounts')
  accounts(@Query() q: any) {
    return this.subscriptions.accounts({ q: q.q, status: q.status, sector: q.sector, plan: q.plan, source: q.source, sort: q.sort, limit: Number(q.limit) || undefined, offset: Number(q.offset) || undefined });
  }

  @Get('accounts/:id')
  account(@Param('id', ParseIntPipe) id: number) {
    return this.subscriptions.accountDetail(id);
  }

  @Post('accounts/:id/activate') @HttpCode(200)
  activate(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.subscriptions.activate(id, body || {}, actorId(req));
  }

  @Post('accounts/:id/suspend') @HttpCode(200)
  async suspend(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    const view = await this.subscriptions.suspend(id, body?.reason, actorId(req));
    // Un compte suspendu ne doit plus être prélevé : les prélèvements Paddle sont mis en pause à la prochaine échéance.
    const sync = await this.paddle.syncAdminAction(id, 'suspend', actorId(req));
    return sync?.warning ? { ...view, warning: sync.warning } : view;
  }

  @Post('accounts/:id/reactivate') @HttpCode(200)
  async reactivate(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    const view = await this.subscriptions.reactivate(id, actorId(req));
    const sync = await this.paddle.syncAdminAction(id, 'reactivate', actorId(req));
    return sync?.warning ? { ...view, warning: sync.warning } : view;
  }

  @Post('accounts/:id/cancel') @HttpCode(200)
  async cancel(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    const view = await this.subscriptions.cancel(id, body?.reason, actorId(req));
    // Compte résilié par l'administrateur : l'abonnement Paddle est arrêté tout de suite (plus aucun prélèvement).
    const sync = await this.paddle.syncAdminAction(id, 'cancel', actorId(req));
    return sync?.warning ? { ...view, warning: sync.warning } : view;
  }

  @Post('accounts/:id/extend-trial') @HttpCode(200)
  extendTrial(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.subscriptions.extendTrial(id, Number(body?.hours), actorId(req));
  }

  @Post('accounts/:id/verify-email') @HttpCode(200)
  @ApiOperation({ summary: 'Confirme l’adresse email du compte à la place du client (vérification manuelle, journalisée)' })
  verifyEmail(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.auth.adminMarkEmailVerified(id, { id: actorId(req), email: req.user.email }, (req.ip || '').toString());
  }

  @Post('accounts/:id/reset-2fa') @HttpCode(200)
  @ApiOperation({ summary: 'Réinitialise la double authentification d’un client qui a perdu son téléphone (sessions fermées, client prévenu, journalisé)' })
  resetTwoFactor(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.auth.adminResetTwoFactor(id, { id: actorId(req), email: req.user.email }, (req.ip || '').toString());
  }

  @Post('accounts/:id/resend-verification') @HttpCode(200)
  @ApiOperation({ summary: 'Renvoie un code de vérification à l’adresse du compte (sans délai d’attente)' })
  resendVerification(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.auth.adminSendVerificationCode(id, { id: actorId(req), email: req.user.email }, body?.language, (req.ip || '').toString());
  }

  @Patch('accounts/:id/subscription')
  updateSubscription(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.subscriptions.updateSubscription(id, body || {}, actorId(req));
  }

  // ── Formules ──
  @Get('plans') plans() { return this.subscriptions.plans('all'); }
  @Post('plans') createPlan(@Body() body: any) { return this.subscriptions.createPlan(body || {}); }
  @Patch('plans/:id') updatePlan(@Param('id', ParseIntPipe) id: number, @Body() body: any) { return this.subscriptions.updatePlan(id, body || {}); }
  @Delete('plans/:id') deletePlan(@Param('id', ParseIntPipe) id: number) { return this.subscriptions.deletePlan(id); }

  // ── Réglages ──
  @Get('settings')
  async getSettings() {
    const s = await this.settings.get(true);
    return {
      ...s, googleConfigured: !!this.settings.googleClientId(), appleConfigured: !!this.settings.appleClientId(),
      mailConfigured: this.mail.isConfigured(), paymentMethodOptions: PAYMENT_METHODS, moduleKeys: MODULE_KEYS,
      // Paiement en ligne (Paddle) : configuré par les variables d'environnement du serveur, jamais depuis cette page.
      onlinePayment: this.subscriptions.onlinePayment(s),
      // Le code de vérification n'est réellement demandé que si l'envoi d'emails fonctionne.
      emailVerificationActive: this.settings.verificationRequired(s),
    };
  }

  @Put('settings')
  updateSettings(@Body() body: any) {
    return this.settings.update(body || {});
  }

  // ── Paiements ──
  @Get('payments')
  payments(@Query() q: any) {
    return this.subscriptions.adminPayments({ status: q.status, userId: Number(q.userId) || undefined, limit: Number(q.limit) || undefined, offset: Number(q.offset) || undefined });
  }

  @Post('payments')
  @ApiOperation({ summary: 'Saisit un paiement reçu hors ligne pour un compte (cas exceptionnel) ; validé tout de suite sauf validate = false' })
  async recordPayment(@Request() req: any, @Body() body: any) {
    const ownerId = Number(body?.userId);
    if (!Number.isInteger(ownerId)) throw new BadRequestException('Compte requis.');
    const payment = await this.subscriptions.declarePayment(ownerId, body, { role: 'admin', actorId: actorId(req) });
    return body?.validate === false ? payment : this.subscriptions.validatePayment(payment.id, actorId(req));
  }

  @Post('payments/:id/validate') @HttpCode(200)
  validatePayment(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.subscriptions.validatePayment(id, actorId(req));
  }

  @Post('payments/:id/reject') @HttpCode(200)
  rejectPayment(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.subscriptions.rejectPayment(id, body?.reason, actorId(req));
  }

  @Get('payments/:id/receipt')
  receipt(@Param('id', ParseIntPipe) id: number) {
    return this.subscriptions.receipt(null, id);
  }

  @Post('payments/:id/recheck') @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Paiement Paddle : redemande à Paddle les notifications non livrées, puis renvoie l’état connu (409 pour un paiement hors ligne ou d’un ancien prestataire)' })
  async recheckPayment(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    const provider = await this.providerOf(id);
    if (provider === null) throw new NotFoundException('Paiement introuvable');
    if (provider === 'manual') throw new ConflictException('Ce paiement a été déclaré hors ligne : il n’y a rien à relire chez un prestataire.');
    // Paiement historique : son prestataire n'est plus interrogé. L'état enregistré reste celui de l'historique.
    if (provider !== PADDLE_PROVIDER) throw new ConflictException(`Ce paiement a été fait par un ancien prestataire (${provider}) qui n’est plus actif : il ne peut plus être relu. Son état enregistré reste consultable dans l’historique.`);
    // On redemande à Paddle les notifications non livrées (l'accès ne s'ouvre toujours que par une notification signée).
    return this.paddle.recheck(id, actorId(req));
  }

  @Post('payments/:id/refund') @HttpCode(200)
  @ApiOperation({ summary: 'Rembourse un paiement validé. Paddle : demandé à Paddle, effectif à sa confirmation. Hors ligne ou historique : marqué remboursé ici, la période qu’il avait ouverte est retirée' })
  async refundPayment(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    // Paddle : le remboursement est demandé à Paddle ; l'abonnement n'est modifié qu'à sa confirmation (notification signée).
    if ((await this.providerOf(id)) === PADDLE_PROVIDER) return this.paddle.requestRefund(id, body?.reason, actorId(req));
    // Paiement hors ligne, ou paiement historique d'un ancien prestataire : remboursement local (l'argent se rend en dehors de l'ERP).
    return this.subscriptions.refundPayment(id, body?.reason, actorId(req));
  }

  // ── Paiement en ligne : mise en production ──
  @Get('online-payment')
  @ApiOperation({ summary: 'Liste de contrôle du paiement en ligne (Paddle), sans appeler Paddle' })
  async onlinePaymentStatus() {
    return this.paddle.readiness(await this.settings.get());
  }

  @Get('security')
  @ApiOperation({ summary: 'Contrôles de sécurité de la configuration du serveur (jamais de secret dans la réponse)' })
  async security() {
    const checks = securityChecks(await buildSecurityFacts({ mail: this.mail, paddle: this.paddleGateway, users: this.users }));
    return { ...securitySummary(checks), production: process.env.NODE_ENV === 'production', checks };
  }

  @Post('online-payment/test') @HttpCode(200)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @ApiOperation({ summary: 'Teste la connexion à Paddle : la clé d’API du bac à sable est-elle acceptée ? (aucun paiement n’est ouvert)' })
  async onlinePaymentTest(@Request() req: any) {
    const probe = await this.paddleGateway.probe();
    await this.audits.record({ userId: actorId(req), actorId: actorId(req), actorEmail: req.user.email, action: 'paddle_test', entity: 'admin', ip: (req.ip || '').toString(), status: 200, details: { keyAccepted: probe.keyAccepted, mode: 'sandbox' } });
    // checkoutAccepted : clé gardée pour le site, toujours null (aucun paiement de test n'est ouvert).
    return { provider: PADDLE_PROVIDER, mode: 'sandbox', checkoutAccepted: null, ...probe };
  }

  // ── Secteurs, suggestions, prestations ──
  @Get('sectors') sectorsList() { return this.sectors.list('all'); }
  @Get('sectors/:code/detail') sectorDetail(@Param('code') code: string) { return this.sectors.detail(code, 'all'); }
  @Post('sectors') createSector(@Body() body: any) { return this.sectors.createSector(body || {}); }
  @Patch('sectors/:id') updateSector(@Param('id', ParseIntPipe) id: number, @Body() body: any) { return this.sectors.updateSector(id, body || {}); }
  @Delete('sectors/:id') deleteSector(@Param('id', ParseIntPipe) id: number) { return this.sectors.deleteSector(id); }

  @Post('sectors/:id/categories') createCategory(@Param('id', ParseIntPipe) id: number, @Body() body: any) { return this.sectors.saveCategory(id, null, body || {}); }
  @Patch('sectors/:id/categories/:catId')
  updateCategory(@Param('id', ParseIntPipe) id: number, @Param('catId', ParseIntPipe) catId: number, @Body() body: any) { return this.sectors.saveCategory(id, catId, body || {}); }
  @Delete('sectors/:id/categories/:catId')
  deleteCategory(@Param('id', ParseIntPipe) id: number, @Param('catId', ParseIntPipe) catId: number) { return this.sectors.deleteCategory(id, catId); }

  @Post('sectors/:id/items') createItem(@Param('id', ParseIntPipe) id: number, @Body() body: any) { return this.sectors.saveItem(id, null, body || {}); }
  @Patch('sectors/:id/items/:itemId')
  updateItem(@Param('id', ParseIntPipe) id: number, @Param('itemId', ParseIntPipe) itemId: number, @Body() body: any) { return this.sectors.saveItem(id, itemId, body || {}); }
  @Delete('sectors/:id/items/:itemId')
  deleteItem(@Param('id', ParseIntPipe) id: number, @Param('itemId', ParseIntPipe) itemId: number) { return this.sectors.deleteItem(id, itemId); }

  @Get('service-offers') offers() { return this.sectors.offers('all'); }
  @Post('service-offers') createOffer(@Body() body: any) { return this.sectors.saveOffer(null, body || {}); }
  @Patch('service-offers/:id') updateOffer(@Param('id', ParseIntPipe) id: number, @Body() body: any) { return this.sectors.saveOffer(id, body || {}); }
  @Delete('service-offers/:id') deleteOffer(@Param('id', ParseIntPipe) id: number) { return this.sectors.deleteOffer(id); }

  // ── Journal : ce que les administrateurs ont fait, et les changements d'état des comptes ──
  @Get('audit')
  @ApiOperation({ summary: 'Historique des actions des administrateurs et des événements de compte' })
  async auditLog(@Query() q: any) {
    const admins = await this.users.createQueryBuilder('u').select('u.id').where(`u.role IN ('admin','super_admin')`).getMany();
    const adminIds = admins.map((a) => a.id);
    const qb = this.audit.createQueryBuilder('a');
    qb.where('(a.entity IN (:...entities) OR a.actorId IN (:...adminIds))', { entities: ['account', 'subscription_payment', 'admin'], adminIds: adminIds.length ? adminIds : [0] });
    if (q.action) qb.andWhere('a.action = :action', { action: String(q.action) });
    if (q.userId) qb.andWhere('a.userId = :userId', { userId: Number(q.userId) });
    if (q.from) qb.andWhere('a.createdAt >= :from', { from: q.from });
    if (q.to) qb.andWhere('a.createdAt <= :to', { to: q.to });
    const limit = Math.min(Math.max(Number(q.limit) || 100, 1), 500);
    const offset = Math.max(Number(q.offset) || 0, 0);
    const [items, total] = await qb.orderBy('a.createdAt', 'DESC').addOrderBy('a.id', 'DESC').take(limit).skip(offset).getManyAndCount();
    return { total, limit, offset, items };
  }

  // ── Maintenance ──
  @Get('maintenance/mail')
  @ApiOperation({ summary: 'État de l’envoi d’emails : configuration (sans secret) et réponse du serveur SMTP' })
  mailStatus() { return this.mail.check(); }

  @Post('maintenance/test-email') @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Envoie un email de test (à l’administrateur, ou à `to`) pour vérifier le serveur d’envoi' })
  async testEmail(@Request() req: any, @Body() body: any) {
    const me = await this.users.findOne({ where: { id: actorId(req) } });
    const to = String(body?.to || me?.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to) || to.length > 190) throw new BadRequestException('Adresse email invalide.');
    let ok = true;
    let failure = '';
    try {
      await this.mail.send({ to, ...testMail(pickMailLang(body?.language, me?.language)) });
    } catch (e: any) {
      ok = false;
      failure = String(e?.message || e).slice(0, 300);
    }
    await this.audits.record({ userId: actorId(req), actorId: actorId(req), actorEmail: req.user.email, action: ok ? 'mail_test_sent' : 'mail_test_failed', entity: 'admin', ip: (req.ip || '').toString(), status: ok ? 200 : 502, details: { to, error: failure || undefined } });
    if (!ok) throw new BadGatewayException(`L’email de test n’a pas pu partir : ${failure}`);
    return { success: true, to };
  }

  @Post('maintenance/sweep') @HttpCode(200)
  @ApiOperation({ summary: 'Lance tout de suite le balayage : expirations, rappels, notifications Paddle non livrées, anciennes pages de paiement refermées' })
  sweep() { return this.subscriptions.sweep(); }

  @Post('maintenance/upgrade-catalog') @HttpCode(200)
  @ApiOperation({ summary: 'Reporte les nouveautés du contenu de départ (secteurs, modules, formules en brouillon) sans toucher aux réglages modifiés' })
  upgradeCatalog() { return this.settings.upgradeDefaults(); }
}
