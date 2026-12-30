/**
 * Liste des fuseaux horaires proposés dans Paramètres › Société & fiscalité (« Fuseau horaire »).
 *
 * Le serveur n'accepte qu'un nom de la base IANA (« Africa/Tunis », « Asia/Dubai »…) que son moteur connaît (`backend/src/common/timezones.ts`).
 * La liste vient du navigateur (`Intl.supportedValuesOf`, tous les fuseaux qu'il connaît, 400 environ) : rien à tenir à jour ici, et un pays à
 * plusieurs fuseaux (États-Unis, Canada, Brésil, Australie, Russie…) propose chacun des siens. Un navigateur qui ne sait pas la dresser
 * (d'avant 2022) reçoit une courte liste de repli ; le fuseau déjà enregistré par la société y figure toujours.
 */
import { isTimeZone } from "./localDate";

/** Même forme que sur le serveur : « UTC » ou « Zone/Ville » (jusqu'à trois niveaux), initiales en majuscule. Ce que le serveur refuse n'est jamais proposé. */
const SHAPE = /^(?:UTC|[A-Z](?![A-Z]{4})[A-Za-z]*(?:\/[A-Z](?![A-Z]{4})[A-Za-z0-9_+-]*){1,2})$/;

/** Fuseaux courants (Afrique, Europe, Golfe, Asie, Amériques, Pacifique) pour un navigateur qui ne sait pas dresser la liste complète. */
export const FALLBACK_TIME_ZONES: readonly string[] = [
  "Africa/Abidjan", "Africa/Algiers", "Africa/Cairo", "Africa/Casablanca", "Africa/Dakar", "Africa/Johannesburg", "Africa/Lagos", "Africa/Nairobi", "Africa/Tripoli", "Africa/Tunis",
  "America/Argentina/Buenos_Aires", "America/Bogota", "America/Chicago", "America/Denver", "America/Lima", "America/Los_Angeles", "America/Mexico_City", "America/New_York", "America/Santiago", "America/Sao_Paulo", "America/Toronto",
  "Asia/Baghdad", "Asia/Bahrain", "Asia/Bangkok", "Asia/Beirut", "Asia/Dhaka", "Asia/Dubai", "Asia/Hong_Kong", "Asia/Jakarta", "Asia/Jerusalem", "Asia/Karachi", "Asia/Kolkata", "Asia/Kuwait", "Asia/Muscat", "Asia/Qatar", "Asia/Riyadh", "Asia/Seoul", "Asia/Shanghai", "Asia/Singapore", "Asia/Tokyo",
  "Atlantic/Reykjavik",
  "Australia/Perth", "Australia/Sydney",
  "Europe/Amsterdam", "Europe/Athens", "Europe/Berlin", "Europe/Brussels", "Europe/Istanbul", "Europe/Lisbon", "Europe/London", "Europe/Madrid", "Europe/Moscow", "Europe/Paris", "Europe/Rome", "Europe/Zurich",
  "Pacific/Auckland", "Pacific/Honolulu",
  "UTC",
];

/** Fuseaux que ce navigateur sait dresser (liste vide s'il ne le sait pas). */
function browserTimeZones(): string[] {
  try {
    const list = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Fuseaux à proposer, triés, sans doublon : tous ceux du navigateur (ou la liste de repli), « UTC », et `selected` (celui que la société a déjà,
 * même s'il manque à la liste du navigateur). Seuls les noms que le serveur accepte sont gardés.
 */
export function timeZoneChoices(selected?: string | null): string[] {
  const found = browserTimeZones();
  const all = new Set<string>([...(found.length ? found : FALLBACK_TIME_ZONES), "UTC"]);
  if (selected) all.add(selected);
  return [...all].filter((z) => SHAPE.test(z) && isTimeZone(z)).sort((a, b) => a.localeCompare(b, "en"));
}

/** Écart avec UTC de ce fuseau à cet instant : « UTC+01:00 », « UTC−03:00 », « UTC » ; vide si le navigateur ne sait pas le dire. */
export function utcOffsetLabel(zone: string, at: Date = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "";
    const m = /^GMT(?:([+\-\u2212])(\d{1,2})(?::?(\d{2}))?)?$/.exec(part);
    if (!m) return "";
    const hours = (m[2] ?? "0").padStart(2, "0");
    const minutes = m[3] ?? "00";
    if (!m[1] || (hours === "00" && minutes === "00")) return "UTC"; // à l'heure de Greenwich : « UTC » tout court
    return `UTC${m[1] === "+" ? "+" : "−"}${hours}:${minutes}`;
  } catch {
    return "";
  }
}

/** Libellé d'une option : « Africa/Tunis (UTC+01:00) », avec une espace à la place des « _ » (« America/Sao Paulo »). */
export function timeZoneLabel(zone: string, at: Date = new Date()): string {
  const offset = utcOffsetLabel(zone, at);
  const name = zone.replace(/_/g, " ");
  return offset && zone !== "UTC" ? `${name} (${offset})` : name;
}

/** Fuseaux regroupés par grande région (« Africa », « America »…) dans l'ordre alphabétique ; « UTC » seul en dernier. */
export function groupTimeZones(zones: readonly string[]): { region: string; zones: string[] }[] {
  const byRegion = new Map<string, string[]>();
  for (const z of zones) {
    const region = z.includes("/") ? z.slice(0, z.indexOf("/")) : z;
    byRegion.set(region, [...(byRegion.get(region) ?? []), z]);
  }
  return [...byRegion.entries()]
    .sort(([a], [b]) => (a === "UTC" ? 1 : b === "UTC" ? -1 : a.localeCompare(b, "en")))
    .map(([region, list]) => ({ region, zones: list }));
}
