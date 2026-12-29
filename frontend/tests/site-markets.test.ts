// Pages « marché » (/markets, /markets/<région>) : six régions × trois langues, contenu honnête (aucune promesse inventée ; le bloc « ce que l'ERP ne fait pas
// encore » n'existe plus, les limites utiles restent dites dans l'introduction et les questions fréquentes, jamais dans le résumé ni la description Google),
// titres et descriptions dans les limites.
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
/** Une devise par société : dit dans les questions fréquentes de chaque région (« pas de taux de change »). */
const NO_EXCHANGE: Record<Lang, RegExp> = { fr: /taux de change/i, en: /exchange rates/i, es: /tipos de cambio/i };
/** L'e-facturation officielle n'existe que pour la Tunisie : chaque autre région le dit dans ses questions fréquentes. */
const E_INVOICING: Record<Lang, RegExp> = { fr: /factur\S* électronique|e-factur|e-Fatura|ZATCA/i, en: /e-?invoic|electronic invoic|e-Fatura|ZATCA/i, es: /factur\S* electrónica|e-factur|ZATCA/i };
/** « PDF en français, en anglais ou en espagnol » : la fonction existe (réglage par société), chaque région la dit dans « ce que vous pouvez faire ». */
const PDF_LANGUAGES: Record<Lang, RegExp> = { fr: /PDF en (?:français|anglais|espagnol)/, en: /PDF in (?:French|English|Spanish)/, es: /PDF en (?:francés|inglés|español)/ };
/** Le bloc retiré (et les anciens libellés français des PDF) ne doivent revenir dans aucune page. */
const REMOVED = [/ne fait pas encore|does not do yet|todavía no hace/i, /libellés[^.]{0,40}en français|french labels|labels are in french|etiquetas[^.]{0,40}en francés/i];
/** Formules de limite (« sans arabe », « No ZATCA », « à vérifier »…) : retirées du résumé (cartes de /markets et de la page Produits) et de la description Google
 *  à la demande du propriétaire du produit (29/12/2026). Elles restent dites dans l'introduction (lead) et dans les questions fréquentes. */
const LIMIT_WORDING: Record<Lang, RegExp> = {
  fr: /\bsans (?:interface|arabe|turc|portugais|paie|e-?factur\S*|facturation|ZATCA)|ni ZATCA|à vérifier|pour le moment/i,
  en: /\bno (?:arabic|portuguese|turkish|european|local|zatca|payroll)|\bwithout (?:payroll|arabic|local)|check (?:first|before)|\bnot yet\b|\bfor now\b|on screen yet/i,
  es: /\bsin (?:interfaz|árabe|turco|portugués|nómina|e-?factura|facturación|ZATCA)|ni ZATCA|compruébelo|por ahora|todavía no/i,
};
/** La limite principale que l'introduction de chaque région continue de dire (la région « north-africa » n'en a pas : elle dit seulement ce qui ne s'applique pas). */
const LEAD_LIMIT: Record<string, RegExp> = { gulf: /ZATCA/, 'middle-east': /arabic|arabe|árabe/i, europe: /e-?invoic|électronique|electrónica/i, 'south-america': /portug/i };

/** Texte brut d'un bloc de page (chaînes, blocs `{ c }` ou `{ items }` imbriqués). */
function plain(node: unknown): string {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(plain).join('');
  if (node && typeof node === 'object') {
    const record = node as { c?: unknown; items?: unknown };
    return plain(record.c ?? record.items ?? '');
  }
  return '';
}

/** Les cartes « marché » d'une page de contenu : tout objet qui a une adresse /markets/<code> et un corps. */
function marketCards(node: unknown, found: Array<{ href: string; body: unknown[] }> = []): Array<{ href: string; body: unknown[] }> {
  if (Array.isArray(node)) node.forEach((child) => marketCards(child, found));
  else if (node && typeof node === 'object') {
    const record = node as { href?: unknown; body?: unknown };
    if (typeof record.href === 'string' && /^\/markets\/[a-z-]+$/.test(record.href) && Array.isArray(record.body)) found.push({ href: record.href, body: record.body });
    Object.values(node).forEach((child) => marketCards(child, found));
  }
  return found;
}
const THREE_DECIMALS = ['TND', 'KWD', 'BHD', 'OMR', 'JOD', 'IQD', 'LYD'];
const THREE_WORD: Record<Lang, RegExp> = { fr: /trois d[ée]cimales/i, en: /three decimals/i, es: /tres decimales/i };
/** Promesses qu'aucune page ne doit faire : chiffre inventé, certification, e-facturation étrangère « gérée »… */
const BANNED = [/\b340\b/, /11 (?:modules|módulos)/i, /ISO ?27001/i, /SOC ?2/i, /real[- ]time exchange|taux de change en temps réel|tipos de cambio en tiempo real/i, /ZATCA[- ]compliant|conforme à ZATCA|compatible con ZATCA/i, /testimonial|témoignage|testimonio/i];

/** Tous les textes affirmatifs d'une langue (les QUESTIONS des FAQ sont exclues : « est-il conforme à ZATCA ? » est une question, dont la réponse est « non »). */
function allText(lang: Lang): string {
  return MARKET_CODES.map((code) => {
    const text = marketText(code, lang);
    return [text.name, text.summary, text.seoTitle, text.seoDescription, text.h1, text.lead, ...text.setup.flatMap((row) => [row.label, row.value]), ...text.can, ...text.faq.map((item) => item.a)].join('\n');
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
        expect(text.can.length, where).toBeGreaterThanOrEqual(5);
        expect(text.faq.length, where).toBeGreaterThanOrEqual(5);
        for (const item of text.faq) expect(item.q.length > 10 && item.a.length > 30, where).toBe(true);
        for (const item of text.can) expect(item.length, where).toBeGreaterThan(30);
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

  it('le bloc « ce que l\'ERP ne fait pas encore » est retiré pour de bon : ni champ de contenu, ni titre, ni composant, ni style', () => {
    for (const code of MARKET_CODES) {
      const raw = fs.readFileSync(path.join(__dirname, '..', 'content', 'site', 'markets', `${code}.json`), 'utf8');
      expect(raw, code).not.toMatch(/"cannot"/);
      for (const lang of SUPPORTED_LANGUAGES) expect(Object.keys(marketText(code, lang)), `${code}/${lang}`).not.toContain('cannot');
    }
    for (const lang of SUPPORTED_LANGUAGES) {
      const keys = Object.keys(MARKET_TEXTS[lang]);
      expect(keys).not.toContain('cannotTitle');
      expect(keys).not.toContain('cannotLead');
      const hub = MARKET_TEXTS[lang];
      for (const text of [hub.hubLead, hub.hubSeoDescription, ...hub.hubHonest]) expect(text, lang).not.toMatch(/pas encore|not yet|todavía no/i);
    }
    const component = fs.readFileSync(path.join(__dirname, '..', 'app', '(site)', 'markets', '[market]', 'page.tsx'), 'utf8');
    expect(component).not.toMatch(/\bcannot\b|st-limits|id="limites"|cannotTitle|cannotLead/);
    const css = fs.readFileSync(path.join(__dirname, '..', 'app', '(site)', 'site.css'), 'utf8');
    expect(css).not.toMatch(/st-limits|st-market-col-limits/);
  });

  it('aucun texte du site ne retombe sur les anciennes formules (« ne fait pas encore », libellés des PDF en français)', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const everything = `${allText(lang)}\n${JSON.stringify(MARKET_TEXTS[lang])}`;
      for (const removed of REMOVED) expect(everything, `${lang} ${removed}`).not.toMatch(removed);
    }
  });

  it('les limites utiles restent dites dans les questions fréquentes : une devise par société, pas d\'e-facturation hors Tunisie, ZATCA cité comme NON géré', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        const faq = marketText(code, lang).faq;
        expect(faq.map((item) => item.a).join('\n'), `${code}/${lang} devise`).toMatch(NO_EXCHANGE[lang]);
        if (code !== 'tunisia') expect(faq.map((item) => `${item.q}\n${item.a}`).join('\n'), `${code}/${lang} e-facturation`).toMatch(E_INVOICING[lang]);
        // aucune région hors Tunisie ne promet la paie (ni la sienne propre) dans « ce que vous pouvez faire »
        if (code !== 'tunisia') expect(marketText(code, lang).can.join('\n'), `${code}/${lang} paie`).not.toMatch(SEARCH[lang]);
      }
      // Golfe : ZATCA est cité comme NON géré (jamais comme géré)
      const gulf = marketText('gulf', lang);
      expect(gulf.faq[0].q).toMatch(/ZATCA/);
      expect(gulf.faq[0].a).toMatch(/^(Non|No)\b/);
      // Tunisie : la signature et l'envoi à TTN restent à faire sur la plateforme d'El Fatoora
      expect(marketText('tunisia', lang).faq.map((item) => item.a).join('\n')).toMatch(/TTN|El Fatoora/);
      // Tunisie : pas d'interface en arabe, dit en toutes lettres
      expect(marketText('tunisia', lang).faq.map((item) => item.q).join('\n')).toMatch(/arabe|Arabic|árabe/i);
    }
  });

  it('résumé (cartes) et description Google restent positifs : aucune formule de limite, dans aucune région ni aucune langue', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        const text = marketText(code, lang);
        expect(text.summary, `${code}/${lang} résumé`).not.toMatch(LIMIT_WORDING[lang]);
        expect(text.seoDescription, `${code}/${lang} description`).not.toMatch(LIMIT_WORDING[lang]);
      }
    }
  });

  it('l\'introduction de chaque région garde sa limite principale (ZATCA, arabe, e-facturation européenne, portugais) : rien n\'est caché', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const [code, limit] of Object.entries(LEAD_LIMIT)) {
        expect(marketText(code as (typeof MARKET_CODES)[number], lang).lead, `${code}/${lang} introduction`).toMatch(limit);
      }
    }
  });

  it('la page Produits recopie les pays et le résumé de chaque région à l\'identique : les deux fichiers se tiennent à jour ensemble', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const page = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'site', 'pages', `products.${lang}.json`), 'utf8'));
      const cards = marketCards(page);
      expect(cards.map((card) => card.href).sort(), `${lang} cartes`).toEqual(MARKET_CODES.map((code) => `/markets/${code}`).sort());
      for (const code of MARKET_CODES) {
        const card = cards.find((item) => item.href === `/markets/${code}`);
        const text = marketText(code, lang);
        expect(plain(card?.body[0]), `${lang} ${code} pays`).toBe(text.countries.join(', '));
        expect(plain(card?.body[1]), `${lang} ${code} résumé`).toBe(text.summary);
      }
    }
  });

  it('PDF en français, en anglais ou en espagnol : chaque région le dit dans « ce que vous pouvez faire » et dans la ligne des langues', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of MARKET_CODES) {
        const text = marketText(code, lang);
        expect(text.can.some((item) => PDF_LANGUAGES[lang].test(item)), `${code}/${lang} can`).toBe(true);
        expect(text.setup[3].value, `${code}/${lang} langues`).toMatch(/PDF/);
      }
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
      expect(txt.hubHonest[2]).toMatch(/PDF/);
    }
    expect(new Set(SUPPORTED_LANGUAGES.map((lang) => MARKET_TEXTS[lang].hubSeoTitle)).size).toBe(3);
  });
});
