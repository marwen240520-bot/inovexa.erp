import * as Sentry from '@sentry/node';

/**
 * Suivi des erreurs (Sentry). Sans SENTRY_DSN, tout est inerte : aucun appel réseau, aucune dépendance au démarrage.
 * Variables : SENTRY_DSN, SENTRY_ENVIRONMENT (défaut NODE_ENV), SENTRY_TRACES_RATE (0 à 1, défaut 0).
 * Les en-têtes d'authentification et les cookies sont retirés avant l'envoi.
 */
let active = false;

export function sentryActive(): boolean {
  return active;
}

export function initSentry(): boolean {
  const dsn = (process.env.SENTRY_DSN || '').trim();
  if (!dsn || active) return active;
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    tracesSampleRate: Math.min(1, Math.max(0, Number(process.env.SENTRY_TRACES_RATE) || 0)),
    sendDefaultPii: false,
    beforeSend(event) {
      const h = event.request?.headers;
      if (h) for (const k of Object.keys(h)) if (/^(authorization|cookie|set-cookie|x-api-key)$/i.test(k)) delete h[k];
      if (event.request) delete event.request.cookies;
      return event;
    },
  });
  active = true;
  return true;
}

/** Signale une erreur du serveur (jamais une erreur de saisie). Sans effet si Sentry n'est pas configuré. */
export function reportError(err: unknown, context?: Record<string, unknown>): void {
  if (!active) return;
  try {
    Sentry.withScope((scope) => {
      if (context) scope.setContext('inovexa', context);
      Sentry.captureException(err);
    });
  } catch {
    /* le suivi ne doit jamais casser une requête */
  }
}

export async function flushSentry(timeoutMs = 2000): Promise<void> {
  if (active) await Sentry.flush(timeoutMs).catch(() => undefined);
}
