// Traductions des articles du blog (fr / es) : même structure que l'article anglais, mêmes liens, et tous les articles liés aux pages « marché »
// existent dans les trois langues (sinon la page marché afficherait moins d'articles en français ou en espagnol qu'en anglais).
// Le texte n'est pas comparé (il change de langue) ; ce sont les blocs, les liens et les boutons qui doivent rester identiques.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import postsIndex from '@/content/site/posts/index.json';
import type { Lang } from '@/lib/i18n';
import { MARKET_CODES, marketFile, marketPage } from '@/lib/site/markets';

interface PostFile {
  slug: string;
  lang: Lang;
  base: string;
  title: string;
  seoTitle?: string;
  description: string;
  kicker?: string;
  dateLine: string;
  blocks: unknown[];
  related: Array<{ badge: string; title: string; meta?: string; href: string }>;
  cta: { title: string; text: string; actions: Array<{ href: string; label: string }> };
}

const DIR = path.resolve(__dirname, '..', 'content', 'site', 'posts');
const heads = postsIndex as unknown as Array<{ slug: string; lang: Lang; base: string }>;

function load(slug: string): PostFile {
  return JSON.parse(fs.readFileSync(path.join(DIR, `${slug}.json`), 'utf8')) as PostFile;
}

/** Forme d'un bloc : types, niveaux de titre et adresses des liens, sans le texte. */
function shape(node: unknown): unknown {
  if (typeof node === 'string') return null;
  if (Array.isArray(node)) return node.map(shape).filter((item) => item !== null);
  if (node && typeof node === 'object') {
    const block = node as { t?: string; l?: number; href?: string; c?: unknown; items?: unknown };
    return { t: block.t, l: block.l, href: block.href, c: shape(block.c ?? []), items: block.items ? shape(block.items) : undefined };
  }
  return node;
}

/** Les neuf articles liés aux pages « marché » ont été traduits en français et en espagnol (v18). */
const MARKET_ARTICLES = [
  'cloud-erp-security',
  'erp-implementation-guide',
  'erp-small-business',
  'how-to-choose-erp',
  'cloud-erp-africa',
  'erp-manufacturing-africa',
  'erp-for-startups',
  'digital-transformation-sme',
  'tunisia-textile-erp',
];

describe('traductions des articles du blog', () => {
  // Les traductions plus anciennes (série « ERP News », guides par pays, coûts cachés, échecs de mise en œuvre) ont été adaptées librement et ne suivent pas
  // bloc pour bloc l'original : elles ne sont pas comparées ici. Les neuf articles traduits en v18 le sont, et ce test les garde ainsi.
  it('un article traduit en v18 a la même structure que l\'original anglais : mêmes blocs, mêmes liens, mêmes articles liés, mêmes boutons', () => {
    const problems: string[] = [];
    for (const base of MARKET_ARTICLES) {
      const english = heads.find((post) => post.base === base && post.lang === 'en');
      expect(english, base).toBeTruthy();
      if (!english) continue;
      const original = load(english.slug);
      for (const head of heads.filter((post) => post.base === base && post.lang !== 'en')) {
        const translated = load(head.slug);
        if (JSON.stringify(shape(translated.blocks)) !== JSON.stringify(shape(original.blocks))) problems.push(`${head.slug} : blocs différents de l'original`);
        if (translated.related.map((item) => item.href).join() !== original.related.map((item) => item.href).join()) problems.push(`${head.slug} : articles liés différents`);
        if (translated.cta.actions.map((item) => item.href).join() !== original.cta.actions.map((item) => item.href).join()) problems.push(`${head.slug} : boutons différents`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('les neuf articles des pages marché existent en anglais, en français et en espagnol ; titre, description et date sont dans la langue de l\'article', () => {
    for (const base of MARKET_ARTICLES) {
      const langs = heads.filter((post) => post.base === base).map((post) => post.lang).sort();
      expect(langs, base).toEqual(['en', 'es', 'fr']);
      const english = load(base);
      for (const lang of ['fr', 'es'] as const) {
        const post = load(`${base}-${lang}`);
        expect(post.lang).toBe(lang);
        expect(post.title, `${post.slug} : titre`).not.toBe(english.title);
        expect(post.description, `${post.slug} : description`).not.toBe(english.description);
        expect(post.dateLine, `${post.slug} : date`).toMatch(lang === 'fr' ? /min de lecture$/ : /min de lectura$/);
        expect((post.seoTitle ?? '').length, `${post.slug} : titre de la page`).toBeLessThanOrEqual(60);
        expect(post.description.length, `${post.slug} : description`).toBeGreaterThanOrEqual(110);
        expect(post.description.length, `${post.slug} : description`).toBeLessThanOrEqual(160);
      }
    }
  });

  it('chaque page marché montre les mêmes articles dans les trois langues', () => {
    for (const code of MARKET_CODES) {
      const expected = marketFile(code).articles.length;
      for (const lang of ['fr', 'en', 'es'] as const) {
        const articles = marketPage(code, lang)?.articles ?? [];
        expect(articles, `${code} (${lang})`).toHaveLength(expected);
      }
    }
  });
});
