import { afterEach, describe, expect, it } from 'vitest';
import {
  applyCompanyProfile,
  DEFAULT_PROFILE,
  DOCUMENT_LANGUAGES,
  DOCUMENT_LANGUAGE_NAMES,
  getCompanyProfile,
  isDocumentLanguage,
  resetCompanyProfile,
} from '../lib/company-profile';

/** Profil tel que le serveur le renvoie (GET /company/profile) pour une société française. */
const FRANCE = {
  countryCode: 'FR', countryName: 'France', currency: 'EUR', currencyDecimals: 2, defaultVatRate: 20, vatRates: [0, 5.5, 10, 20],
  taxIdLabel: 'Identifiant fiscal', features: { stampDuty: false, withholding: false, teif: false, payroll: false },
};

afterEach(() => resetCompanyProfile());

describe('langue des documents PDF de la société', () => {
  it('trois langues, chacune écrite dans sa propre langue', () => {
    expect([...DOCUMENT_LANGUAGES]).toEqual(['fr', 'en', 'es']);
    expect(DOCUMENT_LANGUAGE_NAMES).toEqual({ fr: 'Français', en: 'English', es: 'Español' });
  });

  it('isDocumentLanguage n’accepte que fr, en et es (en minuscules)', () => {
    for (const ok of ['fr', 'en', 'es']) expect(isDocumentLanguage(ok)).toBe(true);
    for (const ko of ['', 'FR', 'de', 'ar', 'pt', ' en', null, undefined, 1, {}, ['fr']]) expect(isDocumentLanguage(ko)).toBe(false);
  });

  it('une société sans réglage (valeurs par défaut, comptes existants) imprime en français', () => {
    expect(DEFAULT_PROFILE.documentLanguage).toBe('fr');
    expect(getCompanyProfile().documentLanguage).toBe('fr');
  });

  it('le profil du serveur fixe la langue des documents', () => {
    const applied = applyCompanyProfile({ ...FRANCE, documentLanguage: 'en' });
    expect(applied?.documentLanguage).toBe('en');
    expect(getCompanyProfile().documentLanguage).toBe('en');
    expect(getCompanyProfile().currency).toBe('EUR');
    applyCompanyProfile({ ...FRANCE, documentLanguage: 'es' });
    expect(getCompanyProfile().documentLanguage).toBe('es');
  });

  it('une langue absente ou inconnue retombe sur le français, sans rejeter le profil', () => {
    expect(applyCompanyProfile({ ...FRANCE })?.documentLanguage).toBe('fr');
    expect(applyCompanyProfile({ ...FRANCE, documentLanguage: 'de' })?.documentLanguage).toBe('fr');
    expect(applyCompanyProfile({ ...FRANCE, documentLanguage: 42 })?.documentLanguage).toBe('fr');
    expect(applyCompanyProfile({ ...FRANCE, documentLanguage: null })?.documentLanguage).toBe('fr');
    expect(getCompanyProfile().countryCode).toBe('FR');
  });

  it('la déconnexion oublie la langue : le compte suivant repart du français', () => {
    applyCompanyProfile({ ...FRANCE, documentLanguage: 'es' });
    expect(getCompanyProfile().documentLanguage).toBe('es');
    resetCompanyProfile();
    expect(getCompanyProfile()).toEqual(DEFAULT_PROFILE);
    expect(getCompanyProfile().documentLanguage).toBe('fr');
  });
});
