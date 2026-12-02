import { describe, expect, it } from 'vitest';
import { monthPeriod, parsePeriods, quarterPeriod, yearPeriod } from '../lib/assistant/period';

// Mercredi 2 décembre 2026, midi (heure locale)
const NOW = new Date(2026, 11, 2, 12, 0, 0);

describe('périodes de l’assistant', () => {
  it('un mois : début inclus, fin exclue', () => {
    const p = monthPeriod(2026, 10, NOW);
    expect(p.start).toEqual(new Date(2026, 10, 1));
    expect(p.end).toEqual(new Date(2026, 11, 1));
    expect(p.current).toBeFalsy();
  });

  it('le mois en cours est marqué « current »', () => {
    expect(monthPeriod(2026, 11, NOW).current).toBe(true);
  });

  it('un trimestre et une année couvrent les bonnes bornes', () => {
    const q = quarterPeriod(2026, 4, NOW);
    expect(q.start).toEqual(new Date(2026, 9, 1));
    expect(q.end).toEqual(new Date(2027, 0, 1));
    const y = yearPeriod(2025, NOW);
    expect(y.start).toEqual(new Date(2025, 0, 1));
    expect(y.end).toEqual(new Date(2026, 0, 1));
  });

  it('« hier » / « yesterday » / « ayer » donnent le même jour', () => {
    const days = ['hier', 'yesterday', 'ayer'].map((w) => parsePeriods(`ventes ${w}`, NOW).periods[0]);
    for (const d of days) expect(d.start).toEqual(new Date(2026, 11, 1));
  });

  it('une question sans période n’en renvoie aucune', () => {
    expect(parsePeriods('combien de clients ?', NOW).periods).toHaveLength(0);
  });
});
