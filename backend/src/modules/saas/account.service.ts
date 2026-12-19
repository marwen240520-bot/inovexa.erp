import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { MailService } from '../../common/mail/mail.service';
import { pickMailLang } from '../../common/mail/auth-mails';
import { suspendedMail } from '../../common/mail/account-mails';
import { AuditService } from '../../common/audit/audit.service';
import { frontendUrl } from '../../common/origins';
import { PlatformSettings } from './entities/saas.entity';
import { Sector } from './entities/sector.entity';
import { SaasSettingsService } from './saas-settings.service';
import { AccountAccess, CORE_MODULES, MODULE_KEYS, blockMessage, isModuleEnabled, modulesFromList, resolveAccess } from './account-access';
import { needsSetup } from './account-setup';

const DAY = 24 * 3_600_000;
const frontend = () => frontendUrl();

/** État d'un compte renvoyé au navigateur (/auth/login, /auth/me, /account…). Inovexa ERP est gratuit : rien n'expire. */
export interface AccountView {
  status: string; blocked: boolean; reason: string | null; message: string | null;
  /** Toujours vrai : l'ERP est gratuit, 100 % en ligne, sans abonnement. */
  free: true;
  sector: string | null; emailVerified: boolean;
  /** Vrai tant que le propriétaire d'un compte inscrit par email ou Google n'a pas terminé l'assistant de configuration (/setup). */
  setupRequired: boolean;
}

/**
 * Cycle de vie des comptes : inscription gratuite, secteur et modules choisis par le client, suspension ou fermeture par
 * l'administrateur — et les chiffres du tableau de bord administrateur. Aucun essai, aucun abonnement, aucun paiement.
 */
@Injectable()
export class AccountService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly settings: SaasSettingsService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  private users(em?: EntityManager) {
    return (em || this.ds.manager).getRepository(User);
  }

  /** Compte propriétaire (jamais un membre d'équipe ni un administrateur). */
  async owner(id: number, em?: EntityManager): Promise<User> {
    const user = await this.users(em).findOne({ where: { id, role: 'client', ownerId: IsNull() } });
    if (!user) throw new NotFoundException('Compte introuvable');
    return user;
  }

  // ───────────── État du compte ─────────────

  access(owner: User, settings: PlatformSettings): AccountAccess {
    return resolveAccess(owner, { requireEmailVerification: this.settings.verificationRequired(settings) });
  }

  /** `isMember` : la requête vient d'un membre d'équipe — la configuration est l'affaire du propriétaire, jamais d'un membre. */
  view(owner: User, settings: PlatformSettings, opts: { isMember?: boolean } = {}): AccountView {
    const a = this.access(owner, settings);
    return {
      status: a.status, blocked: a.blocked, reason: a.reason, message: a.blocked ? blockMessage(a.reason) : null, free: true,
      sector: owner.sector ?? null, emailVerified: !!owner.emailVerifiedAt || owner.signupSource !== 'self',
      setupRequired: !opts.isMember && needsSetup(owner),
    };
  }

  /** Modules PAR DÉFAUT d'un secteur (tous les modules si le secteur est inconnu). Une aide au démarrage, pas une limite. */
  async sectorModules(code: string | null | undefined, em?: EntityManager): Promise<Record<string, boolean>> {
    const sector = code ? await (em || this.ds.manager).getRepository(Sector).findOne({ where: { code } }) : null;
    const list = sector?.modules?.length ? sector.modules : MODULE_KEYS;
    return modulesFromList(list);
  }

  // ───────────── Modération par l'administrateur ─────────────

  private async log(adminId: number | null, ownerId: number, action: string, details?: any) {
    await this.audit.record({ userId: ownerId, actorId: adminId, action, entity: 'account', entityId: ownerId, details });
  }

  /** Suspend un compte (abus…) : l'ERP se ferme, les données sont conservées. */
  async suspend(ownerId: number, reason: string | undefined, adminId: number) {
    const owner = await this.owner(ownerId);
    owner.accountStatus = 'SUSPENDED';
    owner.statusReason = (reason || '').trim().slice(0, 200) || null;
    owner.statusChangedAt = new Date();
    await this.users().save(owner);
    await this.log(adminId, owner.id, 'account_suspended', { reason: owner.statusReason });
    void this.mail.sendLater({ to: owner.email, ...suspendedMail({ lang: pickMailLang(owner.language), name: owner.name, reason: owner.statusReason, url: `${frontend()}/account` }) });
    return this.view(owner, await this.settings.get());
  }

  /** Lève une suspension ou une fermeture : le compte gratuit est rouvert. */
  async reactivate(ownerId: number, adminId: number) {
    const owner = await this.owner(ownerId);
    owner.accountStatus = 'ACTIVE';
    owner.statusReason = null;
    owner.isActive = true;
    owner.statusChangedAt = new Date();
    await this.users().save(owner);
    await this.log(adminId, owner.id, 'account_reactivated', { status: owner.accountStatus });
    return this.view(owner, await this.settings.get());
  }

  /** Ferme un compte (décision de l'administrateur) : l'ERP se ferme, les données sont conservées et le compte peut être rouvert. */
  async close(ownerId: number, reason: string | undefined, adminId: number) {
    const owner = await this.owner(ownerId);
    owner.accountStatus = 'CANCELLED';
    owner.statusReason = (reason || '').trim().slice(0, 200) || null;
    owner.statusChangedAt = new Date();
    await this.users().save(owner);
    await this.log(adminId, owner.id, 'account_closed', { reason: owner.statusReason });
    return this.view(owner, await this.settings.get());
  }

  // ───────────── Secteur et modules : choisis par le client lui-même ─────────────

  /**
   * Ce que la page « Modules et secteur » affiche :
   *  - recommended = PAR DÉFAUT : le secteur l'ouvre au départ ;
   *  - enabled     = ACTIVÉ : le client l'a ouvert. Tous les modules sont gratuits, aucun n'est verrouillé.
   */
  async modulesView(ownerId: number) {
    const owner = await this.owner(ownerId);
    const sectorMods = await this.sectorModules(owner.sector);
    const sectors = await this.ds.getRepository(Sector).find({ where: { isActive: true }, order: { sortOrder: 'ASC', id: 'ASC' } });
    return {
      sector: owner.sector ?? null,
      modules: MODULE_KEYS.filter((k) => !CORE_MODULES.includes(k)).map((key) => ({
        key,
        enabled: isModuleEnabled(owner.modules, key),
        recommended: sectorMods[key] === true,
      })),
      sectors: sectors.map((s) => ({ code: s.code, name: s.name, nameEn: s.nameEn, modules: s.modules || [] })),
    };
  }

  /** Le propriétaire ouvre ou ferme lui-même ses modules : tous sont gratuits. */
  async setModules(ownerId: number, list: unknown, actorId: number) {
    if (!Array.isArray(list)) throw new BadRequestException('Liste de modules attendue.');
    const wanted = Array.from(new Set(list.map(String)));
    const unknown = wanted.filter((m) => !(MODULE_KEYS as readonly string[]).includes(m));
    if (unknown.length) throw new BadRequestException(`Module inconnu : ${unknown.join(', ')}.`);
    const owner = await this.owner(ownerId);
    owner.modules = modulesFromList(wanted);
    await this.users().save(owner);
    await this.audit.record({ userId: owner.id, actorId, action: 'modules_changed', entity: 'account', entityId: owner.id, details: { modules: wanted.filter((m) => !CORE_MODULES.includes(m)) } });
    return this.modulesView(owner.id);
  }

  /** Le propriétaire change lui-même de secteur ; avec applyModules, il reçoit les modules conseillés pour ce secteur. */
  async setSector(ownerId: number, code: unknown, applyModules: boolean, actorId: number) {
    const sector = await this.ds.getRepository(Sector).findOne({ where: { code: String(code || '').toLowerCase(), isActive: true } });
    if (!sector) throw new BadRequestException('Choisissez votre secteur d’activité dans la liste.');
    const owner = await this.owner(ownerId);
    owner.sector = sector.code;
    if (applyModules) owner.modules = await this.sectorModules(sector.code);
    await this.users().save(owner);
    await this.audit.record({ userId: owner.id, actorId, action: 'sector_changed', entity: 'account', entityId: owner.id, details: { sector: sector.code, applyModules } });
    return this.modulesView(owner.id);
  }

  // ───────────── Tableau de bord administrateur ─────────────

  /** Chiffres calculés uniquement à partir des comptes enregistrés en base (l'ERP est gratuit : aucun revenu à suivre). */
  async overview(range: { from?: string; to?: string }) {
    const now = new Date();
    const to = range.to ? new Date(range.to) : now;
    const from = range.from ? new Date(range.from) : new Date(to.getTime() - 30 * DAY);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from.getTime() > to.getTime()) throw new BadRequestException('Période invalide.');
    const toEnd = new Date(to.getTime());
    if (range.to && /^\d{4}-\d{2}-\d{2}$/.test(range.to)) toEnd.setUTCHours(23, 59, 59, 999);
    const inRange = (d: Date | null | undefined) => !!d && new Date(d).getTime() >= from.getTime() && new Date(d).getTime() <= toEnd.getTime();

    const owners = await this.users().find({
      where: { role: 'client', ownerId: IsNull() },
      select: ['id', 'role', 'accountStatus', 'statusChangedAt', 'emailVerifiedAt', 'signupSource', 'sector', 'modules', 'isActive', 'createdAt', 'lastLoginAt'],
    });
    const sectors = await this.ds.getRepository(Sector).find({ select: ['code', 'name'] });

    const counts = { total: owners.length, active: 0, suspended: 0, closed: 0, unverified: 0, activeLast30Days: 0 };
    const bySector = new Map<string, number>();
    const byModule = new Map<string, number>();
    const bySource = new Map<string, number>();
    const settings = await this.settings.get();
    const verification = this.settings.verificationRequired(settings);

    for (const o of owners) {
      const a = resolveAccess(o, { requireEmailVerification: verification });
      const status = o.isActive === false ? 'SUSPENDED' : a.status;
      if (status === 'ACTIVE') counts.active++;
      else if (status === 'SUSPENDED') counts.suspended++;
      else if (status === 'CANCELLED') counts.closed++;
      if (a.reason === 'EMAIL_NOT_VERIFIED') counts.unverified++;
      if (o.lastLoginAt && now.getTime() - new Date(o.lastLoginAt).getTime() <= 30 * DAY) counts.activeLast30Days++;

      bySector.set(o.sector || '', (bySector.get(o.sector || '') || 0) + 1);
      bySource.set(o.signupSource || 'admin', (bySource.get(o.signupSource || 'admin') || 0) + 1);
      if (status === 'ACTIVE') {
        const mods = o.modules && Object.keys(o.modules).length ? o.modules : null;
        for (const key of MODULE_KEYS) if (!mods || mods[key] === true) byModule.set(key, (byModule.get(key) || 0) + 1);
      }
    }

    // Inscriptions par mois sur la période
    const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const months: string[] = [];
    for (let d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1)); d.getTime() <= toEnd.getTime() && months.length < 60; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(monthKey(d));
    const signupsByMonth = new Map(months.map((m) => [m, 0]));
    const signups = owners.filter((o) => inRange(o.createdAt));
    for (const o of signups) { const k = monthKey(new Date(o.createdAt)); if (signupsByMonth.has(k)) signupsByMonth.set(k, signupsByMonth.get(k)! + 1); }
    const closures = owners.filter((o) => (o.accountStatus === 'CANCELLED' || o.accountStatus === 'SUSPENDED') && inRange(o.statusChangedAt)).length;
    const names = new Map(sectors.map((s) => [s.code, s.name]));

    return {
      range: { from: from.toISOString(), to: toEnd.toISOString() },
      customers: counts,
      newRegistrations: signups.length,
      registrationsByMonth: months.map((m) => ({ month: m, count: signupsByMonth.get(m)! })),
      closures,
      modules: Array.from(byModule.entries()).map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count),
      sectors: Array.from(bySector.entries()).map(([code, count]) => ({ code: code || null, name: code ? names.get(code) || code : 'Non renseigné', count })).sort((a, b) => b.count - a.count),
      sources: Array.from(bySource.entries()).map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count),
    };
  }

  /** Liste des comptes pour l'administrateur : recherche, filtres, pagination côté serveur. */
  async accounts(f: { q?: string; status?: string; sector?: string; source?: string; limit?: number; offset?: number; sort?: string }) {
    const settings = await this.settings.get();
    const qb = this.users().createQueryBuilder('u').where(`u.role = 'client' AND u.ownerId IS NULL`);
    if (f.q) qb.andWhere('(LOWER(u.email) LIKE :q OR LOWER(u.name) LIKE :q OR LOWER(COALESCE(u.companyName, \'\')) LIKE :q OR COALESCE(u.phone, \'\') LIKE :q)', { q: `%${f.q.trim().toLowerCase()}%` });
    if (f.sector) qb.andWhere(f.sector === 'none' ? 'u.sector IS NULL' : 'u.sector = :sector', { sector: f.sector });
    if (f.source) qb.andWhere('u.signupSource = :source', { source: f.source });
    const sort = f.sort === 'name' ? 'u.companyName' : f.sort === 'login' ? 'u.lastLoginAt' : 'u.createdAt';
    qb.orderBy(sort, f.sort === 'name' ? 'ASC' : 'DESC', 'NULLS LAST').addOrderBy('u.id', 'DESC');

    // Le filtre d'état s'applique sur l'état calculé (anciens états TRIAL / EXPIRED = compte ouvert) :
    // fermé = accountStatus CANCELLED ; suspendu = non fermé ET (désactivé OU accountStatus SUSPENDED) ; sinon ouvert.
    // Le calcul se fait dans PostgreSQL : on ne charge plus tous les comptes en mémoire, seulement la page demandée.
    const closed = `COALESCE(u.accountStatus, '') = 'CANCELLED'`;
    const suspended = `(COALESCE(u.accountStatus, '') <> 'CANCELLED' AND (COALESCE(u.isActive, true) = false OR COALESCE(u.accountStatus, '') = 'SUSPENDED'))`;
    if (f.status === 'CANCELLED') qb.andWhere(closed);
    else if (f.status === 'SUSPENDED') qb.andWhere(suspended);
    else if (f.status === 'ACTIVE') qb.andWhere(`NOT ${closed} AND NOT ${suspended}`);
    else if (f.status) qb.andWhere('1 = 0'); // état inconnu : aucun résultat, comme avant
    const limit = Math.min(Math.max(Number(f.limit) || 25, 1), 200);
    const offset = Math.max(Number(f.offset) || 0, 0);
    const total = await qb.getCount();
    const users = total > offset
      ? await qb
          .select(['u.id', 'u.email', 'u.name', 'u.companyName', 'u.phone', 'u.sector', 'u.signupSource', 'u.createdAt', 'u.lastLoginAt', 'u.isActive', 'u.modules', 'u.role', 'u.accountStatus', 'u.emailVerifiedAt'])
          .offset(offset).limit(limit).getMany()
      : [];
    const page = users.map((u) => {
      const a = this.view(u, settings);
      return { u, a: u.isActive === false && a.status !== 'CANCELLED' ? { ...a, status: 'SUSPENDED', blocked: true, reason: 'SUSPENDED' } : a };
    });
    const ids = page.map((r) => r.u.id);
    const team: Array<{ ownerId: number; n: number }> = ids.length
      ? await this.ds.query(`SELECT "ownerId", COUNT(*)::int AS n FROM "users" WHERE "ownerId" = ANY($1) AND "isActive" = true GROUP BY "ownerId"`, [ids])
      : [];
    const teamBy = new Map(team.map((t) => [t.ownerId, t.n]));
    return {
      total, limit, offset,
      items: page.map(({ u, a }) => ({
        id: u.id, email: u.email, name: u.name, companyName: u.companyName, phone: u.phone, sector: u.sector, signupSource: u.signupSource,
        createdAt: u.createdAt, lastLoginAt: u.lastLoginAt, isActive: u.isActive, modules: u.modules || {}, account: a,
        users: 1 + (teamBy.get(u.id) || 0),
      })),
    };
  }

  /** Fiche complète d'un compte : état, société, équipe, activité récente, volumes de données. */
  async accountDetail(ownerId: number) {
    const settings = await this.settings.get();
    const owner = await this.owner(ownerId);
    const [company] = await this.ds.query(`SELECT "legalName","tradeName","legalForm","taxId","address","city","postalCode","country","phone","email","website","currency","defaultVatRate" FROM "companies" WHERE "userId" = $1`, [ownerId]).catch(() => []);
    const team = await this.users().find({ where: { ownerId }, select: ['id', 'email', 'name', 'role', 'isActive', 'lastLoginAt', 'createdAt'], order: { createdAt: 'ASC' } });
    const activity = await this.ds.query(
      `SELECT "id","actorEmail","action","entity","entityId","method","path","status","createdAt" FROM "audit_logs" WHERE "userId" = $1 ORDER BY "createdAt" DESC, "id" DESC LIMIT 60`, [ownerId],
    ).catch(() => []);
    // Les sept comptages sont indépendants : ils partent ensemble (un aller-retour de base de données au lieu de sept).
    const tables = ['products', 'clients', 'suppliers', 'documents', 'sales', 'purchases', 'employees'] as const;
    const counts = await Promise.all(
      tables.map((table) => this.ds.query(`SELECT COUNT(*)::int AS n FROM "${table}" WHERE "userId" = $1`, [ownerId]).catch(() => [{ n: 0 }])),
    );
    const usage: Record<string, number> = {};
    tables.forEach((table, i) => { usage[table] = counts[i][0]?.n ?? 0; });
    return {
      id: owner.id, email: owner.email, name: owner.name, companyName: owner.companyName, phone: owner.phone, sector: owner.sector,
      signupSource: owner.signupSource, createdAt: owner.createdAt, lastLoginAt: owner.lastLoginAt, isActive: owner.isActive,
      statusReason: owner.statusReason ?? null, statusChangedAt: owner.statusChangedAt ?? null,
      twoFactorEnabled: owner.twoFactorEnabled, googleLinked: !!owner.googleSub, modules: owner.modules || {},
      account: this.view(owner, settings), company: company || null, team, activity, usage,
    };
  }
}
