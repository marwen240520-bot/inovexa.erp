// Aucune affirmation inventée sur Inovexa dans le contenu public (articles, pages, marchés, secteurs, textes d'interface), et une date de
// mise à jour cohérente pour les articles corrigés. Les faits sur le produit viennent du code (voir docs/SEO-AFFIRMATIONS-A-VALIDER.md).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import postsIndex from '@/content/site/posts/index.json';
import en from '@/content/site/i18n/en.json';
import es from '@/content/site/i18n/es.json';
import fr from '@/content/site/i18n/fr.json';

const SITE = path.resolve(__dirname, '..', 'content', 'site');

/** Formulations qui ont existé dans d'anciennes versions et qui sont fausses ou invérifiables pour Inovexa. */
const BANNED: Array<[RegExp, string]> = [
  [/\b340\s+(?:companies|customers|clients|entreprises|sociétés|empresas|clientes)\b/i, 'nombre de clients inventé'],
  [/\b(?:12|twelve)\s*\+?\s+(?:countries|pays|países)\b/i, 'nombre de pays inventé'],
  [/\b48\s*(?:hours|heures|horas)\b/i, 'mise en route en 48 heures'],
  [/\b11\s+(?:modules|módulos)\b/i, '11 modules (il y en a 20)'],
  [/\bStarter plan\b|\bplan Starter\b/i, 'formule Starter (il n\'y a pas de formules)'],
  [/AES-256|geographic(?:al)? redundancy|redondance géographique|redundancia geográfica/i, 'chiffrement et redondance non vérifiés'],
  [/customers (?:report|typically see)|clients? (?:déclarent|constatent)|clientes (?:informan|ven)/i, 'résultats clients inventés'],
  [/real-time (?:exchange|rate)|taux de change en temps réel|tipos de cambio en tiempo real/i, 'taux de change en temps réel'],
  [/(?:French|English),? (?:and|et)? ?Arabic|français,? (?:et|anglais et) arabe|(?:francés|inglés),? (?:y|e) árabe/i, 'interface en arabe'],
  [/\b(?:FEC|SII|MTD)-(?:compatible|compatibles)\b/i, 'conformité FEC / SII / MTD annoncée'],
  [/real-time shop floor|shop-floor tracking, quality management/i, 'atelier / qualité / MRP annoncés'],
  [/180\+? (?:currencies|devises|monedas)|plus de 180 devises/i, '180 devises'],
  [/native subscription billing|facturation d'abonnement native/i, 'facturation d\'abonnement annoncée'],
  [/hands-on implementation support|dedicated support to help your team/i, 'accompagnement annoncé'],
  [/HIPAA/, 'conformité HIPAA annoncée'],
  [/garanties? SLA|SLA guarantees|garantías de SLA/i, 'garanties SLA annoncées'],
  [/estimation de ROI incluse|ROI estimate included|estimación de ROI incluida/i, 'estimation de ROI incluse'],
  [/Devenir partenaire|Become a partner|Hazte socio|Ser socio/i, 'programme de partenaires inexistant'],
];

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type Block = { t: string; c?: Json; items?: Json[]; rows?: Json[] };
type PostFile = { blocks: Block[]; title?: string; seoTitle?: string; description?: string; cta?: { title?: string; text?: string } };

/** Toutes les chaînes d'un contenu (pages, marchés, secteurs, interface : tout parle d'Inovexa). */
function texts(node: Json, out: string[] = []): string[] {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach((child) => texts(child, out));
  else if (node && typeof node === 'object') Object.values(node).forEach((child) => texts(child, out));
  return out;
}
/** Texte lu d'un bloc d'article, sans les balises ni les adresses des liens. */
function plain(node: Json | undefined): string {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map((child) => plain(child)).join('');
  if (node && typeof node === 'object') {
    const record = node as Record<string, Json>;
    return ['c', 'items', 'head', 'rows'].map((key) => (key in record ? plain(record[key]) : '')).join(' ');
  }
  return '';
}
function readJson(file: string): Json {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as Json;
}
function jsonFiles(dir: string): string[] {
  return fs.readdirSync(dir).filter((name) => name.endsWith('.json') && name !== 'index.json').map((name) => path.join(dir, name));
}
function scan(label: string, strings: string[]): string[] {
  const problems: string[] = [];
  for (const text of strings) {
    for (const [pattern, reason] of BANNED) {
      const hit = text.match(pattern);
      if (hit) problems.push(`${label} : ${reason} — « ${text.slice(Math.max(0, (hit.index ?? 0) - 40), (hit.index ?? 0) + 80).replace(/\s+/g, ' ')} »`);
    }
  }
  return problems;
}
/**
 * Les passages d'un article qui parlent d'Inovexa : paragraphes, éléments de liste (ou toute la liste qui suit une phrase sur Inovexa
 * terminée par « : »), lignes de tableau, titre, description et appel à l'action. Les explications générales sur « un ERP » (taux de
 * change en temps réel, AES-256, facturation d'abonnement…) restent libres : elles ne décrivent pas Inovexa.
 */
function inovexaPassages(post: PostFile): string[] {
  const out: string[] = [];
  const mentions = (text: string) => /Inovexa/.test(text);
  post.blocks.forEach((block, index) => {
    if (block.t === 'ul' || block.t === 'ol') {
      const previous = index > 0 ? plain(post.blocks[index - 1] as unknown as Json) : '';
      const introduced = mentions(previous) && /[:：]\s*$/.test(previous);
      for (const item of block.items ?? []) {
        const text = plain(item);
        if (introduced || mentions(text)) out.push(text);
      }
    } else if (block.t === 'table') {
      for (const row of block.rows ?? []) {
        const text = plain(row);
        if (mentions(text)) out.push(text);
      }
    } else {
      const text = plain(block as unknown as Json);
      if (mentions(text)) out.push(text);
    }
  });
  for (const text of [post.title, post.seoTitle, post.description, post.cta?.title, post.cta?.text]) if (text && mentions(text)) out.push(text);
  return out;
}

describe('contenu public : pas d\'affirmation inventée sur Inovexa', () => {
  it('articles (toutes langues) : aucun passage sur Inovexa ne contient une formulation interdite', () => {
    const files = jsonFiles(path.join(SITE, 'posts'));
    expect(files.length).toBeGreaterThanOrEqual(63);
    const problems = files.flatMap((file) => scan(path.basename(file), inovexaPassages(readJson(file) as unknown as PostFile)));
    expect(problems).toEqual([]);
  });

  it('le détecteur voit bien une formulation interdite dans un passage sur Inovexa (et ignore une explication générale)', () => {
    const bad: PostFile = { blocks: [{ t: 'p', c: ['Inovexa handles multi-currency natively, with real-time exchange rates.'] }] };
    expect(scan('x', inovexaPassages(bad))).toHaveLength(1);
    const listed: PostFile = { blocks: [{ t: 'p', c: ['Inovexa is composable:'] }, { t: 'ul', items: [[{ t: 'p', c: ['Go-live in 48 hours.'] }]] }] };
    expect(scan('x', inovexaPassages(listed))).toHaveLength(1);
    const generic: PostFile = { blocks: [{ t: 'p', c: ['A cloud ERP should offer real-time exchange rates and AES-256 encryption.'] }] };
    expect(scan('x', inovexaPassages(generic))).toEqual([]);
  });

  it('pages, marchés, secteurs : aucune formulation interdite', () => {
    const problems = ['pages', 'markets', 'sectors'].flatMap((dir) => jsonFiles(path.join(SITE, dir)).flatMap((file) => scan(`${dir}/${path.basename(file)}`, texts(readJson(file)))));
    expect(problems).toEqual([]);
  });

  it('textes d\'interface (fr, en, es) : aucune formulation interdite', () => {
    const problems = [['fr', fr], ['en', en], ['es', es]].flatMap(([lang, dictionary]) => scan(`i18n/${lang as string}`, texts(dictionary as Json)));
    expect(problems).toEqual([]);
  });

  it('la formule « gratuit, 100 % en ligne » reste dite par les pages produit, accueil et marchés (sans prix ni essai limité)', () => {
    for (const lang of ['fr', 'en', 'es']) {
      const products = JSON.stringify(readJson(path.join(SITE, 'pages', `products.${lang}.json`)));
      expect(products, lang).toMatch(/100\s?%/);
      expect(products, lang).not.toMatch(/\$\s?\d|€\s?\d|\d\s?€/);
    }
  });
});

describe('articles : date de mise à jour', () => {
  const entries = postsIndex as Array<{ slug: string; date: string; modified?: string }>;
  const withModified = entries.filter((entry) => entry.modified);

  it('chaque article corrigé a une date de mise à jour valide, jamais antérieure à sa publication, identique dans le fichier et dans l\'index', () => {
    expect(withModified.length).toBeGreaterThan(40);
    for (const entry of withModified) {
      expect(entry.modified, entry.slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(entry.modified as string)), entry.slug).toBe(false);
      expect((entry.modified as string) >= entry.date, `${entry.slug} : mise à jour avant publication`).toBe(true);
      const post = readJson(path.join(SITE, 'posts', `${entry.slug}.json`)) as { modified?: string };
      expect(post.modified, entry.slug).toBe(entry.modified);
    }
  });

  it('un article sans date de mise à jour dans l\'index n\'en a pas non plus dans son fichier', () => {
    for (const entry of entries.filter((item) => !item.modified)) {
      const post = readJson(path.join(SITE, 'posts', `${entry.slug}.json`)) as { modified?: string };
      expect(post.modified, entry.slug).toBeUndefined();
    }
  });
});

describe('article textile : la liste « Finance » ne promet pas la comptabilité multidevise (une société = une devise)', () => {
  // Inovexa tient les comptes dans UNE devise par société (l'article multi-currency-erp le dit) : la liste de contrôle ne doit plus
  // présenter la comptabilité TND / EUR / USD, dans aucune langue.
  const MULTI = /multi-?currency|multi-?devise|multidivisa|multi-?moneda|multimoneda|TND\s*\/\s*EUR/i;
  const ARTICLES: Array<[slug: string, heading: RegExp]> = [
    ['tunisia-textile-erp', /^Finance with/],
    ['tunisia-textile-erp-fr', /^Finance avec/],
    ['tunisia-textile-erp-es', /^Finanzas con/],
  ];
  const load = (slug: string) => readJson(path.join(SITE, 'posts', `${slug}.json`)) as unknown as PostFile;
  const financeList = (post: PostFile, heading: RegExp): string[] => {
    const index = post.blocks.findIndex((block) => block.t === 'h' && heading.test(plain(block as unknown as Json).trim()));
    expect(index, 'titre de la section Finance trouvé').toBeGreaterThan(0);
    const list = post.blocks[index + 1];
    expect(list.t, 'une liste suit le titre').toBe('ul');
    return (list.items ?? []).map((item) => plain(item));
  };

  it.each(ARTICLES)('%s : aucune puce de la liste Finance ne parle de comptabilité multidevise ni de TND / EUR / USD', (slug, heading) => {
    const items = financeList(load(slug), heading);
    expect(items.length, 'la liste garde sa puce sur la TVA, la facturation électronique et les douanes').toBeGreaterThanOrEqual(1);
    expect(items.filter((text) => MULTI.test(text))).toEqual([]);
  });

  it('les trois langues gardent la même structure (même nombre de blocs et de puces dans la liste Finance)', () => {
    const shapes = ARTICLES.map(([slug, heading]) => ({ slug, blocks: load(slug).blocks.length, finance: financeList(load(slug), heading).length }));
    expect(new Set(shapes.map((shape) => shape.blocks)).size, JSON.stringify(shapes)).toBe(1);
    expect(new Set(shapes.map((shape) => shape.finance)).size, JSON.stringify(shapes)).toBe(1);
  });

  it('la correction est datée : mise à jour du 30/12/2026 ou plus récente, la même dans le fichier et dans l\'index', () => {
    const entries = postsIndex as Array<{ slug: string; modified?: string }>;
    for (const [slug] of ARTICLES) {
      const inFile = (load(slug) as unknown as { modified?: string }).modified;
      const inIndex = entries.find((entry) => entry.slug === slug)?.modified;
      expect(inFile, slug).toBe(inIndex);
      expect((inFile ?? '') >= '2026-12-30', `${slug} : mise à jour du ${inFile}`).toBe(true);
    }
  });
});
