
// Emails de compte (code de vérification, réinitialisation du mot de passe,
// changement d'adresse, invitation d'équipe, alertes de sécurité et test d'envoi).
// Français, anglais et espagnol. Chaque message existe en texte brut et HTML.

export const MAIL_LANGS = ['fr', 'en', 'es'] as const;
export type MailLang = (typeof MAIL_LANGS)[number];

/** Première langue valide de la liste, sinon le français. */
export function pickMailLang(...candidates: unknown[]): MailLang {
  for (const c of candidates) {
    const v = String(c ?? '').trim().toLowerCase().slice(0, 2);
    if ((MAIL_LANGS as readonly string[]).includes(v)) return v as MailLang;
  }
  return 'fr';
}

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
}

const BRAND = 'Inovexa ERP';
const ACCENT = '#6d28d9';

// Couleur de la barre supérieure des emails : violet très foncé, identique au
// fond du logo BIMI (bimi-logo.svg). Le logo y reste bien lisible.
const LOGO_BG = '#2E1065';

// Logo des emails : PNG à fond transparent. Il n'a pas de fond à lui, il prend
// donc exactement la couleur de la barre, même quand une messagerie la modifie
// (mode sombre). Il s'affiche aussi dans Gmail et Outlook, qui n'affichent pas
// les images SVG. bimi-logo.svg reste réservé au BIMI.
// Augmenter v= après chaque changement de l'image : les messageries gardent
// l'ancienne en cache.
const LOGO_URL = 'https://www.inovexa-erp.com/images/logo.png?v=2';

// Le logo est le repère seul (256 × 214 px) : 128 px de large = moitié de l'image, net sur les écrans haute densité.
const LOGO_SIZE = 128;
const LOGO_HEIGHT = 107;

export function escapeHtml(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c] as string));
}

/** Seuls les liens HTTP(S) sont acceptés. */
function safeUrl(url: string): string {
  return /^https?:\/\//i.test(url) ? url : '#';
}

const FOOTER: Record<MailLang, string> = {
  fr: 'Vous recevez ce message parce qu’une action a été demandée sur votre compte Inovexa ERP.',
  en: 'You are receiving this message because an action was requested on your Inovexa ERP account.',
  es: 'Recibe este mensaje porque se solicitó una acción en su cuenta de Inovexa ERP.',
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SITE_URL = 'https://www.inovexa-erp.com/';
const CONTACT_EMAIL = 'contact@inovexa-erp.com';

const HELP: Record<MailLang, string> = {
  fr: 'Une question ? Écrivez-nous à',
  en: 'Any questions? Write to us at',
  es: '¿Alguna pregunta? Escríbanos a',
};

const RIGHTS: Record<MailLang, string> = {
  fr: 'Tous droits réservés.',
  en: 'All rights reserved.',
  es: 'Todos los derechos reservados.',
};

// Caractères invisibles placés après le préheader : l'aperçu de la boîte de
// réception n'affiche pas la suite du mail.
const PREHEADER_FILL = '&#847;&zwnj;&nbsp;'.repeat(40);

/**
 * Modèle HTML commun à tous les emails.
 * Logo transparent centré sur la barre de couleur LOGO_BG, carte de 560 px
 * (aussi dans Outlook), pied de page traduit avec l'adresse de contact.
 */
export function layout(
  lang: MailLang,
  preheader: string,
  title: string,
  body: string,
  footer?: string,
): string {
  return `<!doctype html>
<html lang="${lang}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(title)}</title>
<style>
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important;font-size:inherit!important;font-family:inherit!important;font-weight:inherit!important;line-height:inherit!important}
</style>
</head>
<body style="margin:0;padding:0;background:#f4f3fb;font-family:${FONT};color:#1f2433;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">
${escapeHtml(preheader)}${PREHEADER_FILL}
</div>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f3fb"
style="background:#f4f3fb;padding:28px 12px">
<tr>
<td align="center">
<!--[if mso]><table role="presentation" width="560" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff"
style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6e3f5">
<!-- HEADER : LOGO TRANSPARENT SUR LA BARRE -->
<tr>
<td align="center" bgcolor="${LOGO_BG}"
style="background:${LOGO_BG};padding:16px 28px;border-bottom:1px solid ${LOGO_BG};">

<img
src="${LOGO_URL}"
alt="INOVEXA ERP"
width="${LOGO_SIZE}"
height="${LOGO_HEIGHT}"
style="display:block;width:${LOGO_SIZE}px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;margin:0 auto;color:#ffffff;font-size:18px;font-weight:700;line-height:1.3"
/>

</td>
</tr>

<!-- CONTENU -->
<tr>
<td style="padding:32px 32px 28px;font-family:${FONT};font-size:15px;line-height:1.6;color:#1f2433">
${body}
</td>
</tr>

<!-- FOOTER -->
<tr>
<td style="padding:18px 32px 24px;border-top:1px solid #eeecf7;font-family:${FONT};color:#7a7f93;font-size:12px;line-height:1.6">
<p style="margin:0 0 8px">${escapeHtml(footer ?? FOOTER[lang])}</p>
<p style="margin:0 0 14px">${escapeHtml(HELP[lang])} <a href="mailto:${CONTACT_EMAIL}" style="color:${ACCENT};text-decoration:none;white-space:nowrap">${CONTACT_EMAIL}</a></p>
<p style="margin:0;font-size:11px;color:#98a0b3">
<strong style="color:${ACCENT}">${BRAND}</strong> · <a href="${SITE_URL}" style="color:#98a0b3;text-decoration:none">www.inovexa-erp.com</a><br>
© ${new Date().getFullYear()} ${BRAND}. ${RIGHTS[lang]}
</p>
</td>
</tr>
</table>

<!--[if mso]></td></tr></table><![endif]-->
</td>
</tr>
</table>
</body>
</html>`;
}

/**
 * Bouton en tableau : il garde sa forme et sa couleur dans toutes les
 * messageries, y compris Outlook. align = 'center' pour le centrer.
 */
export const button = (url: string, label: string, align: 'left' | 'center' = 'left') =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="${align}" style="padding:24px 0">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"${align === 'center' ? ' align="center" style="margin:0 auto"' : ''}>
<tr>
<td align="center" bgcolor="${ACCENT}" style="border-radius:10px;background:${ACCENT}">
<a href="${escapeHtml(safeUrl(url))}" target="_blank" style="display:inline-block;padding:13px 28px;border:1px solid ${ACCENT};border-radius:10px;font-family:${FONT};font-size:15px;line-height:1.2;font-weight:600;color:#ffffff;text-decoration:none">${escapeHtml(label)}</a>
</td>
</tr>
</table>
</td>
</tr>
</table>`;

export const muted = (s: string) =>
  `<p style="color:#667085;font-size:13px;margin:18px 0 0">${s}</p>`;

// ───────────── Code de vérification ─────────────
const CODE_TEXTS = {
  fr: {
    subject: (code: string) => `${code} est votre code de vérification Inovexa ERP`,
    preheader: (m: number) => `Saisissez-le pour confirmer votre adresse email. Il expire dans ${m} minutes.`,
    title: 'Confirmez votre adresse email',
    hello: (n: string) => (n ? `Bonjour ${n},` : 'Bonjour,'),
    welcome: 'Bienvenue sur Inovexa ERP et merci pour votre inscription. Pour confirmer votre adresse email, saisissez le code ci-dessous sur la page de vérification.',
    again: 'Voici votre code pour confirmer votre adresse email. Saisissez-le sur la page de vérification.',
    expires: (m: number) => `Ce code expire dans ${m} minutes.`,
    cta: 'Saisir le code',
    page: 'Page de vérification :',
    never: 'Ne communiquez jamais ce code : l’équipe Inovexa ERP ne vous le demandera jamais, ni par téléphone, ni par email.',
    ignore: 'Vous n’êtes pas à l’origine de cette demande ? Ignorez ce message : sans ce code, personne ne peut confirmer cette adresse.',
    regards: 'Cordialement,',
    sign: 'L’équipe Inovexa ERP',
  },
  en: {
    subject: (code: string) => `${code} is your Inovexa ERP verification code`,
    preheader: (m: number) => `Enter it to confirm your email address. It expires in ${m} minutes.`,
    title: 'Confirm your email address',
    hello: (n: string) => (n ? `Hello ${n},` : 'Hello,'),
    welcome: 'Welcome to Inovexa ERP, and thank you for signing up. To confirm your email address, enter the code below on the verification page.',
    again: 'Here is your code to confirm your email address. Enter it on the verification page.',
    expires: (m: number) => `This code expires in ${m} minutes.`,
    cta: 'Enter the code',
    page: 'Verification page:',
    never: 'Never share this code: the Inovexa ERP team will never ask you for it, by phone or by email.',
    ignore: 'Didn’t request this? Ignore this message: without this code, nobody can confirm this address.',
    regards: 'Best regards,',
    sign: 'The Inovexa ERP team',
  },
  es: {
    subject: (code: string) => `${code} es su código de verificación de Inovexa ERP`,
    preheader: (m: number) => `Introdúzcalo para confirmar su correo electrónico. Caduca en ${m} minutos.`,
    title: 'Confirme su correo electrónico',
    hello: (n: string) => (n ? `Hola ${n},` : 'Hola,'),
    welcome: 'Le damos la bienvenida a Inovexa ERP y le agradecemos su registro. Para confirmar su dirección de correo electrónico, introduzca el código siguiente en la página de verificación.',
    again: 'Este es su código para confirmar su dirección de correo electrónico. Introdúzcalo en la página de verificación.',
    expires: (m: number) => `Este código caduca en ${m} minutos.`,
    cta: 'Introducir el código',
    page: 'Página de verificación:',
    never: 'No comparta nunca este código: el equipo de Inovexa ERP nunca se lo pedirá, ni por teléfono ni por correo electrónico.',
    ignore: '¿No ha solicitado esto? Ignore este mensaje: sin este código, nadie puede confirmar esta dirección.',
    regards: 'Atentamente,',
    sign: 'El equipo de Inovexa ERP',
  },
} as const;

export function verificationCodeMail(input: {
  lang: MailLang;
  name: string;
  code: string;
  minutes: number;
  url: string;
  welcome: boolean;
}): RenderedMail {
  const T = CODE_TEXTS[input.lang];
  // Nom saisi à l'inscription, nettoyé comme dans les invitations : personne ne
  // peut glisser un lien ou un faux message dans ce mail via le champ « nom ».
  const name = mailSafeLabel(input.name, 80);
  const intro = input.welcome ? T.welcome : T.again;
  const subject = T.subject(input.code);

  const text =
    `${T.title}\n\n${T.hello(name)}\n\n${intro}\n\n` +
    `    ${input.code}\n\n` +
    `${T.expires(input.minutes)}\n${T.page} ${input.url}\n\n` +
    `${T.never}\n${T.ignore}\n\n` +
    `${T.regards}\n${T.sign}\n${SITE_URL}`;

  const body =
    `<h1 style="margin:0 0 18px;font-family:${FONT};font-size:22px;line-height:1.3;font-weight:700;color:#1f2433">${escapeHtml(T.title)}</h1>` +
    `<p style="margin:0 0 12px">${escapeHtml(T.hello(name))}</p>` +
    `<p style="margin:0 0 24px">${escapeHtml(intro)}</p>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="center">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto">
<tr>
<td align="center" bgcolor="#f5f3ff" style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:16px 18px 16px 30px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;line-height:40px;font-weight:700;letter-spacing:12px;color:#1f2433">${escapeHtml(input.code)}</td>
</tr>
</table>
</td>
</tr>
</table>` +
    `<p style="margin:12px 0 0;text-align:center;font-size:13px;color:#667085">${escapeHtml(T.expires(input.minutes))}</p>` +
    button(input.url, T.cta, 'center') +
    `<p style="margin:4px 0 0;padding-top:18px;border-top:1px solid #eeecf7;font-size:13px;line-height:1.55;color:#667085">${escapeHtml(T.never)}</p>` +
    `<p style="margin:8px 0 0;font-size:13px;line-height:1.55;color:#667085">${escapeHtml(T.ignore)}</p>` +
    `<p style="margin:24px 0 0">${escapeHtml(T.regards)}<br>${escapeHtml(T.sign)}</p>`;

  return {
    subject,
    text,
    html: layout(input.lang, T.preheader(input.minutes), subject, body),
  };
}

// ───────────── Réinitialisation du mot de passe ─────────────
const RESET_TEXTS = {
  fr: {
    subject: 'Réinitialisation de votre mot de passe Inovexa ERP',
    hello: (n: string) => `Bonjour ${n},`,
    intro: (m: number) => `Pour choisir un nouveau mot de passe, ouvrez le lien ci-dessous (valable ${m} minutes).`,
    cta: 'Réinitialiser mon mot de passe',
    ignore: 'Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe actuel reste valable.',
    sign: 'L’équipe Inovexa ERP',
  },
  en: {
    subject: 'Reset your Inovexa ERP password',
    hello: (n: string) => `Hello ${n},`,
    intro: (m: number) => `To choose a new password, open the link below (valid for ${m} minutes).`,
    cta: 'Reset my password',
    ignore: 'If you did not request this, ignore this message: your current password stays valid.',
    sign: 'The Inovexa ERP team',
  },
  es: {
    subject: 'Restablezca su contraseña de Inovexa ERP',
    hello: (n: string) => `Hola ${n},`,
    intro: (m: number) => `Para elegir una nueva contraseña, abra el enlace siguiente (válido durante ${m} minutos).`,
    cta: 'Restablecer mi contraseña',
    ignore: 'Si no ha solicitado esto, ignore este mensaje: su contraseña actual sigue siendo válida.',
    sign: 'El equipo de Inovexa ERP',
  },
} as const;

export function passwordResetMail(input: {
  lang: MailLang;
  name: string;
  link: string;
  minutes: number;
}): RenderedMail {
  const T = RESET_TEXTS[input.lang];

  const text =
    `${T.hello(input.name)}\n\n${T.intro(input.minutes)}\n` +
    `${input.link}\n\n${T.ignore}\n\n${T.sign}`;

  const body =
    `<p style="margin:0 0 12px">${escapeHtml(T.hello(input.name))}</p>` +
    `<p style="margin:0">${escapeHtml(T.intro(input.minutes))}</p>` +
    button(input.link, T.cta) +
    `<p style="color:#667085;font-size:12px;word-break:break-all;margin:0 0 6px">${escapeHtml(input.link)}</p>` +
    muted(escapeHtml(T.ignore)) +
    `<p style="margin:18px 0 0">${escapeHtml(T.sign)}</p>`;

  return {
    subject: T.subject,
    text,
    html: layout(input.lang, T.subject, T.subject, body),
  };
}

// ───────────── Adresse email modifiée ─────────────
const CHANGED_TEXTS = {
  fr: {
    subject: 'L’adresse email de votre compte Inovexa ERP a changé',
    hello: (n: string) => `Bonjour ${n},`,
    body: (to: string) => `L’adresse email de votre compte a été remplacée par ${to}.`,
    warn: 'Si vous n’êtes pas à l’origine de ce changement, réinitialisez votre mot de passe tout de suite et contactez le support.',
    sign: 'L’équipe Inovexa ERP',
  },
  en: {
    subject: 'The email address of your Inovexa ERP account was changed',
    hello: (n: string) => `Hello ${n},`,
    body: (to: string) => `The email address of your account was replaced by ${to}.`,
    warn: 'If you did not make this change, reset your password right away and contact support.',
    sign: 'The Inovexa ERP team',
  },
  es: {
    subject: 'Se cambió el correo electrónico de su cuenta de Inovexa ERP',
    hello: (n: string) => `Hola ${n},`,
    body: (to: string) => `La dirección de correo electrónico de su cuenta se sustituyó por ${to}.`,
    warn: 'Si usted no hizo este cambio, restablezca su contraseña de inmediato y contacte con el soporte.',
    sign: 'El equipo de Inovexa ERP',
  },
} as const;

export function emailChangedMail(input: {
  lang: MailLang;
  name: string;
  newEmail: string;
}): RenderedMail {
  const T = CHANGED_TEXTS[input.lang];

  const text =
    `${T.hello(input.name)}\n\n${T.body(input.newEmail)}\n` +
    `${T.warn}\n\n${T.sign}`;

  const body =
    `<p style="margin:0 0 12px">${escapeHtml(T.hello(input.name))}</p>` +
    `<p style="margin:0 0 12px">${escapeHtml(T.body(input.newEmail))}</p>` +
    `<p style="margin:0;color:#b42318;font-weight:600">${escapeHtml(T.warn)}</p>` +
    `<p style="margin:18px 0 0">${escapeHtml(T.sign)}</p>`;

  return {
    subject: T.subject,
    text,
    html: layout(input.lang, T.subject, T.subject, body),
  };
}

// ───────────── Invitation à rejoindre une équipe ─────────────
export function mailSafeLabel(value: unknown, max = 60): string {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N} &'’.,()\-]/gu, ' ')
    .replace(/\.(?=[\p{L}\p{N}])/gu, '. ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

const INVITE_TEXTS = {
  fr: {
    subject: (c: string) => `Invitation à rejoindre ${c} sur Inovexa ERP`,
    hello: (n: string) => `Bonjour ${n},`,
    body: (who: string, c: string) => `${who} vous invite à rejoindre l’espace de la société « ${c} » sur Inovexa ERP.`,
    how: (d: number) => `Pour accepter, ouvrez le lien ci-dessous et choisissez votre mot de passe. Ce lien est valable ${d} jours et ne sert qu’une fois.`,
    cta: 'Accepter l’invitation',
    ignore: 'Si vous ne connaissez pas cette société ou n’attendiez pas cette invitation, ignorez ce message : aucun compte ne sera créé.',
    sign: 'L’équipe Inovexa ERP',
    footer: 'Vous recevez ce message parce qu’une société qui utilise Inovexa ERP a indiqué votre adresse pour vous inviter.',
    someone: 'Un responsable',
    company: 'une société',
  },
  en: {
    subject: (c: string) => `Invitation to join ${c} on Inovexa ERP`,
    hello: (n: string) => `Hello ${n},`,
    body: (who: string, c: string) => `${who} invites you to join the workspace of the company “${c}” on Inovexa ERP.`,
    how: (d: number) => `To accept, open the link below and choose your password. This link is valid for ${d} days and can be used only once.`,
    cta: 'Accept the invitation',
    ignore: 'If you do not know this company or were not expecting this invitation, ignore this message: no account will be created.',
    sign: 'The Inovexa ERP team',
    footer: 'You are receiving this message because a company using Inovexa ERP entered your address to invite you.',
    someone: 'A manager',
    company: 'a company',
  },
  es: {
    subject: (c: string) => `Invitación para unirse a ${c} en Inovexa ERP`,
    hello: (n: string) => `Hola ${n},`,
    body: (who: string, c: string) => `${who} le invita a unirse al espacio de la empresa «${c}» en Inovexa ERP.`,
    how: (d: number) => `Para aceptar, abra el enlace siguiente y elija su contraseña. Este enlace es válido durante ${d} días y solo se puede usar una vez.`,
    cta: 'Aceptar la invitación',
    ignore: 'Si no conoce esta empresa o no esperaba esta invitación, ignore este mensaje: no se creará ninguna cuenta.',
    sign: 'El equipo de Inovexa ERP',
    footer: 'Recibe este mensaje porque una empresa que utiliza Inovexa ERP indicó su dirección para invitarle.',
    someone: 'Un responsable',
    company: 'una empresa',
  },
} as const;

export function teamInvitationMail(input: {
  lang: MailLang;
  name: string;
  companyName: string;
  inviterName: string;
  link: string;
  days: number;
}): RenderedMail {
  const T = INVITE_TEXTS[input.lang];
  const name = mailSafeLabel(input.name, 80);
  const company = mailSafeLabel(input.companyName) || T.company;
  const inviter = mailSafeLabel(input.inviterName) || T.someone;
  const subject = T.subject(company);

  const text =
    `${T.hello(name)}\n\n${T.body(inviter, company)}\n` +
    `${T.how(input.days)}\n${input.link}\n\n${T.ignore}\n\n${T.sign}`;

  const body =
    `<p style="margin:0 0 12px">${escapeHtml(T.hello(name))}</p>` +
    `<p style="margin:0 0 12px">${escapeHtml(T.body(inviter, company))}</p>` +
    `<p style="margin:0">${escapeHtml(T.how(input.days))}</p>` +
    button(input.link, T.cta) +
    `<p style="color:#667085;font-size:12px;word-break:break-all;margin:0 0 6px">${escapeHtml(input.link)}</p>` +
    muted(escapeHtml(T.ignore)) +
    `<p style="margin:18px 0 0">${escapeHtml(T.sign)}</p>`;

  return {
    subject,
    text,
    html: layout(input.lang, subject, subject, body, T.footer),
  };
}

// ───────────── Alertes de sécurité ─────────────

export type SecurityNotice =
  | 'password_changed'
  | 'two_factor_enabled'
  | 'two_factor_disabled'
  | 'two_factor_reset';

const NOTICE_TEXTS = {
  fr: {
    hello: (n: string) => `Bonjour ${n},`,
    password_changed: {
      subject: 'Le mot de passe de votre compte Inovexa ERP a été modifié',
      body: 'Le mot de passe de votre compte vient d’être modifié. Vos autres sessions ont été fermées.',
    },
    two_factor_enabled: {
      subject: 'Double authentification activée sur votre compte Inovexa ERP',
      body: 'La double authentification vient d’être activée sur votre compte : un code de votre application d’authentification sera demandé à chaque connexion.',
    },
    two_factor_disabled: {
      subject: 'Double authentification désactivée sur votre compte Inovexa ERP',
      body: 'La double authentification vient d’être désactivée sur votre compte.',
    },
    two_factor_reset: {
      subject: 'Double authentification réinitialisée sur votre compte Inovexa ERP',
      body: 'Le support a réinitialisé la double authentification de votre compte. Vos sessions ont été fermées ; vous pouvez la réactiver depuis Profil › Sécurité.',
    },
    warn: 'Si vous n’êtes pas à l’origine de ce changement, réinitialisez votre mot de passe tout de suite (« Mot de passe oublié ») et contactez le support.',
    sign: 'Inovexa ERP',
  },
  en: {
    hello: (n: string) => `Hello ${n},`,
    password_changed: {
      subject: 'The password of your Inovexa ERP account was changed',
      body: 'The password of your account was just changed. Your other sessions were closed.',
    },
    two_factor_enabled: {
      subject: 'Two-factor authentication enabled on your Inovexa ERP account',
      body: 'Two-factor authentication was just enabled on your account: a code from your authenticator app will be required at every sign-in.',
    },
    two_factor_disabled: {
      subject: 'Two-factor authentication disabled on your Inovexa ERP account',
      body: 'Two-factor authentication was just disabled on your account.',
    },
    two_factor_reset: {
      subject: 'Two-factor authentication reset on your Inovexa ERP account',
      body: 'Support reset the two-factor authentication of your account. Your sessions were closed; you can enable it again from Profile › Security.',
    },
    warn: 'If you did not make this change, reset your password right away (“Forgot password”) and contact support.',
    sign: 'Inovexa ERP',
  },
  es: {
    hello: (n: string) => `Hola ${n},`,
    password_changed: {
      subject: 'Se cambió la contraseña de su cuenta de Inovexa ERP',
      body: 'La contraseña de su cuenta acaba de cambiarse. Sus otras sesiones se cerraron.',
    },
    two_factor_enabled: {
      subject: 'Autenticación en dos pasos activada en su cuenta de Inovexa ERP',
      body: 'La autenticación en dos pasos acaba de activarse en su cuenta: se pedirá un código de su aplicación de autenticación en cada inicio de sesión.',
    },
    two_factor_disabled: {
      subject: 'Autenticación en dos pasos desactivada en su cuenta de Inovexa ERP',
      body: 'La autenticación en dos pasos acaba de desactivarse en su cuenta.',
    },
    two_factor_reset: {
      subject: 'Autenticación en dos pasos restablecida en su cuenta de Inovexa ERP',
      body: 'El soporte restableció la autenticación en dos pasos de su cuenta. Sus sesiones se cerraron; puede volver a activarla desde Perfil › Seguridad.',
    },
    warn: 'Si usted no hizo este cambio, restablezca su contraseña de inmediato («Olvidé mi contraseña») y contacte con el soporte.',
    sign: 'Inovexa ERP',
  },
} as const;

export function securityNoticeMail(input: {
  lang: MailLang;
  name: string;
  kind: SecurityNotice;
}): RenderedMail {
  const T = NOTICE_TEXTS[input.lang];
  const K = T[input.kind];

  const text =
    `${T.hello(input.name)}\n\n${K.body}\n${T.warn}\n\n${T.sign}`;

  const body =
    `<p style="margin:0 0 12px">${escapeHtml(T.hello(input.name))}</p>` +
    `<p style="margin:0 0 12px">${escapeHtml(K.body)}</p>` +
    `<p style="margin:0;color:#b42318;font-weight:600">${escapeHtml(T.warn)}</p>` +
    `<p style="margin:18px 0 0">${escapeHtml(T.sign)}</p>`;

  return {
    subject: K.subject,
    text,
    html: layout(input.lang, K.subject, K.subject, body),
  };
}

// ───────────── Test d'envoi ─────────────
const TEST_TEXTS = {
  fr: {
    subject: 'Test d’envoi — Inovexa ERP',
    body: 'Ce message confirme que le serveur d’envoi d’emails de la plateforme fonctionne.',
    sign: 'Inovexa ERP',
  },
  en: {
    subject: 'Delivery test — Inovexa ERP',
    body: 'This message confirms that the platform’s email server works.',
    sign: 'Inovexa ERP',
  },
  es: {
    subject: 'Prueba de envío — Inovexa ERP',
    body: 'Este mensaje confirma que el servidor de correo de la plataforma funciona.',
    sign: 'Inovexa ERP',
  },
} as const;

export function testMail(lang: MailLang): RenderedMail {
  const T = TEST_TEXTS[lang];

  return {
    subject: T.subject,
    text: `${T.body}\n\n${T.sign}`,
    html: layout(
      lang,
      T.subject,
      T.subject,
      `<p style="margin:0 0 12px">${escapeHtml(T.body)}</p><p style="margin:0">${escapeHtml(T.sign)}</p>`,
    ),
  };
}
