import { MAIL_LANGS } from '../../src/common/mail/auth-mails';
import { suspendedMail } from '../../src/common/mail/account-mails';

/** Email de suspension d'un compte : trois langues, texte et HTML, HTML protégé. Inovexa ERP est gratuit : aucun email de paiement. */

const url = 'https://www.exemple.tn/account';

describe('account-mails — trois langues, texte + HTML', () => {
  it.each(MAIL_LANGS)('langue %s : sujet, texte et HTML complets, lien et motif présents', (lang) => {
    const m = suspendedMail({ lang, name: 'Sami', reason: 'Usage abusif', url });
    expect(m.subject.length).toBeGreaterThan(8);
    expect(m.text).toContain(url);
    expect(m.text).toContain('Sami');
    expect(m.text).toContain('Usage abusif');
    expect(m.html).toContain(`lang="${lang}"`);
    expect(m.html).toContain(`href="${url}"`);
    for (const part of [m.subject, m.text, m.html]) {
      expect(part).not.toMatch(/undefined|NaN|\[object/);
      expect(part).not.toMatch(/paiement|payment|pago|abonnement|subscription|suscripci/i);
    }
  });

  it('les trois langues diffèrent vraiment', () => {
    const subjects = MAIL_LANGS.map((lang) => suspendedMail({ lang, name: 'Sami', reason: null, url }).subject);
    expect(new Set(subjects).size).toBe(3);
  });

  it('sans motif : pas de ligne « Motif » vide', () => {
    const m = suspendedMail({ lang: 'fr', name: 'Sami', reason: null, url });
    expect(m.text).not.toMatch(/Motif/);
  });

  it('le HTML est échappé', () => {
    const m = suspendedMail({ lang: 'fr', name: '<script>alert(1)</script>', reason: '<b>x</b>', url });
    expect(m.html).not.toContain('<script>');
    expect(m.html).toContain('&lt;script&gt;');
  });
});
