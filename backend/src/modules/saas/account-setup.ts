/**
 * Configuration initiale d'un nouveau compte (assistant « Bienvenue ») — règles PURES (aucun accès à la base), testées dans
 * test/unit/account-setup.spec.ts.
 *
 * L'inscription ne demande plus que l'email, le mot de passe et l'acceptation des conditions (ou un compte Google). Le reste — nom,
 * langue, pays et devise, téléphone, photo de profil, société et secteur d'activité — se renseigne ensuite dans l'assistant, que
 * le navigateur ouvre tant que `users.setupCompletedAt` est vide (POST /account/setup l'achève, en une seule transaction).
 *
 * Qui est concerné : UNIQUEMENT le propriétaire d'un compte ouvert par inscription (formulaire ou Google). Les comptes qui existent
 * déjà, ceux que crée l'administrateur, les membres d'équipe, les administrateurs de la plateforme et les transporteurs n'y passent
 * jamais. Le serveur ne bloque rien : l'état n'est qu'un indicateur (account.setupRequired) que l'interface suit pour conduire la
 * personne à l'assistant — une API appelée directement continue de répondre.
 */

/** Langues proposées par l'assistant (celles de l'interface et des emails). */
export const SETUP_LANGS = ['fr', 'en', 'es'] as const;
export type SetupLang = (typeof SETUP_LANGS)[number];

export interface SetupSubject {
  role?: string | null;
  ownerId?: number | null;
  signupSource?: string | null;
  setupCompletedAt?: Date | string | null;
}

/** Ce compte doit-il passer par l'assistant de configuration ? */
export function needsSetup(subject: SetupSubject | null | undefined): boolean {
  if (!subject) return false;
  if (subject.role !== 'client' || subject.ownerId) return false;
  // « admin » (compte créé par l'administrateur, valeur par défaut de la colonne) : rien à demander à la personne.
  if (subject.signupSource !== 'self' && subject.signupSource !== 'google') return false;
  return !subject.setupCompletedAt;
}

/**
 * Une inscription qui fournit déjà le nom, la société ET le secteur (ancien formulaire, intégrations, tests) n'a plus rien à
 * configurer : elle est marquée terminée tout de suite et ne passe pas par l'assistant.
 */
export function isCompleteSignup(input: { name?: unknown; companyName?: unknown; sector?: unknown } | null | undefined): boolean {
  const filled = (v: unknown) => typeof v === 'string' && v.trim().length >= 2;
  return !!input && filled(input.name) && filled(input.companyName) && filled(input.sector);
}

const FALLBACK_NAME: Record<SetupLang, string> = { fr: 'Utilisateur', en: 'User', es: 'Usuario' };

/**
 * Nom provisoire d'un compte inscrit sans nom : le début de l'adresse email, mis en forme (« sami.trabelsi+x@societe.tn » →
 * « Sami Trabelsi »). La colonne « name » est obligatoire ; la personne le remplace à la première étape de l'assistant.
 */
export function provisionalName(email: string, lang: SetupLang = 'fr'): string {
  const local = String(email || '').split('@')[0].split('+')[0];
  const words = local.split(/[^\p{L}]+/u).filter(Boolean);
  const name = words.map((w) => w.charAt(0).toLocaleUpperCase() + w.slice(1).toLocaleLowerCase()).join(' ').slice(0, 120).trim();
  return name.length >= 2 ? name : FALLBACK_NAME[lang] ?? FALLBACK_NAME.fr;
}

/**
 * Le nom enregistré est-il seulement le nom provisoire tiré de l'email (inscription par formulaire, sans nom) ? L'assistant ne le propose
 * alors pas dans le champ « Nom et prénom » : la personne tape son vrai nom plutôt que d'accepter sans le voir un « Contact » ou un
 * « Info » déduit de son adresse. Un compte Google garde le nom donné par Google (c'est un vrai nom).
 */
export function isProvisionalName(owner: { name?: string | null; email?: string | null; language?: string | null; signupSource?: string | null } | null | undefined): boolean {
  if (!owner || owner.signupSource !== 'self') return false;
  const name = String(owner.name ?? '').trim();
  if (!name) return false;
  // La langue du compte est celle choisie à l'inscription : c'est elle qui a servi au nom de repli (« Utilisateur », « User », « Usuario »).
  return name === provisionalName(String(owner.email ?? ''), cleanSetupLang(owner.language) ?? 'fr');
}

/** Langue acceptée par l'assistant (fr, en ou es) ; toute autre valeur est ignorée. */
export function cleanSetupLang(value: unknown): SetupLang | null {
  // « fr », « FR », « fr-TN » ou « fr_FR » : seule la langue compte.
  const match = /^([a-z]{2})(?:[-_][a-z0-9]{2,4})?$/i.exec(String(value ?? '').trim());
  const code = match ? match[1].toLowerCase() : '';
  return (SETUP_LANGS as readonly string[]).includes(code) ? (code as SetupLang) : null;
}
