// Contenu propre à chaque secteur (content/site/sectors/<code>.json) : 19 éditions × 3 langues, rien de copié d'un secteur à l'autre,
// des modules qui existent vraiment, aucune promesse inventée.
import { describe, expect, it } from 'vitest';
import postsIndex from '@/content/site/posts/index.json';
import { MODULE_INFO, SECTORS } from '@/lib/catalog';
import { EDITION_CATALOG } from '@/lib/editionModules';
import { SUPPORTED_LANGUAGES, type Lang } from '@/lib/i18n';
import { SECTOR_CODES, sectorPage } from '@/lib/site/sectorPages';
import { SECTOR_STORIES, sectorArticleBases, sectorStory } from '@/lib/site/sectorStories';

const BANNED = [/\b340\b/, /11 (?:modules|módulos)/i, /ISO ?27001/i, /SOC ?2/i, /real[- ]time exchange|taux de change en temps réel|tipos de cambio en tiempo real/i, /testimonial|témoignage|testimonio/i, /open[- ]source (?:ERP )?(?:that|which|que|qui)/i];
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

function storyText(code: string, lang: Lang): string {
  const story = sectorStory(code, lang)!;
  return [...story.intro, ...story.scenarios.flatMap((scenario) => [scenario.title, scenario.text]), ...story.faq.flatMap((item) => [item.q, item.a])].join('\n');
}

describe('histoires de secteur : un contenu propre à chacune des 19 éditions', () => {
  it('un fichier par édition du catalogue, dans les trois langues', () => {
    expect(Object.keys(SECTOR_STORIES).sort()).toEqual(SECTORS.map((sector) => sector.code).sort());
    for (const code of SECTOR_CODES) {
      expect(SECTOR_STORIES[code].code).toBe(code);
      for (const lang of SUPPORTED_LANGUAGES) expect(sectorStory(code, lang), `${code}/${lang}`).not.toBeNull();
    }
    expect(sectorStory('inconnu', 'fr')).toBeNull();
  });

  it('forme : 2 paragraphes d\'introduction, 3 situations (titre, texte, modules), 3 questions fréquentes ; 150 à 450 mots par langue', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of SECTOR_CODES) {
        const story = sectorStory(code, lang)!;
        const where = `${code}/${lang}`;
        expect(story.intro, where).toHaveLength(2);
        for (const paragraph of story.intro) expect(paragraph.length, where).toBeGreaterThan(80);
        expect(story.scenarios, where).toHaveLength(3);
        for (const scenario of story.scenarios) {
          expect(scenario.title.length, where).toBeGreaterThan(8);
          expect(scenario.text.length, where).toBeGreaterThan(80);
          expect(scenario.modules.length, where).toBeGreaterThanOrEqual(1);
        }
        expect(new Set(story.scenarios.map((scenario) => scenario.title)).size).toBe(3);
        expect(story.faq, where).toHaveLength(3);
        for (const item of story.faq) expect(item.q.length > 12 && item.a.length > 40, where).toBe(true);
        const count = words(storyText(code, lang));
        expect(count, `${where} : ${count} mots`).toBeGreaterThanOrEqual(150);
        expect(count, `${where} : ${count} mots`).toBeLessThanOrEqual(450);
      }
    }
  });

  it('les modules cités existent : clé d\'un module de l\'édition, ou « core:<code> » d\'un module de gestion du catalogue', () => {
    for (const code of SECTOR_CODES) {
      const own = new Set(EDITION_CATALOG[code].modules.map((module) => module.key));
      for (const scenario of [...SECTOR_STORIES[code].fr.scenarios]) {
        for (const ref of scenario.modules) {
          if (ref.startsWith('core:')) expect(Object.keys(MODULE_INFO), `${code} → ${ref}`).toContain(ref.slice(5));
          else expect(own.has(ref), `${code} → ${ref}`).toBe(true);
        }
      }
      // les trois langues citent les mêmes modules, dans le même ordre
      for (const lang of ['en', 'es'] as Lang[]) {
        expect(SECTOR_STORIES[code][lang].scenarios.map((scenario) => scenario.modules), `${code}/${lang}`).toEqual(SECTOR_STORIES[code].fr.scenarios.map((scenario) => scenario.modules));
      }
    }
  });

  it('aucune référence de module n\'est perdue en silence : chaque module cité par une situation devient un lien (le secteur possède bien ce module de gestion)', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of SECTOR_CODES) {
        const page = sectorPage(code, lang)!;
        const declared = SECTOR_STORIES[code][lang].scenarios;
        expect(page.scenarios, `${code}/${lang}`).toHaveLength(declared.length);
        declared.forEach((scenario, index) => {
          expect(page.scenarios[index].modules.map((module) => module.key), `${code}/${lang} situation ${index + 1}`).toEqual(scenario.modules);
        });
      }
    }
  });

  it('aucun paragraphe, aucune situation ni réponse n\'est copié d\'un secteur à l\'autre (dans aucune langue)', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const seen = new Map<string, string>();
      for (const code of SECTOR_CODES) {
        const story = sectorStory(code, lang)!;
        const blocks = [...story.intro, ...story.scenarios.flatMap((scenario) => [scenario.title, scenario.text]), ...story.faq.flatMap((item) => [item.q, item.a])];
        for (const block of blocks) {
          const key = block.trim().toLowerCase();
          expect(seen.has(key), `${lang} : « ${block.slice(0, 50)}… » est déjà dans ${seen.get(key)} et ${code}`).toBe(false);
          seen.set(key, code);
        }
      }
    }
  });

  it('introductions dissemblables : jamais plus de 55 % de phrases en commun avec un autre secteur (même langue)', () => {
    const sentences = (text: string) => new Set(text.split(/(?<=[.!?])\s+/).map((sentence) => sentence.trim().toLowerCase()).filter((sentence) => sentence.length > 30));
    for (const lang of SUPPORTED_LANGUAGES) {
      const sets = SECTOR_CODES.map((code) => ({ code, set: sentences(storyText(code, lang)) }));
      for (let i = 0; i < sets.length; i += 1) {
        for (let j = i + 1; j < sets.length; j += 1) {
          const common = [...sets[i].set].filter((sentence) => sets[j].set.has(sentence)).length;
          const ratio = common / Math.max(1, Math.min(sets[i].set.size, sets[j].set.size));
          expect(ratio, `${lang} ${sets[i].code}/${sets[j].code}`).toBeLessThanOrEqual(0.55);
        }
      }
    }
  });

  it('aucune promesse inventée (chiffres de clients, certifications, taux de change, « open source ») dans les histoires', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of SECTOR_CODES) {
        const text = storyText(code, lang);
        for (const banned of BANNED) expect(text, `${code}/${lang} ${banned}`).not.toMatch(banned);
        // pas de pourcentage, de prix ni de montant : seul « 100 % en ligne » est autorisé
        expect(text.replace(/100\s?%/g, '')).not.toMatch(/\d+\s?%|€|\$|\bTND\b|\bDT\b/);
      }
    }
  });

  it('articles proposés : des « base » qui existent dans le blog ; la page n\'affiche que ceux de sa langue', () => {
    const heads = postsIndex as unknown as Array<{ base: string; slug: string; lang: string }>;
    const bases = new Set(heads.map((post) => post.base));
    for (const code of SECTOR_CODES) {
      for (const base of sectorArticleBases(code)) expect(bases.has(base), `${code} → ${base}`).toBe(true);
      for (const lang of SUPPORTED_LANGUAGES) {
        for (const article of sectorPage(code, lang)!.articles) {
          const head = heads.find((post) => post.slug === article.slug)!;
          expect(head.lang, `${code}/${lang} ${article.slug}`).toBe(lang);
        }
      }
    }
  });

  it('page de secteur : introduction, situations, modules cités avec un lien, questions du métier avant les questions générales', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const code of SECTOR_CODES) {
        const page = sectorPage(code, lang)!;
        const story = sectorStory(code, lang)!;
        expect(page.intro).toEqual(story.intro);
        expect(page.scenarios).toHaveLength(3);
        for (const scenario of page.scenarios) {
          expect(scenario.modules.length).toBeGreaterThanOrEqual(1);
          for (const link of scenario.modules) {
            expect(link.label.length).toBeGreaterThan(2);
            expect(link.href.startsWith('#module-') || link.href.includes('/products#module-'), `${code}/${lang} ${link.href}`).toBe(true);
          }
        }
        expect(page.faq.slice(0, 3).map((item) => item.q)).toEqual(story.faq.map((item) => item.q));
        expect(page.faq.length).toBeGreaterThanOrEqual(6);
      }
    }
  });
});
