/* eslint-disable @typescript-eslint/no-explicit-any -- doublures de test (faux dépôt d'utilisateurs, faux services) */
import * as bcrypt from 'bcrypt';
import { LoginThrottleService } from '../../src/common/security/login-throttle.service';
import { AuthService } from '../../src/modules/auth/auth.service';

/**
 * Connexion, mot de passe oublié, réinitialisation : le parcours d'AuthService avec des utilisateurs en mémoire, et le VRAI
 * limiteur (LoginThrottleService en mode mémoire). Protège le passage du limiteur de tentatives en asynchrone.
 */
const PASSWORD = 'Essai#2026ok';

function build() {
  const users: any[] = [];
  const matches = (row: any, where: Record<string, any>) => Object.entries(where).every(([k, v]) => row[k] === v);
  const repo: any = {
    findOne: async ({ where }: any) => users.find((u) => matches(u, where)) ?? null,
    createQueryBuilder: () => {
      let email = '';
      const qb: any = { where: (_s: string, p: any) => { email = p.email ?? p.e; return qb; }, getOne: async () => users.find((u) => u.email.toLowerCase() === email) ?? null };
      return qb;
    },
    save: async (row: any) => row,
    update: async (where: any, patch: any) => { for (const u of users) if (matches(u, where)) Object.assign(u, patch); return { affected: 1 }; },
    increment: async (where: any, col: string, n: number) => { for (const u of users) if (matches(u, where)) u[col] = (u[col] ?? 0) + n; },
  };
  const audit: any[] = [];
  const sent: any[] = [];
  const service = new AuthService(
    repo,
    { sign: (p: any) => `jwt-for-${p.userId}` } as any,
    { trySend: async (m: any) => { sent.push(m); return true; }, isConfigured: () => true } as any,
    { record: async (e: any) => { audit.push(e); } } as any,
    { effectivePermissions: () => [] } as any,
    { get: async () => ({}), verificationRequired: () => false } as any,
    { view: () => ({ status: 'ACTIVE', blocked: false, free: true }), sectorModules: async () => ({}) } as any,
    { getOrCreate: async () => ({}), update: async () => ({}) } as any,
    new LoginThrottleService(),
  );
  const addUser = async (over: Record<string, any> = {}) => {
    const u: any = { id: users.length + 1, email: 'sami@exemple.tn', name: 'Sami', role: 'client', isActive: true, tokenVersion: 0, signupSource: 'self', emailVerifiedAt: new Date(), password: await bcrypt.hash(PASSWORD, 4), ...over };
    users.push(u);
    return u;
  };
  return { service, users, addUser, audit, sent };
}

describe('connexion', () => {
  it('bons identifiants : jeton, profil, et la connexion est journalisée', async () => {
    const { service, addUser, audit } = build();
    await addUser();
    const res: any = await service.login('Sami@Exemple.tn', PASSWORD, undefined, '1.1.1.1');
    expect(res.access_token).toBe('jwt-for-1');
    expect(res.user).toMatchObject({ email: 'sami@exemple.tn', role: 'client' });
    expect(audit.map((a) => a.action)).toContain('login');
  });

  it('mauvais mot de passe et compte inconnu : même réponse 401 (pas d’énumération des comptes)', async () => {
    const { service, addUser } = build();
    await addUser();
    const bad = await service.login('sami@exemple.tn', 'faux', undefined, '1.1.1.1').catch((e) => e);
    const unknown = await service.login('nul@exemple.tn', PASSWORD, undefined, '1.1.1.1').catch((e) => e);
    expect(bad.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(bad.message).toBe(unknown.message);
  });

  it('5 échecs depuis une machine : bloquée même avec le bon mot de passe (429) ; une autre machine peut encore se connecter', async () => {
    const { service, addUser } = build();
    await addUser();
    for (let i = 0; i < 5; i++) await expect(service.login('sami@exemple.tn', 'faux', undefined, '9.9.9.9')).rejects.toMatchObject({ status: 401 });
    await expect(service.login('sami@exemple.tn', PASSWORD, undefined, '9.9.9.9')).rejects.toMatchObject({ status: 429 });
    await expect(service.login('sami@exemple.tn', PASSWORD, undefined, '2.2.2.2')).resolves.toMatchObject({ access_token: 'jwt-for-1' });
  });

  it('30 échecs répartis sur plusieurs machines : le compte est bloqué pour tout le monde', async () => {
    const { service, addUser } = build();
    await addUser();
    for (let i = 0; i < 30; i++) await service.login('sami@exemple.tn', 'faux', undefined, `10.0.0.${i}`).catch(() => undefined);
    await expect(service.login('sami@exemple.tn', PASSWORD, undefined, '2.2.2.2')).rejects.toMatchObject({ status: 429 });
  });

  it('une connexion réussie remet le compteur de la machine à zéro', async () => {
    const { service, addUser } = build();
    await addUser();
    for (let i = 0; i < 4; i++) await service.login('sami@exemple.tn', 'faux', undefined, '3.3.3.3').catch(() => undefined);
    await service.login('sami@exemple.tn', PASSWORD, undefined, '3.3.3.3');
    for (let i = 0; i < 4; i++) await service.login('sami@exemple.tn', 'faux', undefined, '3.3.3.3').catch(() => undefined);
    await expect(service.login('sami@exemple.tn', PASSWORD, undefined, '3.3.3.3')).resolves.toBeDefined();
  });

  it('compte désactivé : refusé seulement avec le bon mot de passe', async () => {
    const { service, addUser } = build();
    await addUser({ isActive: false });
    await expect(service.login('sami@exemple.tn', PASSWORD, undefined, '1.1.1.1')).rejects.toMatchObject({ status: 401, message: 'Compte désactivé' });
  });
});

describe('mot de passe oublié', () => {
  it('compte inconnu : même réponse, aucun email', async () => {
    const { service, sent } = build();
    const res = await service.forgotPassword('personne@exemple.tn');
    expect(res.success).toBe(true);
    expect(sent).toHaveLength(0);
  });

  it('compte connu : même réponse, un email avec un lien, et seule l’empreinte du jeton est gardée', async () => {
    const { service, addUser, sent, users } = build();
    await addUser();
    const generic = await service.forgotPassword('personne@exemple.tn');
    const res = await service.forgotPassword('sami@exemple.tn');
    expect(res).toEqual(generic);
    expect(sent).toHaveLength(1);
    expect(users[0].passwordResetHash).toMatch(/^[0-9a-f]{64}$/);
    expect(users[0].passwordResetExpires.getTime()).toBeGreaterThan(Date.now());
  });

  it('au plus 5 demandes par quart d’heure pour la même adresse (429)', async () => {
    const { service, addUser } = build();
    await addUser();
    for (let i = 0; i < 5; i++) await service.forgotPassword('sami@exemple.tn');
    await expect(service.forgotPassword('sami@exemple.tn')).rejects.toMatchObject({ status: 429 });
  });
});

describe('réinitialisation du mot de passe', () => {
  const prepare = async () => {
    const ctx = build();
    const user = await ctx.addUser();
    await ctx.service.forgotPassword('sami@exemple.tn');
    const link = ctx.sent[0];
    const token = /token=([0-9a-f]{64})/.exec(JSON.stringify(link))![1];
    return { ...ctx, user, token };
  };

  it('jeton valide : mot de passe changé, jeton consommé, toutes les sessions ouvertes fermées (tokenVersion)', async () => {
    const { service, user, token } = await prepare();
    await service.resetPassword('sami@exemple.tn', token, 'Nouveau#2026mdp');
    expect(await bcrypt.compare('Nouveau#2026mdp', user.password)).toBe(true);
    expect(user.passwordResetHash).toBeNull();
    expect(user.tokenVersion).toBe(1);
    await expect(service.resetPassword('sami@exemple.tn', token, 'Autre#2026mdp')).rejects.toMatchObject({ status: 400 });
  });

  it('mot de passe trop faible : refusé, le jeton reste valable', async () => {
    const { service, user, token } = await prepare();
    await expect(service.resetPassword('sami@exemple.tn', token, '123')).rejects.toMatchObject({ status: 400 });
    expect(user.passwordResetHash).not.toBeNull();
  });

  it('jeton faux : 400, et après 5 essais ratés l’adresse est bloquée (429) même avec le bon jeton', async () => {
    const { service, token } = await prepare();
    for (let i = 0; i < 5; i++) await expect(service.resetPassword('sami@exemple.tn', 'f'.repeat(64), 'Nouveau#2026mdp')).rejects.toMatchObject({ status: 400 });
    await expect(service.resetPassword('sami@exemple.tn', token, 'Nouveau#2026mdp')).rejects.toMatchObject({ status: 429 });
  });
});
