// Pages « marché » (/markets, /markets/<région>) : six régions × trois langues, contenu honnête (limites écrites), titres et descriptions dans les limites.
// Les faits (décimales, devises, taux) sont vérifiés contre docs/INTERNATIONAL.md ; les éditions et les articles cités existent vraiment.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import postsIndex from '@/content/site/posts/index.json';
import { EDITIONS } from '@/lib/editions';
import { SUPPORTED_LANGUAGES, type Lang } from '@/lib/i18n';
import { isMissingSitePage } from '@/lib/site/knownPaths';
import { MARKET_CODES, MARKET_NAMES, MARKET_TEXTS, isMarketCode, marketFile, marketHref, marketLinks, marketPage, marketText } from '@/lib/site/markets';
import { isPublicPath, localizeHref, postLangFromSlug, postPath, switchLanguagePath } from '@/lib/site/paths';

const SEARCH: Record<Lang, RegExp> = { fr: /paie/i, en: /payroll/i, es: /nómina/i };
const ONE_CURRENCY: Record<Lang, RegExp> = { fr: /une seule devise/i, en: /single currency/i, es: /una sola moneda/i };
const THREE_DECIMALS = ['TND', 'KWD', 'BHD', 'OMR', 'JOD', 'IQD', 'LYD'];
const THREE_WORD: Record<Lang, RegExp> = { fr: /trois d[ée]cimales/i, en: /three decimals/i, es: /tres decimales/i };
/** Promesses qu'aucune page ne doit faire : chiffre inventé, certification, e-facturation étrangère « gérée »… */
const BANNED = [/\b340\b/, /11 (?:modules|módulos)/i, /ISO ?27001/i, /SOC ?2/i, /real[- ]time exchange|taux de change en temps réel|tipos de cambio en tiempo real/i, /ZATCA[- ]compliant|conforme à ZATCA|compatible con ZATCA/i, /testimonial|témoignage|testimonio/i];

/** Tous les textes affirmatifs d'une langue (les QUESTIONS des FAQ sont exclues : « est-il conforme à ZATCA ? » est une question, dont la réponse est « non »). */
function allText(lang: Lang): string {
  return MARKET_CODES.map((code) => {
    const text = marketText(code, lang);
    return [text.name, text.summary, text.seoTitle, text.seoDescription, text.h1, text.lead, ...text.setup.flatMap((row) => [row.label, row.value]), ...text.can, ...text.cannot, ...text.faq.map((item) => item.a)].join('\n');
  }).join('\n');
}

describe('pages marché : les six régions', () => {
  it('six codes, noms courts identiques dans le code léger (marketCodes) et dans les fichiers de contenu', () => {
    expect([...MARKET_CODES]).toEqual(['tunisia', 'north-africa', 'gulf', 'middle-east', 'europe', 'south-america']);
    for (const code of MARKET_CODES) {
      expect(isMarketCode(code)).toBe(true);
      expect(marketFile(code).code).toBe(code);
      for (const lang of SUPPORTED_LANGUAGES) expect(marketText(code, lang).name, `${code}/${lang}`).toBe(MARKET_NAMES[code][lang]);
    }
    expect(isMarketCode('xyz')).toBe(false);
    expect(isMarketCode('Gulf')).toBe(false);
    expect(marketPage('xyz', 'fr')).toBeNull();
  });

  it('chaque fichier : devises sur trois lettres, éditions du catalogue, articles du blog qui existent', () => {
    const bases = new Set((postsIndex as unknown as Array<{ base: string }>).map((post) => post.base));
    for (const code of MARKET_CODES) {
      const file = marketFile(code);
      expect(file.currencies.length).toBeGreaterThan(0);
      for (const currency of file.currencies) expect(currency, code).toMatch(/^[A-Z]{3}$/);
      expect(file.sectors.length, code).toBeGreaterThanOrEqual(5);
      expect(new Set(file.sectors).size).toBe(file.sectors.length);
      for (const sector of file.sectors) expect(EDITIONS[sector], `${code} → édition ${sector}`).toBeDefined();
      for (const base of file.articles) expect(bases.has(base), `${code} → article ${base}`).toBe(true);
    }
  });

  it('titres ≤ 60 caractères, descriptions de 110 à 160, textes complets dans les trois langues', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        const text = marketText(code, lang);
        const where = `${code}/${lang}`;
        expect(text.seoTitle.length, `${where} titre`).toBeLessThanOrEqual(60);
        expect(text.seoTitle.length, `${where} titre`).toBeGreaterThan(25);
        expect(text.seoDescription.length, `${where} description`).toBeGreaterThanOrEqual(110);
        expect(text.seoDescription.length, `${where} description`).toBeLessThanOrEqual(160);
        expect(text.summary.length, `${where} résumé`).toBeGreaterThan(60);
        expect(text.summary.length, `${where} résumé`).toBeLessThanOrEqual(200);
        expect(text.h1.length).toBeGreaterThan(20);
        expect(text.lead.length, `${where} introduction`).toBeGreaterThan(200);
        expect(text.countries.length).toBeGreaterThanOrEqual(1);
        expect(text.setup).toHaveLength(4);
        expect(new Set(text.setup.map((row) => row.label)).size).toBe(4);
        for (const row of text.setup) expect(row.label.length > 2 && row.value.length > 10, where).toBe(true);
        expect(text.can.length, where).toBeGreaterThanOrEqual(4);
        expect(text.cannot.length, where).toBeGreaterThanOrEqual(3);
        expect(text.faq.length, where).toBeGreaterThanOrEqual(4);
        for (const item of text.faq) expect(item.q.length > 10 && item.a.length > 30, where).toBe(true);
        for (const item of [...text.can, ...text.cannot]) expect(item.length, where).toBeGreaterThan(30);
      }
    }
  });

  it('chaque page est unique : titres, descriptions, introductions et réponses ne se répètent pas d\'une région à l\'autre', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const texts = MARKET_CODES.map((code) => marketText(code, lang));
      for (const pick of [(t: (typeof texts)[number]) => t.seoTitle, (t: (typeof texts)[number]) => t.seoDescription, (t: (typeof texts)[number]) => t.h1, (t: (typeof texts)[number]) => t.lead, (t: (typeof texts)[number]) => t.summary]) {
        expect(new Set(texts.map(pick)).size, lang).toBe(texts.length);
      }
      const answers = texts.flatMap((t) => t.faq.map((item) => item.a));
      expect(new Set(answers).size, `${lang} réponses`).toBe(answers.length);
      const questions = texts.flatMap((t) => t.faq.map((item) => item.q));
      // une même question peut revenir (« est-ce gratuit ? ») mais jamais avec la même réponse (vérifié ci-dessus)
      expect(questions.length).toBe(answers.length);
    }
  });

  it('limites dites sans détour : une seule devise par société, pas de paie hors Tunisie, pas d\'e-facturation étrangère promise', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        const text = marketText(code, lang);
        const limits = text.cannot.join('\n');
        expect(limits, `${code}/${lang}`).toMatch(ONE_CURRENCY[lang]);
        if (code !== 'tunisia') expect(limits, `${code}/${lang} paie`).toMatch(SEARCH[lang]);
      }
      // Golfe : ZATCA est cité comme NON géré (jamais comme géré)
      const gulf = marketText('gulf', lang);
      expect(gulf.cannot.join('\n')).toMatch(/ZATCA/);
      expect(gulf.faq[0].a).toMatch(/^(Non|No)\b/);
      // Tunisie : la signature et l'envoi à TTN restent à faire sur la plateforme d'El Fatoora
      expect(marketText('tunisia', lang).cannot.join('\n')).toMatch(/TTN|El Fatoora/);
    }
  });

  it('aucune promesse inventée (chiffres de clients, certifications, taux de change, conformité ZATCA) dans aucune langue', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const text = allText(lang);
      for (const banned of BANNED) expect(text, `${lang} ${banned}`).not.toMatch(banned);
    }
  });

  it('décimales : toute devise à trois décimales de la région est dite « trois décimales » dans la ligne Devise', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        const file = marketFile(code);
        const row = file[lang].setup[0].value;
        if (file.currencies.some((currency) => THREE_DECIMALS.includes(currency))) expect(row, `${code}/${lang}`).toMatch(THREE_WORD[lang]);
      }
    }
  });

  it('décimales : les devises à trois décimales citées sont celles de docs/INTERNATIONAL.md', () => {
    const docs = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'INTERNATIONAL.md'), 'utf8');
    const line = /3 décimales : ([A-Z, ]+);/.exec(docs);
    expect(line, 'docs/INTERNATIONAL.md : ligne « 3 décimales »').not.toBeNull();
    expect((line as RegExpExecArray)[1].split(',').map((item) => item.trim()).sort()).toEqual([...THREE_DECIMALS].sort());
  });

  it('TVA du Golfe : taux cités à titre d\'exemple, toujours « à valider » avec le conseil fiscal', () => {
    const validate: Record<Lang, RegExp> = { fr: /valider/i, en: /checked/i, es: /validar/i };
    for (const lang of SUPPORTED_LANGUAGES) {
      const vat = marketText('gulf', lang).setup[1].value;
      expect(vat).toMatch(validate[lang]);
      expect(vat).toMatch(/15 ?%/);
    }
  });
});

describe('pages marché : adresses, liens, articles', () => {
  it('une adresse par langue : /markets/<région>, /en/markets/<région>, /es/markets/<région>', () => {
    for (const code of MARKET_CODES) {
      expect(marketHref(code, 'fr')).toBe(`/markets/${code}`);
      expect(marketHref(code, 'en')).toBe(`/en/markets/${code}`);
      expect(marketHref(code, 'es')).toBe(`/es/markets/${code}`);
      expect(isPublicPath(`/markets/${code}`)).toBe(true);
      expect(localizeHref(`/markets/${code}`, 'en')).toBe(`/en/markets/${code}`);
      expect(switchLanguagePath(`/en/markets/${code}`, 'es')).toBe(`/es/markets/${code}`);
    }
    expect(isPublicPath('/markets')).toBe(true);
    expect(switchLanguagePath('/es/markets', 'fr')).toBe('/markets');
  });

  it('une adresse de région inconnue reçoit un vrai 404 (proxy), les six régions non', () => {
    for (const code of MARKET_CODES) {
      expect(isMissingSitePage(`/markets/${code}`)).toBe(false);
      expect(isMissingSitePage(`/en/markets/${code}`)).toBe(false);
      expect(isMissingSitePage(`/es/markets/${code}`)).toBe(false);
    }
    expect(isMissingSitePage('/markets/xyz')).toBe(true);
    expect(isMissingSitePage('/en/markets/xyz')).toBe(true);
    expect(isMissingSitePage('/markets')).toBe(false);
    expect(isMissingSitePage('/markets/tunisia/extra')).toBe(false);
  });

  it('marketPage : éditions localisées, « autres régions » sans la région elle-même, articles seulement dans la langue de la page', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        const page = marketPage(code, lang)!;
        expect(page.code).toBe(code);
        expect(page.sectors.length).toBe(marketFile(code).sectors.length);
        for (const sector of page.sectors) {
          expect(sector.href).toBe(lang === 'fr' ? `/sectors/${sector.code}` : `/${lang}/sectors/${sector.code}`);
          expect(sector.name.length).toBeGreaterThan(5);
          expect(sector.tagline.length).toBeGreaterThan(5);
        }
        expect(page.others).toHaveLength(5);
        expect(page.others.map((other) => other.code)).not.toContain(code);
        for (const article of page.articles) {
          expect(postLangFromSlug(article.slug), `${code}/${lang} ${article.slug}`).toBe(lang);
          expect(article.href).toBe(postPath(article.slug));
        }
      }
    }
    // la Tunisie et l'Europe ont des articles dans les trois langues (comparatifs « top ERP » par pays)
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(marketPage('tunisia', lang)!.articles.length).toBeGreaterThanOrEqual(1);
      expect(marketPage('europe', lang)!.articles.length).toBe(3);
    }
  });

  it('marketLinks : six liens, ou cinq sans la région exclue', () => {
    expect(marketLinks('fr')).toHaveLength(6);
    expect(marketLinks('en', 'gulf')).toHaveLength(5);
    expect(marketLinks('es').map((link) => link.href)).toEqual(MARKET_CODES.map((code) => `/es/markets/${code}`));
  });

  it('index des régions : titre ≤ 60, description de 110 à 160, quatre vérités valables partout', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const txt = MARKET_TEXTS[lang];
      expect(txt.hubSeoTitle.length).toBeLessThanOrEqual(60);
      expect(txt.hubSeoDescription.length).toBeGreaterThanOrEqual(110);
      expect(txt.hubSeoDescription.length).toBeLessThanOrEqual(160);
      expect(txt.hubHonest).toHaveLength(4);
      expect(txt.hubHonest.join(' ')).toMatch(/une société = une devise|one company = one currency|una empresa = una moneda/i);
    }
    expect(new Set(SUPPORTED_LANGUAGES.map((lang) => MARKET_TEXTS[lang].hubSeoTitle)).size).toBe(3);
  });
});
