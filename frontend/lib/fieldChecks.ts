// lib/fieldChecks.ts
// Contrôles de saisie des écrans d'accès et de l'assistant de configuration : mêmes règles que l'API, pour répondre avant l'envoi.
// Module sans React ni navigateur (testé par tests/setup.test.ts) ; components/auth/AuthShell.tsx les réexporte pour les écrans existants.
// Le serveur contrôle de toute façon tout ce qu'il reçoit : ces contrôles ne servent qu'à guider la saisie.

export const isEmail = (value: string) => value.length <= 190 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

export function passwordChecks(password: string) {
  const length = password.length >= 8 && password.length <= 128;
  const letter = /[A-Za-z]/.test(password);
  const digit = /\d/.test(password);
  return { length, letter, digit, ok: length && letter && digit };
}

/** Numéro tunisien à 8 chiffres, ou numéro avec indicatif (backend/src/common/phone.ts). */
export function isValidPhone(value: string): boolean {
  const raw = value.trim();
  if (raw.length > 30 || !/^[+\d][\d\s().-]*$/.test(raw)) return false;
  let digits = raw.replace(/\D/g, "");
  const international = raw.startsWith("+") || digits.startsWith("00");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (!international) return /^[2-9]\d{7}$/.test(digits);
  if (digits.startsWith("216")) return /^[2-9]\d{7}$/.test(digits.slice(3));
  return digits.length >= 8 && digits.length <= 15;
}

/**
 * Identifiant fiscal : matricule fiscal tunisien (ou CIN à 8 chiffres) pour la Tunisie, format libre ailleurs (n° de TVA, SIREN, ICE, NIF, EIN…),
 * comme le serveur (backend/src/common/fiscal.ts). Vide = accepté.
 */
export function isValidTaxId(value: string, country = "TN"): boolean {
  if (country !== "TN") {
    const free = value.trim().toUpperCase().replace(/\s+/g, " ");
    return !free || (free.length >= 3 && free.length <= 40 && /^[A-Z0-9][A-Z0-9 ./-]*$/.test(free));
  }
  const compact = value.trim().toUpperCase().replace(/[\s/\\.-]/g, "");
  if (!compact) return true;
  return /^\d{8}$/.test(compact) || /^\d{7}[A-Z](?:[ABDNP](?:[MNPCE](?:\d{3})?)?)?$/.test(compact);
}
