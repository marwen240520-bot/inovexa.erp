import { generateKeyPairSync, createSign, KeyObject } from 'crypto';
import { ACCOUNT_BLOCKED_CODE, blockMessage, effectiveModules, isAllowedWhenBlocked, modulesFromList, resolveAccess } from '../../src/modules/saas/account-access';
import { isModuleEnabled, missingModuleFor } from '../../src/modules/auth/access.guard';
import { googleVerifierDeps, resetGoogleKeyCache, verifyGoogleIdToken } from '../../src/modules/auth/google-verifier';
import { appleVerifierDeps, resetAppleKeyCache, verifyAppleIdToken } from '../../src/modules/auth/apple-verifier';
import { formatPhone, normalizePhone } from '../../src/common/phone';
import { stripProtected } from '../../src/modules/saas/admin.guard';
import { CATALOG_V1, CATALOG_V2, CATALOG_V3, CATALOG_VERSION, DEFAULT_SECTORS, DEFAULT_SERVICE_OFFERS } from '../../src/modules/saas/saas-defaults';
import * as defaults from '../../src/modules/saas/saas-defaults';
import { MODULE_KEYS } from '../../src/modules/saas/account-access';

const NOW = new Date('2026-11-25T12:00:00Z');
const hours = (n: number) => new Date(NOW.getTime() + n * 3_600_000);
const owner = (over: Record<string, any> = {}) => ({ role: 'client', accountStatus: 'ACTIVE', signupSource: 'self', emailVerifiedAt: NOW, ...over });

describe('resolveAccess — Inovexa ERP est gratuit : rien n’expire', () => {
  it('un compte ouvert le reste, sans échéance', () => {
    expect(resolveAccess(owner())).toEqual({ status: 'ACTIVE', blocked: false, reason: null });
  });

  it('anciens états de l’essai et de l’abonnement (TRIAL, EXPIRED) : le compte est ouvert, quelles que soient les dates', () => {
    for (const legacy of [
      { accountStatus: 'TRIAL', trialEndsAt: hours(-72) },
      { accountStatus: 'TRIAL', trialEndsAt: null },
      { accountStatus: 'EXPIRED', statusReason: 'TRIAL_EXPIRED', trialEndsAt: hours(-1) },
      { accountStatus: 'EXPIRED', statusReason: 'SUBSCRIPTION_EXPIRED', subscriptionEnd: hours(-24 * 400) },
      { accountStatus: 'ACTIVE', subscriptionEnd: hours(-1), expiryEnforced: true },
    ]) {
      expect(resolveAccess(owner(legacy))).toEqual({ status: 'ACTIVE', blocked: false, reason: null });
    }
  });

  it('suspendu ou fermé par l’administrateur : fermé', () => {
    expect(resolveAccess(owner({ accountStatus: 'SUSPENDED' }))).toEqual({ status: 'SUSPENDED', blocked: true, reason: 'SUSPENDED' });
    expect(resolveAccess(owner({ accountStatus: 'CANCELLED' }))).toEqual({ status: 'CANCELLED', blocked: true, reason: 'CANCELLED' });
  });

  it('l’administrateur de la plateforme n’a pas de compte client', () => {
    for (const role of ['admin', 'super_admin']) {
      expect(resolveAccess({ role, accountStatus: 'SUSPENDED' })).toEqual({ status: 'ACTIVE', blocked: false, reason: null });
    }
  });

  it('confirmation de l’adresse email exigée : bloque seulement les comptes inscrits seuls et non confirmés', () => {
    const opts = { requireEmailVerification: true };
    expect(resolveAccess(owner({ emailVerifiedAt: null }), opts)).toEqual({ status: 'ACTIVE', blocked: true, reason: 'EMAIL_NOT_VERIFIED' });
    expect(resolveAccess(owner({ accountStatus: 'TRIAL', emailVerifiedAt: null }), opts)).toMatchObject({ blocked: true, reason: 'EMAIL_NOT_VERIFIED' });
    expect(resolveAccess(owner(), opts).blocked).toBe(false);
    expect(resolveAccess(owner({ emailVerifiedAt: null, signupSource: 'admin' }), opts).blocked).toBe(false);
    expect(resolveAccess(owner({ emailVerifiedAt: null, signupSource: 'google' }), opts).blocked).toBe(false);
    // Sans l'option, rien n'est bloqué
    expect(resolveAccess(owner({ emailVerifiedAt: null })).blocked).toBe(false);
    // Une suspension passe avant l'adresse à confirmer
    expect(resolveAccess(owner({ accountStatus: 'SUSPENDED', emailVerifiedAt: null }), opts).reason).toBe('SUSPENDED');
  });

  it('un état inconnu est traité comme un compte ouvert', () => {
    expect(resolveAccess(owner({ accountStatus: 'N’IMPORTE' })).blocked).toBe(false);
  });

  it('chaque motif de fermeture a un message, et aucun ne parle de payer', () => {
    for (const r of ['SUSPENDED', 'CANCELLED', 'EMAIL_NOT_VERIFIED'] as const) {
      expect(blockMessage(r).length).toBeGreaterThan(20);
      expect(blockMessage(r)).not.toMatch(/formule|abonnement|pay|essai/i);
    }
    expect(ACCOUNT_BLOCKED_CODE).toBe('ACCOUNT_BLOCKED');
  });
});

describe('isAllowedWhenBlocked — ce qu’un compte fermé peut encore faire', () => {
  it('connexion, état du compte et site public restent ouverts', () => {
    expect(isAllowedWhenBlocked('GET', '/account')).toBe(true);
    expect(isAllowedWhenBlocked('GET', '/auth/me')).toBe(true);
    expect(isAllowedWhenBlocked('POST', '/auth/verify-email-code')).toBe(true);
    expect(isAllowedWhenBlocked('GET', '/public/config')).toBe(true);
    expect(isAllowedWhenBlocked('GET', '/users/profile')).toBe(true);
    expect(isAllowedWhenBlocked('GET', '/users/12/modules')).toBe(true);
  });
  it('tout l’ERP est fermé, en lecture comme en écriture — y compris le choix des modules', () => {
    for (const [m, p] of [['GET', '/products'], ['POST', '/sales'], ['GET', '/documents/3/pdf'], ['PATCH', '/users/profile'], ['POST', '/products/suggestions/import'],
      ['PUT', '/account/modules'], ['GET', '/account/suggestions'], ['GET', '/accountx'], ['GET', '/billing/subscription']] as const) {
      expect(isAllowedWhenBlocked(m, p)).toBe(false);
    }
  });
});

describe('modules : tous gratuits, choisis par le client', () => {
  it('modulesFromList : les modules de base sont toujours actifs', () => {
    const m = modulesFromList(['sales', 'pos']);
    expect(m).toMatchObject({ dashboard: true, profile: true, settings: true, sales: true, pos: true, logistics: false });
    expect(Object.keys(m).sort()).toEqual([...MODULE_KEYS].sort());
  });

  it('aucune formule ne limite les modules : la configuration du client est rendue telle quelle', () => {
    const chosen = { sales: true, finance: true, hr: false };
    expect(effectiveModules(chosen)).toBe(chosen);
    expect(effectiveModules(undefined)).toEqual({});
    expect(effectiveModules(null)).toEqual({});
    // Un module activé par le client est ouvert à l'écriture, quel qu'il soit
    const all = modulesFromList(MODULE_KEYS);
    for (const path of ['stock', 'accounting', 'employees', 'ia', 'logistics', 'projects']) expect(missingModuleFor(effectiveModules(all), path)).toBeNull();
  });

  it('le module Production n’existe plus : ni clé, ni secteur', () => {
    expect(MODULE_KEYS as readonly string[]).not.toContain('production');
    expect(Object.keys(modulesFromList(['sales']))).not.toContain('production');
    for (const s of DEFAULT_SECTORS) expect(s.modules).not.toContain('production');
    // Aucun texte de départ ne promet encore des ordres de fabrication ou une nomenclature.
    const texts = [
      ...DEFAULT_SECTORS.flatMap((s) => [s.description, ...s.recommendations]),
      ...DEFAULT_SERVICE_OFFERS.flatMap((o) => [o.name, o.description]),
    ];
    for (const t of texts) expect(t).not.toMatch(/ordres? de fabrication|nomenclature|production/i);
  });

  it('19 modules sélectionnables (les modules de base sont toujours ouverts)', () => {
    expect(MODULE_KEYS.filter((k) => !['dashboard', 'profile', 'settings'].includes(k))).toHaveLength(19);
  });

  it('isModuleEnabled suit les mêmes règles que la barre latérale', () => {
    expect(isModuleEnabled({}, 'hr')).toBe(true); // compte jamais configuré
    expect(isModuleEnabled(null, 'hr')).toBe(true);
    expect(isModuleEnabled({ sales: true }, 'hr')).toBe(false);
    expect(isModuleEnabled({ sales: true }, 'objectives')).toBe(true);
    expect(isModuleEnabled({ sales: true, objectives: false }, 'objectives')).toBe(false);
    expect(isModuleEnabled({ sales: true }, 'pos')).toBe(true); // caisse = ventes ou achats si non précisée
    expect(isModuleEnabled({ sales: true, pos: false }, 'pos')).toBe(false);
  });

  it('missingModuleFor : une écriture passe si UN module de la liste est actif', () => {
    const restaurant = modulesFromList(['products', 'sales', 'pos', 'clients', 'invoices']);
    expect(missingModuleFor(restaurant, 'sales')).toBeNull();
    expect(missingModuleFor(restaurant, 'categories')).toBeNull(); // via « products »
    expect(missingModuleFor(restaurant, 'purchases')).toBeNull(); // via « pos »
    expect(missingModuleFor(restaurant, 'logistics')).toBe('logistics');
    expect(missingModuleFor(restaurant, 'employees')).toBe('hr');
    expect(missingModuleFor(restaurant, 'accounting')).toBe('finance');
    // Ressources jamais filtrées
    for (const path of ['company', 'team', 'users', 'account', 'auth', 'upload', 'notifications']) expect(missingModuleFor(restaurant, path)).toBeNull();
  });

  it('chaque secteur par défaut n’utilise que des modules connus et a son catalogue de suggestions', () => {
    expect(DEFAULT_SECTORS).toHaveLength(15);
    expect(new Set(DEFAULT_SECTORS.map((s) => s.code)).size).toBe(15);
    for (const s of DEFAULT_SECTORS) {
      for (const m of s.modules) expect(MODULE_KEYS).toContain(m);
      expect(new Set(s.modules).size).toBe(s.modules.length);
      expect(s.categories.length).toBeGreaterThan(0);
      expect(s.recommendations.length).toBeGreaterThan(0);
      for (const text of [s.name, s.nameEn, s.description]) expect(text.length).toBeGreaterThan(3);
    }
    expect(DEFAULT_SECTORS[DEFAULT_SECTORS.length - 1].code).toBe('other');
    const modulesOf = (code: string) => DEFAULT_SECTORS.find((s) => s.code === code)!.modules;
    expect(modulesOf('logistics')).toEqual(expect.arrayContaining(['logistics', 'stock']));
    expect(modulesOf('restaurant')).toContain('pos');
    expect(modulesOf('restaurant')).not.toContain('logistics');
    // Secteurs sans marchandise : pas de stock imposé.
    for (const code of ['education', 'services']) expect(modulesOf(code)).not.toContain('stock');
  });

  it('plus aucune formule ni aucun moyen de paiement dans le contenu de départ', () => {
    for (const key of ['DEFAULT_PLANS', 'PAYMENT_METHODS', 'DEFAULT_PAYMENT_METHODS', 'LEGACY_PAYMENT_METHODS']) expect((defaults as Record<string, unknown>)[key]).toBeUndefined();
    for (const catalog of [CATALOG_V1, CATALOG_V2, CATALOG_V3] as Array<Record<string, unknown>>) {
      for (const key of ['plans', 'paymentMethods', 'offerPrices', 'currency', 'featureRenames']) expect(catalog[key]).toBeUndefined();
    }
  });

  it('prestations : un secteur existant par prestation', () => {
    const codes = DEFAULT_SECTORS.map((s) => s.code);
    for (const o of DEFAULT_SERVICE_OFFERS) if (o.sectorCode) expect(codes).toContain(o.sectorCode);
  });

  it('versions 1, 2 et 3 du catalogue : repères pour la mise à niveau, sans rien perdre (sauf Production, retiré en version 4)', () => {
    expect(CATALOG_VERSION).toBe(4);
    expect(Object.keys(CATALOG_V1.sectorModules)).toHaveLength(10);
    for (const [code, v1] of Object.entries(CATALOG_V1.sectorModules)) {
      const now = DEFAULT_SECTORS.find((s) => s.code === code)!.modules;
      // Une mise à niveau n'enlève jamais un module à un secteur.
      for (const m of v1) expect(now).toContain(m);
    }

    // La version 2 couvre les 15 secteurs ; les versions suivantes y ajoutent des modules sans en retirer, sauf Production.
    expect(Object.keys(CATALOG_V2.sectorModules).sort()).toEqual(DEFAULT_SECTORS.map((s) => s.code).sort());
    for (const [code, v2] of Object.entries(CATALOG_V2.sectorModules)) {
      const now = DEFAULT_SECTORS.find((s) => s.code === code)!.modules;
      for (const m of v2.filter((k) => k !== 'production')) expect(now).toContain(m);
    }
    // Version 3 : repères des textes qui citaient la production, remplacés à la version 4 s'ils n'ont pas été modifiés.
    for (const [code, v3] of Object.entries(CATALOG_V3.sectors)) {
      const now = DEFAULT_SECTORS.find((s) => s.code === code)!;
      expect(now.recommendations).not.toEqual(v3.recommendations);
      expect(now.recommendations.length).toBeGreaterThan(0);
    }
    for (const offer of CATALOG_V3.offers) {
      expect(DEFAULT_SERVICE_OFFERS.some((o) => o.name === offer.name)).toBe(false); // renommée
      expect(DEFAULT_SERVICE_OFFERS.some((o) => o.sectorCode === offer.sectorCode && o.category === 'setup')).toBe(true);
    }
  });

  it('modules Rendez-vous et Projets : connus du serveur et proposés aux secteurs qui en ont besoin', () => {
    expect(MODULE_KEYS).toEqual(expect.arrayContaining(['appointments', 'projects']));
    const modulesOf = (code: string) => DEFAULT_SECTORS.find((s) => s.code === code)!.modules;
    for (const code of ['healthcare', 'education', 'restaurant', 'automotive', 'beauty', 'services', 'other']) expect(modulesOf(code)).toContain('appointments');
    for (const code of ['construction', 'services', 'other']) expect(modulesOf(code)).toContain('projects');
    // Pas de rendez-vous imposés à un commerce de détail ou à une usine.
    for (const code of ['commerce', 'manufacturing', 'logistics']) expect(modulesOf(code)).not.toContain('appointments');
    // Chaque nouveau module s'ouvre et se ferme comme les autres.
    expect(missingModuleFor(modulesFromList(['sales']), 'appointments')).toBe('appointments');
    expect(missingModuleFor(modulesFromList(['appointments']), 'appointments')).toBeNull();
    expect(missingModuleFor(modulesFromList(['sales']), 'projects')).toBe('projects');
    expect(missingModuleFor(modulesFromList(['projects', 'finance']), 'projects')).toBeNull();
  });
});

describe('stripProtected', () => {
  it('retire l’identité et le rattachement de la ligne, garde le reste', () => {
    expect(stripProtected({ id: 9, userId: 4, ownerId: 2, name: 'x', createdAt: '2026-01-01' })).toEqual({ name: 'x', createdAt: '2026-01-01' });
    expect(stripProtected({ id: 9, name: 'x', createdAt: 'a', total: 5 }, ['createdAt', 'total'])).toEqual({ name: 'x' });
    expect(stripProtected(null as any)).toEqual({});
  });
});

describe('normalizePhone — numéros tunisiens', () => {
  it('accepte les écritures courantes et enregistre au format international', () => {
    for (const v of ['22 535 181', '22535181', '+216 22 535 181', '0021622535181', '+216-22-535-181', '(+216) 22.535.181'.replace('(', '').replace(')', '')]) {
      expect(normalizePhone(v)).toMatchObject({ valid: true, normalized: '+21622535181' });
    }
    expect(formatPhone('+21622535181')).toBe('+216 22 535 181');
  });
  it('accepte un numéro étranger avec son indicatif', () => {
    expect(normalizePhone('+33 6 12 34 56 78')).toMatchObject({ valid: true, normalized: '+33612345678' });
  });
  it('refuse les numéros incomplets ou fantaisistes', () => {
    for (const v of ['1234', '12 345 678', '+216 1234', 'abc', '0612345678', '+216 02 535 181']) expect(normalizePhone(v).valid).toBe(false);
  });
  it('champ vide : valide et vide', () => {
    expect(normalizePhone('')).toEqual({ valid: true, normalized: '' });
    expect(normalizePhone(null)).toEqual({ valid: true, normalized: '' });
  });
});

describe('verifyGoogleIdToken — le jeton Google n’est jamais cru sur parole', () => {
  const CLIENT = '1234-abc.apps.googleusercontent.com';
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const seconds = Math.floor(NOW.getTime() / 1000);
  const sign = (payload: Record<string, any>, opts: { key?: KeyObject; header?: Record<string, any> } = {}) => {
    const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT', ...(opts.header || {}) });
    const body = b64(payload);
    const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(opts.key || privateKey).toString('base64url');
    return `${head}.${body}.${sig}`;
  };
  const claims = (over: Record<string, any> = {}) => ({ iss: 'https://accounts.google.com', aud: CLIENT, sub: '1099', email: 'Sami@Exemple.tn', email_verified: true, name: 'Sami T', iat: seconds - 10, exp: seconds + 3000, ...over });

  beforeEach(() => {
    resetGoogleKeyCache();
    googleVerifierDeps.fetchKeys = async () => ({ keys: new Map([['k1', publicKey]]), maxAgeSeconds: 3600 });
  });

  it('accepte un jeton signé par Google pour notre application', async () => {
    const id = await verifyGoogleIdToken(sign(claims()), CLIENT, NOW);
    expect(id).toMatchObject({ sub: '1099', email: 'sami@exemple.tn', emailVerified: true, name: 'Sami T' });
  });

  it('refuse un jeton émis pour une autre application', async () => {
    await expect(verifyGoogleIdToken(sign(claims({ aud: 'autre.apps.googleusercontent.com' })), CLIENT, NOW)).rejects.toThrow(/autre application/);
  });

  it('refuse une signature faite avec une autre clé', async () => {
    await expect(verifyGoogleIdToken(sign(claims(), { key: other.privateKey }), CLIENT, NOW)).rejects.toThrow(/Signature invalide/);
  });

  it('refuse un contenu modifié après signature', async () => {
    const [h, , s] = sign(claims()).split('.');
    await expect(verifyGoogleIdToken(`${h}.${b64(claims({ email: 'pirate@x.tn' }))}.${s}`, CLIENT, NOW)).rejects.toThrow(/Signature invalide/);
  });

  it('refuse un jeton expiré, un émetteur inconnu, un algorithme « none » ou HS256', async () => {
    await expect(verifyGoogleIdToken(sign(claims({ exp: seconds - 3600 })), CLIENT, NOW)).rejects.toThrow(/expiré/);
    await expect(verifyGoogleIdToken(sign(claims({ iss: 'https://accounts.exemple.com' })), CLIENT, NOW)).rejects.toThrow(/Émetteur/);
    await expect(verifyGoogleIdToken(`${b64({ alg: 'none', kid: 'k1' })}.${b64(claims())}.`, CLIENT, NOW)).rejects.toThrow(/Algorithme/);
    await expect(verifyGoogleIdToken(sign(claims(), { header: { alg: 'HS256' } }), CLIENT, NOW)).rejects.toThrow(/Algorithme/);
  });

  it('refuse une clé de signature inconnue et un jeton mal formé', async () => {
    await expect(verifyGoogleIdToken(sign(claims(), { header: { kid: 'inconnue' } }), CLIENT, NOW)).rejects.toThrow(/inconnue/);
    await expect(verifyGoogleIdToken('pas-un-jeton', CLIENT, NOW)).rejects.toThrow(/mal formé/);
    await expect(verifyGoogleIdToken(sign(claims()), '', NOW)).rejects.toThrow(/GOOGLE_CLIENT_ID/);
  });

  it('signale une adresse non vérifiée par Google', async () => {
    expect((await verifyGoogleIdToken(sign(claims({ email_verified: false })), CLIENT, NOW)).emailVerified).toBe(false);
  });
});

describe('verifyAppleIdToken — le jeton Apple n’est jamais cru sur parole', () => {
  const CLIENT = 'tn.inovexa.erp.web';
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const seconds = Math.floor(NOW.getTime() / 1000);
  const sign = (payload: Record<string, any>, opts: { key?: KeyObject; header?: Record<string, any> } = {}) => {
    const head = b64({ alg: 'RS256', kid: 'a1', ...(opts.header || {}) });
    const body = b64(payload);
    const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(opts.key || privateKey).toString('base64url');
    return `${head}.${body}.${sig}`;
  };
  // Apple écrit les booléens sous forme de chaînes (« true »).
  const claims = (over: Record<string, any> = {}) => ({ iss: 'https://appleid.apple.com', aud: CLIENT, sub: '001234.abcdef.5678', email: 'Sami@Exemple.tn', email_verified: 'true', iat: seconds - 10, exp: seconds + 3000, ...over });

  beforeEach(() => {
    resetAppleKeyCache();
    appleVerifierDeps.fetchKeys = async () => ({ keys: new Map([['a1', publicKey]]), maxAgeSeconds: 3600 });
  });

  it('accepte un jeton signé par Apple pour notre identifiant de service', async () => {
    expect(await verifyAppleIdToken(sign(claims()), CLIENT, NOW)).toEqual({ sub: '001234.abcdef.5678', email: 'sami@exemple.tn', emailVerified: true, isPrivateEmail: false });
  });

  it('accepte plusieurs identifiants (site web et application), et un « aud » en liste', async () => {
    expect((await verifyAppleIdToken(sign(claims({ aud: 'tn.inovexa.erp' })), [CLIENT, 'tn.inovexa.erp'], NOW)).sub).toBe('001234.abcdef.5678');
    expect((await verifyAppleIdToken(sign(claims({ aud: ['autre', CLIENT] })), CLIENT, NOW)).sub).toBe('001234.abcdef.5678');
  });

  it('adresse de relais privée : reconnue ; adresse absente ou non vérifiée : signalée', async () => {
    expect(await verifyAppleIdToken(sign(claims({ email: 'x9k2@privaterelay.appleid.com', is_private_email: 'true' })), CLIENT, NOW)).toMatchObject({ email: 'x9k2@privaterelay.appleid.com', isPrivateEmail: true, emailVerified: true });
    expect(await verifyAppleIdToken(sign(claims({ email: undefined })), CLIENT, NOW)).toMatchObject({ email: null, emailVerified: false });
    expect((await verifyAppleIdToken(sign(claims({ email_verified: 'false' })), CLIENT, NOW)).emailVerified).toBe(false);
  });

  it('refuse un jeton émis pour une autre application, par un autre émetteur, ou expiré', async () => {
    await expect(verifyAppleIdToken(sign(claims({ aud: 'com.autre.app' })), CLIENT, NOW)).rejects.toThrow(/autre application/);
    await expect(verifyAppleIdToken(sign(claims({ iss: 'https://accounts.google.com' })), CLIENT, NOW)).rejects.toThrow(/Émetteur/);
    await expect(verifyAppleIdToken(sign(claims({ exp: seconds - 3600 })), CLIENT, NOW)).rejects.toThrow(/expiré/);
  });

  it('refuse une autre clé, un contenu modifié, un algorithme « none » ou HS256, une clé inconnue', async () => {
    await expect(verifyAppleIdToken(sign(claims(), { key: other.privateKey }), CLIENT, NOW)).rejects.toThrow(/Signature invalide/);
    const [h, , sig] = sign(claims()).split('.');
    await expect(verifyAppleIdToken(`${h}.${b64(claims({ sub: 'pirate' }))}.${sig}`, CLIENT, NOW)).rejects.toThrow(/Signature invalide/);
    await expect(verifyAppleIdToken(`${b64({ alg: 'none', kid: 'a1' })}.${b64(claims())}.`, CLIENT, NOW)).rejects.toThrow(/Algorithme/);
    await expect(verifyAppleIdToken(sign(claims(), { header: { alg: 'HS256' } }), CLIENT, NOW)).rejects.toThrow(/Algorithme/);
    await expect(verifyAppleIdToken(sign(claims(), { header: { kid: 'inconnue' } }), CLIENT, NOW)).rejects.toThrow(/inconnue/);
  });

  it('refuse un jeton mal formé ou une configuration absente', async () => {
    await expect(verifyAppleIdToken('pas-un-jeton', CLIENT, NOW)).rejects.toThrow(/mal formé/);
    await expect(verifyAppleIdToken(sign(claims()), [], NOW)).rejects.toThrow(/APPLE_CLIENT_ID/);
    await expect(verifyAppleIdToken(sign(claims({ sub: '' })), CLIENT, NOW)).rejects.toThrow(/Identité incomplète/);
  });
});
