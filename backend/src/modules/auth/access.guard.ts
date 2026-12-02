import { CanActivate, ExecutionContext, ForbiddenException, HttpException, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { extractToken } from '../../common/security/session-cookie';
import { PermissionsService, missingPermissionMessage, resourceForPath, routeRuleFor } from './permissions.service';
import { ACCOUNT_BLOCKED_CODE, blockMessage, isAllowedWhenBlocked, isModuleEnabled, isPlatformAdmin } from '../saas/account-access';

class PassportJwt extends AuthGuard('jwt') {}

const METHOD_ACTION: Record<string, string> = { GET: 'view', HEAD: 'view', POST: 'create', PUT: 'edit', PATCH: 'edit', DELETE: 'delete' };
/** Verbes d'URL qui remplacent l'action déduite de la méthode HTTP. */
const VERB_ACTION: Record<string, string> = { validate: 'validate', send: 'send', remind: 'send' };

/**
 * Modules qui donnent le droit d'ÉCRIRE dans une ressource de l'API (premier segment de l'URL).
 * Un seul module actif de la liste suffit : la caisse écrit des ventes, les produits créent des catégories, etc.
 * Les lectures ne sont pas filtrées ici — le tableau de bord, les rapports et l'assistant lisent plusieurs modules.
 * Une ressource absente de la table n'est jamais bloquée (profil, société, équipe, compte…).
 */
export const MODULES_BY_WRITE_PATH: Record<string, string[]> = {
  products: ['products', 'stock', 'pos', 'sales', 'purchases'],
  categories: ['categories', 'products'],
  stock: ['stock', 'products'],
  sales: ['sales', 'pos'],
  purchases: ['purchases', 'pos'],
  pos: ['pos'],
  orders: ['orders'],
  clients: ['clients'], customers: ['clients'], crm: ['clients'],
  suppliers: ['suppliers'],
  invoices: ['invoices'], documents: ['invoices'],
  hr: ['hr'], employees: ['hr'], departments: ['hr'],
  finance: ['finance'], expenses: ['finance'], accounting: ['finance'],
  logistics: ['logistics'], transporteurs: ['logistics'],
  appointments: ['appointments'],
  // La page Finance suit aussi le budget des projets : elle garde le droit d'en créer.
  projects: ['projects', 'finance'],
  objectives: ['objectives'],
  ia: ['ai'],
};

export { isModuleEnabled };

/** Module manquant pour écrire dans `resourcePath`, ou null si l'écriture est permise. */
export function missingModuleFor(modules: Record<string, boolean> | null | undefined, resourcePath: string): string | null {
  const needed = MODULES_BY_WRITE_PATH[resourcePath];
  if (!needed) return null;
  return needed.some((key) => isModuleEnabled(modules, key)) ? null : needed[0];
}

/** Ce qu'il faut savoir de la personne connectée pour décider de ses droits (`req.user`). */
export interface RightsHolder { role: string; permissions?: string[] | null; isTeamMember?: boolean }

/**
 * Droit qui MANQUE à la personne pour cette requête, ou null si elle est permise. Utilisé par le garde global.
 *  - Propriétaire et administrateurs : tout est permis.
 *  - Sous-actions qui engagent de l'argent ou annulent une pièce (règlement, annulation d'un règlement ou d'un document,
 *    paie d'un bulletin, décision sur un congé, conversion d'une commande…) : la ROUTE décide, selon ROUTE_RULES — tous
 *    les droits listés sont exigés, et « créer des documents » ne suffit jamais pour encaisser.
 *  - Sinon : ressource de l'URL (resourceForPath : /hr/payroll → paie, /crm/suppliers → fournisseurs, chiffres de
 *    l'assistant → rapports) + action déduite de la méthode HTTP ou du verbe de l'URL (validate, send, remind).
 *  - Une URL sans ressource protégée reste ouverte à tout membre connecté.
 */
export function missingRight(permissions: PermissionsService, holder: RightsHolder, method: string, segments: string[]): string | null {
  const { role, permissions: extra, isTeamMember } = holder;
  if (permissions.isOwnerLike(role, !!isTeamMember)) return null;

  const required = routeRuleFor(method, segments);
  if (required) return required.find((p) => !permissions.can(role, extra, p, true)) ?? null;

  const resource = resourceForPath(segments);
  if (!resource) return null;
  let action = METHOD_ACTION[method] || 'view';
  for (const seg of segments.slice(1)) if (VERB_ACTION[seg]) action = VERB_ACTION[seg];
  const permission = `${resource}:${action}`;
  // validate_stock : le magasinier valide les bons de livraison / réception (le détail par type est vérifié dans le service)
  const ok = permissions.can(role, extra, permission, true) || (action === 'validate' && permissions.can(role, extra, `${resource}:validate_stock`, true));
  return ok ? null : permission;
}

/**
 * Garde GLOBAL : authentifie la requête quand un jeton est présent, puis applique dans l'ordre
 *  1. l'état du compte (suspendu, fermé, adresse email à confirmer) → 403 ACCOUNT_BLOCKED, sauf pour les routes d'accès ;
 *  2. les modules ouverts par la société, pour les écritures → 403 MODULE_DISABLED ;
 *  3. les droits par rôle des membres d'équipe, y compris les sous-actions qui engagent de l'argent (ROUTE_RULES) → 403.
 * Il ne remplace pas les gardes des contrôleurs : une route protégée sans jeton valide reste refusée (401) par JwtAuthGuard.
 * Les routes publiques (login…) restent publiques.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  private readonly jwt = new PassportJwt();

  constructor(private readonly permissions: PermissionsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest();
    if (req.method === 'OPTIONS') return true;
    if (!extractToken(req)) return true; // le garde du contrôleur répondra 401 si la route est protégée

    try {
      await (this.jwt.canActivate(context) as Promise<boolean>);
    } catch {
      return true; // jeton invalide ou expiré : laisse JwtAuthGuard produire la réponse 401
    }
    if (!req.user) return true;
    req.__jwtDone = true;

    // Express ne tient pas compte de la casse des URL (« /Products » atteint « /products ») : on compare en minuscules,
    // sinon une majuscule suffirait à sortir de la table des ressources protégées.
    const path = String(req.path || req.url || '').split('?')[0].replace(/^\/+/, '').toLowerCase();
    const segments = path.split('/').filter(Boolean);
    const method = String(req.method || 'GET').toUpperCase();
    const { role, permissions: extra, isTeamMember, account, modules } = req.user;

    // 1. Compte fermé : seules les routes d'accès restent ouvertes. Les données ne sont ni modifiées ni supprimées.
    // (Inovexa ERP est gratuit : aucun compte n'est jamais fermé pour une question de paiement.)
    if (account?.blocked && !isAllowedWhenBlocked(method, path)) {
      throw new HttpException(
        { statusCode: 403, error: 'Forbidden', code: ACCOUNT_BLOCKED_CODE, status: account.status, reason: account.reason, message: blockMessage(account.reason) },
        403,
      );
    }

    // 2. Modules ouverts par la société (écritures seulement).
    if (!isPlatformAdmin(role) && method !== 'GET' && method !== 'HEAD' && segments[0]) {
      const missing = missingModuleFor(modules, segments[0]);
      if (missing) {
        throw new ForbiddenException({ statusCode: 403, error: 'Forbidden', code: 'MODULE_DISABLED', module: missing, message: `Le module « ${missing} » n’est pas activé. Activez-le dans Compte › Modules et secteur.` });
      }
    }

    // 3. Droits par rôle (membres d'équipe), sous-actions sensibles comprises (voir missingRight).
    // Les routes chiffrées de l'assistant (comparaisons, export, prévisions) exposent ventes et achats : elles suivent le
    // droit de lire les rapports. L'historique de la conversation reste ouvert à toute l'équipe.
    const missing = missingRight(this.permissions, { role, permissions: extra, isTeamMember }, method, segments);
    if (missing) throw new ForbiddenException(missingPermissionMessage(missing));
    return true;
  }
}
