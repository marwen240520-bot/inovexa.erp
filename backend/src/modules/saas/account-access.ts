/**
 * État d'un compte et droit d'accès à l'ERP — décidé UNIQUEMENT ici, côté serveur.
 *
 * Inovexa ERP est GRATUIT et 100 % en ligne : aucun essai à durée limitée, aucun abonnement, aucun paiement. Un compte
 * n'est fermé que dans trois cas, sans rapport avec l'argent :
 *  - l'adresse email n'est pas encore confirmée (code à 6 chiffres reçu à l'inscription) ;
 *  - l'administrateur de la plateforme a suspendu le compte (abus) ;
 *  - l'administrateur a fermé le compte.
 *
 * Le navigateur ne décide jamais : il affiche ce que renvoient /auth/me et /account. Chaque requête API repasse par
 * `resolveAccess`. Le « compte » est le PROPRIÉTAIRE (users.ownerId IS NULL, rôle client) ; ses membres d'équipe
 * héritent de son état.
 */

/**
 * États enregistrés dans users.accountStatus. TRIAL et EXPIRED sont des valeurs HISTORIQUES (essai gratuit et
 * abonnement, retirés) : un compte qui les porte encore est simplement ouvert, comme ACTIVE.
 */
export const ACCOUNT_STATUSES = ['TRIAL', 'ACTIVE', 'EXPIRED', 'SUSPENDED', 'CANCELLED'] as const;
export type StoredAccountStatus = (typeof ACCOUNT_STATUSES)[number];
/** États renvoyés au navigateur : un compte est ouvert (ACTIVE), suspendu ou fermé. */
export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';

export type BlockReason = 'SUSPENDED' | 'CANCELLED' | 'EMAIL_NOT_VERIFIED';

/** Code de la réponse 403 d'un compte fermé (voir AccessGuard) : l'interface emmène la personne sur /account. */
export const ACCOUNT_BLOCKED_CODE = 'ACCOUNT_BLOCKED';

export const PLATFORM_ROLES = ['admin', 'super_admin'] as const;
export const isPlatformAdmin = (role: unknown): boolean => (PLATFORM_ROLES as readonly string[]).includes(String(role));

/** Modules de l'ERP (mêmes clés que la barre latérale et users.modules). Tous sont gratuits. */
export const MODULE_KEYS = [
  'dashboard', 'products', 'categories', 'stock', 'sales', 'purchases', 'pos', 'orders', 'clients', 'suppliers',
  'invoices', 'hr', 'finance', 'logistics', 'appointments', 'projects', 'ai', 'reports', 'analytics', 'objectives',
  'profile', 'settings',
] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];
/** Toujours actifs. */
export const CORE_MODULES: readonly string[] = ['dashboard', 'profile', 'settings'];

export interface AccountLike {
  role: string;
  accountStatus?: string | null;
  emailVerifiedAt?: Date | null;
  signupSource?: string | null;
}

export interface AccountAccess {
  status: AccountStatus;
  blocked: boolean;
  reason: BlockReason | null;
}

export function resolveAccess(account: AccountLike, opts: { requireEmailVerification?: boolean } = {}): AccountAccess {
  // L'administrateur de la plateforme n'a pas de compte client.
  if (isPlatformAdmin(account.role)) return { status: 'ACTIVE', blocked: false, reason: null };

  if (account.accountStatus === 'SUSPENDED') return { status: 'SUSPENDED', blocked: true, reason: 'SUSPENDED' };
  if (account.accountStatus === 'CANCELLED') return { status: 'CANCELLED', blocked: true, reason: 'CANCELLED' };

  // ACTIVE, et les anciens états TRIAL / EXPIRED : l'ERP est gratuit, le compte est ouvert.
  const access: AccountAccess = { status: 'ACTIVE', blocked: false, reason: null };
  if (opts.requireEmailVerification && !account.emailVerifiedAt && account.signupSource === 'self') {
    return { ...access, blocked: true, reason: 'EMAIL_NOT_VERIFIED' };
  }
  return access;
}

/**
 * Routes encore accessibles à un compte fermé : se connecter, saisir le code reçu par email, voir l'état de son compte
 * et les contacts du support. Tout le reste de l'ERP répond 403 ACCOUNT_BLOCKED.
 */
export function isAllowedWhenBlocked(method: string, path: string): boolean {
  const segments = String(path || '').split('?')[0].replace(/^\/+/, '').split('/').filter(Boolean);
  const [first, second] = segments;
  if (first === 'auth' || first === 'public') return true;
  if (first === 'account' && method === 'GET' && !second) return true;
  if (first === 'users' && method === 'GET' && (second === 'profile' || segments[2] === 'modules')) return true;
  return false;
}

/** Message affiché à la personne connectée quand son compte est fermé. */
export function blockMessage(reason: BlockReason | null): string {
  switch (reason) {
    case 'SUSPENDED': return 'Votre compte est suspendu. Contactez le support pour le réactiver : vos données sont conservées.';
    case 'CANCELLED': return 'Votre compte est fermé. Contactez le support pour le rouvrir : vos données sont conservées.';
    case 'EMAIL_NOT_VERIFIED': return 'Saisissez le code à 6 chiffres reçu par email pour ouvrir votre espace.';
    default: return 'Accès indisponible.';
  }
}

/**
 * Un module est-il ouvert pour cette société ? Même règle que la barre latérale : un compte jamais configuré a tout
 * d'ouvert ; les objectifs sont actifs sauf refus explicite ; la caisse suit les ventes ou les achats si elle n'est
 * pas précisée.
 */
export function isModuleEnabled(modules: Record<string, boolean> | null | undefined, key: string): boolean {
  if (!modules || Object.keys(modules).length === 0) return true; // compte jamais configuré : tout est ouvert
  if (key === 'objectives') return modules.objectives !== false;
  if (key === 'pos' && modules.pos === undefined) return modules.sales === true || modules.purchases === true;
  return modules[key] === true;
}

/** Configuration de modules (users.modules) à partir d'une liste de modules activés. Les modules de base restent actifs. */
export function modulesFromList(enabled: readonly string[]): Record<string, boolean> {
  const set = new Set(enabled);
  const out: Record<string, boolean> = {};
  for (const key of MODULE_KEYS) out[key] = CORE_MODULES.includes(key) || set.has(key);
  return out;
}

/**
 * Modules réellement ouverts pour une société = ceux que le client a ACTIVÉS. Tous les modules sont gratuits : aucune
 * formule ne limite le choix. Deux notions seulement :
 *  - par défaut : ce que le secteur ouvre au départ (sectors.modules) — une aide au démarrage ;
 *  - activés    : ce que le client a ouvert lui-même (users.modules).
 * Un compte jamais configuré garde sa configuration vide (tout est ouvert, voir isModuleEnabled).
 */
export function effectiveModules(activated: Record<string, boolean> | null | undefined): Record<string, boolean> {
  return activated || {};
}
