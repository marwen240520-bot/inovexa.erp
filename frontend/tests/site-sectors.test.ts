import { describe, expect, it } from 'vitest';
import { SECTORS, pick } from '@/lib/catalog';
import { editionModules, editionName } from '@/lib/editions';
import { SUPPORTED_LANGUAGES } from '@/lib/i18n';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EDITION_TEXTS } from '@/lib/editions';
import { SECTOR_CODES, SECTOR_TEXTS, badgeLabels, fitDescription, fitTitle, freeIncluded, isSectorCode, sectorPage } from '@/lib/site/sectorPages';
import * as audit from '../scripts/seo-audit-core.mjs';

describe('pages secteur (/sectors/<code>) : un contenu réel par édition', () => {
  it('les 19 éditions du catalogue ont chacune une page, dans l\'ordre du catalogue', () => {
    expect(SECTOR_CODES).toHaveLength(19);
    expect(new Set(SECTOR_CODES).size).toBe(19);
    expect([...SECTOR_CODES].sort()).toEqual(SECTORS.map((sector) => sector.code).sort());
    expect(SECTOR_CODES[0]).toBe('commerce');
    expect(isSectorCode('commerce')).toBe(true);
    expect(isSectorCode('inconnu')).toBe(false);
    expect(isSectorCode('Commerce')).toBe(false);
    expect(sectorPage('inconnu', 'fr')).toBeNull();
  });

  it('chaque page, chaque langue : nom, accroche, modules métier et de gestion issus du catalogue', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of SECTOR_CODES) {
        const page = sectorPage(code, lang)!;
        const sector = SECTORS.find((item) => item.code === code)!;
        expect(page.name, `${code}/${lang}`).toBe(editionName(code, lang, pick(sector.name, lang)));
        expect(page.name.length).toBeGreaterThan(3);
        expect(page.tagline.length).toBeGreaterThan(5);
        expect(page.desc).toBe(pick(sector.desc, lang));
        expect(page.modules).toEqual(editionModules(code, lang));
        // tous les modules du secteur dans le catalogue de gestion sont décrits, sans doublon
        const coreCodes = page.coreGroups.flatMap((group) => group.modules.map((entry) => entry.code));
        expect(new Set(coreCodes).size).toBe(coreCodes.length);
        expect([...coreCodes].sort()).toEqual([...sector.modules].sort());
        for (const group of page.coreGroups) for (const entry of group.modules) expect(entry.label.length > 1 && entry.desc.length > 10).toBe(true);
      }
    }
  });

  it('titre de 60 caractères au plus et description de 110 à 160 pour chaque page et chaque langue', () => {
    const problems: string[] = [];
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of SECTOR_CODES) {
        const page = sectorPage(code, lang)!;
        if (page.seoTitle.length > 60) problems.push(`${code}/${lang} titre ${page.seoTitle.length} « ${page.seoTitle} »`);
        if (page.seoDescription.length < 110 || page.seoDescription.length > 160) problems.push(`${code}/${lang} description ${page.seoDescription.length}`);
      }
      const hub = SECTOR_TEXTS[lang];
      if (hub.hubSeoTitle.length > 60) problems.push(`hub/${lang} titre ${hub.hubSeoTitle.length}`);
      if (hub.hubSeoDescription.length < 110 || hub.hubSeoDescription.length > 160) problems.push(`hub/${lang} description ${hub.hubSeoDescription.length}`);
    }
    expect(problems).toEqual([]);
  });

  it('titres et descriptions tous différents dans une langue (pas de contenu dupliqué)', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const pages = SECTOR_CODES.map((code) => sectorPage(code, lang)!);
      expect(new Set(pages.map((page) => page.seoTitle)).size).toBe(pages.length);
      expect(new Set(pages.map((page) => page.seoDescription)).size).toBe(pages.length);
    }
  });

  it('questions fréquentes : uniquement ce que le site affirme déjà (gratuit, en ligne, modules réglables), et la liste des vrais modules', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of SECTOR_CODES) {
        const page = sectorPage(code, lang)!;
        expect(page.faq.length).toBeGreaterThanOrEqual(3);
        for (const item of page.faq) expect(item.q.length > 10 && item.a.length > 20, `${code}/${lang}`).toBe(true);
        // les questions propres au secteur (v16) passent en premier ; la question « gratuit ? » du catalogue cite toujours le nom de l'édition
        expect(page.faq.some((item) => item.q.includes(page.name)), `${code}/${lang}`).toBe(true);
        // la réponse sur les modules les énumère tous
        const modulesAnswer = page.faq.find((item) => item.q === SECTOR_TEXTS[lang].faq.modules.q(page.name));
        if (page.modules.length > 0) for (const entry of page.modules) expect(modulesAnswer?.a).toContain(entry.label);
        // pas de chiffre ni de promesse inventés : aucun pourcentage hors « 100 % en ligne », aucun prix
        const text = page.faq.map((item) => item.a).join(' ');
        expect(text.replace(/100\s?%/g, '')).not.toMatch(/\d+\s?%|€|\$|DT|TND/);
      }
    }
  });

  it('éditions voisines : 4 autres éditions, sans doublon ni l\'édition elle-même', () => {
    for (const code of SECTOR_CODES) {
      const page = sectorPage(code, 'fr')!;
      expect(page.related).toHaveLength(4);
      const codes = page.related.map((item) => item.code);
      expect(new Set(codes).size).toBe(4);
      expect(codes).not.toContain(code);
      for (const code of codes) expect(isSectorCode(code)).toBe(true);
    }
  });

  it('ce qui est inclus partout : la liste du catalogue, dans la langue', () => {
    expect(freeIncluded('fr')).toHaveLength(6);
    expect(freeIncluded('fr')[0]).toContain('Tous les modules');
    expect(freeIncluded('en')).toHaveLength(6);
    expect(freeIncluded('es')).toHaveLength(6);
  });

  it('fitDescription : 110 à 160 caractères, coupe à la limite d\'un mot sans dépasser', () => {
    expect(fitDescription(['a'.repeat(50), 'b'.repeat(50), 'c'.repeat(50)]).length).toBeLessThanOrEqual(160);
    const long = fitDescription([`${'mot '.repeat(80)}`.trim(), 'suite']);
    expect(long.length).toBeLessThanOrEqual(160);
    expect(long.endsWith('…')).toBe(true);
    const full = fitDescription(['Première phrase assez longue pour compter : elle fait déjà plus de soixante caractères ensemble.', 'Deuxième phrase courte.', 'Troisième phrase qui ne tiendra sans doute pas dans la limite des cent soixante caractères au total.']);
    expect(full.length).toBeGreaterThanOrEqual(110);
    expect(full.length).toBeLessThanOrEqual(160);
  });

  it("fitTitle : le premier suffixe qui tient en 60 caractères, sinon le nom seul, sinon le nom coupé", () => {
    expect(fitTitle('Commerce', ['ERP gratuit, 100 % en ligne', 'ERP gratuit'])).toBe('Commerce | ERP gratuit, 100 % en ligne');
    expect(fitTitle('Inovexa ERP Gros et Distribution', ['ERP gratuit, 100 % en ligne', 'ERP gratuit'])).toBe('Inovexa ERP Gros et Distribution | ERP gratuit');
    expect(fitTitle('N'.repeat(55), ['suffixe long', 'court'])).toBe('N'.repeat(55));
    const cut = fitTitle('mot '.repeat(30).trim(), ['suffixe']);
    expect(cut.length).toBeLessThanOrEqual(60);
    expect(cut.endsWith('…')).toBe(true);
  });
});

// ───────── Ressemblance entre pages de secteur ─────────
// L'audit SEO (`npm run seo:audit`, règle « contenu-tres-semblable ») signale deux pages d'un même type et d'une même langue qui partagent 35 % ou plus de leurs
// séquences de 5 mots. Avant la v18, 20 paires (9 en français, 4 en anglais, 7 en espagnol, jusqu'à 38 %) dépassaient ce seuil : chaque page recopiait la description
// des modules de gestion, identique d'une édition à l'autre (255 mots sur environ 850). Elle n'en donne plus que les noms, liés à la page Produits.

/** Texte visible d'une page secteur reconstruit à partir de ses données, dans l'ordre de app/(site)/sectors/[sector]/page.tsx. */
function visibleSectorText(code: string, lang: 'fr' | 'en' | 'es'): string {
  const page = sectorPage(code, lang)!;
  const txt = SECTOR_TEXTS[lang];
  const edition = EDITION_TEXTS[lang];
  const badges = badgeLabels(lang);
  const parts: string[] = [txt.eyebrow, page.name, page.tagline, page.desc, txt.introTitle(page.name), ...page.intro];
  parts.push(txt.scenariosTitle, txt.scenariosLead);
  for (const scenario of page.scenarios) parts.push(scenario.title, scenario.text, txt.modulesInvolved, ...scenario.modules.map((entry) => entry.label));
  if (page.modules.length > 0) {
    parts.push(txt.modulesTitle, txt.modulesLead);
    for (const entry of page.modules) parts.push(entry.label, ...entry.badges.map((badge) => badges[badge]).filter(Boolean));
  }
  parts.push(txt.coreTitle, edition.core);
  for (const group of page.coreGroups) parts.push(group.label, ...group.modules.map((entry) => entry.label));
  parts.push(txt.coreMore(page.coreCount), txt.freeTitle, ...freeIncluded(lang), txt.faqTitle);
  for (const item of page.faq) parts.push(item.q, item.a);
  if (page.articles.length > 0) parts.push(txt.articlesTitle, ...page.articles.flatMap((article) => [article.title, article.description]));
  parts.push(txt.relatedTitle, ...page.related.flatMap((other) => [other.name, other.tagline]));
  parts.push(txt.ctaTitle(page.name), txt.ctaText, txt.ctaButton);
  return parts.join(' ');
}

describe('pages secteur : deux éditions ne se ressemblent pas trop (règle « contenu-tres-semblable » de l\'audit : 35 %)', () => {
  it('aucune paire de secteurs ne partage 33 % ou plus de ses séquences de 5 mots, dans aucune langue', () => {
    const tooClose: string[] = [];
    const worst: Record<string, string> = {};
    for (const lang of SUPPORTED_LANGUAGES) {
      const sets = SECTOR_CODES.map((code) => ({ code, set: audit.shingles(visibleSectorText(code, lang)) as Set<string> }));
      let max = { a: '', b: '', score: 0 };
      for (let i = 0; i < sets.length; i += 1) {
        for (let j = i + 1; j < sets.length; j += 1) {
          const score = audit.jaccard(sets[i].set, sets[j].set) as number;
          if (score > max.score) max = { a: sets[i].code, b: sets[j].code, score };
          if (score >= 0.33) tooClose.push(`${lang} ${sets[i].code}/${sets[j].code} ${(score * 100).toFixed(1)} %`);
        }
      }
      worst[lang] = `${max.a}/${max.b} ${(max.score * 100).toFixed(1)} %`;
    }
    expect(tooClose, `paires trop proches (les plus proches par langue : ${JSON.stringify(worst)})`).toEqual([]);
  });

  it('le nombre de modules de gestion affiché est celui du catalogue, et chaque nom renvoie à la page Produits', () => {
    for (const code of SECTOR_CODES) {
      const sector = SECTORS.find((item) => item.code === code)!;
      for (const lang of SUPPORTED_LANGUAGES) {
        const page = sectorPage(code, lang)!;
        expect(page.coreCount, `${code}/${lang}`).toBe(sector.modules.length);
        expect(page.coreCount).toBeGreaterThan(0);
        expect(SECTOR_TEXTS[lang].coreMore(page.coreCount)).toContain(String(page.coreCount));
      }
    }
    const source = readFileSync(join(__dirname, '..', 'app', '(site)', 'sectors', '[sector]', 'page.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
    // pas de description recopiée : le bloc « gestion » n'écrit que le nom du module, dans un lien vers #module-<code> de la page Produits
    expect(source).not.toMatch(/module\.desc/);
    expect(source).toMatch(/#module-\$\{module\.code\}/);
  });
});
