/**
 * Dates « du jour » à l'heure d'une société (et non à l'heure de Greenwich).
 *
 * `new Date().toISOString().slice(0, 10)` donne la date UTC : à Tunis (UTC+1), entre 00:00 et 01:00, elle répond « hier » ; à Dubaï
 * (UTC+4), jusqu'à 04:00 ; à Buenos Aires (UTC−3), à partir de 21:00, elle répond « demain ». Une facture, un règlement ou une
 * écriture comptable porterait alors la mauvaise date. Ces fonctions calculent la date du jour dans le fuseau de la société
 * (voir `timezones.ts` : `resolveTimeZone`), heure d'été comprise, avec `Intl`.
 *
 * Toutes acceptent un instant (`at`) pour être testées à heure fixe : « 00:30 à Tunis » est `new Date('2026-12-29T23:30:00Z')`.
 * Les dates sont des chaînes « AAAA-MM-JJ » (le format des colonnes `date` et des champs de formulaire), jamais des `Date`.
 */
import { DEFAULT_TIMEZONE } from './timezones';

const clocks = new Map<string, Intl.DateTimeFormat>();

/** Un formateur par fuseau (en créer un coûte cher, s'en servir est rapide). `h23` : minuit s'écrit 00 et jamais 24. */
function clock(timeZone: string): Intl.DateTimeFormat {
  let f = clocks.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    clocks.set(timeZone, f);
  }
  return f;
}

export interface WallClock {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** Date et heure affichées par une horloge murale du fuseau à cet instant. */
export function wallClock(timeZone: string = DEFAULT_TIMEZONE, at: Date = new Date()): WallClock {
  const out: Record<string, number> = {};
  for (const p of clock(timeZone).formatToParts(at)) if (p.type !== 'literal') out[p.type] = Number(p.value);
  return { year: out.year, month: out.month, day: out.day, hour: out.hour, minute: out.minute, second: out.second };
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** Date du jour « AAAA-MM-JJ » dans le fuseau, à cet instant (maintenant par défaut). */
export function localDate(timeZone: string = DEFAULT_TIMEZONE, at: Date = new Date()): string {
  const w = wallClock(timeZone, at);
  return `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}`;
}

/** Année civile en cours dans le fuseau (numérotation par année, budgets, états de l'année). */
export const localYear = (timeZone: string = DEFAULT_TIMEZONE, at: Date = new Date()): number => wallClock(timeZone, at).year;

/** Mois en cours dans le fuseau (1-12). */
export const localMonth = (timeZone: string = DEFAULT_TIMEZONE, at: Date = new Date()): number => wallClock(timeZone, at).month;

/** Date du jour + `days` jours (négatif : avant), dans le fuseau. */
export const localDateShifted = (timeZone: string, days: number, at: Date = new Date()): string => addDays(localDate(timeZone, at), days);

/** « AAAA-MM-JJ » + `days` jours : calcul de calendrier pur, sans heure ni fuseau (un jour = un jour, même au changement d'heure). */
export function addDays(day: string, days: number): string {
  const d = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Nombre de jours entiers de `b` à `a` (a − b), sur des dates « AAAA-MM-JJ ». */
export const dayDiff = (a: string, b: string): number =>
  Math.round((Date.parse(`${a.slice(0, 10)}T00:00:00Z`) - Date.parse(`${b.slice(0, 10)}T00:00:00Z`)) / 86_400_000);

/**
 * Premier instant du jour `day` (AAAA-MM-JJ) dans le fuseau, en `Date` : pour filtrer des colonnes horodatées (`timestamp`) sur « aujourd'hui ».
 * Recherche dichotomique sur la date murale : exacte au changement d'heure, y compris quand minuit n'existe pas (le jour commence alors à 01:00).
 */
export function startOfLocalDay(timeZone: string, day: string = localDate(timeZone)): Date {
  const target = day.slice(0, 10);
  const base = Date.parse(`${target}T00:00:00Z`);
  // Minuit local tombe entre « minuit UTC − 14 h » (UTC+14) et « minuit UTC + 12 h » (UTC−12) : on cherche le premier instant dont la date est ≥ target.
  let lo = base - 15 * 3_600_000; // date locale forcément < target
  let hi = base + 13 * 3_600_000; // date locale forcément ≥ target
  while (hi - lo > 1) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (localDate(timeZone, new Date(mid)) >= target) hi = mid;
    else lo = mid;
  }
  return new Date(hi);
}

/** Premier instant du jour suivant (fin EXCLUE du jour `day`) : `[startOfLocalDay(day), endOfLocalDay(day))`. */
export const endOfLocalDay = (timeZone: string, day: string = localDate(timeZone)): Date => startOfLocalDay(timeZone, addDays(day, 1));
