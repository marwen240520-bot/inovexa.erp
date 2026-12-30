// tests/home-markets.test.ts
// Page d'accueil : le premier écran, le titre et la description parlent au marché du visiteur (pays → marché), le point vert et son texte
// ont disparu, la section « Votre marché » mène aux six pages marchés, et rien n'y est promis que les pages marchés ne disent pas.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HOME_HERO_BY_MARKET, HOME_MARKET_CARDS, HOME_SEO_BY_MARKET, homeHero } from "@/components/home/homeMarkets";
import { HOME_SEO, homeSeo } from "@/components/home/homeSeo";
import { HOME_TEXTS } from "@/components/home/homeTexts";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n";
import { COUNTRY_HEADER, MARKET_COUNTRIES, marketForCountry } from "@/lib/site/countryMarket";
import { MARKET_CODES, type MarketCode } from "@/lib/site/marketCodes";
import { marketFile } from "@/lib/site/markets";
import { PAGE_SEO, type SeoPageName } from "@/lib/site/pageSeo";

const ROOT = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");
const pageNames = Object.keys(PAGE_SEO) as SeoPageName[];

describe("pays du visiteur → marché", () => {
  it("l'en-tête lu est celui que Vercel ajoute à chaque requête", () => {
    expect(COUNTRY_HEADER).toBe("x-vercel-ip-country");
  });

  it("chaque pays cité sur une page marché mène à son marché, et à lui seul", () => {
    const expected: Record<string, MarketCode> = {
      TN: "tunisia",
      MA: "north-africa", DZ: "north-africa", LY: "north-africa", EG: "north-africa",
      SA: "gulf", AE: "gulf", QA: "gulf", KW: "gulf", BH: "gulf", OM: "gulf",
      JO: "middle-east", LB: "middle-east", IQ: "middle-east", TR: "middle-east",
      FR: "europe", ES: "europe", IT: "europe", PT: "europe", DE: "europe", BE: "europe", GB: "europe", CH: "europe",
      AR: "south-america", CL: "south-america", CO: "south-america", PE: "south-america", UY: "south-america", EC: "south-america", PY: "south-america", BO: "south-america",
    };
    for (const [country, market] of Object.entries(expected)) expect(marketForCountry(country), country).toBe(market);
    const all = MARKET_CODES.flatMap((code) => MARKET_COUNTRIES[code]);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(Object.keys(expected).length);
  });

  it("les codes pays sont ceux que citent les pages marchés (comparaison avec content/site/markets/<code>.json, noms anglais)", () => {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    for (const code of MARKET_CODES) {
      const fromCodes = MARKET_COUNTRIES[code].map((country) => names.of(country)).sort();
      const fromPage = [...marketFile(code).en.countries].sort();
      expect(fromCodes, code).toEqual(fromPage);
    }
  });

  it("majuscules, minuscules et espaces sont acceptés ; pays inconnu, vide ou absent : pas de marché (texte général)", () => {
    expect(marketForCountry("tn")).toBe("tunisia");
    expect(marketForCountry(" ae ")).toBe("gulf");
    for (const country of ["US", "BR", "IL", "CA", "XX", "", "   ", "TUN", null, undefined]) expect(marketForCountry(country), String(country)).toBeNull();
  });
});

describe("premier écran par marché", () => {
  it("six marchés × trois langues : titre, sous-titre et trois garanties", () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        const hero = HOME_HERO_BY_MARKET[lang][code];
        expect(hero.title.length, `${lang}/${code} titre`).toBeGreaterThan(20);
        expect(hero.title.length, `${lang}/${code} titre`).toBeLessThanOrEqual(70);
        expect(hero.subtitle.length, `${lang}/${code} sous-titre`).toBeGreaterThan(80);
        expect(hero.subtitle.length, `${lang}/${code} sous-titre`).toBeLessThanOrEqual(260);
        expect(hero.trust, `${lang}/${code} garanties`).toHaveLength(3);
        for (const item of hero.trust) expect(item.length).toBeGreaterThan(5);
      }
    }
  });

  it("sans marché, c'est le texte général de la langue ; avec un marché, celui du marché", () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const general = HOME_TEXTS[lang];
      expect(homeHero(lang, null)).toEqual({ title: general.title, subtitle: general.subtitle, trust: general.trust });
      expect(homeHero(lang, undefined).title).toBe(general.title);
      for (const code of MARKET_CODES) {
        expect(homeHero(lang, code)).toBe(HOME_HERO_BY_MARKET[lang][code]);
        expect(homeHero(lang, code).title).not.toBe(general.title);
      }
    }
  });

  it("le texte général annonce l'ERP gratuit et en ligne (c'est ce que voient les moteurs de recherche)", () => {
    expect(HOME_TEXTS.fr.title).toMatch(/ERP gratuit/);
    expect(HOME_TEXTS.en.title).toMatch(/Free online ERP/i);
    expect(HOME_TEXTS.es.title).toMatch(/ERP gratuito/);
  });

  it("les six titres d'une langue sont tous différents, et différents du texte général", () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const titles = [HOME_TEXTS[lang].title, ...MARKET_CODES.map((code) => HOME_HERO_BY_MARKET[lang][code].title)];
      expect(new Set(titles).size).toBe(titles.length);
    }
  });

  it("El Fatoora, TEIF et la paie CNSS ne sont dits que pour la Tunisie", () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const tunisia = HOME_HERO_BY_MARKET[lang].tunisia;
      expect(`${tunisia.title} ${tunisia.subtitle}`).toMatch(/Fatoora/);
      expect(tunisia.subtitle).toMatch(/TEIF/);
      expect(`${tunisia.title} ${tunisia.subtitle}`).toMatch(/CNSS/);
      for (const code of MARKET_CODES.filter((other) => other !== "tunisia")) {
        const text = JSON.stringify([HOME_HERO_BY_MARKET[lang][code], HOME_MARKET_CARDS[lang][code], HOME_SEO_BY_MARKET[lang][code]]);
        expect(text, `${lang}/${code}`).not.toMatch(/Fatoora|TEIF|CNSS/);
      }
    }
  });

  it("Tunisie : le titre dit « intelligent, efficace et centralisé » et ne cite plus El Fatoora, la TVA ni la paie CNSS ; le détail reste dans le sous-titre", () => {
    const promise: Record<(typeof SUPPORTED_LANGUAGES)[number], { h1: RegExp; tab: RegExp }> = {
      fr: { h1: /^ERP gratuit pour la Tunisie : intelligent, efficace et centralisé$/, tab: /^ERP gratuit Tunisie : intelligent et centralisé \| Inovexa$/ },
      en: { h1: /^Free ERP for Tunisia: intelligent, efficient and centralized$/, tab: /^Free ERP for Tunisia: intelligent and centralized \| Inovexa$/ },
      es: { h1: /^ERP gratuito para Túnez: inteligente, eficaz y centralizado$/, tab: /^ERP gratuito Túnez: inteligente y centralizado \| Inovexa$/ },
    };
    for (const lang of SUPPORTED_LANGUAGES) {
      const { title, subtitle } = HOME_HERO_BY_MARKET[lang].tunisia;
      const tab = HOME_SEO_BY_MARKET[lang].tunisia.title;
      expect(title, `${lang} h1`).toMatch(promise[lang].h1);
      expect(tab, `${lang} onglet`).toMatch(promise[lang].tab);
      expect(`${title} | ${tab}`, lang).not.toMatch(/Fatoora|TEIF|CNSS|TVA|VAT|IVA/);
      // le détail tunisien reste juste en dessous du titre
      expect(subtitle, `${lang} sous-titre`).toMatch(/Fatoora/);
      expect(subtitle, `${lang} sous-titre`).toMatch(/TEIF/);
      expect(subtitle, `${lang} sous-titre`).toMatch(/CNSS/);
    }
  });

  it("aucun titre (H1 ou onglet) ne contient de sigle : TEIF, CNSS, codes de monnaie, ICE, RUT… sont dans le sous-titre, les garanties et les cartes", () => {
    const acronym = /\b[A-Z]{3,5}\b/g;
    const common = new Set(["ERP", "TVA", "VAT", "IVA"]);
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        for (const title of [HOME_HERO_BY_MARKET[lang][code].title, HOME_SEO_BY_MARKET[lang][code].title]) {
          const found = (title.match(acronym) ?? []).filter((word) => !common.has(word));
          expect(found, `${lang}/${code} : ${title}`).toEqual([]);
        }
      }
    }
  });

  it("chaque titre de marché annonce « ERP gratuit » en premier et nomme la région du visiteur, dans la langue de la page", () => {
    const region: Record<(typeof SUPPORTED_LANGUAGES)[number], Record<MarketCode, RegExp>> = {
      fr: { tunisia: /Tunisie/, "north-africa": /Afrique du Nord/, gulf: /Golfe/, "middle-east": /Moyen-Orient/, europe: /Europe/, "south-america": /Amérique du Sud/ },
      en: { tunisia: /Tunisia/, "north-africa": /North Africa/, gulf: /Gulf/, "middle-east": /Middle East/, europe: /Europe/, "south-america": /South America/ },
      es: { tunisia: /Túnez/, "north-africa": /norte de África/, gulf: /Golfo/, "middle-east": /Oriente Medio/, europe: /Europa/, "south-america": /Sudamérica/ },
    };
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        for (const title of [HOME_HERO_BY_MARKET[lang][code].title, HOME_SEO_BY_MARKET[lang][code].title]) {
          expect(title, `${lang}/${code}`).toMatch(/^(ERP gratuit|Free ERP|ERP gratuito)\b/);
          expect(title, `${lang}/${code}`).toMatch(region[lang][code]);
        }
      }
    }
  });

  it("aucune promesse que l'ERP ne tient pas : ni arabe, ni ZATCA, ni portugais, ni e-facturation hors Tunisie", () => {
    const notPromised = /zatca|\barabe\b|\barabic\b|\bárabe\b|portugais|portuguese|portugués|e-?factur|e-?invoic|factura(?:ción)? electrónica|facturation électronique|electronic invoic/i;
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        const text = JSON.stringify([HOME_HERO_BY_MARKET[lang][code], HOME_MARKET_CARDS[lang][code], HOME_SEO_BY_MARKET[lang][code]]);
        expect(text, `${lang}/${code}`).not.toMatch(notPromised);
      }
      const general = JSON.stringify([HOME_TEXTS[lang].title, HOME_TEXTS[lang].subtitle, HOME_TEXTS[lang].trust, HOME_SEO[lang]]);
      expect(general, `${lang}/général`).not.toMatch(notPromised);
    }
  });

  it("chaque sigle cité (TEIF, CNSS, SAR, ICE, RUT…) figure sur la page du même marché : rien d'inventé", () => {
    const acronym = /\b[A-Z]{3,5}\b/g;
    // Mots en majuscules qui ne sont pas des faits propres à un marché (nom du produit, mots courants dans les trois langues).
    const common = new Set(["ERP", "TVA", "VAT", "IVA"]);
    for (const code of MARKET_CODES) {
      const page = JSON.stringify(marketFile(code));
      for (const lang of SUPPORTED_LANGUAGES) {
        const texts = [
          HOME_HERO_BY_MARKET[lang][code].title,
          HOME_HERO_BY_MARKET[lang][code].subtitle,
          ...HOME_HERO_BY_MARKET[lang][code].trust,
          HOME_MARKET_CARDS[lang][code].pitch,
          HOME_SEO_BY_MARKET[lang][code].title,
          HOME_SEO_BY_MARKET[lang][code].description,
        ];
        for (const text of texts) {
          for (const word of text.match(acronym) ?? []) {
            if (common.has(word)) continue;
            expect(page, `${lang}/${code} : « ${word} » absent de la page marché`).toContain(word);
          }
        }
      }
    }
  });
});

describe("titre et description par marché", () => {
  it("titre de 60 caractères au plus, description de 110 à 160, comme sur les autres pages", () => {
    const problems: string[] = [];
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        const { title, description } = HOME_SEO_BY_MARKET[lang][code];
        if (title.length > 60 || title.length < 20) problems.push(`${lang}/${code} titre ${title.length}`);
        if (description.length < 110 || description.length > 160) problems.push(`${lang}/${code} description ${description.length}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("aucun doublon : entre marchés, avec le texte général, avec les autres pages et avec les pages marchés", () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const titles = [
        HOME_SEO[lang].title,
        ...MARKET_CODES.map((code) => HOME_SEO_BY_MARKET[lang][code].title),
        ...pageNames.map((name) => PAGE_SEO[name][lang].title),
        ...MARKET_CODES.map((code) => marketFile(code)[lang].seoTitle),
      ];
      const descriptions = [
        HOME_SEO[lang].description,
        ...MARKET_CODES.map((code) => HOME_SEO_BY_MARKET[lang][code].description),
        ...pageNames.map((name) => PAGE_SEO[name][lang].description),
        ...MARKET_CODES.map((code) => marketFile(code)[lang].seoDescription),
      ];
      expect(new Set(titles).size, `${lang} titres`).toBe(titles.length);
      expect(new Set(descriptions).size, `${lang} descriptions`).toBe(descriptions.length);
    }
  });

  it("sans marché : le texte général ; avec un marché : celui du marché, dans la langue Open Graph de la page", () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(homeSeo(lang, null)).toBe(HOME_SEO[lang]);
      for (const code of MARKET_CODES) {
        const seo = homeSeo(lang, code);
        expect(seo.title).toBe(HOME_SEO_BY_MARKET[lang][code].title);
        expect(seo.description).toBe(HOME_SEO_BY_MARKET[lang][code].description);
        expect(seo.locale).toBe(HOME_SEO[lang].locale);
      }
    }
  });
});

describe("page d'accueil : plus de point vert, une carte par marché", () => {
  const page = read("components/home/HomePage.tsx");

  it("le point vert et le texte qui l'accompagne ont disparu (code, styles, textes des trois langues)", () => {
    expect(page).not.toMatch(/hp-live-dot|hp-badge|hpPing|text\.badge/);
    for (const lang of SUPPORTED_LANGUAGES) expect(Object.keys(HOME_TEXTS[lang])).not.toContain("badge");
    expect(read("components/home/homeTexts.ts")).not.toMatch(/IA intégrée · 100|built-in AI|IA integrada · /);
  });

  it("le premier écran lit le texte du marché ; le titre est le H1 unique de la page", () => {
    expect(page).toContain("homeHero(lang, market)");
    expect(page).toMatch(/<h1 id="hp-title" className="hp-slide hp-title">\{hero\.title\}<\/h1>/);
    expect(page).toContain("{hero.subtitle}");
    expect(page).toContain("hero.trust.map");
    expect(page.match(/<h1\b/g)).toHaveLength(1);
  });

  it("la section « Votre marché » a une carte par page marché, vers /markets/<code>, et un lien vers /markets", () => {
    expect(page).toContain("MARKET_CODES.map");
    expect(page).toContain("to(`/markets/${code}`)");
    expect(page).toContain('to("/markets")');
    for (const lang of SUPPORTED_LANGUAGES) {
      const section = HOME_TEXTS[lang].markets;
      for (const value of Object.values(section)) expect(value.length).toBeGreaterThan(3);
      for (const code of MARKET_CODES) {
        const card = HOME_MARKET_CARDS[lang][code];
        expect(card.countries.length).toBeGreaterThan(3);
        expect(card.pitch.length).toBeGreaterThan(40);
        expect(card.pitch.length).toBeLessThanOrEqual(150);
      }
    }
  });

  it("le serveur lit le pays dans l'en-tête de Vercel et le passe à la page, sans rien enregistrer", () => {
    const server = read("app/page.tsx");
    expect(server).toContain("COUNTRY_HEADER");
    expect(server).toContain("marketForCountry");
    expect(server).toContain("<HomePage market={market} />");
    expect(server).toContain("homeSeo(lang, await visitorMarket())");
    expect(server).not.toMatch(/cookies\(\)|set\(|localStorage|document\.cookie/);
  });
});
