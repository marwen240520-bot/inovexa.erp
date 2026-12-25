import { describe, expect, it } from 'vitest';
import { SECTORS, pick } from '@/lib/catalog';
import { editionModules, editionName } from '@/lib/editions';
import { SUPPORTED_LANGUAGES } from '@/lib/i18n';
import { SECTOR_CODES, SECTOR_TEXTS, fitDescription, fitTitle, freeIncluded, isSectorCode, sectorPage } from '@/lib/site/sectorPages';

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
