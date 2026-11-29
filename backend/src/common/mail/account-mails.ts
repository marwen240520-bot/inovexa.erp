// Emails sur l'état d'un compte (suspension par l'administrateur), en français, anglais et espagnol : la langue est
// celle de l'interface choisie par le client à l'inscription (users.language).
// Inovexa ERP est gratuit : aucun email de paiement, d'essai ou d'échéance n'existe.
import { button, escapeHtml, layout, muted, type MailLang, type RenderedMail } from './auth-mails';

interface Shell { hello: (n: string) => string; sign: string }
const SHELL: Record<MailLang, Shell> = {
  fr: { hello: (n) => `Bonjour ${n},`, sign: 'L’équipe Inovexa ERP' },
  en: { hello: (n) => `Hello ${n},`, sign: 'The Inovexa ERP team' },
  es: { hello: (n) => `Hola ${n},`, sign: 'El equipo de Inovexa ERP' },
};

/** Message simple : salutation, paragraphes, bouton facultatif, signature — en texte brut ET en HTML. */
function compose(lang: MailLang, subject: string, paragraphs: string[], cta?: { url: string; label: string }, name = '', note?: string): RenderedMail {
  const S = SHELL[lang];
  const text = [S.hello(name), '', ...paragraphs.flatMap((p) => [p, '']), ...(cta ? [`${cta.label} : ${cta.url}`, ''] : []), ...(note ? [note, ''] : []), S.sign].join('\n');
  const body = `<p style="margin:0 0 12px">${escapeHtml(S.hello(name))}</p>`
    + paragraphs.map((p) => `<p style="margin:0 0 12px">${escapeHtml(p)}</p>`).join('')
    + (cta ? button(cta.url, cta.label) : '')
    + (note ? muted(escapeHtml(note)) : '')
    + `<p style="margin:18px 0 0">${escapeHtml(S.sign)}</p>`;
  return { subject, text, html: layout(lang, paragraphs[0] || subject, subject, body) };
}

/** Le compte vient d'être suspendu par l'administrateur de la plateforme. */
export function suspendedMail(input: { lang: MailLang; name: string; reason: string | null; url: string }): RenderedMail {
  const T = {
    fr: { subject: 'Votre compte Inovexa ERP est suspendu', body: 'Votre compte est suspendu. Contactez le support pour le réactiver : vos données sont conservées.', why: (r: string) => `Motif : ${r}`, cta: 'Contacter le support' },
    en: { subject: 'Your Inovexa ERP account is suspended', body: 'Your account is suspended. Contact support to reactivate it: your data is kept.', why: (r: string) => `Reason: ${r}`, cta: 'Contact support' },
    es: { subject: 'Su cuenta de Inovexa ERP está suspendida', body: 'Su cuenta está suspendida. Póngase en contacto con el soporte para reactivarla: sus datos se conservan.', why: (r: string) => `Motivo: ${r}`, cta: 'Contactar con el soporte' },
  }[input.lang];
  return compose(input.lang, T.subject, [T.body, ...(input.reason ? [T.why(input.reason)] : [])], { url: input.url, label: T.cta }, input.name);
}
