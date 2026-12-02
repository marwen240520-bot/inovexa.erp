import type { Request } from 'express';

/**
 * Personne connectée telle que JwtStrategy.validate la place dans `req.user` (voir modules/auth/jwt.strategy.ts) :
 *  - userId  = la SOCIÉTÉ (propriétaire des données) : toutes les requêtes filtrent sur cet identifiant ;
 *  - actorId = la personne réellement connectée (membre d'équipe ou propriétaire).
 */
export interface AuthUser {
  userId: number;
  actorId: number;
  email: string;
  role: string;
  isTeamMember: boolean;
  /** Droits supplémentaires d'un membre d'équipe (le propriétaire a tous les droits). */
  permissions: string[];
  account: { status: string; blocked: boolean; reason: string | null };
  modules: Record<string, boolean> | null;
}

/** Requête d'une route protégée : `req.user` est renseigné. À utiliser à la place de `req: any`. */
export type AuthedRequest = Request & { user: AuthUser };
