import {
  BadGatewayException, BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Put, Query, Request, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { User } from '../users/entities/user.entity';
import { AuditLog } from '../../common/audit/audit-log.entity';
import { AuditService } from '../../common/audit/audit.service';
import { MailService } from '../../common/mail/mail.service';
import { pickMailLang, testMail } from '../../common/mail/auth-mails';
import { AuthService } from '../auth/auth.service';
import { AdminGuard } from './admin.guard';
import { ContactMessageDto } from './contact.dto';
import { SaasSettingsService } from './saas-settings.service';
import { AccountService } from './account.service';
import { AccountSetupService } from './account-setup.service';
import { SectorsService } from './sectors.service';
import { MODULE_KEYS, effectiveModules } from './account-access';
import { securityChecks, securitySummary } from '../../common/security/security-report';
import { buildSecurityFacts } from '../../common/security/security-facts';
import type { AuthedRequest } from '../../common/authed-request';
import { AccountsQuery, AuditLogQuery } from '../../common/query-dtos';
import { AccountSetupDto, ImportSuggestionsDto, PlatformSettingsDto, SetModulesDto, SetSectorDto, StatusReasonDto, TestEmailDto, VerificationLanguageDto } from './saas.dto';

const actorId = (req: AuthedRequest): number => req.user.actorId ?? req.user.userId;

// ═════════════════════════════ Site public (sans connexion) ═════════════════════════════

/** Données affichées sur le site public : configuration, secteurs, suggestions, prestations. Lecture seule. */
@ApiTags('Site public')
@Controller('public')
@Throttle({ default: { limit: 60, ttl: 60_000 } })
export class PublicController {
  constructor(
    private readonly settings: SaasSettingsService,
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
  @ApiOperation({ summary: 'Code de vérification, contacts, identifiant Google (s’il est configuré). L’ERP est gratuit.' })
  async config() {
    const s = await this.settings.get();
    return {
      // Inovexa ERP est gratuit et 100 % en ligne : aucun essai à durée limitée, aucun paiement.
      free: true,
      // true = un code à 6 chiffres est envoyé par email à l'inscription, et demandé avant d'ouvrir l'ERP.
      requireEmailVerification: this.settings.verificationRequired(s),
      supportEmail: s.supportEmail, supportPhone: s.supportPhone, supportWhatsapp: s.supportWhatsapp,
      googleClientId: this.settings.googleClientId(), modules: MODULE_KEYS,
    };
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

// ═════════════════════════════ Compte de la société connectée ═════════════════════════════

/** GET /account reste accessible quand le compte est fermé (suspension, fermeture) : voir isAllowedWhenBlocked. */
@ApiTags('Compte')
@ApiBearerAuth()
@Controller('account')
@UseGuards(JwtAuthGuard)
export class AccountController {
  constructor(
    private readonly settings: SaasSettingsService,
    private readonly accounts: AccountService,
    private readonly sectors: SectorsService,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly mail: MailService,
  ) {}

  /** Seul le propriétaire du compte engage la société (secteur, modules). */
  private assertOwner(req: AuthedRequest) {
    if (req.user.isTeamMember || req.user.role !== 'client') throw new ForbiddenException('Seul le propriétaire du compte modifie le secteur et les modules.');
  }

  @Get()
  @ApiOperation({ summary: 'État du compte (gratuit), société, équipe, modules ouverts, contacts du support' })
  async account(@Request() req: AuthedRequest) {
    const s = await this.settings.get();
    const owner = await this.accounts.owner(req.user.userId);
    const teamCount = await this.users.count({ where: { ownerId: owner.id, isActive: true } });
    return {
      account: this.accounts.view(owner, s, { isMember: req.user.isTeamMember }),
      company: { name: owner.companyName, email: owner.email },
      users: { used: 1 + teamCount },
      modules: effectiveModules(owner.modules),
      support: { email: s.supportEmail, phone: s.supportPhone, whatsapp: s.supportWhatsapp },
      canManage: !req.user.isTeamMember,
      // Sans serveur d'envoi, proposer « saisir mon code » ne mènerait nulle part.
      emailEnabled: this.mail.isConfigured(),
    };
  }

  // ── Secteur et modules : le client choisit lui-même, tous les modules sont gratuits ──

  @Get('modules')
  @ApiOperation({ summary: 'Secteur, modules ouverts et modules conseillés pour le secteur' })
  modules(@Request() req: AuthedRequest) {
    return this.accounts.modulesView(req.user.userId);
  }

  @Put('modules')
  @ApiOperation({ summary: 'Le propriétaire ouvre ou ferme ses modules' })
  setModules(@Request() req: AuthedRequest, @Body() body: SetModulesDto) {
    this.assertOwner(req);
    return this.accounts.setModules(req.user.userId, body.modules, actorId(req));
  }

  @Put('sector')
  @ApiOperation({ summary: 'Le propriétaire change de secteur d’activité (applyModules = true : reprend les modules conseillés)' })
  setSector(@Request() req: AuthedRequest, @Body() body: SetSectorDto) {
    this.assertOwner(req);
    return this.accounts.setSector(req.user.userId, body.sector, body.applyModules === true, actorId(req));
  }

  @Get('suggestions')
  @ApiOperation({ summary: 'Suggestions du secteur de la société (ou d’un autre secteur avec ?sector=)' })
  async suggestions(@Request() req: AuthedRequest, @Query('sector') sector?: string) {
    const owner = await this.accounts.owner(req.user.userId);
    const list = await this.sectors.list('public');
    const code = (sector || owner.sector || list[0]?.code || '').toLowerCase();
    return { sectors: list.map((s) => ({ code: s.code, name: s.name, nameEn: s.nameEn, itemCount: s.itemCount })), current: code, ...(code ? await this.sectors.detail(code, 'public') : {}) };
  }
}

/**
 * Assistant de configuration d'un nouveau compte (profil, société, secteur) : l'inscription ne demande plus que l'email et le mot de
 * passe, le reste se renseigne ici, une seule fois — voir account-setup.ts. Réservé au propriétaire du compte.
 */
@ApiTags('Compte')
@ApiBearerAuth()
@Controller('account/setup')
@UseGuards(JwtAuthGuard)
export class AccountSetupController {
  constructor(private readonly setup: AccountSetupService) {}

  @Get()
  @ApiOperation({ summary: 'Assistant de configuration : état (required) et valeurs déjà connues du profil, de la société et du secteur' })
  view(@Request() req: AuthedRequest) {
    return this.setup.view(req.user.userId, { isMember: req.user.isTeamMember });
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Termine la configuration : profil, société et secteur sont enregistrés ensemble (une seule fois ; 409 si elle est déjà terminée)' })
  complete(@Request() req: AuthedRequest, @Body() body: AccountSetupDto) {
    if (req.user.isTeamMember || req.user.role !== 'client') throw new ForbiddenException('Seul le propriétaire du compte peut le configurer.');
    return this.setup.complete(req.user.userId, body, actorId(req), (req.ip || '').toString());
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
  import(@Request() req: AuthedRequest, @Body() body: ImportSuggestionsDto) {
    return this.sectors.importToCompany(req.user.userId, body as { itemIds?: number[]; overrides?: Record<string, { price?: number }> });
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
    private readonly accounts: AccountService,
    private readonly sectors: SectorsService,
    @InjectRepository(AuditLog) private readonly audit: Repository<AuditLog>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly mail: MailService,
    private readonly auth: AuthService,
    private readonly audits: AuditService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  // ── Tableau de bord ──
  @Get('overview')
  @ApiOperation({ summary: 'Indicateurs de la plateforme calculés sur les comptes (?from=&to=)' })
  overview(@Query('from') from?: string, @Query('to') to?: string) {
    return this.accounts.overview({ from, to });
  }

  // ── Comptes ──
  @Get('accounts')
  list(@Query() q: AccountsQuery) {
    return this.accounts.accounts({ q: q.q, status: q.status, sector: q.sector, source: q.source, sort: q.sort, limit: Number(q.limit) || undefined, offset: Number(q.offset) || undefined });
  }

  @Get('accounts/:id')
  account(@Param('id', ParseIntPipe) id: number) {
    return this.accounts.accountDetail(id);
  }

  @Post('accounts/:id/suspend') @HttpCode(200)
  suspend(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: StatusReasonDto) {
    return this.accounts.suspend(id, body.reason, actorId(req));
  }

  @Post('accounts/:id/reactivate') @HttpCode(200)
  reactivate(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.accounts.reactivate(id, actorId(req));
  }

  @Post('accounts/:id/close') @HttpCode(200)
  @ApiOperation({ summary: 'Ferme un compte (l’ERP se ferme, les données sont conservées ; « reactivate » le rouvre)' })
  close(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: StatusReasonDto) {
    return this.accounts.close(id, body.reason, actorId(req));
  }

  @Post('accounts/:id/verify-email') @HttpCode(200)
  @ApiOperation({ summary: 'Confirme l’adresse email du compte à la place du client (vérification manuelle, journalisée)' })
  verifyEmail(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.auth.adminMarkEmailVerified(id, { id: actorId(req), email: req.user.email }, (req.ip || '').toString());
  }

  @Post('accounts/:id/reset-2fa') @HttpCode(200)
  @ApiOperation({ summary: 'Réinitialise la double authentification d’un client qui a perdu son téléphone (sessions fermées, client prévenu, journalisé)' })
  resetTwoFactor(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.auth.adminResetTwoFactor(id, { id: actorId(req), email: req.user.email }, (req.ip || '').toString());
  }

  @Post('accounts/:id/resend-verification') @HttpCode(200)
  @ApiOperation({ summary: 'Renvoie un code de vérification à l’adresse du compte (sans délai d’attente)' })
  resendVerification(@Request() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: VerificationLanguageDto) {
    return this.auth.adminSendVerificationCode(id, { id: actorId(req), email: req.user.email }, body.language, (req.ip || '').toString());
  }

  // ── Réglages ──
  @Get('settings')
  async getSettings() {
    const s = await this.settings.get(true);
    return {
      requireEmailVerification: s.requireEmailVerification,
      supportEmail: s.supportEmail, supportPhone: s.supportPhone, supportWhatsapp: s.supportWhatsapp,
      catalogVersion: s.catalogVersion, updatedAt: s.updatedAt,
      googleConfigured: !!this.settings.googleClientId(), mailConfigured: this.mail.isConfigured(), moduleKeys: MODULE_KEYS,
      // Le code de vérification n'est réellement demandé que si l'envoi d'emails fonctionne.
      emailVerificationActive: this.settings.verificationRequired(s),
    };
  }

  @Put('settings')
  async updateSettings(@Body() body: PlatformSettingsDto) {
    await this.settings.update(body);
    return this.getSettings();
  }

  @Get('security')
  @ApiOperation({ summary: 'Contrôles de sécurité de la configuration du serveur (jamais de secret dans la réponse)' })
  async security() {
    const checks = securityChecks(await buildSecurityFacts({ mail: this.mail, users: this.users, db: this.ds }));
    return { ...securitySummary(checks), production: process.env.NODE_ENV === 'production', checks };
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
  async auditLog(@Query() q: AuditLogQuery) {
    const admins = await this.users.createQueryBuilder('u').select('u.id').where(`u.role IN ('admin','super_admin')`).getMany();
    const adminIds = admins.map((a) => a.id);
    const qb = this.audit.createQueryBuilder('a');
    qb.where('(a.entity IN (:...entities) OR a.actorId IN (:...adminIds))', { entities: ['account', 'admin'], adminIds: adminIds.length ? adminIds : [0] });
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
  async testEmail(@Request() req: AuthedRequest, @Body() body: TestEmailDto) {
    const me = await this.users.findOne({ where: { id: actorId(req) } });
    const to = String(body.to || me?.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to) || to.length > 190) throw new BadRequestException('Adresse email invalide.');
    let ok = true;
    let failure = '';
    try {
      await this.mail.send({ to, ...testMail(pickMailLang(body.language, me?.language)) });
    } catch (e: any) {
      ok = false;
      failure = String(e?.message || e).slice(0, 300);
    }
    await this.audits.record({ userId: actorId(req), actorId: actorId(req), actorEmail: req.user.email, action: ok ? 'mail_test_sent' : 'mail_test_failed', entity: 'admin', ip: (req.ip || '').toString(), status: ok ? 200 : 502, details: { to, error: failure || undefined } });
    if (!ok) throw new BadGatewayException(`L’email de test n’a pas pu partir : ${failure}`);
    return { success: true, to };
  }

  @Post('maintenance/upgrade-catalog') @HttpCode(200)
  @ApiOperation({ summary: 'Reporte les nouveautés du contenu de départ (secteurs, modules) sans toucher aux réglages modifiés' })
  upgradeCatalog() { return this.settings.upgradeDefaults(); }
}
