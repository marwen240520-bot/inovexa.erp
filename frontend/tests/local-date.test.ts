// tests/local-date.test.ts
// La date « du jour » des formulaires est celle de la société (son fuseau), pas celle de Greenwich : à Tunis, entre minuit et une heure
// du matin, `toISOString()` répondait « hier » ; à Buenos Aires, à partir de 21 h, « demain ». Chaque cas est posé sur la seconde exacte
// où la date change, des deux côtés (une seconde avant, puis pile), et les valeurs attendues sont écrites à la main, pas recalculées.
import { afterEach, describe, expect, it } from "vitest";
import { applyCompanyProfile, companyToday, DEFAULT_PROFILE, getCompanyProfile, resetCompanyProfile } from "../lib/company-profile";
import { addDays, browserTimeZone, dayDiff, isTimeZone, localDateISO } from "../lib/localDate";
import { FALLBACK_TIME_ZONES, groupTimeZones, timeZoneChoices, timeZoneLabel, utcOffsetLabel } from "../lib/timezones";

const at = (iso: string) => new Date(iso);

afterEach(() => resetCompanyProfile());

describe("isTimeZone : seuls les vrais noms de fuseau passent", () => {
  it("accepte les noms de la base IANA et UTC", () => {
    for (const ok of ["Africa/Tunis", "Asia/Dubai", "America/Argentina/Buenos_Aires", "America/Sao_Paulo", "Pacific/Kiritimati", "UTC"]) expect(isTimeZone(ok), ok).toBe(true);
  });

  it("refuse le vide, les noms inventés et ce qui n'est pas du texte", () => {
    for (const ko of ["", "  ", "Mars/Olympus", "Tunis", "africa/tunis/xx/yy", "x".repeat(65), null, undefined, 3, {}, ["UTC"]]) expect(isTimeZone(ko), String(ko)).toBe(false);
  });
});

describe("localDateISO : la date du jour au changement de date, par fuseau", () => {
  // [fuseau, instant UTC, date locale attendue]
  const cases: [string, string, string][] = [
    // Tunis, UTC+1 toute l'année : minuit local = 23:00 UTC la veille.
    ["Africa/Tunis", "2031-06-10T22:59:59Z", "2031-06-10"],
    ["Africa/Tunis", "2031-06-10T23:00:00Z", "2031-06-11"],
    ["Africa/Tunis", "2031-06-10T23:30:00Z", "2031-06-11"], // le cas qui donnait « hier » avec toISOString()
    ["Africa/Tunis", "2031-12-31T23:00:00Z", "2032-01-01"], // changement d'année
    // Dubaï, UTC+4 : minuit local = 20:00 UTC la veille.
    ["Asia/Dubai", "2031-06-10T19:59:59Z", "2031-06-10"],
    ["Asia/Dubai", "2031-06-10T20:00:00Z", "2031-06-11"],
    // Buenos Aires, UTC−3 : minuit local = 03:00 UTC ; à 21 h locale, Greenwich est déjà « demain ».
    ["America/Argentina/Buenos_Aires", "2031-06-11T02:59:59Z", "2031-06-10"], // 23:59:59 la veille
    ["America/Argentina/Buenos_Aires", "2031-06-11T03:00:00Z", "2031-06-11"],
    ["America/Argentina/Buenos_Aires", "2031-06-11T00:30:00Z", "2031-06-10"], // 21:30 locale : UTC dit le 11, la société est encore le 10
    // Les deux extrêmes du globe : le jour de la société peut différer de celui d'UTC dans les deux sens.
    ["Pacific/Kiritimati", "2031-06-10T09:59:59Z", "2031-06-10"], // UTC+14
    ["Pacific/Kiritimati", "2031-06-10T10:00:00Z", "2031-06-11"],
    ["Pacific/Pago_Pago", "2031-06-11T10:59:59Z", "2031-06-10"], // UTC−11
    ["Pacific/Pago_Pago", "2031-06-11T11:00:00Z", "2031-06-11"],
    // Inde, UTC+5:30 : un fuseau à demi-heure.
    ["Asia/Kolkata", "2031-06-10T18:29:59Z", "2031-06-10"],
    ["Asia/Kolkata", "2031-06-10T18:30:00Z", "2031-06-11"],
    // Heure d'été en Europe 2024 (heure de Paris) : passage à l'heure d'été le 31 mars à 01:00 UTC, retour à l'heure d'hiver le 27 octobre à 01:00 UTC.
    ["Europe/Paris", "2024-03-30T22:30:00Z", "2024-03-30"], // hiver, UTC+1 : 23:30 le 30
    ["Europe/Paris", "2024-03-31T22:30:00Z", "2024-04-01"], // été, UTC+2 : 00:30 le 1er avril
    ["Europe/Paris", "2024-10-26T21:59:59Z", "2024-10-26"], // été, UTC+2 : 23:59:59 le 26
    ["Europe/Paris", "2024-10-26T22:00:00Z", "2024-10-27"], // été, UTC+2 : minuit le 27
    ["Europe/Paris", "2024-10-27T22:30:00Z", "2024-10-27"], // hiver, UTC+1 : 23:30 le 27
    // Heure d'été aux États-Unis 2024 : passage à l'heure d'été le 10 mars (07:00 UTC à New York), retour le 3 novembre.
    ["America/New_York", "2024-03-10T04:59:59Z", "2024-03-09"],
    ["America/New_York", "2024-03-10T05:00:00Z", "2024-03-10"], // minuit local, encore UTC−5
    ["America/New_York", "2024-11-04T04:59:59Z", "2024-11-03"], // UTC−5 déjà : 23:59:59
    ["America/New_York", "2024-11-04T05:00:00Z", "2024-11-04"],
    // Année bissextile.
    ["Africa/Tunis", "2028-02-28T23:00:00Z", "2028-02-29"],
    ["Africa/Tunis", "2028-02-29T23:00:00Z", "2028-03-01"],
    ["Africa/Tunis", "2027-02-28T22:59:59Z", "2027-02-28"],
    ["Africa/Tunis", "2027-02-28T23:00:00Z", "2027-03-01"],
    // UTC lui-même.
    ["UTC", "2031-06-10T23:59:59Z", "2031-06-10"],
    ["UTC", "2031-06-11T00:00:00Z", "2031-06-11"],
  ];

  it.each(cases)("%s à %s → %s", (zone, instant, expected) => {
    expect(localDateISO(zone, at(instant))).toBe(expected);
  });

  it("minuit s'écrit 00:xx, jamais 24 : la date d'un instant pile à minuit locale est celle du nouveau jour", () => {
    expect(localDateISO("America/New_York", at("2024-06-15T04:00:00Z"))).toBe("2024-06-15");
    expect(localDateISO("Europe/Paris", at("2024-06-14T22:00:00Z"))).toBe("2024-06-15");
  });

  it("la date a toujours la forme AAAA-MM-JJ (zéros devant)", () => {
    expect(localDateISO("Africa/Tunis", at("2031-01-05T12:00:00Z"))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(localDateISO("Africa/Tunis", at("2031-01-05T12:00:00Z"))).toBe("2031-01-05");
  });

  it("sans fuseau ou avec un nom inconnu : la date du navigateur, jamais une erreur", () => {
    const instant = at("2031-06-10T23:30:00Z");
    const browser = localDateISO(browserTimeZone(), instant);
    expect(localDateISO(undefined, instant)).toBe(browser);
    expect(localDateISO(null, instant)).toBe(browser);
    expect(localDateISO("", instant)).toBe(browser);
    expect(localDateISO("Mars/Olympus", instant)).toBe(browser);
  });

  it("sans argument : la date d'aujourd'hui, au fuseau demandé", () => {
    expect(localDateISO("Pacific/Kiritimati")).toBe(localDateISO("Pacific/Kiritimati", new Date()));
    expect(localDateISO("UTC")).toBe(new Date().toISOString().slice(0, 10));
  });

  it("à tout instant, la date d'un fuseau diffère d'au plus un jour de celle d'UTC", () => {
    for (let h = 0; h < 48; h += 1) {
      const instant = new Date(Date.UTC(2031, 5, 10, 0, 0, 0) + h * 3_600_000);
      const utc = instant.toISOString().slice(0, 10);
      for (const zone of ["Pacific/Kiritimati", "Pacific/Pago_Pago", "Africa/Tunis", "America/Argentina/Buenos_Aires"]) {
        expect(Math.abs(dayDiff(localDateISO(zone, instant), utc)), `${zone} ${instant.toISOString()}`).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("addDays et dayDiff : du calendrier pur, sans heure ni fuseau", () => {
  it("ajoute et retire des jours, d'un mois ou d'une année à l'autre", () => {
    expect(addDays("2031-06-10", 1)).toBe("2031-06-11");
    expect(addDays("2031-06-30", 1)).toBe("2031-07-01");
    expect(addDays("2031-12-31", 1)).toBe("2032-01-01");
    expect(addDays("2032-01-01", -1)).toBe("2031-12-31");
    expect(addDays("2031-06-10", 0)).toBe("2031-06-10");
    expect(addDays("2031-06-10", -30)).toBe("2031-05-11");
  });

  it("année bissextile : le 29 février existe en 2028 et pas en 2027", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2028-02-29", 1)).toBe("2028-03-01");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });

  it("un jour est un jour, même quand l'heure change (31 mars 2024 en Europe : 23 heures)", () => {
    expect(addDays("2024-03-30", 1)).toBe("2024-03-31");
    expect(addDays("2024-03-31", 1)).toBe("2024-04-01");
    expect(addDays("2024-10-26", 1)).toBe("2024-10-27");
    expect(addDays("2024-10-27", 1)).toBe("2024-10-28");
    expect(dayDiff("2024-04-01", "2024-03-30")).toBe(2);
    expect(dayDiff("2024-10-28", "2024-10-26")).toBe(2);
  });

  it("dayDiff : jours entiers de b à a, négatif si a est avant b", () => {
    expect(dayDiff("2031-06-11", "2031-06-10")).toBe(1);
    expect(dayDiff("2031-06-10", "2031-06-10")).toBe(0);
    expect(dayDiff("2031-06-09", "2031-06-10")).toBe(-1);
    expect(dayDiff("2032-01-01", "2031-01-01")).toBe(365);
    expect(dayDiff("2029-01-01", "2028-01-01")).toBe(366);
  });

  it("accepte une date avec heure (AAAA-MM-JJTHH:MM…) : seule la date compte", () => {
    expect(addDays("2031-06-10T23:30:00.000Z", 1)).toBe("2031-06-11");
    expect(dayDiff("2031-06-12T23:59:00Z", "2031-06-10T00:00:00Z")).toBe(2);
  });
});

describe("profil de la société : le fuseau décide de la date du jour", () => {
  const TUNISIE = {
    countryCode: "TN", countryName: "Tunisie", currency: "TND", currencyDecimals: 3, defaultVatRate: 19, vatRates: [0, 7, 13, 19],
    taxIdLabel: "Matricule fiscal", documentLanguage: "fr", features: { stampDuty: true, withholding: true, teif: true, payroll: true },
  };

  it("une société sans fuseau connu (comptes existants, avant la lecture du profil) suit le navigateur", () => {
    expect(DEFAULT_PROFILE.timeZone).toBe("");
    const instant = at("2031-06-10T23:30:00Z");
    expect(companyToday(instant)).toBe(localDateISO(browserTimeZone(), instant));
  });

  it("le fuseau du serveur est retenu et fixe la date du jour", () => {
    expect(applyCompanyProfile({ ...TUNISIE, timeZone: "Africa/Tunis" })?.timeZone).toBe("Africa/Tunis");
    expect(companyToday(at("2031-06-10T23:30:00Z"))).toBe("2031-06-11");
    expect(companyToday(at("2031-06-10T22:59:59Z"))).toBe("2031-06-10");
    applyCompanyProfile({ ...TUNISIE, countryCode: "AR", timeZone: "America/Argentina/Buenos_Aires" });
    expect(companyToday(at("2031-06-11T00:30:00Z"))).toBe("2031-06-10");
  });

  it("un fuseau absent ou inconnu est écarté sans rejeter le profil", () => {
    expect(applyCompanyProfile({ ...TUNISIE })?.timeZone).toBe("");
    expect(applyCompanyProfile({ ...TUNISIE, timeZone: "Mars/Olympus" })?.timeZone).toBe("");
    expect(applyCompanyProfile({ ...TUNISIE, timeZone: 42 })?.timeZone).toBe("");
    expect(applyCompanyProfile({ ...TUNISIE, timeZone: null })?.timeZone).toBe("");
    expect(getCompanyProfile().countryCode).toBe("TN");
  });

  it("la déconnexion oublie le fuseau : le compte suivant ne reçoit pas la date d'un autre", () => {
    applyCompanyProfile({ ...TUNISIE, timeZone: "Pacific/Kiritimati" });
    expect(companyToday(at("2031-06-10T10:00:00Z"))).toBe("2031-06-11");
    resetCompanyProfile();
    expect(getCompanyProfile().timeZone).toBe("");
  });
});

describe("liste des fuseaux de la page Société", () => {
  const instant = at("2031-01-15T12:00:00Z");
  const summer = at("2024-07-15T12:00:00Z");
  const winter = at("2024-01-15T12:00:00Z");

  it("propose les fuseaux courants, UTC et ceux d'un pays à plusieurs fuseaux", () => {
    const list = timeZoneChoices();
    for (const z of ["Africa/Tunis", "Asia/Dubai", "Europe/Paris", "America/Los_Angeles", "America/Sao_Paulo", "Australia/Perth", "UTC"]) expect(list, z).toContain(z);
  });

  it("chaque fuseau proposé est accepté par le navigateur, trié, sans doublon", () => {
    const list = timeZoneChoices();
    expect(list.length).toBeGreaterThan(50);
    expect(new Set(list).size).toBe(list.length);
    for (const z of list) expect(isTimeZone(z), z).toBe(true);
    expect([...list].sort((a, b) => a.localeCompare(b, "en"))).toEqual(list);
  });

  it("le fuseau déjà enregistré figure toujours dans la liste ; un nom invalide n'y entre jamais", () => {
    expect(timeZoneChoices("Etc/GMT+5")).toContain("Etc/GMT+5");
    for (const bad of ["Mars/Olympus", "AFRICA/TUNIS", "", null, undefined]) expect(timeZoneChoices(bad)).not.toContain(bad as string);
  });

  it("la liste de repli (navigateur sans Intl.supportedValuesOf) ne contient que des fuseaux valides", () => {
    for (const z of FALLBACK_TIME_ZONES) expect(isTimeZone(z), z).toBe(true);
    expect(FALLBACK_TIME_ZONES).toContain("Africa/Tunis");
    expect(new Set(FALLBACK_TIME_ZONES).size).toBe(FALLBACK_TIME_ZONES.length);
  });

  it("l'écart avec UTC est celui de l'instant donné (heure d'été comprise)", () => {
    expect(utcOffsetLabel("Africa/Tunis", instant)).toBe("UTC+01:00");
    expect(utcOffsetLabel("Asia/Dubai", instant)).toBe("UTC+04:00");
    expect(utcOffsetLabel("Asia/Kolkata", instant)).toBe("UTC+05:30");
    expect(utcOffsetLabel("America/Argentina/Buenos_Aires", instant)).toBe("UTC−03:00");
    expect(utcOffsetLabel("Pacific/Kiritimati", instant)).toBe("UTC+14:00");
    expect(utcOffsetLabel("UTC", instant)).toBe("UTC");
    expect(utcOffsetLabel("Africa/Abidjan", instant)).toBe("UTC"); // heure de Greenwich toute l'année
    expect(utcOffsetLabel("Europe/Paris", winter)).toBe("UTC+01:00");
    expect(utcOffsetLabel("Europe/Paris", summer)).toBe("UTC+02:00");
    expect(utcOffsetLabel("Mars/Olympus", instant)).toBe("");
  });

  it("le libellé donne le nom lisible et l'écart", () => {
    expect(timeZoneLabel("Africa/Tunis", instant)).toBe("Africa/Tunis (UTC+01:00)");
    expect(timeZoneLabel("America/Sao_Paulo", instant)).toBe("America/Sao Paulo (UTC−03:00)");
    expect(timeZoneLabel("UTC", instant)).toBe("UTC");
    expect(timeZoneLabel("Africa/Abidjan", instant)).toBe("Africa/Abidjan (UTC)");
  });

  it("les fuseaux sont regroupés par région, UTC à part en dernier", () => {
    const groups = groupTimeZones(["UTC", "Europe/Paris", "Africa/Tunis", "Africa/Algiers", "America/Lima"]);
    expect(groups.map((g) => g.region)).toEqual(["Africa", "America", "Europe", "UTC"]);
    expect(groups[0].zones).toEqual(["Africa/Tunis", "Africa/Algiers"]); // l'ordre reçu est gardé dans un groupe
    expect(groups[3].zones).toEqual(["UTC"]);
  });
});
