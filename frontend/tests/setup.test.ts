import { describe, expect, it } from 'vitest';
import {
  AVATAR_MAX_BYTES, DRAFT_KEY, LAST_STEP, MODULES_STEP, SECTOR_STEP, SETUP_STEPS, avatarProblem, buildSetupPayload, currencyForCountry, firstErrorField, firstInvalidStep,
  initialSetupForm, initialsOf, parseDraft, phoneAccepted, serializeDraft, validateStep, withCountry, withDefaultModules, withSector, type SetupForm, type SetupView,
} from '../lib/setup';
import { SETUP_TEXTS, setupTextsFor } from '../lib/setupTexts';
import { isValidPhone, isValidTaxId } from '../lib/fieldChecks';
import { SETUP_PAGE, homeFor } from '../lib/session';

const view = (over: Partial<SetupView> = {}): SetupView => ({
  required: true,
  completedAt: null,
  profile: { name: 'Amel Benyoussef', email: 'amel@test.tn', phone: '', language: 'fr', avatarUrl: null, signupSource: 'self' },
  company: { name: '', legalForm: '', taxId: '', address: '', city: '', countryCode: 'TN', currency: 'TND' },
  sector: null,
  ...over,
});

const valid = (over: Partial<SetupForm> = {}): SetupForm => ({
  ...initialSetupForm(view(), 'fr'),
  name: 'Amel Ben Youssef', phone: '22 535 181', companyName: 'Boutique Amel SARL', sector: 'restaurant',
  ...over,
});

describe('homeFor : un nouveau compte passe par la configuration', () => {
  it('compte ouvert à configurer → /setup', () => {
    expect(homeFor({ role: 'client' }, { blocked: false, setupRequired: true })).toBe(SETUP_PAGE);
    expect(SETUP_PAGE).toBe('/setup');
  });
  it('compte configuré, ou état inconnu → tableau de bord', () => {
    expect(homeFor({ role: 'client' }, { blocked: false, setupRequired: false })).toBe('/dashboard');
    expect(homeFor({ role: 'client' }, { blocked: false })).toBe('/dashboard');
    expect(homeFor({ role: 'client' }, null)).toBe('/dashboard');
  });
  it('l’adresse email passe AVANT la configuration, un compte fermé aussi', () => {
    expect(homeFor({ role: 'client' }, { blocked: true, reason: 'EMAIL_NOT_VERIFIED', setupRequired: true })).toBe('/auth/verify-email');
    expect(homeFor({ role: 'client' }, { blocked: true, reason: 'SUSPENDED', setupRequired: true })).toBe('/account');
  });
  it('administrateur et transporteur ne sont jamais conduits à l’assistant', () => {
    expect(homeFor({ role: 'admin' }, { blocked: false, setupRequired: true })).toBe('/admin');
    expect(homeFor({ role: 'super_admin' }, { setupRequired: true })).toBe('/admin');
    expect(homeFor({ role: 'transporteur' }, { setupRequired: true })).toBe('/transporteur/shipments');
  });
  it('sans utilisateur : connexion', () => expect(homeFor(null, { setupRequired: true })).toBe('/auth/login'));
});

describe('valeurs de départ', () => {
  it('reprend ce que le serveur sait : nom provisoire, secteur d’un lien « Créer mon compte »', () => {
    const form = initialSetupForm(view({ sector: 'textile' }), 'fr');
    expect(form).toMatchObject({ name: 'Amel Benyoussef', phone: '', companyName: '', sector: 'textile', countryCode: 'TN', currency: 'TND', enabledModules: null });
  });
  it('la langue de l’écran l’emporte sur celle gardée par le serveur', () => {
    expect(initialSetupForm(view(), 'es').language).toBe('es');
    expect(initialSetupForm(view(), 'ar').language).toBe('fr');
    expect(initialSetupForm(view({ profile: { ...view().profile, language: 'en' } }), 'xx').language).toBe('en');
  });
  it('sans réponse du serveur : valeurs vides, Tunisie et dinar', () => {
    expect(initialSetupForm(null, 'fr')).toMatchObject({ name: '', companyName: '', sector: '', countryCode: 'TN', currency: 'TND' });
  });
  it('société étrangère déjà connue : sa devise est gardée', () => {
    const form = initialSetupForm(view({ company: { ...view().company, countryCode: 'ma', currency: 'MAD' } }), 'fr');
    expect(form.countryCode).toBe('MA');
    expect(form.currency).toBe('MAD');
  });
});

describe('pays et devise', () => {
  it('Tunisie : dinar ; ailleurs : devise usuelle du pays', () => {
    expect(currencyForCountry('TN')).toBe('TND');
    expect(currencyForCountry('FR')).toBe('EUR');
    expect(currencyForCountry('MA')).toBe('MAD');
    expect(currencyForCountry('US')).toBe('USD');
  });
  it('changer de pays change la devise et laisse le reste', () => {
    const next = withCountry(valid(), 'FR');
    expect(next).toMatchObject({ countryCode: 'FR', currency: 'EUR', name: 'Amel Ben Youssef', sector: 'restaurant' });
    expect(withCountry(next, 'TN').currency).toBe('TND');
  });
  it('téléphone : 8 chiffres pour la Tunisie, indicatif obligatoire ailleurs', () => {
    expect(phoneAccepted('22 535 181', 'TN')).toBe(true);
    expect(phoneAccepted('+216 22 535 181', 'TN')).toBe(true);
    expect(phoneAccepted('06 12 34 56 78', 'FR')).toBe(false);
    expect(phoneAccepted('+33 6 12 34 56 78', 'FR')).toBe(true);
    expect(phoneAccepted('0033 6 12 34 56 78', 'FR')).toBe(true);
    expect(phoneAccepted('12 34', 'TN')).toBe(false);
    expect(phoneAccepted('', 'TN')).toBe(false);
  });
});

describe('contrôles de chaque étape', () => {
  it('étape profil : nom et téléphone obligatoires', () => {
    expect(validateStep(0, valid())).toEqual({});
    expect(validateStep(0, valid({ name: ' S ' }))).toEqual({ name: 'nameRequired' });
    expect(validateStep(0, valid({ phone: '' }))).toEqual({ phone: 'phoneInvalid' });
    expect(validateStep(0, valid({ name: '', phone: 'abc' }))).toEqual({ name: 'nameRequired', phone: 'phoneInvalid' });
  });
  it('société étrangère : numéro avec indicatif, devise choisie', () => {
    const fr = withCountry(valid({ phone: '+33 6 12 34 56 78' }), 'FR');
    expect(validateStep(0, fr)).toEqual({});
    expect(validateStep(0, { ...fr, phone: '06 12 34 56 78' })).toEqual({ phone: 'phoneInvalidAbroad' });
    expect(validateStep(0, { ...fr, currency: '' })).toEqual({ currency: 'currencyRequired' });
  });
  it('étape société : seul le nom est obligatoire ; matricule fiscal contrôlé selon le pays', () => {
    expect(validateStep(1, valid())).toEqual({});
    expect(validateStep(1, valid({ companyName: 'A' }))).toEqual({ companyName: 'companyRequired' });
    expect(validateStep(1, valid({ taxId: '1234567X/A/M/000' }))).toEqual({});
    expect(validateStep(1, valid({ taxId: 'ABC' }))).toEqual({ taxId: 'taxIdInvalid' });
    expect(validateStep(1, withCountry(valid({ taxId: 'FR12345678901' }), 'FR'))).toEqual({});
    expect(validateStep(1, withCountry(valid({ taxId: '!!' }), 'FR'))).toEqual({ taxId: 'taxIdInvalidAbroad' });
  });
  it('étape secteur : un secteur est obligatoire', () => {
    expect(validateStep(2, valid())).toEqual({});
    expect(validateStep(2, valid({ sector: '' }))).toEqual({ sector: 'sectorRequired' });
  });
  it('étape modules : aucune erreur possible, même sans aucun module (le strict minimum est permis)', () => {
    expect(validateStep(3, valid())).toEqual({});
    expect(validateStep(3, valid({ enabledModules: [] }))).toEqual({});
    expect(validateStep(3, valid({ enabledModules: ['sales'] }))).toEqual({});
  });
  it('la première étape en erreur est celle où revenir', () => {
    expect(firstInvalidStep(valid())).toBeNull();
    expect(firstInvalidStep(valid({ sector: '', companyName: '' }))?.step).toBe(1);
    expect(firstInvalidStep(valid({ sector: '', name: '' }))?.step).toBe(0);
    expect(firstInvalidStep(valid({ sector: '' }))).toEqual({ step: 2, errors: { sector: 'sectorRequired' } });
    expect(firstInvalidStep(valid({ enabledModules: [] }))).toBeNull();
  });
  it('le curseur va au premier champ en erreur, dans l’ordre de l’étape', () => {
    expect(firstErrorField(0, { phone: 'phoneInvalid', name: 'nameRequired' })).toBe('name');
    expect(firstErrorField(0, { phone: 'phoneInvalid' })).toBe('phone');
    expect(firstErrorField(1, {})).toBeNull();
  });
});

describe('corps de POST /account/setup', () => {
  it('textes nettoyés, champs facultatifs vides omis', () => {
    const body = buildSetupPayload(valid({ name: '  Amel Ben Youssef ', phone: ' 22 535 181 ', companyName: ' Boutique Amel SARL ', legalForm: '', taxId: '', address: ' ', city: 'Tunis' }));
    expect(body).toEqual({
      name: 'Amel Ben Youssef', phone: '22 535 181', language: 'fr', countryCode: 'TN', currency: 'TND',
      companyName: 'Boutique Amel SARL', sector: 'restaurant', city: 'Tunis',
    });
  });
  it('n’envoie jamais de rôle, de modules ni de date : la liste des champs est celle que le serveur attend', () => {
    const keys = Object.keys(buildSetupPayload(valid({ legalForm: 'SARL', taxId: '1234567X', address: 'Rue 1', city: 'Tunis' })));
    expect(keys.sort()).toEqual(['address', 'city', 'companyName', 'countryCode', 'currency', 'language', 'legalForm', 'name', 'phone', 'sector', 'taxId']);
    const withModules = Object.keys(buildSetupPayload(valid({ enabledModules: ['sales'] })));
    expect(withModules).toContain('enabledModules');
    expect(withModules).not.toContain('modules');
  });
  it('modules choisis : liste ordonnée comme le catalogue, sans modules de base, sans doublon ni clé inconnue', () => {
    const body = buildSetupPayload(valid({ enabledModules: ['stock', 'dashboard', 'sales', 'sales', 'settings', 'inconnu', 'clients'] }));
    expect(body.enabledModules).toEqual(['sales', 'clients', 'stock']);
  });
  it('le strict minimum : une liste vide est bien envoyée (≠ rien choisi)', () => {
    expect(buildSetupPayload(valid({ enabledModules: [] })).enabledModules).toEqual([]);
  });
  it('rien choisi : le champ est omis (le serveur ouvre alors les modules conseillés du secteur)', () => {
    expect('enabledModules' in buildSetupPayload(valid({ enabledModules: null }))).toBe(false);
  });
});

describe('étape « Modules »', () => {
  it('quatre étapes : profil, société, secteur, modules', () => {
    expect([...SETUP_STEPS]).toEqual(['profile', 'company', 'sector', 'modules']);
    expect(SECTOR_STEP).toBe(2);
    expect(MODULES_STEP).toBe(3);
    expect(LAST_STEP).toBe(3);
  });
  it('arrivée sur l’étape : les modules conseillés du secteur sont cochés d’avance', () => {
    const form = withDefaultModules(valid(), ['stock', 'sales', 'dashboard', 'pos']);
    expect(form.enabledModules).toEqual(['sales', 'pos', 'stock']);
  });
  it('un secteur sans modules connus ne coche rien ; un secteur inconnu non plus', () => {
    expect(withDefaultModules(valid(), []).enabledModules).toEqual([]);
    expect(withDefaultModules(valid(), undefined).enabledModules).toEqual([]);
    expect(withDefaultModules(valid(), null).enabledModules).toEqual([]);
  });
  it('un choix déjà fait n’est jamais écrasé', () => {
    const mine = valid({ enabledModules: ['hr'] });
    expect(withDefaultModules(mine, ['sales', 'stock'])).toBe(mine);
    const none = valid({ enabledModules: [] });
    expect(withDefaultModules(none, ['sales']).enabledModules).toEqual([]);
  });
  it('changer de secteur repart des modules conseillés du nouveau ; le même secteur garde le choix', () => {
    const mine = valid({ sector: 'restaurant', enabledModules: ['hr'] });
    expect(withSector(mine, 'restaurant')).toBe(mine);
    expect(withSector(mine, 'textile')).toMatchObject({ sector: 'textile', enabledModules: null });
    expect(withSector(mine, '')).toMatchObject({ sector: '', enabledModules: null });
  });
});

describe('photo de profil', () => {
  it('initiales', () => {
    expect(initialsOf('Amel Ben Youssef')).toBe('AY');
    expect(initialsOf('amel')).toBe('AM');
    expect(initialsOf('  ')).toBe('?');
    expect(initialsOf('élodie dupont')).toBe('ÉD');
  });
  it('type et poids contrôlés avant l’envoi', () => {
    expect(avatarProblem({ type: 'image/png', size: 1000 })).toBeNull();
    expect(avatarProblem({ type: 'image/webp', size: AVATAR_MAX_BYTES })).toBeNull();
    expect(avatarProblem({ type: 'image/png', size: AVATAR_MAX_BYTES + 1 })).toBe('tooBig');
    expect(avatarProblem({ type: 'application/pdf', size: 10 })).toBe('badType');
    expect(avatarProblem({ type: 'image/svg+xml', size: 10 })).toBe('badType');
  });
});

describe('brouillon', () => {
  it('aller-retour pour le même compte', () => {
    const form = valid({ sector: 'textile', enabledModules: ['sales', 'stock'] });
    const back = parseDraft(serializeDraft('Amel@Test.tn', 3, form), 'amel@test.tn');
    expect(back).toEqual({ step: 3, form });
  });
  it('le choix « aucun module » survit au rechargement (liste vide ≠ rien choisi)', () => {
    expect(parseDraft(serializeDraft('a@b.tn', 3, valid({ enabledModules: [] })), 'a@b.tn')?.form.enabledModules).toEqual([]);
    expect(parseDraft(serializeDraft('a@b.tn', 2, valid({ enabledModules: null })), 'a@b.tn')?.form.enabledModules).toBeNull();
  });
  it('brouillon d’avant l’étape « Modules » : relu, avec les modules conseillés à choisir', () => {
    const { enabledModules: _ignored, ...old } = valid({ sector: 'textile' });
    const raw = JSON.stringify({ email: 'a@b.tn', step: 2, form: { ...old, applyModules: false } });
    const back = parseDraft(raw, 'a@b.tn');
    expect(back?.step).toBe(2);
    expect(back?.form.enabledModules).toBeNull();
    expect(back?.form).not.toHaveProperty('applyModules');
  });
  it('liste de modules abîmée : ignorée ; clés inconnues et modules de base écartés', () => {
    const base = valid();
    expect(parseDraft(JSON.stringify({ email: 'a@b.tn', step: 3, form: { ...base, enabledModules: 'sales' } }), 'a@b.tn')?.form.enabledModules).toBeNull();
    expect(parseDraft(JSON.stringify({ email: 'a@b.tn', step: 3, form: { ...base, enabledModules: [1, 2] } }), 'a@b.tn')?.form.enabledModules).toBeNull();
    expect(parseDraft(JSON.stringify({ email: 'a@b.tn', step: 3, form: { ...base, enabledModules: ['stock', 'dashboard', 'xx', 'sales'] } }), 'a@b.tn')?.form.enabledModules).toEqual(['sales', 'stock']);
  });
  it('jamais relu pour un autre compte', () => {
    expect(parseDraft(serializeDraft('amel@test.tn', 1, valid()), 'autre@test.tn')).toBeNull();
  });
  it('valeur abîmée ou inattendue : on repart du serveur', () => {
    expect(parseDraft(null, 'a@b.tn')).toBeNull();
    expect(parseDraft('pas du json', 'a@b.tn')).toBeNull();
    expect(parseDraft('{"email":"a@b.tn","step":1,"form":{"name":42}}', 'a@b.tn')).toBeNull();
    expect(parseDraft(JSON.stringify({ email: 'a@b.tn', step: 1, form: { ...valid(), language: 'ar' } }), 'a@b.tn')).toBeNull();
  });
  it('étape inconnue : retour à la première ; textes trop longs coupés à la taille acceptée par le serveur', () => {
    const raw = JSON.stringify({ email: 'a@b.tn', step: 9, form: { ...valid(), name: 'x'.repeat(500) } });
    const back = parseDraft(raw, 'a@b.tn');
    expect(back?.step).toBe(0);
    expect(back?.form.name).toHaveLength(120);
  });
  it('clé de stockage stable', () => expect(DRAFT_KEY).toBe('inovexa_setup_draft'));
});

describe('textes de l’assistant (fr, en, es)', () => {
  const languages = ['fr', 'en', 'es'] as const;
  it('les trois langues portent exactement les mêmes clés, sans texte vide', () => {
    const keys = Object.keys(SETUP_TEXTS.fr).sort();
    for (const lang of languages) {
      expect(Object.keys(SETUP_TEXTS[lang]).sort()).toEqual(keys);
      for (const [key, value] of Object.entries(SETUP_TEXTS[lang])) {
        if (Array.isArray(value)) expect(value).toHaveLength(SETUP_STEPS.length);
        else expect(String(value).trim().length, `${lang}.${key}`).toBeGreaterThan(1);
      }
    }
  });
  it('les marqueurs {n}, {total}, {name}, {sector} sont présents dans chaque langue', () => {
    for (const lang of languages) {
      expect(SETUP_TEXTS[lang].modulesCount).toContain('{n}');
      expect(SETUP_TEXTS[lang].modulesCount).toContain('{total}');
      expect(SETUP_TEXTS[lang].pickRecommended).toContain('{sector}');
      expect(SETUP_TEXTS[lang].stepOf).toContain('{n}');
      expect(SETUP_TEXTS[lang].stepOf).toContain('{total}');
      expect(SETUP_TEXTS[lang].registerEdition).toContain('{name}');
    }
  });
  it('langue inconnue : français', () => {
    expect(setupTextsFor('ar')).toBe(SETUP_TEXTS.fr);
    expect(setupTextsFor('en')).toBe(SETUP_TEXTS.en);
    expect(setupTextsFor('es')).toBe(SETUP_TEXTS.es);
  });
});

describe('contrôles de saisie partagés avec l’inscription', () => {
  it('téléphone', () => {
    expect(isValidPhone('22 535 181')).toBe(true);
    expect(isValidPhone('+216 22 535 181')).toBe(true);
    expect(isValidPhone('+33 6 12 34 56 78')).toBe(true);
    expect(isValidPhone('1234')).toBe(false);
    expect(isValidPhone('22 535 18a')).toBe(false);
  });
  it('identifiant fiscal', () => {
    expect(isValidTaxId('')).toBe(true);
    expect(isValidTaxId('1234567X')).toBe(true);
    expect(isValidTaxId('12345678')).toBe(true);
    expect(isValidTaxId('1234567X/A/M/000')).toBe(true);
    expect(isValidTaxId('ABC')).toBe(false);
    expect(isValidTaxId('FR12345678901', 'FR')).toBe(true);
    expect(isValidTaxId('!!', 'FR')).toBe(false);
  });
});
