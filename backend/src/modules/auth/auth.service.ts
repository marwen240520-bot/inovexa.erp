import { Injectable, UnauthorizedException, ConflictException, HttpException, HttpStatus, BadRequestException, ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import * as QRCode from 'qrcode';
import { User } from '../users/entities/user.entity';
import { MailService } from '../../common/mail/mail.service';
import { emailChangedMail, passwordResetMail, pickMailLang, securityNoticeMail, verificationCodeMail, type SecurityNotice } from '../../common/mail/auth-mails';
import { AuditService } from '../../common/audit/audit.service';
import { generateSecret, otpauthUrl, verifyTotp } from '../../common/totp';
import { PermissionsService } from './permissions.service';
import { SaasSettingsService } from '../saas/saas-settings.service';
import { AccountService } from '../saas/account.service';
import { effectiveModules, isPlatformAdmin } from '../saas/account-access';
import { isCompleteSignup, provisionalName } from '../saas/account-setup';
import { Sector } from '../saas/entities/sector.entity';
import { CompanyService } from '../company/company.service';
import { validateTaxId } from '../../common/fiscal';
import { defaultCurrencyFor, isCountryCode, isCurrencyCode } from '../../common/countries';
import { normalizePhone } from '../../common/phone';
import { verifyGoogleIdToken, type GoogleIdentity } from './google-verifier';
import type { GoogleAuthDto, RegisterDto } from './dto/register.dto';
import { JWT_SECRET } from './jwt.strategy';
import { frontendUrl } from '../../common/origins';
import { LoginThrottleService } from '../../common/security/login-throttle.service';
import { PASSWORD_MESSAGES, passwordProblem } from '../../common/security/passwords';

/**
 * 8 caractères minimum, une lettre et un chiffre ; ni un des mots de passe les plus répandus, ni l'adresse email du compte
 * (voir common/security/passwords.ts). `email` : l'adresse du compte, quand on la connaît.
 */
export function assertStrongPassword(password: string, email?: string | null) {
  const problem = passwordProblem(password, { email });
  if (problem) throw new BadRequestException(PASSWORD_MESSAGES[problem]);
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

// ───────────── Code de vérification de l'adresse email ─────────────
/** Durée de validité d'un code. */
export const EMAIL_CODE_MINUTES = 15;
/** Essais permis sur un même code : au-delà, il faut en demander un nouveau. */
export const EMAIL_CODE_MAX_ATTEMPTS = 5;
/** Délai entre deux envois. */
export const EMAIL_CODE_RESEND_SECONDS = 60;
/**
 * Empreinte du code gardée en base. Un code n'a que 6 chiffres : elle est calculée avec la clé du serveur (HMAC),
 * pour qu'une copie de la base ne permette pas de retrouver les codes en les essayant tous.
 */
const emailCodeHash = (userId: number, code: string) => createHmac('sha256', JWT_SECRET).update(`email-code:${userId}:${code}`).digest('hex');

@Injectable()
export class AuthService {
  // Hash factice : un bcrypt.compare est toujours exécuté -> temps de réponse
  // constant, ce qui empêche l'énumération des comptes par mesure du temps.
  private readonly dummyHash = bcrypt.hashSync('inovexa-dummy-password-x9f3', 10);

  // Limiteur de tentatives PARTAGÉ (table auth_attempts) : survit aux redémarrages et vaut pour toutes les instances.
  /** Échecs permis par clé (adresse email + adresse IP à la connexion ; une seule clé ailleurs). */
  private readonly MAX_ATTEMPTS = 5;
  /** Échecs permis pour une même adresse email, toutes adresses IP confondues : bloque une attaque répartie sur plusieurs machines. */
  private readonly MAX_ATTEMPTS_PER_EMAIL = 30;

  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private jwtService: JwtService,
    private mail: MailService,
    private audit: AuditService,
    private permissions: PermissionsService,
    private settings: SaasSettingsService,
    private accounts: AccountService,
    private company: CompanyService,
    private throttle: LoginThrottleService,
  ) {}

  private frontendUrl() {
    return frontendUrl();
  }

  private findByEmail(email: string) {
    return this.userRepository.createQueryBuilder('u').where('LOWER(u.email) = :email', { email: email.trim().toLowerCase() }).getOne();
  }

  /**
   * Réponse commune à toutes les connexions (mot de passe, Google, inscription) : jeton + profil + état du compte.
   * `account` est calculé par le serveur ; un compte fermé reçoit quand même un jeton, pour pouvoir consulter l'état de
   * son compte et saisir son code de vérification — toutes les autres routes lui répondent 403 ACCOUNT_BLOCKED.
   */
  private async session(user: User, owner: User | null) {
    const settings = await this.settings.get();
    const accountRow = owner ?? user;
    const payload = { userId: user.id, email: user.email, role: user.role, tv: user.tokenVersion ?? 0 };
    const hasAccount = !isPlatformAdmin(user.role) && accountRow.role === 'client';
    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        companyName: owner ? owner.companyName : user.companyName,
        // Un membre d'équipe voit les modules ouverts par sa société (tous gratuits)
        modules: effectiveModules(accountRow.modules),
        isTeamMember: !!user.ownerId,
        ownerId: user.ownerId ?? null,
        twoFactorEnabled: !!user.twoFactorEnabled,
        permissions: user.ownerId ? this.permissions.effectivePermissions(user.role, user.extraPermissions) : ['*'],
        sector: accountRow.sector ?? null,
      },
      account: hasAccount ? this.accounts.view(accountRow, settings, { isMember: !!user.ownerId }) : null,
    };
  }

  /**
   * Session d'une personne dont le compte vient d'être créé hors du parcours de connexion — un membre d'équipe qui accepte
   * son invitation (TeamInvitationsService.accept) : même réponse qu'une connexion (jeton, profil, état du compte de la société).
   */
  sessionFor(user: User, owner: User | null) {
    return this.session(user, owner);
  }

  private guardRateLimit(key: string) {
    return this.throttle.assertNotBlocked(key);
  }

  private registerFailure(key: string, max = this.MAX_ATTEMPTS) {
    return this.throttle.fail(key, max);
  }

  private resetAttempts(key: string) {
    return this.throttle.reset(key);
  }

  /**
   * Échec de connexion : compté pour (adresse email + adresse IP) — 5 échecs bloquent CETTE machine pour ce compte — et, plus
   * largement, pour l'adresse email seule (30 échecs toutes machines confondues). Ainsi, quelqu'un qui tape au hasard sur le compte
   * d'un client ne peut pas l'empêcher de se connecter depuis chez lui, mais personne ne peut non plus essayer des milliers de
   * mots de passe en se répartissant sur plusieurs adresses.
   */
  private async loginFailure(email: string, ipKey: string) {
    await this.registerFailure(ipKey);
    await this.registerFailure(email, this.MAX_ATTEMPTS_PER_EMAIL);
  }

  async login(email: string, password: string, otp?: string, ip?: string) {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const ipKey = `${normalizedEmail}|${ip || 'inconnue'}`;
    await this.guardRateLimit(ipKey);
    await this.guardRateLimit(normalizedEmail);

    // Recherche insensible à la casse, sans casser les emails déjà enregistrés.
    const user = await this.userRepository
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email: normalizedEmail })
      .getOne();

    // Toujours comparer un hash (réel ou factice) -> temps de réponse constant.
    const passwordValid = await bcrypt.compare(
      password || '',
      user ? user.password : this.dummyHash,
    );

    if (!user || !passwordValid) {
      await this.loginFailure(normalizedEmail, ipKey);
      void this.audit.record({ userId: user?.ownerId ?? user?.id ?? null, actorId: user?.id ?? null, actorEmail: normalizedEmail, action: 'login_failed', entity: 'auth', ip: ip || null, status: 401 });
      throw new UnauthorizedException('Email ou mot de passe incorrect');
    }

    // Le statut « désactivé » n'est révélé qu'avec des identifiants valides
    // (pas d'énumération des comptes via ce message).
    if (!user.isActive) {
      throw new UnauthorizedException('Compte désactivé');
    }

    // Double authentification (TOTP)
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      if (!otp) {
        throw new UnauthorizedException({ statusCode: 401, message: 'Code de vérification requis', error: 'Unauthorized', requires2fa: true });
      }
      if (!verifyTotp(user.twoFactorSecret, otp)) {
        await this.loginFailure(normalizedEmail, ipKey);
        void this.audit.record({ userId: user.ownerId ?? user.id, actorId: user.id, actorEmail: user.email, action: 'login_2fa_failed', entity: 'auth', ip: ip || null, status: 401 });
        throw new UnauthorizedException({ statusCode: 401, message: 'Code de vérification invalide', error: 'Unauthorized', requires2fa: true });
      }
    }

    // Un membre d'équipe dont la société est désactivée ne peut pas se connecter
    let owner: User | null = null;
    if (user.ownerId) {
      owner = await this.userRepository.findOne({ where: { id: user.ownerId } });
      if (!owner || !owner.isActive) throw new UnauthorizedException('Le compte de la société est désactivé');
    }

    await this.resetAttempts(normalizedEmail);
    await this.resetAttempts(ipKey);
    await this.userRepository.update({ id: user.id }, { lastLoginAt: new Date() });
    void this.audit.record({ userId: user.ownerId ?? user.id, actorId: user.id, actorEmail: user.email, action: 'login', entity: 'auth', ip: ip || null, status: 200 });

    // Adresse pas encore vérifiée et code exigé : un code part tout de suite (sauf s'il en reste un valable),
    // l'écran de saisie s'ouvre juste après la connexion.
    if (!owner && !user.emailVerifiedAt && user.signupSource === 'self' && this.settings.verificationRequired(await this.settings.get())) {
      const active = !!user.emailCodeHash && !!user.emailCodeExpires && new Date(user.emailCodeExpires).getTime() > Date.now() + 60_000 && (user.emailCodeAttempts ?? 0) < EMAIL_CODE_MAX_ATTEMPTS;
      if (!active) await this.issueEmailCode(user, false).catch(() => undefined);
    }

    return this.session(user, owner);
  }

  /** Profil de la personne connectée, avec ses droits (pour griser l'interface). */
  async me(actorId: number) {
    const user = await this.userRepository.findOne({ where: { id: actorId } });
    if (!user) throw new UnauthorizedException();
    const owner = user.ownerId ? await this.userRepository.findOne({ where: { id: user.ownerId } }) : null;
    return {
      id: user.id, email: user.email, name: user.name, role: user.role, phone: user.phone,
      companyName: owner ? owner.companyName : user.companyName,
      modules: effectiveModules((owner ?? user).modules),
      isTeamMember: !!user.ownerId, twoFactorEnabled: !!user.twoFactorEnabled, lastLoginAt: user.lastLoginAt,
      permissions: user.ownerId ? this.permissions.effectivePermissions(user.role, user.extraPermissions) : ['*'],
      sector: (owner ?? user).sector ?? null, googleLinked: !!user.googleSub,
      emailVerified: !!user.emailVerifiedAt || user.signupSource !== 'self',
      // État du compte calculé par le serveur (ouvert, suspendu, fermé) : l'interface ne fait que l'afficher.
      account: !isPlatformAdmin(user.role) && (owner ?? user).role === 'client' ? this.accounts.view(owner ?? user, await this.settings.get(), { isMember: !!user.ownerId }) : null,
    };
  }

  // ───────────── Inscription d'une société (ERP gratuit) ─────────────

  /**
   * Vérifie les champs AVANT de créer le compte : une inscription ne doit pas rester à moitié faite. L'inscription minimale
   * (email + mot de passe) ne fournit ni secteur ni téléphone : ils sont facultatifs ici et demandés par l'assistant de
   * configuration ; quand ils sont fournis (ancien formulaire, intégrations), ils sont contrôlés comme avant.
   */
  private async checkSignup(sectorCode?: string, phone?: string, taxId?: string, countryInput?: string, currencyInput?: string) {
    let sector: Sector | null = null;
    if (String(sectorCode ?? '').trim() !== '') {
      sector = await this.userRepository.manager.getRepository(Sector).findOne({ where: { code: String(sectorCode).trim().toLowerCase(), isActive: true } });
      if (!sector) throw new BadRequestException('Choisissez votre secteur d’activité dans la liste.');
    }
    const countryCode = String(countryInput || 'TN').trim().toUpperCase();
    if (!isCountryCode(countryCode)) throw new BadRequestException('Choisissez le pays de votre société dans la liste.');
    // Hors Tunisie, un numéro s'écrit avec son indicatif : 8 chiffres ne se lisent plus comme un numéro tunisien.
    let phoneNormalized: string | null = null;
    if (String(phone ?? '').trim() !== '') {
      const phoneCheck = normalizePhone(phone, { international: countryCode !== 'TN' });
      if (!phoneCheck.valid) throw new BadRequestException(phoneCheck.message);
      phoneNormalized = phoneCheck.normalized || null;
    }
    const tax = validateTaxId(taxId, { country: countryCode });
    if (!tax.valid) throw new BadRequestException(tax.message);
    // Une société tunisienne tient ses comptes en dinars ; ailleurs, la devise est celle du pays, modifiable à l'inscription.
    let currency = 'TND';
    if (countryCode !== 'TN') {
      currency = String(currencyInput || defaultCurrencyFor(countryCode) || '').trim().toUpperCase();
      if (!isCurrencyCode(currency)) throw new BadRequestException('Choisissez la devise de vos comptes (ex. EUR, USD, MAD).');
    }
    return { sector, phone: phoneNormalized, taxId: tax.normalized || null, countryCode, currency };
  }

  /**
   * Crée le compte PROPRIÉTAIRE d'une nouvelle société. Le rôle est toujours « client » : aucun champ de la requête
   * ne peut créer un administrateur. Le compte est ouvert tout de suite, gratuitement et sans limite de durée.
   */
  private async createOwner(input: {
    email: string; name: string; companyName: string | null; phone: string | null; passwordHash: string; sectorCode: string | null;
    source: 'self' | 'google'; googleSub?: string | null; emailVerified: boolean; verifyHash?: string | null; language?: string;
    /** Le nom, la société et le secteur sont déjà connus : rien à demander dans l'assistant de configuration. */
    setupDone: boolean;
  }): Promise<User> {
    const now = new Date();
    const user = this.userRepository.create({
      email: input.email, password: input.passwordHash, name: input.name, companyName: input.companyName, phone: input.phone,
      role: 'client', isActive: true, ownerId: null,
      // Sans secteur (inscription minimale), tous les modules restent ouverts jusqu'à l'assistant de configuration, qui applique ceux du secteur choisi.
      modules: await this.accounts.sectorModules(input.sectorCode), sector: input.sectorCode,
      setupCompletedAt: input.setupDone ? now : null,
      // Inovexa ERP est gratuit : ni essai, ni échéance, ni abonnement.
      accountStatus: 'ACTIVE', expiryEnforced: false, statusChangedAt: now,
      signupSource: input.source, googleSub: input.googleSub ?? null, language: pickMailLang(input.language),
      emailVerifiedAt: input.emailVerified ? now : null,
      emailVerifyHash: input.verifyHash ?? null, emailVerifyExpires: input.verifyHash ? new Date(now.getTime() + 48 * 3600_000) : null,
      lastLoginAt: now,
    } as Partial<User>) as User;
    try {
      return await this.userRepository.save(user);
    } catch (e: any) {
      if (e?.code === '23505' || e?.driverError?.code === '23505') throw new ConflictException('Un compte existe déjà avec cet email. Connectez-vous, ou réinitialisez votre mot de passe.');
      throw e;
    }
  }

  private async afterSignup(user: User, extra: { city?: string; address?: string; legalForm?: string; taxId?: string | null; countryCode?: string; currency?: string }, ip?: string) {
    // Fiche société créée tout de suite avec ce que la personne a bien voulu indiquer.
    try {
      await this.company.getOrCreate(user.id);
      const patch: Record<string, any> = {};
      if (extra.city) patch.city = extra.city;
      if (extra.address) patch.address = extra.address;
      if (extra.legalForm) patch.legalForm = extra.legalForm;
      if (extra.taxId) patch.taxId = extra.taxId;
      if (extra.countryCode && extra.countryCode !== 'TN') {
        // Société étrangère : ni timbre ni TVA tunisienne par défaut ; elle règle ses taux dans Paramètres > Société.
        Object.assign(patch, { countryCode: extra.countryCode, currency: extra.currency, stampDutyEnabled: false, defaultVatRate: 0 });
      }
      if (Object.keys(patch).length) await this.company.update(user.id, patch);
    } catch (e: any) {
      console.warn(`[auth] Fiche société incomplète pour le compte ${user.id} : ${e?.message || e}`);
    }
    void this.audit.record({ userId: user.id, actorId: user.id, actorEmail: user.email, action: 'account_registered', entity: 'account', entityId: user.id, ip: ip || null, status: 201, details: { sector: user.sector, source: user.signupSource, country: extra.countryCode || 'TN', setupPending: !user.setupCompletedAt } });
    const settings = await this.settings.get();
    if (settings.supportEmail) {
      // Inscription minimale : la société et le secteur ne sont pas encore connus, un second message arrive à la fin de la configuration.
      const pending = !user.setupCompletedAt;
      void this.mail.trySend({
        to: settings.supportEmail, subject: `Nouvelle inscription — ${user.companyName || (pending ? user.email : user.name)}`,
        text: pending
          ? `${user.email} vient de créer un compte (configuration de la société en cours).\nCompte gratuit ouvert.\n\n${this.frontendUrl()}/admin/accounts`
          : `${user.name} <${user.email}> vient de créer le compte « ${user.companyName || ''} » (secteur : ${user.sector || '—'}, téléphone : ${user.phone || '—'}).\nCompte gratuit ouvert.\n\n${this.frontendUrl()}/admin/accounts`,
      });
    }
  }

  /**
   * Tire un nouveau code à 6 chiffres, n'en garde que l'empreinte, et l'envoie par email.
   * Renvoie false si l'email n'a pas pu partir (serveur d'envoi non configuré ou en panne).
   */
  private async issueEmailCode(user: User, welcome: boolean, languageHint?: string): Promise<boolean> {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const now = new Date();
    user.emailCodeHash = emailCodeHash(user.id, code);
    user.emailCodeExpires = new Date(now.getTime() + EMAIL_CODE_MINUTES * 60_000);
    user.emailCodeAttempts = 0;
    user.emailCodeSentAt = now;
    await this.userRepository.update({ id: user.id }, { emailCodeHash: user.emailCodeHash, emailCodeExpires: user.emailCodeExpires, emailCodeAttempts: 0, emailCodeSentAt: now });
    const page = `${this.frontendUrl()}/auth/verify-email`;
    const mail = verificationCodeMail({ lang: pickMailLang(languageHint, user.language), name: user.name, code, minutes: EMAIL_CODE_MINUTES, url: page, welcome });
    const sent = await this.mail.trySend({ to: user.email, ...mail });
    // Le code n'apparaît dans les journaux qu'en développement, quand aucun serveur d'envoi n'est configuré.
    if (!sent && process.env.NODE_ENV !== 'production') console.warn(`[auth] SMTP non configuré : code de vérification pour ${user.email} -> ${code}`);
    return sent;
  }

  /** Ce que l'écran de saisie du code doit savoir. */
  private verificationInfo(required: boolean, sent: boolean) {
    return { required, sent, expiresInMinutes: EMAIL_CODE_MINUTES, resendInSeconds: EMAIL_CODE_RESEND_SECONDS };
  }

  async register(dto: RegisterDto, ip?: string) {
    if (dto.acceptTerms !== true) throw new BadRequestException('Vous devez accepter les conditions d’utilisation.');
    assertStrongPassword(dto.password, dto.email);
    const email = dto.email.trim().toLowerCase();
    // Inscription minimale (email + mot de passe) : le nom, la société et le secteur se renseignent dans l'assistant de configuration
    // (POST /account/setup), où la personne est conduite dès l'ouverture de session. Qui fournit déjà les trois n'a rien à configurer.
    // Une valeur FOURNIE reste contrôlée : un nom ou un nom de société vide (ou d'une lettre) est refusé, jamais ignoré en silence.
    const name = String(dto.name ?? '').trim();
    const companyName = String(dto.companyName ?? '').trim();
    if (dto.name != null && name.length < 2) throw new BadRequestException('Indiquez votre nom complet.');
    if (dto.companyName != null && companyName.length < 2) throw new BadRequestException('Indiquez le nom de votre société.');
    const checked = await this.checkSignup(dto.sector, dto.phone, dto.taxId, dto.countryCode, dto.currency);
    if (await this.findByEmail(email)) throw new ConflictException('Un compte existe déjà avec cet email. Connectez-vous, ou réinitialisez votre mot de passe.');

    const user = await this.createOwner({
      email, name: name || provisionalName(email, pickMailLang(dto.language)), companyName: companyName || null, phone: checked.phone,
      passwordHash: await bcrypt.hash(dto.password, 10), sectorCode: checked.sector?.code ?? null, source: 'self', emailVerified: false, language: dto.language,
      setupDone: isCompleteSignup({ name, companyName, sector: checked.sector?.code }),
    });
    await this.afterSignup(user, { city: dto.city, address: dto.address, legalForm: dto.legalForm, taxId: checked.taxId, countryCode: checked.countryCode, currency: checked.currency }, ip);
    // Le code part dès que le serveur sait envoyer des emails ; il n'est EXIGÉ que si le réglage est actif.
    const emailSent = this.mail.isConfigured() || process.env.NODE_ENV !== 'production' ? await this.issueEmailCode(user, true, dto.language) : false;
    const required = this.settings.verificationRequired(await this.settings.get());
    return { ...(await this.session(user, null)), emailSent, verification: this.verificationInfo(required, emailSent) };
  }

  /** Ancien lien de confirmation (envoyé avant l'arrivée du code) : il reste valable jusqu'à son expiration. */
  async verifyEmail(email: string, token: string) {
    const normalized = (email || '').trim().toLowerCase();
    await this.guardRateLimit(`verify:${normalized}`);
    const user = await this.findByEmail(normalized);
    if (user?.emailVerifiedAt) return { success: true, alreadyVerified: true, message: 'Adresse email déjà confirmée.' };
    const ok = !!user && !!user.emailVerifyHash && !!user.emailVerifyExpires && user.emailVerifyExpires.getTime() > Date.now() && user.emailVerifyHash === sha256(String(token || ''));
    if (!ok) {
      await this.registerFailure(`verify:${normalized}`);
      throw new BadRequestException('Lien invalide ou expiré. Connectez-vous pour recevoir un code de vérification.');
    }
    await this.markEmailVerified(user!);
    return { success: true, message: 'Adresse email confirmée.' };
  }

  private async markEmailVerified(user: User, byAdmin = false) {
    const patch = { emailVerifiedAt: new Date(), emailVerifyHash: null, emailVerifyExpires: null, emailCodeHash: null, emailCodeExpires: null, emailCodeAttempts: 0 };
    await this.userRepository.update({ id: user.id }, patch);
    Object.assign(user, patch);
    // Confirmée par la personne elle-même : on le journalise ici. Confirmée par l'administrateur : c'est lui qui est journalisé.
    if (!byAdmin) void this.audit.record({ userId: user.ownerId ?? user.id, actorId: user.id, actorEmail: user.email, action: 'email_verified', entity: 'auth' });
  }

  /**
   * Vérifie le code à 6 chiffres saisi par la personne connectée. Cinq erreurs annulent le code : il faut alors en
   * demander un nouveau (un envoi par minute), ce qui rend l'essai systématique des 1 000 000 de codes impraticable.
   */
  async verifyEmailCode(actorId: number, code: string) {
    const user = await this.userRepository.findOne({ where: { id: actorId } });
    if (!user) throw new UnauthorizedException();
    const owner = user.ownerId ? await this.userRepository.findOne({ where: { id: user.ownerId } }) : null;
    const done = async (extra: Record<string, unknown>) => ({
      success: true, ...extra,
      account: !isPlatformAdmin(user.role) && (owner ?? user).role === 'client' ? this.accounts.view(owner ?? user, await this.settings.get(), { isMember: !!user.ownerId }) : null,
    });
    if (user.emailVerifiedAt) return done({ alreadyVerified: true, message: 'Adresse email déjà confirmée.' });

    const fail = (reason: 'CODE_EXPIRED' | 'CODE_LOCKED' | 'CODE_INVALID', message: string, remaining?: number) =>
      new BadRequestException({ statusCode: 400, error: 'Bad Request', code: reason, message, ...(remaining !== undefined ? { remainingAttempts: remaining } : {}) });
    if (!user.emailCodeHash || !user.emailCodeExpires || new Date(user.emailCodeExpires).getTime() <= Date.now()) {
      throw fail('CODE_EXPIRED', 'Ce code a expiré. Demandez-en un nouveau.');
    }
    if ((user.emailCodeAttempts ?? 0) >= EMAIL_CODE_MAX_ATTEMPTS) throw fail('CODE_LOCKED', 'Trop d’essais sur ce code. Demandez-en un nouveau.');

    const given = Buffer.from(emailCodeHash(user.id, String(code || '')), 'hex');
    const expected = Buffer.from(user.emailCodeHash, 'hex');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      // Compteur incrémenté en base (et non en mémoire) : il tient même avec plusieurs serveurs ou après un redémarrage.
      await this.userRepository.increment({ id: user.id }, 'emailCodeAttempts', 1);
      const remaining = Math.max(0, EMAIL_CODE_MAX_ATTEMPTS - ((user.emailCodeAttempts ?? 0) + 1));
      void this.audit.record({ userId: user.ownerId ?? user.id, actorId: user.id, actorEmail: user.email, action: 'email_code_failed', entity: 'auth', status: 400 });
      throw remaining > 0
        ? fail('CODE_INVALID', `Code incorrect. Il vous reste ${remaining} essai${remaining > 1 ? 's' : ''}.`, remaining)
        : fail('CODE_LOCKED', 'Trop d’essais sur ce code. Demandez-en un nouveau.', 0);
    }
    await this.markEmailVerified(user);
    return done({ message: 'Adresse email confirmée.' });
  }

  /** Envoie un nouveau code (un par minute, cinq par quart d'heure). */
  async resendVerification(actorId: number, language?: string) {
    const user = await this.userRepository.findOne({ where: { id: actorId } });
    if (!user) throw new UnauthorizedException();
    if (user.emailVerifiedAt) return { success: true, alreadyVerified: true };
    const wait = user.emailCodeSentAt ? Math.ceil((new Date(user.emailCodeSentAt).getTime() + EMAIL_CODE_RESEND_SECONDS * 1000 - Date.now()) / 1000) : 0;
    if (wait > 0) {
      throw new HttpException({ statusCode: 429, error: 'Too Many Requests', code: 'CODE_TOO_SOON', retryInSeconds: wait, message: `Un code vient de vous être envoyé. Vous pourrez en demander un autre dans ${wait} s.` }, HttpStatus.TOO_MANY_REQUESTS);
    }
    await this.guardRateLimit(`resend:${user.id}`);
    await this.registerFailure(`resend:${user.id}`); // 5 envois / 15 min
    const emailSent = await this.issueEmailCode(user, false, language);
    return {
      success: true, emailSent, ...this.verificationInfo(this.settings.verificationRequired(await this.settings.get()), emailSent),
      message: emailSent ? 'Un nouveau code vient de vous être envoyé.' : 'L’envoi d’emails n’est pas disponible pour le moment. Réessayez plus tard.',
    };
  }

  // ───────────── Outils d'administration de la vérification ─────────────

  private async verifiableTarget(targetId: number): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id: targetId } });
    // Le compte de la plateforme n'a pas d'adresse à confirmer ; un membre d'équipe est confirmé par son propriétaire.
    if (!user || isPlatformAdmin(user.role)) throw new NotFoundException('Compte introuvable.');
    return user;
  }

  /** L'administrateur confirme lui-même l'adresse d'un compte (client joint par téléphone, boîte de réception inaccessible). */
  async adminMarkEmailVerified(targetId: number, admin: { id: number; email?: string | null }, ip?: string) {
    const user = await this.verifiableTarget(targetId);
    if (user.emailVerifiedAt) return { success: true, alreadyVerified: true, verifiedAt: user.emailVerifiedAt };
    await this.markEmailVerified(user, true);
    void this.audit.record({ userId: user.ownerId ?? user.id, actorId: admin.id, actorEmail: admin.email ?? null, action: 'email_verified_by_admin', entity: 'account', entityId: user.id, ip: ip || null, status: 200, details: { email: user.email } });
    return { success: true, alreadyVerified: false, verifiedAt: user.emailVerifiedAt };
  }

  /** L'administrateur renvoie un code de vérification au client, sans le délai d'attente imposé au client lui-même. */
  async adminSendVerificationCode(targetId: number, admin: { id: number; email?: string | null }, language?: string, ip?: string) {
    const user = await this.verifiableTarget(targetId);
    if (user.emailVerifiedAt) return { success: true, alreadyVerified: true, emailSent: false };
    if (!this.mail.isConfigured()) throw new ServiceUnavailableException('L’envoi d’emails n’est pas configuré sur le serveur (variables SMTP_*).');
    const emailSent = await this.issueEmailCode(user, false, language);
    void this.audit.record({ userId: user.ownerId ?? user.id, actorId: admin.id, actorEmail: admin.email ?? null, action: 'email_code_sent_by_admin', entity: 'account', entityId: user.id, ip: ip || null, status: 200, details: { email: user.email, emailSent } });
    return { success: true, alreadyVerified: false, emailSent };
  }

  // ───────────── Changement d'adresse email ─────────────

  /**
   * Remplace l'adresse email du compte (faute de frappe à l'inscription, changement de messagerie).
   *  - le mot de passe actuel est exigé : une session volée ne suffit pas à détourner le compte ;
   *  - un propriétaire inscrit par email doit confirmer la NOUVELLE adresse : un code y part tout de suite ;
   *  - l'ancienne adresse est prévenue du changement ;
   *  - un compte relié à Google garde l'adresse que Google a vérifiée.
   */
  async changeEmail(actorId: number, rawEmail: string, password: string, language?: string, ip?: string) {
    const user = await this.userRepository.findOne({ where: { id: actorId } });
    if (!user) throw new UnauthorizedException();
    const email = String(rawEmail ?? '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 190) throw new BadRequestException('Email invalide.');
    if (email === String(user.email).trim().toLowerCase()) return { success: true, changed: false, email: user.email };
    if (user.signupSource === 'google') {
      throw new BadRequestException('Ce compte est relié à Google : son adresse email ne peut pas être modifiée ici.');
    }
    await this.guardRateLimit(`chmail:${user.id}`);
    if (!(await bcrypt.compare(password || '', user.password))) {
      await this.registerFailure(`chmail:${user.id}`);
      void this.audit.record({ userId: user.ownerId ?? user.id, actorId: user.id, actorEmail: user.email, action: 'email_change_failed', entity: 'auth', ip: ip || null, status: 401 });
      throw new UnauthorizedException('Mot de passe incorrect');
    }
    if (await this.findByEmail(email)) throw new ConflictException('Cet email est déjà utilisé.');

    const previous = user.email;
    const reverify = !user.ownerId && user.signupSource === 'self';
    const patch: Partial<User> = { email };
    if (reverify) Object.assign(patch, { emailVerifiedAt: null, emailVerifyHash: null, emailVerifyExpires: null, emailCodeHash: null, emailCodeExpires: null, emailCodeAttempts: 0, emailCodeSentAt: null });
    try {
      await this.userRepository.update({ id: user.id }, patch);
    } catch (e: any) {
      if (e?.code === '23505' || e?.driverError?.code === '23505') throw new ConflictException('Cet email est déjà utilisé.');
      throw e;
    }
    Object.assign(user, patch);
    await this.resetAttempts(`chmail:${user.id}`);

    // L'ancienne adresse est prévenue ; la nouvelle reçoit le code à saisir.
    void this.mail.trySend({ to: previous, ...emailChangedMail({ lang: pickMailLang(language, user.language), name: user.name, newEmail: email }) });
    const emailSent = reverify && (this.mail.isConfigured() || process.env.NODE_ENV !== 'production') ? await this.issueEmailCode(user, false, language) : false;
    void this.audit.record({ userId: user.ownerId ?? user.id, actorId: user.id, actorEmail: email, action: 'email_changed', entity: 'auth', ip: ip || null, status: 200, details: { reverify } });
    const required = this.settings.verificationRequired(await this.settings.get());
    return { success: true, changed: true, email, reverify, emailSent, verification: this.verificationInfo(required && reverify, emailSent) };
  }

  // ───────────── Connexion et inscription avec Google ─────────────

  /**
   * « Continuer avec Google » : le navigateur envoie le jeton d'identité remis par Google ; il est vérifié ici
   * (signature, destinataire, expiration) avant toute recherche de compte. Ensuite :
   *  - compte existant (même identifiant Google, ou même adresse email vérifiée par Google) : connexion ;
   *  - sinon, avec intent = « register » : création d'une société (compte gratuit) ;
   *  - sinon : 404 avec le code ACCOUNT_NOT_FOUND, et l'interface propose la création de compte.
   */
  async google(dto: GoogleAuthDto, ip?: string) {
    const clientId = this.settings.googleClientId();
    if (!clientId) throw new ServiceUnavailableException('La connexion avec Google n’est pas configurée sur ce serveur.');
    let identity: GoogleIdentity;
    try {
      identity = await verifyGoogleIdToken(dto.credential, clientId);
    } catch (e: any) {
      void this.audit.record({ action: 'login_google_failed', entity: 'auth', ip: ip || null, status: 401, details: { error: String(e?.message || e).slice(0, 120) } });
      throw new UnauthorizedException('Jeton Google invalide ou expiré. Réessayez.');
    }
    if (!identity.emailVerified) throw new UnauthorizedException('Cette adresse Google n’est pas vérifiée.');

    const linked = await this.userRepository.findOne({ where: { googleSub: identity.sub } });
    let user = linked ?? (await this.findByEmail(identity.email));
    if (user) {
      // L'administrateur de la plateforme garde une authentification dédiée : mot de passe (+ double authentification).
      if (isPlatformAdmin(user.role)) throw new ForbiddenException('Ce compte se connecte avec son mot de passe.');
      if (user.googleSub && user.googleSub !== identity.sub) throw new UnauthorizedException('Ce compte est relié à un autre compte Google.');
      if (!user.isActive) throw new UnauthorizedException('Compte désactivé');
      // Compte retrouvé par l'ADRESSE EMAIL, créé par inscription et dont l'adresse n'a jamais été vérifiée : n'importe qui
      // a pu l'ouvrir avec cette adresse et un mot de passe à lui. Google vient de prouver à qui elle appartient :
      // le mot de passe d'origine, les sessions ouvertes et la double authentification posés par le créateur sont annulés
      // avant le rattachement (le vrai titulaire peut toujours définir un mot de passe par « mot de passe oublié »).
      if (!linked && !user.emailVerifiedAt && user.signupSource === 'self' && !user.ownerId) {
        const reset: Partial<User> = {
          password: await bcrypt.hash(randomBytes(32).toString('hex'), 10), tokenVersion: (user.tokenVersion ?? 0) + 1,
          twoFactorEnabled: false, twoFactorSecret: null as any, passwordResetHash: null as any, passwordResetExpires: null as any,
        };
        await this.userRepository.update({ id: user.id }, reset);
        Object.assign(user, reset);
        void this.audit.record({ userId: user.id, actorId: user.id, actorEmail: user.email, action: 'social_link_credentials_reset', entity: 'auth', ip: ip || null, status: 200, details: { provider: 'google' } });
      }
      if (user.twoFactorEnabled && user.twoFactorSecret) {
        if (!dto.otp) throw new UnauthorizedException({ statusCode: 401, message: 'Code de vérification requis', error: 'Unauthorized', requires2fa: true });
        if (!verifyTotp(user.twoFactorSecret, dto.otp)) throw new UnauthorizedException({ statusCode: 401, message: 'Code de vérification invalide', error: 'Unauthorized', requires2fa: true });
      }
      let owner: User | null = null;
      if (user.ownerId) {
        owner = await this.userRepository.findOne({ where: { id: user.ownerId } });
        if (!owner || !owner.isActive) throw new UnauthorizedException('Le compte de la société est désactivé');
      }
      const patch: Partial<User> = { lastLoginAt: new Date() };
      if (!user.googleSub) patch.googleSub = identity.sub;
      if (!user.emailVerifiedAt) patch.emailVerifiedAt = new Date();
      await this.userRepository.update({ id: user.id }, patch);
      Object.assign(user, patch);
      void this.audit.record({ userId: user.ownerId ?? user.id, actorId: user.id, actorEmail: user.email, action: 'login_google', entity: 'auth', ip: ip || null, status: 200 });
      return { ...(await this.session(user, owner)), created: false };
    }

    if (dto.intent !== 'register') {
      throw new NotFoundException({ statusCode: 404, error: 'Not Found', code: 'ACCOUNT_NOT_FOUND', message: 'Aucun compte n’est associé à cette adresse Google. Créez votre compte gratuit pour commencer.', email: identity.email, name: identity.name });
    }
    if (dto.acceptTerms !== true) throw new BadRequestException('Vous devez accepter les conditions d’utilisation.');
    // Société et secteur facultatifs ici aussi : sans eux, l'assistant de configuration les demande après l'inscription.
    // Une valeur fournie reste contrôlée comme avant : un nom de société vide ou d'une seule lettre est refusé.
    const companyName = String(dto.companyName ?? '').trim();
    if (dto.companyName != null && companyName.length < 2) throw new BadRequestException('Indiquez le nom de votre société.');
    const checked = await this.checkSignup(dto.sector, dto.phone, undefined, dto.countryCode, dto.currency);
    const name = String(identity.name || '').trim();
    user = await this.createOwner({
      email: identity.email, name: name || provisionalName(identity.email, pickMailLang(dto.language)), companyName: companyName || null, phone: checked.phone,
      // Mot de passe aléatoire inutilisable : la personne peut en définir un avec « mot de passe oublié ».
      passwordHash: await bcrypt.hash(randomBytes(32).toString('hex'), 10),
      sectorCode: checked.sector?.code ?? null, source: 'google', googleSub: identity.sub, emailVerified: true, language: dto.language,
      setupDone: isCompleteSignup({ name, companyName, sector: checked.sector?.code }),
    });
    await this.afterSignup(user, { countryCode: checked.countryCode, currency: checked.currency }, ip);
    return { ...(await this.session(user, null)), created: true };
  }

  // ───────────── Mot de passe oublié ─────────────

  /** Répond toujours de la même façon : on ne révèle pas si l'email existe. */
  async forgotPassword(email: string, language?: string) {
    const generic = { success: true, message: 'Si ce compte existe, un email de réinitialisation vient d’être envoyé.' };
    const normalized = (email || '').trim().toLowerCase();
    await this.guardRateLimit(`reset:${normalized}`);
    await this.registerFailure(`reset:${normalized}`); // 5 demandes / 15 min / email
    const user = await this.userRepository.createQueryBuilder('u').where('LOWER(u.email) = :e', { e: normalized }).getOne();
    if (!user || !user.isActive) return generic;

    const token = randomBytes(32).toString('hex');
    user.passwordResetHash = sha256(token);
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
    await this.userRepository.save(user);

    const link = `${this.frontendUrl()}/reset-password?token=${token}&email=${encodeURIComponent(user.email)}`;
    const mail = passwordResetMail({ lang: pickMailLang(language, user.language), name: user.name, link, minutes: 60 });
    // Envoi sans l'attendre : la durée de la réponse ne révèle pas si le compte existe.
    const sending = this.mail.trySend({ to: user.email, ...mail });
    // Le lien contient le jeton : il n'est écrit dans les journaux qu'en développement.
    void sending.then((sent) => { if (!sent) console.warn(process.env.NODE_ENV === 'production' ? `[auth] Email SMTP non configuré : réinitialisation demandée pour ${user.email}, aucun email envoyé.` : `[auth] Email SMTP non configuré : lien de réinitialisation pour ${user.email} -> ${link}`); });
    void this.audit.record({ userId: user.ownerId ?? user.id, actorId: user.id, actorEmail: user.email, action: 'password_reset_requested', entity: 'auth' });
    return generic;
  }

  async resetPassword(email: string, token: string, newPassword: string) {
    assertStrongPassword(newPassword, email);
    const normalized = (email || '').trim().toLowerCase();
    await this.guardRateLimit(`resetpw:${normalized}`);
    const user = await this.userRepository.createQueryBuilder('u').where('LOWER(u.email) = :e', { e: normalized }).getOne();
    const ok = !!user && !!user.passwordResetHash && !!user.passwordResetExpires && user.passwordResetExpires.getTime() > Date.now() && user.passwordResetHash === sha256(String(token || ''));
    if (!ok) {
      await this.registerFailure(`resetpw:${normalized}`);
      throw new BadRequestException('Lien invalide ou expiré. Refaites une demande de réinitialisation.');
    }
    user!.password = await bcrypt.hash(newPassword, 10);
    user!.passwordResetHash = null;
    user!.passwordResetExpires = null;
    user!.tokenVersion = (user!.tokenVersion ?? 0) + 1; // déconnecte toutes les sessions ouvertes
    await this.userRepository.save(user!);
    void this.audit.record({ userId: user!.ownerId ?? user!.id, actorId: user!.id, actorEmail: user!.email, action: 'password_reset', entity: 'auth' });
    this.notifySecurity(user!, 'password_changed');
    return { success: true, message: 'Mot de passe modifié. Vous pouvez vous connecter.' };
  }

  /** Prévient la personne, par email et dans sa langue, d'un changement de sécurité sur son compte (jamais bloquant). */
  notifySecurity(user: Pick<User, 'email' | 'name' | 'language'>, kind: SecurityNotice) {
    void this.mail.trySend({ to: user.email, ...securityNoticeMail({ lang: pickMailLang(user.language), name: user.name, kind }) });
  }

  /** Notification après un changement de mot de passe fait depuis le profil (appelée par le contrôleur des utilisateurs). */
  async notifyPasswordChanged(userId: number) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (user) this.notifySecurity(user, 'password_changed');
  }

  /** Ferme toutes les sessions de la personne et renvoie un nouveau jeton pour celle qui vient d'agir. */
  async rotateSession(actorId: number): Promise<string> {
    await this.userRepository.increment({ id: actorId }, 'tokenVersion', 1);
    const user = await this.userRepository.findOne({ where: { id: actorId } });
    if (!user) throw new UnauthorizedException();
    return this.jwtService.sign({ userId: user.id, email: user.email, role: user.role, tv: user.tokenVersion ?? 0 });
  }

  /** Révoque toutes les sessions de la personne connectée (« se déconnecter partout »). */
  async logoutEverywhere(actorId: number) {
    await this.userRepository.increment({ id: actorId }, 'tokenVersion', 1);
    return { success: true };
  }

  // ───────────── Double authentification ─────────────

  async twoFactorSetup(actorId: number) {
    const user = await this.userRepository.findOne({ where: { id: actorId } });
    if (!user) throw new UnauthorizedException();
    if (user.twoFactorEnabled) throw new BadRequestException('La double authentification est déjà activée.');
    user.twoFactorSecret = generateSecret();
    await this.userRepository.save(user);
    const url = otpauthUrl(user.twoFactorSecret, user.email);
    return { secret: user.twoFactorSecret, otpauthUrl: url, qrCodeDataUrl: await QRCode.toDataURL(url, { margin: 1, width: 220 }) };
  }

  async twoFactorEnable(actorId: number, code: string) {
    const user = await this.userRepository.findOne({ where: { id: actorId } });
    if (!user || !user.twoFactorSecret) throw new BadRequestException('Lancez d’abord la configuration (/auth/2fa/setup).');
    if (!verifyTotp(user.twoFactorSecret, code)) throw new BadRequestException('Code invalide. Vérifiez l’heure de votre téléphone.');
    user.twoFactorEnabled = true;
    await this.userRepository.save(user);
    void this.audit.record({ userId: user.ownerId ?? user.id, actorId: user.id, actorEmail: user.email, action: '2fa_enabled', entity: 'auth' });
    this.notifySecurity(user, 'two_factor_enabled');
    return { success: true, twoFactorEnabled: true };
  }

  async twoFactorDisable(actorId: number, password: string, code: string) {
    const user = await this.userRepository.findOne({ where: { id: actorId } });
    if (!user) throw new UnauthorizedException();
    if (!(await bcrypt.compare(password || '', user.password))) throw new UnauthorizedException('Mot de passe incorrect');
    if (user.twoFactorEnabled && !(user.twoFactorSecret && verifyTotp(user.twoFactorSecret, code))) throw new BadRequestException('Code invalide.');
    user.twoFactorEnabled = false;
    user.twoFactorSecret = null;
    await this.userRepository.save(user);
    void this.audit.record({ userId: user.ownerId ?? user.id, actorId: user.id, actorEmail: user.email, action: '2fa_disabled', entity: 'auth' });
    this.notifySecurity(user, 'two_factor_disabled');
    return { success: true, twoFactorEnabled: false };
  }

  /**
   * Le support réinitialise la double authentification d'un client qui a perdu son téléphone. Réservé aux comptes clients :
   * celle d'un administrateur ne se réinitialise que depuis le serveur (ADMIN_RESET_2FA=true), pour qu'un seul compte
   * administrateur compromis ne puisse pas affaiblir les autres. Les sessions du compte sont fermées et le titulaire est prévenu.
   */
  async adminResetTwoFactor(targetId: number, admin: { id: number; email?: string | null }, ip?: string) {
    const user = await this.userRepository.findOne({ where: { id: targetId } });
    if (!user) throw new NotFoundException('Compte introuvable.');
    if (isPlatformAdmin(user.role)) throw new ForbiddenException('La double authentification d’un administrateur se réinitialise depuis le serveur (ADMIN_RESET_2FA=true, voir docs/OPERATIONS.md).');
    if (!user.twoFactorEnabled && !user.twoFactorSecret) return { success: true, alreadyDisabled: true };
    user.twoFactorEnabled = false;
    user.twoFactorSecret = null;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await this.userRepository.save(user);
    void this.audit.record({ userId: user.ownerId ?? user.id, actorId: admin.id, actorEmail: admin.email ?? null, action: 'two_factor_reset_by_admin', entity: 'account', entityId: user.id, ip: ip || null, status: 200 });
    this.notifySecurity(user, 'two_factor_reset');
    return { success: true, alreadyDisabled: false };
  }

  async createClientByAdmin(body: {
    email: string;
    password: string;
    name: string;
    companyName: string;
    phone?: string;
  }) {
    const existingUser = await this.userRepository.findOne({ where: { email: body.email } });
    if (existingUser) {
      throw new ConflictException('Email déjà utilisé');
    }
    
    const hashedPassword = await bcrypt.hash(body.password, 10);
    
    const user = this.userRepository.create({
      email: body.email,
      password: hashedPassword,
      name: body.name,
      companyName: body.companyName,
      phone: body.phone || '',
      role: 'client',
      isActive: true,
      // Compte ouvert par l'administrateur : rien à configurer par la personne.
      setupCompletedAt: new Date(),
    });
    
    await this.userRepository.save(user);
    
    return {
      success: true,
      message: 'Client créé avec succès',
      client: {
        id: user.id,
        email: user.email,
        name: user.name,
        companyName: user.companyName
      }
    };
  }
}
