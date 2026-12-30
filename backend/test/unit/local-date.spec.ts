/**
 * Dates du jour à l'heure de la société : aux heures limites (00:30 et 23:30) pour Tunis (UTC+1), Dubaï (UTC+4) et Buenos Aires (UTC−3),
 * aux changements d'heure, aux changements d'année et de mois, et sur les fuseaux extrêmes (UTC+14 et UTC−12).
 *
 * Chaque cas « limite » vérifie AUSSI que la date UTC (l'ancien calcul, `toISOString().slice(0, 10)`) donne une autre date : le test
 * ne passe donc pas à vide, il échouerait avec l'ancien calcul.
 */
import { COUNTRY_CODES } from '../../src/common/countries';
import { addDays, dayDiff, endOfLocalDay, localDate, localDateShifted, localMonth, localYear, startOfLocalDay, wallClock } from '../../src/common/local-date';
import { DEFAULT_TIMEZONE, isTimeZone, resolveTimeZone, TIMEZONE_BY_COUNTRY, timeZoneForCountry } from '../../src/common/timezones';

/** L'ancien calcul : la date UTC. */
const utcDate = (at: Date) => at.toISOString().slice(0, 10);
const at = (iso: string) => new Date(iso);

describe('Date du jour à l\'heure de la société — heures limites', () => {
  // [fuseau, instant, date locale attendue, date UTC (ancien calcul)]
  const cases: Array<[string, string, string, string, string]> = [
    // Tunis, UTC+1 toute l'année : 00:30 locale = 23:30 UTC de la veille
    ['Tunis 00:30', 'Africa/Tunis', '2026-12-29T23:30:00Z', '2026-12-30', '2026-12-29'],
    ['Tunis 23:30', 'Africa/Tunis', '2026-12-30T22:30:00Z', '2026-12-30', '2026-12-30'],
    // Dubaï, UTC+4 : de 00:00 à 04:00 locales, la date UTC est celle de la veille
    ['Dubaï 00:30', 'Asia/Dubai', '2026-12-29T20:30:00Z', '2026-12-30', '2026-12-29'],
    ['Dubaï 03:30', 'Asia/Dubai', '2026-12-29T23:30:00Z', '2026-12-30', '2026-12-29'],
    ['Dubaï 23:30', 'Asia/Dubai', '2026-12-30T19:30:00Z', '2026-12-30', '2026-12-30'],
    // Buenos Aires, UTC−3 : à partir de 21:00 locales, la date UTC est déjà celle du lendemain
    ['Buenos Aires 00:30', 'America/Argentina/Buenos_Aires', '2026-12-30T03:30:00Z', '2026-12-30', '2026-12-30'],
    ['Buenos Aires 23:30', 'America/Argentina/Buenos_Aires', '2026-12-31T02:30:00Z', '2026-12-30', '2026-12-31'],
    ['Buenos Aires 21:00', 'America/Argentina/Buenos_Aires', '2026-12-31T00:00:00Z', '2026-12-30', '2026-12-31'],
    // Fuseaux extrêmes
    ['Kiritimati (UTC+14) 00:30', 'Pacific/Kiritimati', '2026-12-29T10:30:00Z', '2026-12-30', '2026-12-29'],
    ['UTC−12 23:30', 'Etc/GMT+12', '2026-12-31T11:30:00Z', '2026-12-30', '2026-12-31'],
  ];

  it.each(cases)('%s → date locale du jour', (_name, zone, instant, expected, utc) => {
    expect(localDate(zone, at(instant))).toBe(expected);
    expect(utcDate(at(instant))).toBe(utc);
  });

  it('les cas limites se distinguent bien de l\'ancien calcul UTC (le test ne passe pas à vide)', () => {
    const differing = cases.filter(([, , , expected, utc]) => expected !== utc);
    expect(differing.length).toBeGreaterThanOrEqual(6);
    for (const [, zone, instant, expected] of differing) {
      expect(localDate(zone, at(instant))).not.toBe(utcDate(at(instant)));
      expect(localDate(zone, at(instant))).toBe(expected);
    }
  });

  it('une minute avant et après minuit local : le jour change exactement à minuit, à Tunis, Dubaï et Buenos Aires', () => {
    const cuts: Array<[string, string]> = [
      ['Africa/Tunis', '2026-12-29T23:00:00.000Z'],
      ['Asia/Dubai', '2026-12-29T20:00:00.000Z'],
      ['America/Argentina/Buenos_Aires', '2026-12-30T03:00:00.000Z'],
    ];
    for (const [zone, midnight] of cuts) {
      const m = at(midnight).getTime();
      expect(localDate(zone, new Date(m - 1))).toBe('2026-12-29');
      expect(localDate(zone, new Date(m))).toBe('2026-12-30');
      expect(startOfLocalDay(zone, '2026-12-30').toISOString()).toBe(midnight);
      expect(endOfLocalDay(zone, '2026-12-29').toISOString()).toBe(midnight);
    }
  });

  it('heure murale : 00:30 à Tunis', () => {
    expect(wallClock('Africa/Tunis', at('2026-12-29T23:30:00Z'))).toEqual({ year: 2026, month: 12, day: 30, hour: 0, minute: 30, second: 0 });
  });

  it('minuit s\'écrit 00 et jamais 24 (le bug classique de hour12:false)', () => {
    expect(wallClock('Africa/Tunis', at('2026-12-29T23:00:00Z')).hour).toBe(0);
    expect(localDate('Africa/Tunis', at('2026-12-29T23:00:00Z'))).toBe('2026-12-30');
  });
});

describe('Date du jour — années, mois, bissextile, changement d\'heure', () => {
  it('Nouvel An : 00:30 le 1er janvier à Tunis est encore le 31 décembre en UTC — année et date suivent la société', () => {
    const instant = at('2026-12-31T23:30:00Z');
    expect(utcDate(instant)).toBe('2026-12-31');
    expect(localDate('Africa/Tunis', instant)).toBe('2027-01-01');
    expect(localYear('Africa/Tunis', instant)).toBe(2027);
    expect(localMonth('Africa/Tunis', instant)).toBe(1);
    // À Buenos Aires au même instant, il est 20:30 le 31 décembre : toujours 2026
    expect(localDate('America/Argentina/Buenos_Aires', instant)).toBe('2026-12-31');
    expect(localYear('America/Argentina/Buenos_Aires', instant)).toBe(2026);
  });

  it('fin de mois et 29 février', () => {
    expect(localDate('Africa/Tunis', at('2026-02-28T23:30:00Z'))).toBe('2026-03-01');
    expect(localDate('Africa/Tunis', at('2028-02-28T23:30:00Z'))).toBe('2028-02-29');
    expect(localDate('Africa/Tunis', at('2028-02-29T23:30:00Z'))).toBe('2028-03-01');
  });

  it('heure d\'été à Paris : le 28 mars 2027 dure 23 h, le 31 octobre 2027 dure 25 h', () => {
    const start = (day: string) => startOfLocalDay('Europe/Paris', day).toISOString();
    expect(start('2027-03-28')).toBe('2027-03-27T23:00:00.000Z'); // CET, UTC+1
    expect(start('2027-03-29')).toBe('2027-03-28T22:00:00.000Z'); // CEST, UTC+2
    expect((at(start('2027-03-29')).getTime() - at(start('2027-03-28')).getTime()) / 3_600_000).toBe(23);
    expect((at(start('2027-11-01')).getTime() - at(start('2027-10-31')).getTime()) / 3_600_000).toBe(25);
    // 00:30 le 28 mars à Paris : 23:30 UTC la veille
    expect(localDate('Europe/Paris', at('2027-03-27T23:30:00Z'))).toBe('2027-03-28');
    // 23:30 le 27 mars (CET) = 22:30 UTC ; le lendemain 23:30 (CEST) = 21:30 UTC
    expect(localDate('Europe/Paris', at('2027-03-27T22:30:00Z'))).toBe('2027-03-27');
    expect(localDate('Europe/Paris', at('2027-03-28T21:30:00Z'))).toBe('2027-03-28');
  });

  it('un jour qui commence à 01:00 parce que minuit n\'existe pas (heure d\'été du Caire, vendredi 24 avril 2026)', () => {
    const first = startOfLocalDay('Africa/Cairo', '2026-04-24');
    expect(localDate('Africa/Cairo', new Date(first.getTime() - 1))).toBe('2026-04-23');
    expect(localDate('Africa/Cairo', first)).toBe('2026-04-24');
    expect(wallClock('Africa/Cairo', first).hour).toBe(1);
    expect(endOfLocalDay('Africa/Cairo', '2026-04-23').getTime()).toBe(first.getTime());
  });

  it('début de jour sur les fuseaux extrêmes (UTC+14 et UTC−12)', () => {
    expect(startOfLocalDay('Pacific/Kiritimati', '2026-12-30').toISOString()).toBe('2026-12-29T10:00:00.000Z');
    expect(startOfLocalDay('Etc/GMT+12', '2026-12-30').toISOString()).toBe('2026-12-30T12:00:00.000Z');
  });

  it('startOfLocalDay sans date : début du jour courant du fuseau', () => {
    const now = startOfLocalDay('Africa/Tunis');
    expect(localDate('Africa/Tunis', now)).toBe(localDate('Africa/Tunis'));
    expect(localDate('Africa/Tunis', new Date(now.getTime() - 1))).not.toBe(localDate('Africa/Tunis', now));
  });
});

describe('Calcul de calendrier', () => {
  it('addDays : fin de mois, fin d\'année, bissextile, négatif', () => {
    expect(addDays('2026-12-30', 1)).toBe('2026-12-31');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-30', 30)).toBe('2027-01-29');
    expect(addDays('2026-12-30', 0)).toBe('2026-12-30');
    expect(addDays('2026-12-30T10:00:00.000Z', 1)).toBe('2026-12-31');
  });

  it('addDays n\'est pas touché par le changement d\'heure', () => {
    expect(addDays('2027-03-27', 1)).toBe('2027-03-28');
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
    expect(addDays('2027-10-30', 2)).toBe('2027-11-01');
  });

  it('dayDiff', () => {
    expect(dayDiff('2026-12-31', '2026-12-30')).toBe(1);
    expect(dayDiff('2026-12-30', '2026-12-31')).toBe(-1);
    expect(dayDiff('2027-03-29', '2027-03-27')).toBe(2);
    expect(dayDiff('2027-01-01', '2026-01-01')).toBe(365);
    expect(dayDiff('2026-12-30', '2026-12-30')).toBe(0);
  });

  it('localDateShifted : il y a 90 jours / dans 7 jours, à l\'heure de la société', () => {
    const instant = at('2026-12-29T23:30:00Z'); // 00:30 le 30 à Tunis, 23:30 le 29 en UTC
    expect(localDateShifted('Africa/Tunis', 0, instant)).toBe('2026-12-30');
    expect(localDateShifted('Africa/Tunis', -90, instant)).toBe('2026-10-01');
    expect(localDateShifted('Africa/Tunis', 7, instant)).toBe('2027-01-06');
    // le même instant à Buenos Aires : 20:30 le 29
    expect(localDateShifted('America/Argentina/Buenos_Aires', 0, instant)).toBe('2026-12-29');
  });
});

describe('Fuseaux horaires', () => {
  it('chacun des pays connus a un fuseau valide', () => {
    for (const code of COUNTRY_CODES) {
      const zone = TIMEZONE_BY_COUNTRY[code];
      expect([code, typeof zone]).toEqual([code, 'string']);
      expect([code, isTimeZone(zone)]).toEqual([code, true]);
    }
    expect(Object.keys(TIMEZONE_BY_COUNTRY).sort()).toEqual([...COUNTRY_CODES].sort());
  });

  it.each([
    ['TN', 'Africa/Tunis'], ['AE', 'Asia/Dubai'], ['AR', 'America/Argentina/Buenos_Aires'], ['FR', 'Europe/Paris'], ['SA', 'Asia/Riyadh'],
    ['MA', 'Africa/Casablanca'], ['DZ', 'Africa/Algiers'], ['EG', 'Africa/Cairo'], ['ES', 'Europe/Madrid'], ['CO', 'America/Bogota'],
    ['KW', 'Asia/Kuwait'], ['QA', 'Asia/Qatar'], ['OM', 'Asia/Muscat'], ['JO', 'Asia/Amman'], ['TR', 'Europe/Istanbul'],
    ['CL', 'America/Santiago'], ['PE', 'America/Lima'], ['BR', 'America/Sao_Paulo'], ['MX', 'America/Mexico_City'], ['US', 'America/New_York'],
  ])('pays %s → %s', (country, zone) => {
    expect(timeZoneForCountry(country)).toBe(zone);
  });

  it('pays inconnu ou absent → la Tunisie', () => {
    expect(timeZoneForCountry('ZZ')).toBe('Africa/Tunis');
    expect(timeZoneForCountry('')).toBe('Africa/Tunis');
    expect(timeZoneForCountry(null)).toBe('Africa/Tunis');
    expect(timeZoneForCountry(undefined)).toBe('Africa/Tunis');
    expect(DEFAULT_TIMEZONE).toBe('Africa/Tunis');
  });

  it('le code pays est lu sans tenir compte de la casse', () => {
    expect(timeZoneForCountry('ae')).toBe('Asia/Dubai');
  });

  it.each(['Africa/Tunis', 'Asia/Dubai', 'America/Argentina/Buenos_Aires', 'America/Port-au-Prince', 'UTC', 'Etc/GMT+12', 'Pacific/Kiritimati', 'America/North_Dakota/New_Salem'])(
    'nom valide : %s', (zone) => expect(isTimeZone(zone)).toBe(true),
  );

  it.each([
    '', ' ', 'Tunis', 'africa/tunis', 'AFRICA/TUNIS', 'Mars/Olympus', 'Africa/Tunis ', ' Africa/Tunis', 'Africa/Tunis; DROP TABLE companies', "Africa/Tunis'--",
    '+01:00', 'GMT+1', 'Africa/', '/Africa/Tunis', 'Africa//Tunis', 'A/B/C/D', 'x'.repeat(65), '../etc/passwd', 'Africa/Tunis\n',
  ])('nom refusé : %j', (zone) => expect(isTimeZone(zone)).toBe(false));

  it('autre type que du texte : refusé', () => {
    for (const v of [null, undefined, 1, true, {}, [], ['Africa/Tunis']]) expect(isTimeZone(v)).toBe(false);
  });

  it('fuseau d\'une société : le sien d\'abord, puis celui de son pays, puis la Tunisie', () => {
    expect(resolveTimeZone({ timezone: 'Asia/Dubai', countryCode: 'TN' })).toBe('Asia/Dubai');
    expect(resolveTimeZone({ timezone: null, countryCode: 'AE' })).toBe('Asia/Dubai');
    expect(resolveTimeZone({ countryCode: 'AR' })).toBe('America/Argentina/Buenos_Aires');
    expect(resolveTimeZone({ timezone: 'Mars/Olympus', countryCode: 'FR' })).toBe('Europe/Paris'); // fuseau invalide : on retombe sur le pays
    expect(resolveTimeZone({ timezone: '', countryCode: null })).toBe('Africa/Tunis');
    expect(resolveTimeZone({})).toBe('Africa/Tunis');
    expect(resolveTimeZone(null)).toBe('Africa/Tunis');
    expect(resolveTimeZone(undefined)).toBe('Africa/Tunis');
  });
});
