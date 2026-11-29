import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/** Routes de /auth ouvertes SANS connexion : leurs limites protègent contre les essais de mot de passe et les envois en masse. */
const OPEN_AUTH_ROUTES = new Set(['login', 'register', 'google', 'apple', 'verify-email', 'forgot-password', 'reset-password', 'invitation']);

/**
 * Limite le débit par personne connectée (et non par adresse IP, partagée par tout un bureau ou un serveur) — SAUF sur
 * les routes ouvertes sans connexion (connexion, inscription, mot de passe oublié, invitation d'équipe… et /public). Là, le compteur reste
 * l'adresse IP même si la requête porte un jeton valide : sinon il suffirait d'ouvrir des comptes d'essai et de joindre
 * leur jeton pour multiplier les essais de mot de passe, les inscriptions ou les emails envoyés depuis une même machine.
 * Les routes de /auth qui exigent une session (saisie du code reçu par email, double authentification…) restent comptées
 * par personne.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const segments = String(req.path || req.url || '').split('?')[0].toLowerCase().split('/').filter(Boolean);
    const open = segments[0] === 'public' || (segments[0] === 'auth' && OPEN_AUTH_ROUTES.has(segments[1] || ''));
    if (!open && req.user?.actorId) return `user:${req.user.actorId}`;
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }
}
