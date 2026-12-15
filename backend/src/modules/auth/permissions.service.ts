import { ForbiddenException, Injectable } from '@nestjs/common';

/**
 * Contrôle d'accès par rôle.
 *
 *  - `admin` / `super_admin` : opérateur de la plateforme (accès total, gère les comptes clients) ;
 *  - `client` : PROPRIÉTAIRE d'une société (compte créé par l'administrateur) — accès total à ses données ;
 *  - rôles d'équipe (`manager`, `sales`, `accountant`, `storekeeper`, `viewer`) : membres créés par le propriétaire
 *    (module Équipe), qui travaillent sur les données de la société avec des droits limités.
 *
 * Une permission s'écrit `ressource:action` — ex. `documents:validate`. Les actions de base sont déduites de la méthode HTTP :
 * GET -> view, POST -> create, PUT/PATCH -> edit, DELETE -> delete. Le propriétaire peut ajouter des droits à un membre
 * (`extraPermissions`) ou en retirer (`-ressource:action`).
 *
 * Les SOUS-ACTIONS qui engagent de l'argent ou annulent une pièce ont leur propre droit, jamais déduit de la méthode HTTP
 * (voir ROUTE_RULES) : `documents:pay` (enregistrer un règlement, imputer un avoir), `documents:void_payment` (annuler un
 * règlement), `documents:cancel` (annuler un document), `payroll:pay` (payer un bulletin). Sans ce droit explicite, « créer
 * des documents » ne permet pas d'encaisser.
 */
export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  OWNER: 'client',
  MANAGER: 'manager',
  SALES: 'sales',
  ACCOUNTANT: 'accountant',
  STOREKEEPER: 'storekeeper',
  VIEWER: 'viewer',
  EMPLOYEE: 'employee',
  TRANSPORTEUR: 'transporteur',
} as const;

export const TEAM_ROLES = [ROLES.MANAGER, ROLES.SALES, ROLES.ACCOUNTANT, ROLES.STOREKEEPER, ROLES.VIEWER] as const;

/** Premier segment de l'URL -> ressource protégée. Absent de la table = accessible à tout utilisateur connecté. */
export const RESOURCE_BY_PATH: Record<string, string> = {
  products: 'products', categories: 'products',
  sales: 'sales', pos: 'pos',
  clients: 'clients', customers: 'clients', crm: 'clients',
  suppliers: 'suppliers',
  purchases: 'purchases',
  orders: 'orders',
  invoices: 'documents', documents: 'documents',
  stock: 'stock',
  accounting: 'accounting',
  finance: 'finance', expenses: 'finance',
  employees: 'hr', hr: 'hr', departments: 'hr',
  payroll: 'payroll',
  reports: 'reports', analytics: 'reports', dashboard: 'reports', export: 'reports',
  company: 'company',
  audit: 'audit',
  team: 'team',
  logistics: 'logistics', transporteurs: 'logistics',
  // Espace du transporteur connecté : ressource à part, pour qu'il puisse mettre à jour SES livraisons sans recevoir de droit
  // d'écriture sur la logistique des sociétés.
  transporteur: 'carrier_portal',
  appointments: 'appointments',
  projects: 'projects', objectives: 'projects',
  // Modules métier du secteur (ordres de fabrication, baux, subventions…) : /sector/…
  sector: 'sector',
};

const VIEW_ALL = ['products:view', 'sales:view', 'pos:view', 'clients:view', 'suppliers:view', 'purchases:view', 'orders:view', 'documents:view', 'stock:view',
  'logistics:view', 'projects:view', 'appointments:view', 'reports:view', 'sector:view'];

/**
 * Droits par défaut de chaque rôle. Règlements et annulations (`documents:pay`, `documents:void_payment`, `documents:cancel`) :
 * le responsable (« * ») et le comptable (« documents:* ») les ont ; le commercial, le magasinier et le lecteur ne les ont PAS —
 * le propriétaire les accorde un par un, par membre, s'il le souhaite.
 */
const ROLE_GRANTS: Record<string, string[]> = {
  [ROLES.MANAGER]: ['*', '-team:*', '-audit:*', '-company:edit', '-company:create', '-company:delete'],
  [ROLES.SALES]: [
    'products:view', 'clients:*', 'sales:*', 'pos:*', 'orders:*', 'documents:view', 'documents:create', 'documents:edit', 'documents:validate', 'documents:send',
    'stock:view', 'reports:view', 'projects:view', 'logistics:view',
    // Le commercial tient l'agenda : il prend, déplace et annule les rendez-vous.
    'appointments:*',
    // Modules métier du secteur : le commercial les saisit et les tient à jour (prospects, adhérents… = données personnelles),
    // mais ne voit NI la finance NI les rémunérations du secteur.
    'sector:*', 'sector_personal:*',
  ],
  [ROLES.ACCOUNTANT]: [
    'documents:*', 'accounting:*', 'finance:*', 'reports:*', 'payroll:*', 'hr:view', 'clients:view', 'suppliers:view', 'purchases:view', 'sales:view',
    'products:view', 'stock:view', 'company:view', 'sector:*',
    // Finance du secteur (loyers, scolarité, dons, situations…) : tout ; rémunérations : lecture ; pas les données personnelles (moindre privilège).
    'sector_finance:*', 'sector_hr:view',
  ],
  [ROLES.STOREKEEPER]: [
    'products:view', 'products:edit', 'stock:*', 'purchases:view', 'purchases:create', 'suppliers:view', 'orders:view', 'logistics:*',
    'documents:view', 'documents:create', 'documents:edit', 'documents:validate_stock', 'clients:view',
    // Le magasinier saisit et corrige les modules du secteur, mais ne les supprime pas.
    'sector:view', 'sector:create', 'sector:edit',
  ],
  [ROLES.VIEWER]: [...VIEW_ALL],
  [ROLES.EMPLOYEE]: ['products:view', 'sales:view', 'clients:view'],
  [ROLES.TRANSPORTEUR]: ['logistics:view', 'carrier_portal:*'],
};

export const PERMISSIONS = {
  // `sector_finance` / `sector_hr` / `sector_personal` : familles de données sensibles des modules de secteur (voir
  // sector-modules.access.ts). Ce ne sont pas des routes : elles se vérifient dans le service, en plus de `sector`.
  RESOURCES: Array.from(new Set([...Object.values(RESOURCE_BY_PATH), 'payroll', 'sector_finance', 'sector_hr', 'sector_personal'])),
  ACTIONS: ['view', 'create', 'edit', 'delete', 'validate', 'validate_stock', 'send', 'pay', 'void_payment', 'cancel', 'restore'],
};

/** Ressources qu'un propriétaire ne peut pas ouvrir à un membre : l'équipe (réservée au propriétaire) et l'espace des transporteurs. */
export const NON_GRANTABLE_RESOURCES: readonly string[] = ['team', 'carrier_portal'];

/**
 * Droits sensibles proposés à la case à cocher dans l'écran Équipe : ceux qu'aucun rôle de terrain ne reçoit d'office.
 * (Tout autre droit `ressource:action` connu reste accepté par l'API.)
 */
export const SENSITIVE_PERMISSIONS: readonly string[] = ['documents:pay', 'documents:void_payment', 'documents:cancel'];

// ───────────── Sous-actions : la ROUTE décide du droit, pas seulement la méthode HTTP ─────────────

export interface RouteRule {
  /** Méthode HTTP de la route. */
  method: string;
  /** Suite de l'URL après le premier segment, en minuscules, sans « / » au début ni à la fin (ex. « 12/payments »). */
  path: RegExp;
  /** Droits exigés — TOUS. */
  require: string[];
}

/**
 * Routes dont le droit ne se déduit pas de la méthode HTTP. Un paramètre d'URL s'écrit `[^/]+` (et non `\d+`) : la règle
 * s'applique quelle que soit la forme donnée à l'identifiant.
 *  - règlement d'une facture, imputation d'un avoir, « marquer payée » de l'ancien module  → documents:pay
 *  - annulation d'un règlement                                                            → documents:void_payment
 *  - annulation d'un document validé                                                      → documents:cancel
 *  - reprise d'un historique de factures (crée des pièces VALIDÉES)                       → documents:create + documents:validate
 *  - paiement d'un bulletin de paie                                                       → payroll:pay
 *  - décision sur une demande de congé                                                    → hr:validate
 *  - commande convertie en devis / bon de livraison / facture                             → orders:create + documents:create
 */
export const ROUTE_RULES: Record<string, RouteRule[]> = {
  documents: [
    { method: 'POST', path: /^[^/]+\/payments$/, require: ['documents:pay'] },
    { method: 'POST', path: /^[^/]+\/apply$/, require: ['documents:pay'] },
    { method: 'POST', path: /^payments\/[^/]+\/void$/, require: ['documents:void_payment'] },
    { method: 'POST', path: /^[^/]+\/cancel$/, require: ['documents:cancel'] },
    { method: 'POST', path: /^import-legacy$/, require: ['documents:create', 'documents:validate'] },
  ],
  invoices: [
    { method: 'PATCH', path: /^[^/]+\/pay$/, require: ['documents:pay'] },
    { method: 'PATCH', path: /^number\/[^/]+\/pay$/, require: ['documents:pay'] },
    { method: 'POST', path: /^import$/, require: ['documents:create', 'documents:validate'] },
  ],
  hr: [
    { method: 'POST', path: /^payroll\/[^/]+\/pay$/, require: ['payroll:pay'] },
    { method: 'POST', path: /^leave-requests\/[^/]+\/(approve|reject)$/, require: ['hr:validate'] },
  ],
  orders: [
    { method: 'POST', path: /^[^/]+\/convert$/, require: ['orders:create', 'documents:create'] },
  ],
  // Restaurer un enregistrement archivé : droit propre (le magasinier peut saisir, pas restaurer).
  sector: [
    { method: 'POST', path: /^records\/[^/]+\/[^/]+\/restore$/, require: ['sector:restore'] },
    { method: 'PUT', path: /^records\/[^/]+\/[^/]+\/lines$/, require: ['sector:edit', 'products:view'] },
    { method: 'POST', path: /^records\/[^/]+\/[^/]+\/complete$/, require: ['sector:edit', 'stock:edit'] },
    { method: 'POST', path: /^records\/[^/]+\/[^/]+\/schedule$/, require: ['sector:create'] },
    { method: 'POST', path: /^records\/[^/]+\/[^/]+\/stock$/, require: ['sector:edit', 'stock:edit'] },
    { method: 'POST', path: /^records\/[^/]+\/[^/]+\/serve$/, require: ['sector:edit', 'stock:edit'] },
    // Facturer = créer un brouillon de facture : il faut pouvoir modifier le module ET créer un document.
    { method: 'POST', path: /^records\/[^/]+\/[^/]+\/invoice$/, require: ['sector:edit', 'documents:create'] },
  ],
};

/** Droits exigés par une règle de sous-action, ou null si la route suit la règle générale (ressource + méthode HTTP). */
export function routeRuleFor(method: string, segments: string[]): string[] | null {
  const rules = ROUTE_RULES[segments[0]];
  if (!rules) return null;
  const rest = segments.slice(1).join('/');
  const rule = rules.find((r) => r.method === method && r.path.test(rest));
  return rule ? rule.require : null;
}

/**
 * Ressource protégée par une URL (segments en minuscules), ou undefined si la route est ouverte à tout membre connecté.
 *  - /hr/payroll/…      → « payroll » (la paie a ses propres droits) ;
 *  - /crm/suppliers/…   → « suppliers » (fiche 360° et conditions d'un FOURNISSEUR : pas un droit sur les clients) ;
 *  - /ia/stats|export|forecast|predictions → « reports » (chiffres de ventes et d'achats).
 */
export function resourceForPath(segments: string[]): string | undefined {
  const [first, second] = segments;
  if (first === 'hr' && second === 'payroll') return 'payroll';
  if (first === 'crm' && second === 'suppliers') return 'suppliers';
  if (first === 'ia' && ['stats', 'export', 'forecast', 'predictions'].includes(second)) return 'reports';
  return RESOURCE_BY_PATH[first];
}

function matches(pattern: string, permission: string): boolean {
  if (pattern === '*') return true;
  if (pattern === permission) return true;
  if (pattern.endsWith(':*')) return permission.startsWith(pattern.slice(0, -1));
  return false;
}

/** Message commun des refus par manque de droit (le garde global et les services disent la même chose). */
export const missingPermissionMessage = (permission: string) => `Droit insuffisant (${permission}). Demandez l’accès au propriétaire du compte.`;

/** Ce qu'il faut savoir de la personne connectée pour vérifier un droit (req.user en fournit tous les champs). */
export interface PermissionHolder {
  role: string;
  isTeamMember?: boolean;
  permissions?: string[] | null;
}

@Injectable()
export class PermissionsService {
  isOwnerLike(role: string, isTeamMember: boolean): boolean {
    return !isTeamMember && (role === ROLES.OWNER || role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN);
  }

  getRolePermissions(role: string): string[] {
    return ROLE_GRANTS[role] || [];
  }

  /** Droits effectifs : ceux du rôle, plus/moins les ajustements du propriétaire. */
  effectivePermissions(role: string, extra?: string[] | null): string[] {
    return [...this.getRolePermissions(role), ...(extra || [])];
  }

  can(role: string, extra: string[] | null | undefined, permission: string, isTeamMember = true): boolean {
    if (this.isOwnerLike(role, isTeamMember)) return true;
    const list = this.effectivePermissions(role, extra);
    // Les retraits explicites (« -resource:action ») l'emportent toujours.
    if (list.some((p) => p.startsWith('-') && matches(p.slice(1), permission))) return false;
    return list.some((p) => !p.startsWith('-') && matches(p, permission));
  }

  /** Même question pour une personne connectée (`req.user`, ou l'acteur transmis aux services). */
  allows(holder: PermissionHolder, permission: string): boolean {
    return this.can(holder.role, holder.permissions, permission, !!holder.isTeamMember);
  }

  /**
   * Défense en profondeur : les services qui engagent de l'argent revérifient le droit, même si le garde global l'a déjà
   * fait — un appel interne (autre contrôleur, import, caisse) ne doit pas pouvoir le contourner.
   */
  assert(holder: PermissionHolder, permission: string): void {
    if (!this.allows(holder, permission)) throw new ForbiddenException(missingPermissionMessage(permission));
  }

  /** Compatibilité : ancienne signature utilisée par PermissionsGuard. */
  hasPermission(userRole: string, userPermissions: string[], requiredPermission: string): boolean {
    return this.can(userRole, userPermissions, requiredPermission, true);
  }
}
