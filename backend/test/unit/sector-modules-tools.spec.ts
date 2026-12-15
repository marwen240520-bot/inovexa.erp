import { nextMonth, nightsBetween, overlaps, rentSchedule } from '../../src/modules/sector-modules/sector-modules.tools';
import { findModuleByCode } from './sector-helpers';

describe('Outils métier : calculs', () => {
  it('échéancier : jour du bail plafonné à 28, mois consécutifs, passage d’année', () => {
    expect(rentSchedule('2026-01-31', null, '2026-11', 4)).toEqual([
      { period: '2026-11', dueDate: '2026-11-28' }, { period: '2026-12', dueDate: '2026-12-28' },
      { period: '2027-01', dueDate: '2027-01-28' }, { period: '2027-02', dueDate: '2027-02-28' },
    ]);
  });
  it('échéancier : s’arrête à la fin du bail', () => {
    expect(rentSchedule('2026-01-05', '2026-03-10', '2026-01', 12).map((x) => x.period)).toEqual(['2026-01', '2026-02', '2026-03']);
  });
  it('mois suivant et nuits', () => {
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(nextMonth('2026-03')).toBe('2026-04');
    expect(nightsBetween('2026-05-01', '2026-05-04')).toBe(3);
    expect(nightsBetween('2026-05-04', '2026-05-01')).toBe(0);
    expect(nightsBetween('x', 'y')).toBe(0);
  });
  it('chevauchement : le jour de départ est libre', () => {
    expect(overlaps('2026-05-01', '2026-05-04', '2026-05-04', '2026-05-06')).toBe(false);
    expect(overlaps('2026-05-01', '2026-05-04', '2026-05-03', '2026-05-06')).toBe(true);
    expect(overlaps('2026-05-01', '2026-05-10', '2026-05-03', '2026-05-04')).toBe(true);
  });
  it('les modules visés par les outils existent', () => {
    for (const code of ['realestate.leases', 'realestate.rent', 'hospitality.rooms', 'hospitality.bookings', 'restaurant.recipes', 'construction.progress_claims']) {
      expect(findModuleByCode(code)).toBeDefined();
    }
  });
});
