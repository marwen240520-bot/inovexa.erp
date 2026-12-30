/**
 * Dates « du jour » à l'heure de la société (et non à l'heure de Greenwich).
 *
 * `new Date().toISOString().slice(0, 10)` donne la date UTC : à Tunis (UTC+1), entre 00:00 et 01:00, elle répond « hier » ; à Dubaï
 * (UTC+4), jusqu'à 04:00 ; à Buenos Aires (UTC−3), à partir de 21:00, elle répond « demain ». Un champ « date » d'un formulaire
 * (facture, règlement, dépense, caisse) serait alors prérempli avec la mauvaise date. Ces fonctions calculent la date du jour dans le
 * fuseau de la société (celui que le serveur renvoie dans son profil, voir `company-profile.ts`), heure d'été comprise, avec `Intl`.
 *
 * Même calcul que le serveur (`backend/src/common/local-date.ts`) : le formulaire et le serveur donnent la même date au même instant.
 * Les dates sont des chaînes « AAAA-MM-JJ » (le format des champs de formulaire et des API), jamais des `Date`.
 */

const clocks = new Map<string, Intl.DateTimeFormat>();

/** Un formateur par fuseau (en créer un coûte cher, s'en servir est rapide). `h23` : minuit s'écrit 00 et jamais 24. */
function clock(timeZone: string): Intl.DateTimeFormat {
  let f = clocks.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    clocks.set(timeZone, f);
  }
  return f;
}

/** Vrai pour un nom de fuseau que ce navigateur connaît (« Africa/Tunis », « Asia/Dubai », « UTC »…). */
export function isTimeZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || !zone.trim() || zone.length > 64) return false;
  try {
    clock(zone);
    return true;
  } catch {
    return false;
  }
}

/** Fuseau du navigateur (celui de l'ordinateur ou du téléphone), ou `undefined` s'il ne le dit pas. */
export function browserTimeZone(): string | undefined {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isTimeZone(zone) ? zone : undefined;
  } catch {
    return undefined;
  }
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/**
 * Date du jour « AAAA-MM-JJ » dans le fuseau, à cet instant (maintenant par défaut). Sans fuseau, ou avec un nom inconnu :
 * celui du navigateur, puis UTC en dernier recours.
 */
export function localDateISO(timeZone?: string | null, at: Date = new Date()): string {
  const zone = isTimeZone(timeZone) ? timeZone : browserTimeZone() ?? "UTC";
  const out: Record<string, number> = {};
  for (const p of clock(zone).formatToParts(at)) if (p.type !== "literal") out[p.type] = Number(p.value);
  return `${pad(out.year, 4)}-${pad(out.month)}-${pad(out.day)}`;
}

/** « AAAA-MM-JJ » + `days` jours : calcul de calendrier pur, sans heure ni fuseau (un jour = un jour, même au changement d'heure). */
export function addDays(day: string, days: number): string {
  const d = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Nombre de jours entiers de `b` à `a` (a − b), sur des dates « AAAA-MM-JJ ». */
export const dayDiff = (a: string, b: string): number =>
  Math.round((Date.parse(`${a.slice(0, 10)}T00:00:00Z`) - Date.parse(`${b.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
