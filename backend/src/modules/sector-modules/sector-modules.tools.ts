/** Fonctions pures des outils métier (échéancier de loyers, nuits) : testées sans base. */

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * Échéances mensuelles d'un bail : `count` mois à partir de `from` (AAAA-MM), le jour d'échéance étant celui du début du bail
 * (plafonné au 28 pour tenir dans tous les mois), sans dépasser la fin du bail si elle est connue.
 */
export function rentSchedule(start: string, end: string | null, from: string, count: number): Array<{ period: string; dueDate: string }> {
  const day = Math.min(28, Math.max(1, Number(start.slice(8, 10)) || 1));
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const out: Array<{ period: string; dueDate: string }> = [];
  for (let i = 0; i < count; i++) {
    const dueDate = iso(y, m, Math.min(day, daysIn(y, m)));
    if (end && dueDate > end.slice(0, 10)) break;
    out.push({ period: `${y}-${pad(m)}`, dueDate });
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

/** Mois suivant (AAAA-MM). */
export function nextMonth(period: string): string {
  let y = Number(period.slice(0, 4));
  let m = Number(period.slice(5, 7)) + 1;
  if (m > 12) { m = 1; y += 1; }
  return `${y}-${pad(m)}`;
}

/** Nombre de nuits entre une arrivée et un départ (AAAA-MM-JJ), 0 si incohérent. */
export function nightsBetween(arrival: string, departure: string): number {
  const a = Date.parse(arrival.slice(0, 10));
  const d = Date.parse(departure.slice(0, 10));
  return Number.isFinite(a) && Number.isFinite(d) && d > a ? Math.round((d - a) / 86_400_000) : 0;
}

/** Deux séjours se chevauchent si l'un arrive avant le départ de l'autre et inversement (le jour de départ est libre). */
export function overlaps(aFrom: string, aTo: string, bFrom: string, bTo: string): boolean {
  return aFrom < bTo && aTo > bFrom;
}
