import {
  BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException, ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { User } from '../users/entities/user.entity';
import { InvitationStatus, TeamInvitation, invitationStatus } from './team-invitation.entity';
import { AuthService, assertStrongPassword } from '../auth/auth.service';
import { NON_GRANTABLE_RESOURCES, PERMISSIONS, TEAM_ROLES } from '../auth/permissions.service';
import { isPlatformAdmin } from '../saas/account-access';
import { MailService } from '../../common/mail/mail.service';
import { pickMailLang, teamInvitationMail } from '../../common/mail/auth-mails';
import { AuditService } from '../../common/audit/audit.service';
import { frontendUrl } from '../../common/origins';

/** Durée de validité d'un lien d'invitation. */
export const INVITATION_DAYS = 7;
/** Envois d'invitation (créations + renvois) permis à une société par 24 heures glissantes. */
export const INVITATION_DAILY_CAP = 20;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Nom d'une personne invitée : il est imprimé dans un email envoyé à un tiers, donc lettres (accents compris), espaces,
 * apostrophes, traits d'union et points uniquement, de 2 à 80 caractères, en commençant par une lettre.
 */
const NAME_RULE = /^[\p{L}\p{M}][\p{L}\p{M} '’.\-]{0,78}[\p{L}\p{M}.]$/u;
export function cleanPersonName(raw: unknown): string {
  const name = String(raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!NAME_RULE.test(name)) {
    throw new BadRequestException('Nom invalide : 2 à 80 caractères — lettres, espaces, apostrophes, traits d’union et points uniquement.');
  }
  return name;
}

const PERMISSION_FORMAT = /^(-?)([a-z_]+):([a-z_]+|\*)$/;
/**
 * Droits ajoutés (« documents:pay ») ou retirés (« -documents:delete ») au rôle d'un membre. Seuls les droits qui existent
 * sont acceptés : ressource connue, action connue (ou « * »). L'équipe et l'espace des transporteurs ne s'ouvrent à personne.
 */
export function cleanPermissions(list?: string[] | null): string[] | undefined {
  if (list === undefined || list === null) return undefined;
  for (const p of list) {
    const m = PERMISSION_FORMAT.exec(String(p));
    if (!m || !PERMISSIONS.RESOURCES.includes(m[2]) || (m[3] !== '*' && !PERMISSIONS.ACTIONS.includes(m[3]))) {
      throw new BadRequestException(`Droit invalide : « ${String(p).slice(0, 60)} » (format ressource:action, ex. documents:pay).`);
    }
    if (!m[1] && NON_GRANTABLE_RESOURCES.includes(m[2])) {
      throw new BadRequestException(`Le droit « ${p} » ne peut pas être accordé à un membre : il est réservé au propriétaire du compte.`);
    }
  }
  return Array.from(new Set(list));
}

/** Réponse unique pour un lien inconnu, expiré, annulé ou déjà utilisé : rien ne distingue ces cas de l'extérieur. */
const invalidLink = () => new NotFoundException({ statusCode: 404, error: 'Not Found', code: 'INVITATION_INVALID', message: 'Ce lien d’invitation est invalide ou a expiré. Demandez une nouvelle invitation à la personne qui vous a invité.' });

const limitMessage = (limit: number) => `Votre formule est limitée à ${limit} utilisateur(s), invitations en attente comprises. Passez à une formule supérieure, ou annulez une invitation en attente.`;

export interface InvitationView {
  id: number; email: string; name: string; role: string; extraPermissions: string[]; status: InvitationStatus;
  expiresAt: Date; createdAt: Date; lastSentAt: Date; resendCount: number; acceptedAt: Date | null; revokedAt: Date | null;
}

/** Ce qu'une société voit de ses invitations : jamais le jeton, ni son empreinte, ni le lien. */
export const invitationView = (i: TeamInvitation): InvitationView => ({
  id: i.id, email: i.email, name: i.name, role: i.role, extraPermissions: i.extraPermissions || [], status: invitationStatus(i),
  expiresAt: i.expiresAt, createdAt: i.createdAt, lastSentAt: i.lastSentAt, resendCount: i.resendCount, acceptedAt: i.acceptedAt, revokedAt: i.revokedAt,
});

/**
 * Invitations d'équipe : la société invite par email, la personne invitée crée elle-même son compte en ouvrant le lien.
 *
 * Toutes les opérations qui comptent les places de la formule (création, renvoi, acceptation, réactivation d'un membre)
 * verrouillent d'abord la ligne du PROPRIÉTAIRE : deux requêtes simultanées ne peuvent pas dépasser la limite ensemble.
 * Ordre des verrous, partout le même : propriétaire, puis invitation.
 */
@Injectable()
export class TeamInvitationsService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  // ───────────── Places de la formule ─────────────

  /** Propriétaire d'une société, verrouillé pour la durée de la transaction. Null s'il n'existe plus, est désactivé ou n'est pas un propriétaire. */
  private async lockOwner(em: EntityManager, ownerId: number): Promise<User | null> {
    const owner = await em.getRepository(User).findOne({ where: { id: ownerId }, lock: { mode: 'pessimistic_write' } });
    if (!owner || owner.isActive === false || owner.ownerId || (owner.role !== 'client' && !isPlatformAdmin(owner.role))) return null;
    return owner;
  }

  /** Places occupées : le propriétaire, les membres ACTIFS et les invitations en attente non expirées (sauf `exceptInvitationId`). */
  async seatsUsed(em: EntityManager, ownerId: number, exceptInvitationId?: number): Promise<number> {
    const members = await em.getRepository(User).count({ where: { ownerId, isActive: true } });
    const qb = em.getRepository(TeamInvitation).createQueryBuilder('i')
      .where('i.ownerId = :ownerId AND i.acceptedAt IS NULL AND i.revokedAt IS NULL AND i.expiresAt > now()', { ownerId });
    if (exceptInvitationId) qb.andWhere('i.id <> :id', { id: exceptInvitationId });
    return 1 + members + (await qb.getCount());
  }

  /**
   * Réactivation d'un membre désactivé : elle prend une place. Les invitations en attente comptent aussi — sinon il suffirait
   * de désactiver un membre, d'inviter quelqu'un à sa place puis de le réactiver pour dépasser la limite de la formule.
   */
  async assertSeatForReactivation(em: EntityManager, ownerId: number) {
    const owner = await this.lockOwner(em, ownerId);
    if (!owner) throw new ForbiddenException('Le compte de la société est introuvable ou désactivé.');
    if (owner.userLimit && (await this.seatsUsed(em, ownerId)) >= owner.userLimit) throw new BadRequestException({ statusCode: 400, error: 'Bad Request', code: 'USER_LIMIT_REACHED', message: limitMessage(owner.userLimit) });
  }

  /** Limite quotidienne : chaque envoi (création ou renvoi) est daté dans `sendLog`. */
  private async assertDailyCap(em: EntityManager, ownerId: number) {
    const [{ n }] = await em.query(
      `SELECT COUNT(*)::int AS n FROM "team_invitations" i CROSS JOIN LATERAL jsonb_array_elements_text(i."sendLog") AS s(at)
        WHERE i."ownerId" = $1 AND s.at::timestamptz > now() - interval '24 hours'`,
      [ownerId],
    );
    if (n >= INVITATION_DAILY_CAP) {
      throw new HttpException({ statusCode: 429, error: 'Too Many Requests', code: 'INVITATION_DAILY_CAP', message: `Vous avez atteint la limite de ${INVITATION_DAILY_CAP} invitations envoyées en 24 heures. Réessayez demain.` }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private emailTaken(em: EntityManager, email: string) {
    return em.getRepository(User).createQueryBuilder('u').where('LOWER(u.email) = :email', { email }).getExists();
  }

  // ───────────── Envoi ─────────────

  /** Sans serveur d'envoi, une invitation ne peut pas arriver : en production on refuse avant de rien créer. */
  private assertCanDeliver() {
    if (!this.mail.isConfigured() && process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException({ statusCode: 503, error: 'Service Unavailable', code: 'MAIL_NOT_CONFIGURED', message: 'L’envoi d’emails n’est pas configuré sur ce serveur : l’invitation ne peut pas être envoyée. Contactez le support.' });
    }
  }

  /** Nouveau jeton : la valeur en clair ne quitte cette classe que dans l'email. */
  private newToken() {
    const token = randomBytes(32).toString('hex');
    return { token, tokenHash: sha256(token), expiresAt: new Date(Date.now() + INVITATION_DAYS * 86_400_000) };
  }

  /** Envoie l'email dans la langue de la personne qui invite. Renvoie false s'il n'a pas pu partir. */
  private async deliver(inv: TeamInvitation, token: string, owner: User, inviter: User): Promise<boolean> {
    const link = `${frontendUrl()}/auth/invitation?token=${token}`;
    const mail = teamInvitationMail({
      lang: pickMailLang(inviter.language, owner.language), name: inv.name, companyName: owner.companyName || '', inviterName: inviter.name, link, days: INVITATION_DAYS,
    });
    const sent = await this.mail.trySend({ to: inv.email, ...mail });
    // Le lien contient le jeton : il n'est écrit dans les journaux qu'en développement, quand aucun serveur d'envoi n'est configuré.
    if (!sent && process.env.NODE_ENV !== 'production' && !this.mail.isConfigured()) {
      console.warn(`[team] SMTP non configuré : lien d'invitation pour ${inv.email} -> ${link}`);
      return true;
    }
    return sent;
  }

  private notDelivered() {
    return new ServiceUnavailableException({ statusCode: 503, error: 'Service Unavailable', code: 'MAIL_NOT_SENT', message: 'L’email d’invitation n’a pas pu être envoyé. Réessayez dans quelques minutes.' });
  }

  // ───────────── Côté société ─────────────

  async list(ownerId: number): Promise<InvitationView[]> {
    const rows = await this.ds.getRepository(TeamInvitation).find({ where: { ownerId }, order: { createdAt: 'DESC', id: 'DESC' }, take: 200 });
    return rows.map(invitationView);
  }

  async create(ownerId: number, actorId: number, dto: { email: string; name: string; role: string; extraPermissions?: string[] }, ip?: string): Promise<InvitationView> {
    this.assertCanDeliver();
    const email = String(dto.email ?? '').trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 190) throw new BadRequestException('Email invalide.');
    const name = cleanPersonName(dto.name);
    if (!(TEAM_ROLES as readonly string[]).includes(dto.role)) throw new BadRequestException('Rôle invalide : choisissez un rôle d’équipe.');
    const extraPermissions = cleanPermissions(dto.extraPermissions) || null;

    const fresh = this.newToken();
    const { inv, owner, inviter } = await this.ds.transaction(async (em) => {
      const owner = await this.lockOwner(em, ownerId);
      if (!owner) throw new ForbiddenException('Le compte de la société est introuvable ou désactivé.');
      const inviter = actorId === owner.id ? owner : await em.getRepository(User).findOne({ where: { id: actorId } });
      if (!inviter) throw new ForbiddenException('Compte introuvable.');
      await this.assertDailyCap(em, ownerId);
      if (await this.emailTaken(em, email)) throw new ConflictException({ statusCode: 409, error: 'Conflict', code: 'EMAIL_TAKEN', message: 'Cette adresse email a déjà un compte Inovexa ERP : elle ne peut pas être invitée.' });

      const repo = em.getRepository(TeamInvitation);
      const open = await repo.createQueryBuilder('i').setLock('pessimistic_write')
        .where('i.ownerId = :ownerId AND i.email = :email AND i.acceptedAt IS NULL AND i.revokedAt IS NULL', { ownerId, email }).getMany();
      const now = new Date();
      if (open.some((i) => invitationStatus(i, now) === 'pending')) {
        throw new ConflictException({ statusCode: 409, error: 'Conflict', code: 'INVITATION_PENDING', message: 'Une invitation est déjà en attente pour cette adresse : renvoyez-la, ou annulez-la avant d’en créer une autre.' });
      }
      // Une invitation expirée pour la même adresse est close : la nouvelle la remplace.
      for (const old of open) { old.revokedAt = now; await repo.save(old); }

      if (owner.userLimit && (await this.seatsUsed(em, ownerId)) >= owner.userLimit) {
        throw new BadRequestException({ statusCode: 400, error: 'Bad Request', code: 'USER_LIMIT_REACHED', message: limitMessage(owner.userLimit) });
      }
      const inv = await repo.save(repo.create({
        ownerId, email, name, role: dto.role, extraPermissions, tokenHash: fresh.tokenHash, expiresAt: fresh.expiresAt, invitedBy: inviter.id,
        acceptedAt: null, acceptedUserId: null, revokedAt: null, resendCount: 0, lastSentAt: now, sendLog: [now.toISOString()],
      }));
      return { inv, owner, inviter };
    });

    if (!(await this.deliver(inv, fresh.token, owner, inviter))) {
      // L'email n'est pas parti : l'invitation n'a aucune raison d'exister (personne n'a le lien).
      await this.ds.getRepository(TeamInvitation).delete({ id: inv.id, ownerId });
      throw this.notDelivered();
    }
    void this.audit.record({ userId: ownerId, actorId, action: 'team_invitation_sent', entity: 'team_invitation', entityId: inv.id, ip: ip || null, status: 201, details: { email, role: inv.role } });
    return invitationView(inv);
  }

  /** Renvoi : NOUVEAU jeton, nouvelle échéance ; le lien précédent cesse de fonctionner. */
  async resend(ownerId: number, actorId: number, id: number, ip?: string): Promise<InvitationView> {
    this.assertCanDeliver();
    const fresh = this.newToken();
    const { inv, owner, inviter } = await this.ds.transaction(async (em) => {
      const owner = await this.lockOwner(em, ownerId);
      if (!owner) throw new ForbiddenException('Le compte de la société est introuvable ou désactivé.');
      const inviter = actorId === owner.id ? owner : await em.getRepository(User).findOne({ where: { id: actorId } });
      if (!inviter) throw new ForbiddenException('Compte introuvable.');
      const repo = em.getRepository(TeamInvitation);
      const inv = await repo.findOne({ where: { id, ownerId }, lock: { mode: 'pessimistic_write' } });
      if (!inv) throw new NotFoundException('Invitation introuvable');
      if (inv.acceptedAt) throw new ConflictException('Cette invitation a déjà été acceptée.');
      if (inv.revokedAt) throw new ConflictException('Cette invitation a été annulée : créez-en une nouvelle.');
      await this.assertDailyCap(em, ownerId);
      if (await this.emailTaken(em, inv.email)) throw new ConflictException({ statusCode: 409, error: 'Conflict', code: 'EMAIL_TAKEN', message: 'Cette adresse email a désormais un compte Inovexa ERP : l’invitation ne peut plus être envoyée.' });
      // Une invitation expirée ne comptait plus dans les places : la renvoyer en reprend une.
      if (owner.userLimit && (await this.seatsUsed(em, ownerId, inv.id)) >= owner.userLimit) {
        throw new BadRequestException({ statusCode: 400, error: 'Bad Request', code: 'USER_LIMIT_REACHED', message: limitMessage(owner.userLimit) });
      }
      const now = new Date();
      inv.tokenHash = fresh.tokenHash;
      inv.expiresAt = fresh.expiresAt;
      inv.resendCount = (inv.resendCount ?? 0) + 1;
      inv.lastSentAt = now;
      inv.sendLog = [...(inv.sendLog || []), now.toISOString()].slice(-50);
      return { inv: await repo.save(inv), owner, inviter };
    });
    if (!(await this.deliver(inv, fresh.token, owner, inviter))) throw this.notDelivered();
    void this.audit.record({ userId: ownerId, actorId, action: 'team_invitation_resent', entity: 'team_invitation', entityId: inv.id, ip: ip || null, status: 200, details: { email: inv.email } });
    return invitationView(inv);
  }

  async revoke(ownerId: number, actorId: number, id: number, ip?: string): Promise<InvitationView> {
    const inv = await this.ds.transaction(async (em) => {
      const repo = em.getRepository(TeamInvitation);
      const row = await repo.findOne({ where: { id, ownerId }, lock: { mode: 'pessimistic_write' } });
      if (!row) throw new NotFoundException('Invitation introuvable');
      if (row.acceptedAt) throw new ConflictException('Cette invitation a déjà été acceptée : désactivez le membre dans la liste de l’équipe.');
      if (!row.revokedAt) { row.revokedAt = new Date(); await repo.save(row); }
      return row;
    });
    void this.audit.record({ userId: ownerId, actorId, action: 'team_invitation_revoked', entity: 'team_invitation', entityId: inv.id, ip: ip || null, status: 200, details: { email: inv.email } });
    return invitationView(inv);
  }

  // ───────────── Côté personne invitée (sans session) ─────────────

  /** Invitation encore utilisable pour ce jeton, avec sa société — ou null. Aucune distinction entre les raisons d'un refus. */
  private async usable(em: EntityManager, token: string, lock: boolean): Promise<{ inv: TeamInvitation; owner: User } | null> {
    const tokenHash = sha256(String(token ?? ''));
    const repo = em.getRepository(TeamInvitation);
    const found = await repo.findOne({ where: { tokenHash } });
    if (!found) return null;
    const owner = lock ? await this.lockOwner(em, found.ownerId) : await em.getRepository(User).findOne({ where: { id: found.ownerId } });
    if (!owner || owner.isActive === false || owner.ownerId || (owner.role !== 'client' && !isPlatformAdmin(owner.role))) return null;
    // Relue sous verrou : un renvoi, une annulation ou une autre acceptation a pu passer entre-temps.
    const inv = lock ? await repo.findOne({ where: { id: found.id, tokenHash }, lock: { mode: 'pessimistic_write' } }) : found;
    if (!inv || invitationStatus(inv) !== 'pending') return null;
    return { inv, owner };
  }

  /** Ce que la page d'acceptation affiche. */
  async preview(token: string) {
    const hit = await this.usable(this.ds.manager, token, false);
    if (!hit) throw invalidLink();
    return { companyName: hit.owner.companyName || '', email: hit.inv.email, name: hit.inv.name, role: hit.inv.role, expiresAt: hit.inv.expiresAt };
  }

  /**
   * Acceptation : crée le compte du membre dans la société qui a invité, avec l'adresse et le rôle de l'invitation, puis ouvre
   * une session. Détenir le lien reçu par email prouve que la boîte appartient à la personne : l'adresse est marquée vérifiée.
   * Usage unique : l'invitation est relue et marquée acceptée sous verrou, dans la même transaction que la création du compte.
   */
  async accept(dto: { token: string; password: string; name?: string; language?: string }, ip?: string) {
    // Premier contrôle sans verrou ni calcul coûteux : un lien invalide ne déclenche aucun hachage de mot de passe.
    const first = await this.usable(this.ds.manager, dto.token, false);
    if (!first) throw invalidLink();
    assertStrongPassword(dto.password, first.inv.email);
    const name = dto.name !== undefined && String(dto.name).trim() !== '' ? cleanPersonName(dto.name) : first.inv.name;
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const { user, owner, inv } = await this.ds.transaction(async (em) => {
      const hit = await this.usable(em, dto.token, true);
      if (!hit) throw invalidLink();
      const { inv, owner } = hit;
      if (!(TEAM_ROLES as readonly string[]).includes(inv.role)) throw invalidLink();
      if (await this.emailTaken(em, inv.email)) {
        throw new ConflictException({ statusCode: 409, error: 'Conflict', code: 'EMAIL_TAKEN', message: 'Un compte existe déjà avec cette adresse email : connectez-vous, ou réinitialisez votre mot de passe.' });
      }
      // La formule a pu changer depuis l'envoi : la place est revérifiée. Seuls les comptes déjà ouverts comptent ici (le
      // propriétaire et les membres actifs) : entre plusieurs invitations en attente, la première acceptée prend la place.
      const occupied = 1 + (await em.getRepository(User).count({ where: { ownerId: owner.id, isActive: true } }));
      if (owner.userLimit && occupied >= owner.userLimit) {
        throw new ForbiddenException({ statusCode: 403, error: 'Forbidden', code: 'USER_LIMIT_REACHED', message: 'L’équipe de cette société est complète : demandez à la personne qui vous a invité de libérer une place.' });
      }
      const now = new Date();
      const users = em.getRepository(User);
      let user: User;
      try {
        user = await users.save(users.create({
          email: inv.email, password: passwordHash, name, companyName: owner.companyName || null, role: inv.role, isActive: true, ownerId: owner.id,
          extraPermissions: inv.extraPermissions?.length ? inv.extraPermissions : null, signupSource: 'invitation', emailVerifiedAt: now,
          language: pickMailLang(dto.language, owner.language), lastLoginAt: now,
        } as Partial<User>) as User);
      } catch (e: any) {
        if (e?.code === '23505' || e?.driverError?.code === '23505') throw new ConflictException({ statusCode: 409, error: 'Conflict', code: 'EMAIL_TAKEN', message: 'Un compte existe déjà avec cette adresse email : connectez-vous, ou réinitialisez votre mot de passe.' });
        throw e;
      }
      inv.acceptedAt = now;
      inv.acceptedUserId = user.id;
      await em.getRepository(TeamInvitation).save(inv);
      return { user, owner, inv };
    });

    void this.audit.record({ userId: owner.id, actorId: user.id, actorEmail: user.email, action: 'team_invitation_accepted', entity: 'team_invitation', entityId: inv.id, ip: ip || null, status: 201, details: { role: user.role } });
    return this.auth.sessionFor(user, owner);
  }
}
