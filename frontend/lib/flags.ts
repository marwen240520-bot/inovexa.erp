// lib/flags.ts
// Drapeaux des pays, servis par le site lui-même : public/flags/<code ISO en minuscules>.svg (250 fichiers, un par pays de COUNTRY_CODES).
// Pourquoi des images et pas des « emoji drapeau » : Windows n'affiche pas les drapeaux emoji (Chrome et Edge montrent deux lettres,
// « TN », « FR »), et ce sont justement les ordinateurs d'une bonne partie des utilisateurs. Une image est identique partout.
// Pourquoi hébergés ici : aucune requête vers un service tiers (l'adresse de la personne ne part pas ailleurs, rien à autoriser dans la
// politique de sécurité, rien qui tombe derrière un pare-feu). Licence des fichiers : public/flags/LICENSE.txt.
import { COUNTRY_CODES } from "@/lib/countries";

/** Dossier public des drapeaux. */
export const FLAGS_DIR = "/flags";

const KNOWN = new Set(COUNTRY_CODES.map((code) => code.toLowerCase()));

/** Adresse du drapeau d'un pays (code ISO sur 2 lettres, majuscules ou minuscules) ; null si le pays n'a pas de drapeau connu. */
export function flagSrc(code: string | null | undefined): string | null {
  const key = String(code ?? "").trim().toLowerCase();
  return KNOWN.has(key) ? `${FLAGS_DIR}/${key}.svg` : null;
}

/**
 * Pays dont on montre le drapeau pour chaque langue de l'interface : le français → France, l'anglais → Royaume-Uni, l'espagnol → Espagne
 * (les mêmes que dans le menu des langues du haut de page et dans Paramètres).
 */
export const LANGUAGE_FLAG: Readonly<Record<string, string>> = { fr: "FR", en: "GB", es: "ES" };

/** Code du pays dont le drapeau représente une langue ; null pour une langue sans drapeau prévu. */
export const flagCodeForLanguage = (language: string | null | undefined): string | null => LANGUAGE_FLAG[String(language ?? "").toLowerCase()] ?? null;
