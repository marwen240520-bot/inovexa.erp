import { generateKeyPairSync, createSign } from 'crypto';
import { LoginThrottleService } from '../../src/common/security/login-throttle.service';
import { AuthService } from '../../src/modules/auth/auth.service';
import { googleVerifierDeps, resetGoogleKeyCache } from '../../src/modules/auth/google-verifier';

/**
 * Connexion et inscription avec Google : le parcours complet d'AuthService, avec une table d'utilisateurs en mémoire
 * et de vrais jetons signés (la clé publique de test remplace celles de Google).
 */

const GOOGLE_CLIENT = '1234-abc.apps.googleusercontent.com';
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);
function sign(payload: Record<string, any>) {
  const head = b64({ alg: 'RS256', kid: 'k' });
  const body = b64({ iat: now() - 5, exp: now() + 600, ...payload });
  return `${head}.${body}.${createSign('RSA-SHA256').update(`${head}.${body}`).sign(privateKey).toString('base64url')}`;
}
const googleToken = (over: Record<string, any> = {}) => sign({ iss: 'https://accounts.google.com', aud: GOOGLE_CLIENT, sub: 'google-001', email: 'sami@exemple.tn', email_verified: true, name: 'Sami Trabelsi', ...over });

function build(env: { google?: boolean } = { google: true }) {
  const users: any[] = [];
  let nextId = 1;
  const matches = (row: any, where: Record<string, any>) => Object.entries(where).every(([k, v]) => row[k] === v);
  const repo: any = {
    findOne: async ({ where }: any) => users.find((u) => matches(u, where)) ?? null,
    createQueryBuilder: () => {
      let email = '';
      const qb: any = { where: (_sql: string, params: any) => { email = params.email ?? params.e; return qb; }, getOne: async () => users.find((u) => u.email.toLowerCase() === email) ?? null };
      return qb;
    },
    create: (data: any) => ({ ...data }),
    save: async (row: any) => { if (!row.id) { row.id = nextId++; users.push(row); } return row; },
    update: async (where: any, patch: any) => { for (const u of users) if (matches(u, where)) Object.assign(u, patch); return { affected: 1 }; },
    manager: { getRepository: () => ({ findOne: async ({ where }: any) => (['commerce', 'services'].includes(where.code) ? { code: where.code, isActive: true } : null) }) },
  };
  const audit: any[] = [];
  const service = new AuthService(
    repo,
    { sign: (payload: any) => `jwt-for-${payload.userId}` } as any,
    { trySend: async () => false } as any,
    { record: async (entry: any) => { audit.push(entry); } } as any,
    { effectivePermissions: () => [] } as any,
    {
      get: async () => ({ supportEmail: null }),
      googleClientId: () => (env.google ? GOOGLE_CLIENT : null),
    } as any,
    {
      view: (owner: any) => ({ status: owner.accountStatus, blocked: false, free: true }),
      sectorModules: async () => ({ dashboard: true, sales: true }),
    } as any,
    { getOrCreate: async () => ({}), update: async () => ({}) } as any,
    new LoginThrottleService(),
  );
  return { service, users, audit };
}

const signupFields = { intent: 'register' as const, companyName: 'Boutique Sami', sector: 'commerce', phone: '22 535 181', acceptTerms: true };

beforeEach(() => {
  resetGoogleKeyCache();
  googleVerifierDeps.fetchKeys = async () => ({ keys: new Map([['k', publicKey]]), maxAgeSeconds: 3600 });
});

describe('Connexion avec Google', () => {
  it('non configurée : 503, et un jeton invalide est refusé (401) quand elle l’est', async () => {
    await expect(build({ google: false }).service.google({ credential: googleToken() })).rejects.toMatchObject({ status: 503 });
    const { service, audit } = build();
    await expect(service.google({ credential: googleToken({ aud: 'autre.apps.googleusercontent.com' }) })).rejects.toMatchObject({ status: 401 });
    expect(audit).toEqual([expect.objectContaining({ action: 'login_google_failed', status: 401 })]);
  });

  it('aucun compte : 404 ACCOUNT_NOT_FOUND tant que la personne n’a pas demandé à créer le sien', async () => {
    const { service, users } = build();
    await expect(service.google({ credential: googleToken() })).rejects.toMatchObject({ status: 404, response: { code: 'ACCOUNT_NOT_FOUND', email: 'sami@exemple.tn', name: 'Sami Trabelsi' } });
    expect(users).toHaveLength(0);
  });

  it('inscription : compte gratuit ouvert (sans essai ni échéance), rôle client, adresse déjà confirmée, nom lu dans le jeton', async () => {
    const { service, users } = build();
    const res = await service.google({ credential: googleToken(), ...signupFields });
    expect(res.created).toBe(true);
    expect(res.access_token).toBe('jwt-for-1');
    const u = users[0];
    expect(u).toMatchObject({ email: 'sami@exemple.tn', name: 'Sami Trabelsi', role: 'client', accountStatus: 'ACTIVE', expiryEnforced: false, signupSource: 'google', googleSub: 'google-001', companyName: 'Boutique Sami', phone: '+21622535181', sector: 'commerce' });
    expect(u.emailVerifiedAt).toBeInstanceOf(Date);
    // L'ERP est gratuit : aucune date d'essai ni d'échéance n'est posée.
    expect(u.trialEndsAt ?? null).toBeNull();
    expect(u.subscriptionEnd ?? null).toBeNull();
  });

  it('inscription : conditions exigées ; société, secteur et téléphone refusés quand ils sont fournis mais invalides', async () => {
    const { service, users } = build();
    await expect(service.google({ credential: googleToken(), ...signupFields, acceptTerms: false })).rejects.toMatchObject({ status: 400 });
    await expect(service.google({ credential: googleToken(), ...signupFields, companyName: ' ' })).rejects.toMatchObject({ status: 400 });
    await expect(service.google({ credential: googleToken(), ...signupFields, companyName: 'B' })).rejects.toMatchObject({ status: 400 });
    await expect(service.google({ credential: googleToken(), ...signupFields, sector: 'astrologie' })).rejects.toMatchObject({ status: 400 });
    await expect(service.google({ credential: googleToken(), ...signupFields, phone: '12' })).rejects.toMatchObject({ status: 400 });
    expect(users).toHaveLength(0);
  });

  it('inscription minimale (conditions seules) : compte ouvert sans société ni secteur, configuration encore à faire', async () => {
    const { service, users, audit } = build();
    const res = await service.google({ credential: googleToken(), intent: 'register', acceptTerms: true });
    expect(res.created).toBe(true);
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ email: 'sami@exemple.tn', name: 'Sami Trabelsi', role: 'client', signupSource: 'google', companyName: null, sector: null, phone: null, accountStatus: 'ACTIVE' });
    expect(users[0].emailVerifiedAt).toBeInstanceOf(Date);
    expect(users[0].setupCompletedAt).toBeNull();
    expect(audit[0]).toMatchObject({ action: 'account_registered', details: { setupPending: true } });
  });

  it('inscription minimale avec l’édition choisie sur le site : le secteur est enregistré, la configuration reste à faire', async () => {
    const { service, users } = build();
    await service.google({ credential: googleToken(), intent: 'register', acceptTerms: true, sector: 'services' });
    expect(users[0]).toMatchObject({ sector: 'services', companyName: null });
    expect(users[0].setupCompletedAt).toBeNull();
  });

  it('inscription complète (société et secteur fournis, ancien formulaire) : rien à configurer ensuite', async () => {
    const { service, users, audit } = build();
    await service.google({ credential: googleToken(), ...signupFields });
    expect(users[0].setupCompletedAt).toBeInstanceOf(Date);
    expect(audit[0]).toMatchObject({ action: 'account_registered', details: { setupPending: false } });
  });

  it('connexion suivante : retrouvée par l’identifiant Google (même si l’adresse a changé chez Google), sans second compte', async () => {
    const { service, users, audit } = build();
    await service.google({ credential: googleToken(), ...signupFields });
    const res = await service.google({ credential: googleToken({ email: 'sami.nouveau@exemple.tn' }) });
    expect(res.created).toBe(false);
    expect(res.user.email).toBe('sami@exemple.tn');
    expect(users).toHaveLength(1);
    expect(audit.map((a) => a.action)).toEqual(['account_registered', 'login_google']);
  });

  it('compte existant créé par email : relié à Google à la première connexion (adresse vérifiée par Google)', async () => {
    const { service, users } = build();
    users.push({ id: 7, email: 'sami@exemple.tn', name: 'Sami', role: 'client', isActive: true, accountStatus: 'ACTIVE', googleSub: null, emailVerifiedAt: null, ownerId: null });
    const res = await service.google({ credential: googleToken() });
    expect(res.created).toBe(false);
    expect(users[0]).toMatchObject({ id: 7, googleSub: 'google-001' });
    expect(users[0].emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('compte ouvert par inscription avec cette adresse, jamais vérifiée : mot de passe, sessions et double authentification du créateur annulés avant le rattachement', async () => {
    const { service, users, audit } = build();
    users.push({ id: 7, email: 'sami@exemple.tn', name: 'Inconnu', role: 'client', isActive: true, accountStatus: 'ACTIVE', signupSource: 'self', password: 'hash-du-createur', tokenVersion: 2, twoFactorEnabled: true, twoFactorSecret: 'JBSWY3DPEHPK3PXP', googleSub: null, emailVerifiedAt: null, ownerId: null });
    const res = await service.google({ credential: googleToken() });
    expect(res.created).toBe(false);
    expect(users[0]).toMatchObject({ googleSub: 'google-001', tokenVersion: 3, twoFactorEnabled: false, twoFactorSecret: null });
    expect(users[0].password).not.toBe('hash-du-createur');
    expect(audit.map((a) => a.action)).toEqual(['social_link_credentials_reset', 'login_google']);
    expect(audit[0].details).toEqual({ provider: 'google' });
  });

  it('… mais une adresse déjà vérifiée garde son mot de passe : le compte est seulement relié', async () => {
    const { service, users, audit } = build();
    users.push({ id: 7, email: 'sami@exemple.tn', name: 'Sami', role: 'client', isActive: true, accountStatus: 'ACTIVE', signupSource: 'self', password: 'hash-de-sami', tokenVersion: 2, googleSub: null, emailVerifiedAt: new Date(), ownerId: null });
    await service.google({ credential: googleToken() });
    expect(users[0]).toMatchObject({ googleSub: 'google-001', password: 'hash-de-sami', tokenVersion: 2 });
    expect(audit.map((a) => a.action)).toEqual(['login_google']);
  });

  it('adresse non vérifiée par Google : refusée, et le compte qui porte cette adresse n’est pas relié', async () => {
    const { service, users } = build();
    users.push({ id: 7, email: 'sami@exemple.tn', name: 'Sami', role: 'client', isActive: true, googleSub: null, ownerId: null });
    await expect(service.google({ credential: googleToken({ email_verified: false }) })).rejects.toMatchObject({ status: 401 });
    expect(users[0].googleSub).toBeNull();
  });

  it('refus : compte relié à un autre compte Google, compte désactivé, administrateur de la plateforme', async () => {
    const base = { email: 'sami@exemple.tn', name: 'Sami', isActive: true, ownerId: null };
    let ctx = build();
    ctx.users.push({ id: 1, ...base, role: 'client', googleSub: 'google-999' });
    await expect(ctx.service.google({ credential: googleToken() })).rejects.toMatchObject({ status: 401 });
    ctx = build();
    ctx.users.push({ id: 1, ...base, role: 'client', googleSub: 'google-001', isActive: false });
    await expect(ctx.service.google({ credential: googleToken() })).rejects.toMatchObject({ status: 401 });
    ctx = build();
    ctx.users.push({ id: 1, ...base, role: 'admin', googleSub: null });
    await expect(ctx.service.google({ credential: googleToken() })).rejects.toMatchObject({ status: 403 });
    expect(ctx.users[0].googleSub).toBeNull();
  });

  it('membre d’équipe : refusé quand le compte de sa société est désactivé', async () => {
    const { service, users } = build();
    users.push({ id: 1, email: 'patron@exemple.tn', name: 'Patron', role: 'client', isActive: false, ownerId: null });
    users.push({ id: 2, email: 'sami@exemple.tn', name: 'Sami', role: 'sales', isActive: true, googleSub: 'google-001', ownerId: 1, emailVerifiedAt: new Date() });
    await expect(service.google({ credential: googleToken() })).rejects.toMatchObject({ status: 401 });
  });

  it('double authentification : le code est exigé avant d’ouvrir la session', async () => {
    const { service, users } = build();
    users.push({ id: 1, email: 'sami@exemple.tn', name: 'Sami', role: 'client', isActive: true, googleSub: 'google-001', ownerId: null, twoFactorEnabled: true, twoFactorSecret: 'JBSWY3DPEHPK3PXP' });
    await expect(service.google({ credential: googleToken() })).rejects.toMatchObject({ status: 401, response: { requires2fa: true } });
    await expect(service.google({ credential: googleToken(), otp: '000000' })).rejects.toMatchObject({ status: 401, response: { requires2fa: true } });
  });
});
