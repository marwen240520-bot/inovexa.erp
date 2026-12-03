import type { NextFunction, Request, Response } from 'express';
import { allowedOrigins } from '../origins';

/**
 * Session par cookie HttpOnly (en plus du jeton « Bearer », qui reste accepté).
 *
 * Pourquoi : un jeton gardé dans localStorage est lisible par n'importe quel script de la page — une seule faille XSS
 * suffit à voler la session. Un cookie HttpOnly n'est jamais lisible par JavaScript.
 *
 * Activation : par défaut en production (AUTH_COOKIE=false pour couper) ; ailleurs AUTH_COOKIE=true. Le cookie est posé EN PLUS du
 * jeton renvoyé dans la réponse : aucun navigateur ne perd sa session, même si l'API et le site sont sur des sites différents.
 *   AUTH_COOKIE_SAMESITE   lax (défaut) | strict | none   — « lax » exige que l'API et le site soient sur le MÊME site
 *                          (ex. www.exemple.tn et api.exemple.tn). « none » (API et site sur des domaines différents)
 *                          dépend des cookies tiers, de plus en plus bloqués par les navigateurs : à éviter.
 *   AUTH_COOKIE_DOMAIN     ex. .exemple.tn — le domaine commun à l'API et au site. Le cookie est alors aussi envoyé au serveur
 *                          Next.js (assistant IA), ET le passage automatique au cookie seul est activé (voir sessionCookieUpgrade).
 *   AUTH_TOKEN_IN_BODY     false pour ne plus JAMAIS renvoyer le jeton dans la réponse JSON (exige que TOUS les sites soient sur le
 *                          même site que l'API).
 *
 * Protection CSRF : une requête qui modifie des données ET qui ne s'authentifie que par le cookie doit venir d'une origine
 * autorisée (en-tête Origin, à défaut Referer) — voir csrfGuard.
 */
export const SESSION_COOKIE = 'inovexa_session';
/** Valeur que le navigateur met dans « Authorization: Bearer … » quand la vraie session est dans le cookie. Ce n'est pas un secret. */
export const COOKIE_SENTINEL = 'cookie-session';

/** Session par cookie HttpOnly : par défaut en production (AUTH_COOKIE=false pour couper), sur demande ailleurs. */
export const cookieAuthEnabled = (): boolean => {
  const flag = (process.env.AUTH_COOKIE || '').trim().toLowerCase();
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  return process.env.NODE_ENV === 'production';
};
/** Le jeton figure-t-il encore dans le corps JSON des réponses de connexion ? (vrai par défaut) */
export const tokenInBody = (): boolean => process.env.AUTH_TOKEN_IN_BODY !== 'false';

/** En-tête par lequel l'API confirme au navigateur que son cookie de session lui parvient (voir sessionCookieUpgrade). */
export const SESSION_COOKIE_HEADER = 'X-Session-Cookie';

/**
 * Le navigateur peut-il abandonner sa copie lisible du jeton ? Seulement si :
 *  - la session par cookie est active, et le jeton est encore renvoyé dans le corps (sinon il n'y a plus de copie) ;
 *  - AUTH_COOKIE_DOMAIN est défini : l'exploitant déclare que l'API et le site partagent ce domaine, donc le serveur Next.js
 *    (assistant IA) reçoit lui aussi le cookie. Sans cette déclaration, rien ne change.
 */
export const cookieUpgradeAvailable = (): boolean =>
  cookieAuthEnabled() && tokenInBody() && !!(process.env.AUTH_COOKIE_DOMAIN || '').trim();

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

/**
 * Passage automatique au cookie seul, navigateur par navigateur (main.ts).
 *
 * Une requête qui porte À LA FOIS le jeton Bearer et le MÊME jeton dans le cookie HttpOnly prouve que ce navigateur envoie bien
 * le cookie à l'API (API et site sur le même site). L'API répond alors « X-Session-Cookie: active » et l'interface remplace sa
 * copie lisible du jeton (localStorage) par la valeur factice : une faille XSS ne peut plus voler la session.
 * Un navigateur sur un autre site (ex. une adresse *.vercel.app quand l'API est sur api.votre-domaine) n'envoie pas le cookie :
 * il ne reçoit jamais l'en-tête et garde son jeton — sa session continue de fonctionner.
 */
export function sessionCookieUpgrade(req: Request, res: Response, next: NextFunction) {
  if (cookieUpgradeAvailable()) {
    const m = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || ''));
    if (m && m[1] !== COOKIE_SENTINEL && readCookie(req.headers.cookie, SESSION_COOKIE) === m[1]) res.setHeader(SESSION_COOKIE_HEADER, 'active');
  }
  next();
}
