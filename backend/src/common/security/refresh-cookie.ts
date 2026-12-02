import type { Response } from 'express';
import { cookieAuthEnabled } from './session-cookie';

/**
 * Cookie du jeton de rafraîchissement : HttpOnly, limité au chemin /auth (il n'est envoyé qu'à /auth/refresh et /auth/logout,
 * jamais aux autres routes). Activation : AUTH_REFRESH=true (exige AUTH_COOKIE=true).
 *   REFRESH_TOKEN_DAYS    durée d'un jeton (défaut 30 jours, prolongée à chaque rotation)
 *   REFRESH_ABSOLUTE_DAYS durée maximale d'une session, rotations comprises (défaut 90 jours)
 * Avec le rafraîchissement, raccourcissez le jeton d'accès : JWT_EXPIRES_IN=30m.
 */
export const REFRESH_COOKIE = 'inovexa_refresh';

export const refreshEnabled = (): boolean => cookieAuthEnabled() && process.env.AUTH_REFRESH === 'true';
export const refreshDays = (): number => Math.max(1, Number(process.env.REFRESH_TOKEN_DAYS) || 30);

function attributes(maxAgeSeconds: number): string {
  const v = (process.env.AUTH_COOKIE_SAMESITE || 'lax').toLowerCase();
  const ss = v === 'strict' ? 'Strict' : v === 'none' ? 'None' : 'Lax';
  const secure = process.env.NODE_ENV === 'production' || ss === 'None';
  const domain = (process.env.AUTH_COOKIE_DOMAIN || '').trim();
  return ['Path=/auth', 'HttpOnly', `SameSite=${ss}`, `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`, ...(secure ? ['Secure'] : []), ...(domain ? [`Domain=${domain}`] : [])].join('; ');
}

export const setRefreshCookie = (res: Response, token: string, maxAgeSeconds: number): void => {
  res.append('Set-Cookie', `${REFRESH_COOKIE}=${encodeURIComponent(token)}; ${attributes(maxAgeSeconds)}`);
};
export const clearRefreshCookie = (res: Response): void => {
  res.append('Set-Cookie', `${REFRESH_COOKIE}=; ${attributes(0)}`);
};
