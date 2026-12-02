import type { NextFunction, Request, Response } from 'express';
import { allowedOrigins } from '../origins';

/**
 * Session par cookie HttpOnly (en plus du jeton « Bearer », qui reste accepté).
 *
 * Pourquoi : un jeton gardé dans localStorage est lisible par n'importe quel script de la page — une seule faille XSS
 * suffit à voler la session. Un cookie HttpOnly n'est jamais lisible par JavaScript.
 *
 * Activation : AUTH_COOKIE=true. Désactivé par défaut : rien ne change tant qu'on ne l'active pas.
 *   AUTH_COOKIE_SAMESITE   lax (défaut) | strict | none   — « lax » exige que l'API et le site soient sur le MÊME site
 *                          (ex. www.exemple.tn et api.exemple.tn). « none » (API et site sur des domaines différents)
 *                          dépend des cookies tiers, de plus en plus bloqués par les navigateurs : à éviter.
 *   AUTH_COOKIE_DOMAIN     ex. .exemple.tn — pour que le cookie soit envoyé aussi au serveur Next.js (assistant IA).
 *   AUTH_TOKEN_IN_BODY     false pour ne plus renvoyer le jeton dans la réponse JSON (le navigateur n'en garde aucune copie).
 *
 * Protection CSRF : une requête qui modifie des données ET qui ne s'authentifie que par le cookie doit venir d'une origine
 * autorisée (en-tête Origin, à défaut Referer) — voir csrfGuard.
 */
export const SESSION_COOKIE = 'inovexa_session';
/** Valeur que le navigateur met dans « Authorization: Bearer … » quand la vraie session est dans le cookie. Ce n'est pas un secret. */
export const COOKIE_SENTINEL = 'cookie-session';

export const cookieAuthEnabled = (): boolean => process.env.AUTH_COOKIE === 'true';
/** Le jeton figure-t-il encore dans le corps JSON des réponses de connexion ? (vrai par défaut) */
export const tokenInBody = (): boolean => process.env.AUTH_TOKEN_IN_BODY !== 'false';

function sameSite(): 'Lax' | 'Strict' | 'None' {
  const v = (process.env.AUTH_COOKIE_SAMESITE || 'lax').toLowerCase();
  return v === 'strict' ? 'Strict' : v === 'none' ? 'None' : 'Lax';
}

/** Valeur d'un cookie dans l'en-tête « Cookie » (sans dépendance). */
export function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim()) || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Le jeton de la requête : « Authorization: Bearer … » (hors valeur factice), sinon le cookie de session. */
export function extractToken(req: { headers?: Record<string, string | string[] | undefined> }): string | null {
  const auth = String(req.headers?.authorization || '');
  const m = /^Bearer\s+(\S+)$/i.exec(auth);
  if (m && m[1] !== COOKIE_SENTINEL) return m[1];
  if (!cookieAuthEnabled()) return null;
  return readCookie([req.headers?.cookie].flat().join('; ') || undefined, SESSION_COOKIE);
}

/** La requête présente-t-elle un jeton Bearer réel (donc pas un navigateur qui envoie son cookie tout seul) ? */
const hasRealBearer = (req: Request): boolean => {
  const m = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || ''));
  return !!m && m[1] !== COOKIE_SENTINEL;
};

/** Date d'expiration (en secondes depuis 1970) lue dans un JWT — sans le vérifier : il vient d'être signé ici. */
function expiryOf(token: string): number | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return Number.isFinite(payload.exp) ? Number(payload.exp) : null;
  } catch {
    return null;
  }
}

function attributes(maxAgeSeconds: number): string {
  const ss = sameSite();
  const secure = process.env.NODE_ENV === 'production' || ss === 'None';
  const domain = (process.env.AUTH_COOKIE_DOMAIN || '').trim();
  return [
    'Path=/',
    'HttpOnly',
    `SameSite=${ss}`,
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
    ...(secure ? ['Secure'] : []),
    ...(domain ? [`Domain=${domain}`] : []),
  ].join('; ');
}

export function setSessionCookie(res: Response, token: string): void {
  const exp = expiryOf(token);
  const maxAge = exp ? exp - Math.floor(Date.now() / 1000) : 12 * 3600;
  res.append('Set-Cookie', `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${attributes(maxAge)}`);
}

export function clearSessionCookie(res: Response): void {
  res.append('Set-Cookie', `${SESSION_COOKIE}=; ${attributes(0)}`);
}

/**
 * Anti-CSRF : une requête qui MODIFIE des données et ne s'authentifie que par le cookie doit venir du site.
 * Origin (ou, à défaut, Referer) doit faire partie des origines autorisées (FRONTEND_URL, FRONTEND_URLS). Les requêtes
 * avec un vrai jeton Bearer ne sont pas concernées : un site tiers ne peut pas les fabriquer.
 */
export function csrfGuard(req: Request, res: Response, next: NextFunction) {
  if (!cookieAuthEnabled()) return next();
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();
  if (hasRealBearer(req) || !(readCookie(req.headers.cookie, SESSION_COOKIE) || readCookie(req.headers.cookie, 'inovexa_refresh'))) return next();
  const source = String(req.headers.origin || '') || (() => { try { return new URL(String(req.headers.referer || '')).origin; } catch { return ''; } })();
  if (source && allowedOrigins().includes(source.replace(/\/+$/, ''))) return next();
  res.status(403).json({ statusCode: 403, error: 'Forbidden', code: 'CSRF_ORIGIN', message: 'Origine de la requête non autorisée.' });
}
