import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { SETUP_LANGS, cleanSetupLang, isCompleteSignup, isProvisionalName, needsSetup, provisionalName } from '../../src/modules/saas/account-setup';
import { AccountSetupDto } from '../../src/modules/saas/saas.dto';
import { RegisterDto } from '../../src/modules/auth/dto/register.dto';
import { isStrictDto } from '../../src/common/validation';
import { AccountService } from '../../src/modules/saas/account.service';

const owner = (over: Record<string, unknown> = {}) => ({ role: 'client', ownerId: null, signupSource: 'self', setupCompletedAt: null, ...over });

describe('needsSetup — qui doit passer par l’assistant de configuration', () => {
  it('le propriétaire d’un compte ouvert par inscription (email ou Google), tant que la configuration n’est pas terminée', () => {
    expect(needsSetup(owner())).toBe(true);
    expect(needsSetup(owner({ signupSource: 'google' }))).toBe(true);
  });

  it('plus une fois la configuration terminée (date posée, Date ou texte ISO)', () => {
    expect(needsSetup(owner({ setupCompletedAt: new Date() }))).toBe(false);
    expect(needsSetup(owner({ setupCompletedAt: '2026-12-19T10:00:00.000Z' }))).toBe(false);
  });

  it('jamais pour les comptes existants, ceux de l’administrateur, les membres d’équipe, les administrateurs ni les transporteurs', () => {
    expect(needsSetup(owner({ signupSource: 'admin' }))).toBe(false); // compte créé par l'administrateur (valeur par défaut de la colonne)
    expect(needsSetup(owner({ signupSource: 'apple' }))).toBe(false); // ancienne valeur
    expect(needsSetup(owner({ signupSource: null }))).toBe(false);
    expect(needsSetup(owner({ ownerId: 7 }))).toBe(false); // membre d'équipe
    for (const role of ['admin', 'super_admin', 'transporteur', 'comptable', undefined]) expect(needsSetup(owner({ role }))).toBe(false);
    expect(needsSetup(null)).toBe(false);
    expect(needsSetup(undefined)).toBe(false);
  });
});

describe('isCompleteSignup — une inscription qui fournit déjà nom, société et secteur n’a rien à configurer', () => {
  it('les trois présents : terminée d’emblée', () => {
    expect(isCompleteSignup({ name: 'Sami Trabelsi', companyName: 'Sami SARL', sector: 'commerce' })).toBe(true);
  });
  it('un seul manquant, vide ou trop court : l’assistant s’ouvre', () => {
    expect(isCompleteSignup({ name: 'Sami Trabelsi', companyName: 'Sami SARL' })).toBe(false);
    expect(isCompleteSignup({ name: 'Sami Trabelsi', sector: 'commerce' })).toBe(false);
    expect(isCompleteSignup({ companyName: 'Sami SARL', sector: 'commerce' })).toBe(false);
    expect(isCompleteSignup({ name: ' ', companyName: 'Sami SARL', sector: 'commerce' })).toBe(false);
    expect(isCompleteSignup({ name: 'S', companyName: 'Sami SARL', sector: 'commerce' })).toBe(false);
    expect(isCompleteSignup({ name: 12, companyName: 'Sami SARL', sector: 'commerce' })).toBe(false);
    expect(isCompleteSignup({})).toBe(false);
    expect(isCompleteSignup(null)).toBe(false);
  });
});

describe('isProvisionalName — le nom tiré de l’email n’est pas proposé dans l’assistant', () => {
  it('reconnaît le nom provisoire d’une inscription par formulaire (même langue de repli)', () => {
    expect(isProvisionalName({ name: 'Sami Trabelsi', email: 'sami.trabelsi@x.tn', language: 'fr', signupSource: 'self' })).toBe(true);
    expect(isProvisionalName({ name: 'Contact', email: 'contact@x.tn', language: 'fr', signupSource: 'self' })).toBe(true);
    expect(isProvisionalName({ name: 'User', email: '1234@x.tn', language: 'en', signupSource: 'self' })).toBe(true);
    expect(isProvisionalName({ name: 'Usuario', email: '1234@x.tn', language: 'es', signupSource: 'self' })).toBe(true);
  });
  it('un nom saisi par la personne, ou donné par Google, reste proposé', () => {
    expect(isProvisionalName({ name: 'Amel Ben Youssef', email: 'sami.trabelsi@x.tn', language: 'fr', signupSource: 'self' })).toBe(false);
    expect(isProvisionalName({ name: 'Sami Trabelsi', email: 'sami.trabelsi@x.tn', language: 'fr', signupSource: 'google' })).toBe(false);
    expect(isProvisionalName({ name: 'Sami Trabelsi', email: 'sami.trabelsi@x.tn', language: 'fr', signupSource: 'admin' })).toBe(false);
  });
  it('cas vides ou inconnus : jamais provisoire', () => {
    expect(isProvisionalName(null)).toBe(false);
    expect(isProvisionalName(undefined)).toBe(false);
    expect(isProvisionalName({ name: '', email: 'a@x.tn', signupSource: 'self' })).toBe(false);
    expect(isProvisionalName({ name: 'Sami Trabelsi', email: '', signupSource: 'self' })).toBe(false);
  });
});

describe('provisionalName — nom provisoire tiré de l’adresse email', () => {
  it('met en forme le début de l’adresse', () => {
    expect(provisionalName('sami.trabelsi@societe.tn')).toBe('Sami Trabelsi');
    expect(provisionalName('SAMI_TRABELSI@x.tn')).toBe('Sami Trabelsi');
    expect(provisionalName('sami-trabelsi+boutique@x.tn')).toBe('Sami Trabelsi');
    expect(provisionalName('émilie.dupont@x.fr')).toBe('Émilie Dupont');
    expect(provisionalName('contact@x.tn')).toBe('Contact');
  });
  it('chiffres et séparateurs retirés ; un nom trop court ou absent donne un libellé neutre dans la langue de l’écran', () => {
    expect(provisionalName('sami2026@x.tn')).toBe('Sami');
    expect(provisionalName('1234@x.tn')).toBe('Utilisateur');
    expect(provisionalName('a@x.tn', 'en')).toBe('User');
    expect(provisionalName('', 'es')).toBe('Usuario');
  });
  it('reste dans la limite de la colonne (120 caractères)', () => {
    expect(provisionalName(`${'abc.'.repeat(60)}@x.tn`).length).toBeLessThanOrEqual(120);
  });
});

describe('cleanSetupLang — langues de l’assistant', () => {
  it('accepte fr, en, es (casse et région ignorées)', () => {
    expect(SETUP_LANGS).toEqual(['fr', 'en', 'es']);
    expect(cleanSetupLang('fr')).toBe('fr');
    expect(cleanSetupLang('EN')).toBe('en');
    expect(cleanSetupLang('es-ES')).toBe('es');
    expect(cleanSetupLang('fr_TN')).toBe('fr');
  });
  it('refuse le reste (une langue non prise en charge ne s’enregistre jamais)', () => {
    for (const v of ['ar', 'english', 'frog', '', null, undefined, 12, 'fr-', 'f']) expect(cleanSetupLang(v)).toBeNull();
  });
});

describe('AccountService.view — l’état « configuration à faire » ne concerne que le propriétaire', () => {
  type ViewArgs = Parameters<AccountService['view']>;
  const settings = { requireEmailVerification: false } as unknown as ViewArgs[1];
  const svc = new AccountService(...([{}, { verificationRequired: () => false }, {}, {}] as unknown as ConstructorParameters<typeof AccountService>));
  const row = (over: Record<string, unknown> = {}) => ({ role: 'client', ownerId: null, accountStatus: 'ACTIVE', signupSource: 'self', emailVerifiedAt: new Date(), sector: null, setupCompletedAt: null, ...over }) as unknown as ViewArgs[0];

  it('propriétaire fraîchement inscrit : setupRequired', () => {
    expect(svc.view(row(), settings).setupRequired).toBe(true);
    expect(svc.view(row({ signupSource: 'google' }), settings).setupRequired).toBe(true);
  });
  it('un membre d’équipe qui lit le compte de sa société n’est jamais conduit à l’assistant', () => {
    expect(svc.view(row(), settings, { isMember: true }).setupRequired).toBe(false);
  });
  it('configuration terminée, ou compte ouvert par l’administrateur : rien à faire', () => {
    expect(svc.view(row({ setupCompletedAt: new Date() }), settings).setupRequired).toBe(false);
    expect(svc.view(row({ signupSource: 'admin' }), settings).setupRequired).toBe(false);
  });
});

describe('inscription minimale — DTO', () => {
  const check = async (cls: new () => object, body: Record<string, unknown>) => (await validate(plainToInstance(cls, body) as object)).map((e) => e.property).sort();

  it('email, mot de passe et conditions suffisent', async () => {
    expect(await check(RegisterDto, { email: 'nouveau@test.tn', password: 'Essai#2026ok', acceptTerms: true })).toEqual([]);
  });
  it('l’ancien formulaire complet reste accepté', async () => {
    expect(await check(RegisterDto, { name: 'Sami Trabelsi', companyName: 'Sami SARL', email: 'a@test.tn', phone: '22 535 181', password: 'Essai#2026ok', sector: 'commerce', acceptTerms: true, language: 'fr' })).toEqual([]);
  });
  it('email invalide, mot de passe court, conditions non acceptées : refusés', async () => {
    expect(await check(RegisterDto, { email: 'pas-un-email', password: 'Essai#2026ok', acceptTerms: true })).toEqual(['email']);
    expect(await check(RegisterDto, { email: 'a@test.tn', password: 'court', acceptTerms: true })).toEqual(['password']);
    expect(await check(RegisterDto, { email: 'a@test.tn', password: 'Essai#2026ok', acceptTerms: false })).toEqual([]); // le booléen est contrôlé par le service
    expect(await check(RegisterDto, { email: 'a@test.tn', password: 'Essai#2026ok' })).toEqual(['acceptTerms']);
  });
  it('un champ facultatif fourni doit rester valide (nom d’une lettre, téléphone trop court)', async () => {
    expect(await check(RegisterDto, { email: 'a@test.tn', password: 'Essai#2026ok', acceptTerms: true, name: 'S' })).toEqual(['name']);
    expect(await check(RegisterDto, { email: 'a@test.tn', password: 'Essai#2026ok', acceptTerms: true, phone: '12 34' })).toEqual(['phone']);
  });
  it('la liste des champs reste fermée (role, modules… refusés)', () => {
    expect(isStrictDto(RegisterDto)).toBe(true);
    expect(isStrictDto(AccountSetupDto)).toBe(true);
  });
});

describe('AccountSetupDto — corps de l’assistant', () => {
  const full = {
    name: 'Sami Trabelsi', phone: '22 535 181', language: 'fr', countryCode: 'TN', currency: 'TND',
    companyName: 'Sami SARL', legalForm: 'SARL', taxId: '1234567X/A/M/000', address: '12 rue de Carthage', city: 'Tunis', sector: 'commerce', applyModules: true,
  };
  const check = async (body: Record<string, unknown>) => (await validate(plainToInstance(AccountSetupDto, body) as object)).map((e) => e.property).sort();

  it('un corps complet est accepté', async () => {
    expect(await check(full)).toEqual([]);
  });
  it('le strict nécessaire : nom, téléphone, société, secteur', async () => {
    expect(await check({ name: 'Sami Trabelsi', phone: '22 535 181', companyName: 'Sami SARL', sector: 'commerce' })).toEqual([]);
  });
  it('nom, téléphone, société et secteur sont obligatoires', async () => {
    for (const field of ['name', 'phone', 'companyName', 'sector']) {
      const body: Record<string, unknown> = { ...full };
      delete body[field];
      expect(await check(body)).toContain(field);
      expect(await check({ ...full, [field]: '   ' })).toContain(field);
    }
  });
  it('langue : fr, en ou es seulement ; textes trop longs et valeurs qui ne sont pas du texte refusés', async () => {
    expect(await check({ ...full, language: 'ar' })).toEqual(['language']);
    expect(await check({ ...full, address: 'x'.repeat(301) })).toEqual(['address']);
    expect(await check({ ...full, name: { a: 1 } })).toEqual(['name']);
    expect(await check({ ...full, city: 12 })).toEqual(['city']);
  });
});

describe('AccountSetupDto — modules choisis à l’étape « Modules » (enabledModules)', () => {
  const base = { name: 'Sami Trabelsi', phone: '22 535 181', companyName: 'Sami SARL', sector: 'commerce' };
  const check = async (body: Record<string, unknown>) => (await validate(plainToInstance(AccountSetupDto, body) as object)).map((e) => e.property).sort();
  // Même contrôle que le serveur pour un DTO fermé : champ inconnu refusé, champs connus contrôlés.
  const strict = async (body: Record<string, unknown>) =>
    (await validate(plainToInstance(AccountSetupDto, body) as object, { whitelist: true, forbidNonWhitelisted: true })).map((e) => e.property).sort();

  it('une liste de clés est acceptée ; sans le champ, rien ne change (ancien corps)', async () => {
    expect(await strict({ ...base, enabledModules: ['sales', 'stock', 'invoices'] })).toEqual([]);
    expect(await strict({ ...base })).toEqual([]);
    expect(await strict({ ...base, applyModules: true })).toEqual([]);
  });
  it('liste vide acceptée : « le strict minimum » est un choix valable (les modules de base restent ouverts côté serveur)', async () => {
    expect(await strict({ ...base, enabledModules: [] })).toEqual([]);
  });
  it('ce qui n’est pas une liste de textes courts est refusé', async () => {
    for (const bad of ['stock', { stock: true }, 12, true, [1, 2], [['stock']], [null], [{ key: 'stock' }], ['']]) {
      expect(await check({ ...base, enabledModules: bad })).toEqual(['enabledModules']);
    }
  });
  it('bornes : 300 éléments au plus, 60 caractères au plus par clé', async () => {
    expect(await check({ ...base, enabledModules: Array.from({ length: 300 }, (_, i) => `m${i}`) })).toEqual([]);
    expect(await check({ ...base, enabledModules: Array.from({ length: 301 }, (_, i) => `m${i}`) })).toEqual(['enabledModules']);
    expect(await check({ ...base, enabledModules: ['x'.repeat(61)] })).toEqual(['enabledModules']);
  });
  it('l’objet « modules », le rôle et l’état de la configuration restent refusés : seule la liste enabledModules passe', async () => {
    expect(await strict({ ...base, modules: { stock: true } })).toEqual(['modules']);
    expect(await strict({ ...base, enabledModules: ['stock'], modules: { stock: true } })).toEqual(['modules']);
    expect(await strict({ ...base, role: 'admin' })).toEqual(['role']);
    expect(await strict({ ...base, setupCompletedAt: '2020-01-01T00:00:00Z' })).toEqual(['setupCompletedAt']);
    expect(isStrictDto(AccountSetupDto)).toBe(true);
  });
});
