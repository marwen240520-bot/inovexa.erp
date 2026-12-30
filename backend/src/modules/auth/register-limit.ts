/**
 * Limite d'inscription (POST /auth/register) : par défaut 20 inscriptions par tranche de 10 minutes et par adresse IP.
 *
 * Réglable pour un atelier ou une formation où tout le monde passe par la même adresse (réseau partagé, point d'accès d'une salle) :
 *   AUTH_REGISTER_LIMIT            inscriptions autorisées par tranche et par adresse IP — entier de 1 à 1000 (défaut 20)
 *   AUTH_REGISTER_WINDOW_SECONDS   durée de la tranche, en secondes — entier de 10 à 86400 (défaut 600, soit 10 minutes)
 *
 * Les valeurs sont lues À CHAQUE REQUÊTE (ce sont des fonctions que le garde de débit appelle) : elles marchent avec un fichier .env
 * comme avec les variables de l'hébergeur. Une valeur absente ou invalide (texte, 0, négatif, décimal, tranche de moins de 10 secondes)
 * redonne la valeur par défaut : la protection ne se coupe jamais par erreur. Une valeur trop grande est ramenée au maximum.
 */

export const REGISTER_LIMIT_DEFAULT = 20;
export const REGISTER_LIMIT_MAX = 1000;
export const REGISTER_WINDOW_SECONDS_DEFAULT = 600;
export const REGISTER_WINDOW_SECONDS_MIN = 10;
export const REGISTER_WINDOW_SECONDS_MAX = 86_400;

/** Entier lu dans l'environnement : `fallback` si absent ou invalide (ou sous `min`) ; `max` si la valeur le dépasse. */
export function boundedIntFromEnv(name: string, fallback: number, min: number, max: number, env: NodeJS.ProcessEnv = process.env): number {
  const raw = (env[name] ?? '').trim();
  if (!/^\d+$/.test(raw)) return fallback;
  const value = Number(raw);
  if (value < min) return fallback;
  return Math.min(value, max);
}

/** Nombre d'inscriptions autorisées par tranche et par adresse IP. */
export const registerLimit = (): number => boundedIntFromEnv('AUTH_REGISTER_LIMIT', REGISTER_LIMIT_DEFAULT, 1, REGISTER_LIMIT_MAX);

/** Durée de la tranche, en millisecondes. */
export const registerWindowMs = (): number =>
  boundedIntFromEnv('AUTH_REGISTER_WINDOW_SECONDS', REGISTER_WINDOW_SECONDS_DEFAULT, REGISTER_WINDOW_SECONDS_MIN, REGISTER_WINDOW_SECONDS_MAX) * 1000;
