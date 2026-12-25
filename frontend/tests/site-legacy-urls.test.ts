// Anciennes adresses « .html » de l'ancien site (là où sont les impressions de la Search Console) : chacune redirige en 301 vers la page qui la remplace,
// en une seule étape, sans jamais toucher au fichier de vérification de la Search Console ni à une adresse inconnue.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import postsIndex from '@/content/site/posts/index.json';
import { isPublicPath, postPath, splitLangPrefix } from '@/lib/site/paths';

const legacy = require('../lib/site/legacyUrls.js') as {
  LEGACY_PAGES: Record<string, string>;
  legacyHtmlMap: () => Record<string, string>;
  legacyHtmlTarget: (pathname: string) => string | null;
  legacyHtmlRedirects: (options?: { canonicalOrigin?: string; twinHost?: string | null }) => Array<{ source: string; destination: string; statusCode: number; has?: Array<{ type: string; value: string }> }>;
  currentPostPath: (slug: string) => string;
};
const config = require('../next.config.js') as { redirects: () => Promise<Array<{ source: string; destination: string; statusCode?: number; permanent?: boolean; has?: unknown }>> };

const allPosts = postsIndex as unknown as Array<{ slug: string; lang: string; legacy?: boolean }>;
/** Les articles de l'ancien site : ceux publiés après l'export portent « legacy: false » et n'ont jamais eu d'adresse .html. */
const posts = allPosts.filter((post) => post.legacy !== false);
const VERIFICATION = '/googleac117bf8beba79a1.html';

describe('anciennes adresses .html → pages actuelles (301)', () => {
  it('chacun des 63 articles de l\'ancien site a son ancienne adresse /blog-<article>.html, qui mène exactement à postPath() (même règle de langue)', () => {
    const map = legacy.legacyHtmlMap();
    expect(posts).toHaveLength(63);
    // les articles publiés après l'export n'ont pas d'ancienne adresse à rediriger
    const recent = allPosts.filter((post) => post.legacy === false);
    expect(recent.length).toBeGreaterThanOrEqual(7);
    for (const post of recent) expect(map[`/blog-${post.slug}.html`], post.slug).toBeUndefined();
    for (const post of posts) {
      const from = `/blog-${post.slug}.html`;
      expect(map[from], from).toBe(postPath(post.slug));
      expect(legacy.currentPostPath(post.slug)).toBe(postPath(post.slug));
    }
    expect(Object.keys(map)).toHaveLength(Object.keys(legacy.LEGACY_PAGES).length + posts.length);
  });

  it('les pages d\'origine (accueil, produits, tarifs, à propos, contact, blog, confidentialité, conditions) mènent à des pages publiques : anglaises, sauf l\'accueil (commit 03b0e9d)', () => {
    expect(Object.keys(legacy.LEGACY_PAGES).sort()).toEqual(['/about.html', '/blog.html', '/contact.html', '/index.html', '/pricing.html', '/privacy.html', '/products.html', '/terms.html']);
    for (const [from, to] of Object.entries(legacy.LEGACY_PAGES)) {
      const { prefix, path: rest } = splitLangPrefix(to);
      if (from !== '/index.html') expect(prefix, from).toBe('en');
      expect(isPublicPath(rest), `${from} → ${to}`).toBe(true);
    }
    // accueil et tarifs : cibles du commit 03b0e9d (publié le 24 décembre 2026), conservées
    expect(legacy.LEGACY_PAGES['/index.html']).toBe('/');
    expect(legacy.LEGACY_PAGES['/pricing.html']).toBe('/en');
    expect(legacy.LEGACY_PAGES['/products.html']).toBe('/en/products');
  });

  it('legacyHtmlTarget : insensible à la casse et à la barre finale ; inconnu, sans .html ou fichier de vérification → null', () => {
    expect(legacy.legacyHtmlTarget('/products.html')).toBe('/en/products');
    expect(legacy.legacyHtmlTarget('/Products.HTML')).toBe('/en/products');
    expect(legacy.legacyHtmlTarget('/products.html/')).toBe('/en/products');
    expect(legacy.legacyHtmlTarget('/blog-top-erp-tunisia-fr.html')).toBe('/blog/top-erp-tunisia-fr');
    expect(legacy.legacyHtmlTarget('/blog-top-erp-tunisia-es.html')).toBe('/es/blog/top-erp-tunisia-es');
    expect(legacy.legacyHtmlTarget('/blog-best-open-source-erp.html')).toBe('/en/blog/best-open-source-erp');
    expect(legacy.legacyHtmlTarget('/inconnu.html')).toBeNull();
    expect(legacy.legacyHtmlTarget('/blog-inexistant.html')).toBeNull();
    expect(legacy.legacyHtmlTarget('/products')).toBeNull();
    expect(legacy.legacyHtmlTarget(VERIFICATION)).toBeNull();
    expect(legacy.legacyHtmlTarget('')).toBeNull();
  });

  it('règles de redirection : 301, adresses exactes (aucun motif), aucune ne touche au fichier de vérification Search Console', () => {
    const rules = legacy.legacyHtmlRedirects();
    expect(rules).toHaveLength(Object.keys(legacy.legacyHtmlMap()).length);
    for (const rule of rules) {
      expect(rule.statusCode, rule.source).toBe(301);
      expect(rule.source).toMatch(/^\/[a-z0-9-]+\.html$/);
      expect(rule.source).not.toMatch(/[:*(){}?+]/);
      expect(rule.destination.startsWith('/')).toBe(true);
      expect(rule.source).not.toBe(VERIFICATION);
    }
    expect(rules.some((rule) => rule.source === VERIFICATION)).toBe(false);
    expect(new Set(rules.map((rule) => rule.source)).size).toBe(rules.length);
  });

  it('avec l\'hôte jumeau : la requête arrivée sur « inovexa-erp.com » reçoit l\'adresse absolue de www en UNE redirection', () => {
    const rules = legacy.legacyHtmlRedirects({ canonicalOrigin: 'https://www.inovexa-erp.com', twinHost: 'inovexa-erp.com' });
    const map = legacy.legacyHtmlMap();
    expect(rules).toHaveLength(Object.keys(map).length * 2);
    // pour chaque ancienne adresse : d'abord la règle de l'hôte jumeau, puis la règle relative
    for (let i = 0; i < rules.length; i += 2) {
      const [twin, plain] = [rules[i], rules[i + 1]];
      expect(twin.source).toBe(plain.source);
      expect(twin.has).toEqual([{ type: 'host', value: 'inovexa-erp\\.com' }]);
      expect(twin.destination).toBe(`https://www.inovexa-erp.com${plain.destination}`);
      expect(plain.has).toBeUndefined();
      expect(twin.statusCode).toBe(301);
    }
  });

  it('next.config.js : les règles .html sont servies AVANT la redirection d\'hôte, jamais en 308, sans le fichier de vérification', async () => {
    const redirects = await config.redirects();
    const html = redirects.filter((rule) => rule.source.endsWith('.html'));
    expect(html.length).toBeGreaterThanOrEqual(Object.keys(legacy.legacyHtmlMap()).length);
    for (const rule of html) {
      expect(rule.statusCode, rule.source).toBe(301);
      expect(rule.permanent).toBeUndefined();
    }
    expect(redirects.some((rule) => rule.source === VERIFICATION)).toBe(false);
    expect(redirects.slice(0, html.length).every((rule) => rule.source.endsWith('.html'))).toBe(true);
  });

  it('le fichier de vérification de la Search Console est bien dans public/ (servi tel quel)', () => {
    const file = path.join(__dirname, '..', 'public', 'googleac117bf8beba79a1.html');
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.readFileSync(file, 'utf8').trim()).toBe('google-site-verification: googleac117bf8beba79a1.html');
  });
});
