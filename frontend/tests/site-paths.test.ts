import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import postsIndex from '@/content/site/posts/index.json';
import {
  PUBLIC_STATIC_PATHS, isPostPath, isPublicPath, localizeHref, localizedPath, postLangFromSlug, postPath, splitLangPrefix, stripLangPrefix, switchLanguagePath,
} from '@/lib/site/paths';

const require = createRequire(import.meta.url);

describe('adresses des pages publiques (une par langue)', () => {
  it('le préfixe de langue se lit et se retire', () => {
    expect(splitLangPrefix('/en/products')).toEqual({ prefix: 'en', path: '/products' });
    expect(splitLangPrefix('/es')).toEqual({ prefix: 'es', path: '/' });
    expect(splitLangPrefix('/es/')).toEqual({ prefix: 'es', path: '/' });
    expect(splitLangPrefix('/fr/blog')).toEqual({ prefix: 'fr', path: '/blog' });
    expect(splitLangPrefix('/products')).toEqual({ prefix: null, path: '/products' });
    expect(splitLangPrefix('/')).toEqual({ prefix: null, path: '/' });
    // « english » ou « enterprise » ne sont pas le préfixe « en »
    expect(splitLangPrefix('/english')).toEqual({ prefix: null, path: '/english' });
    expect(splitLangPrefix('/espace')).toEqual({ prefix: null, path: '/espace' });
    expect(stripLangPrefix('/es/blog/un-article-es')).toBe('/blog/un-article-es');
  });

  it("le français n'a pas de préfixe, l'anglais et l'espagnol si", () => {
    expect(localizedPath('/', 'fr')).toBe('/');
    expect(localizedPath('/', 'en')).toBe('/en');
    expect(localizedPath('/products', 'fr')).toBe('/products');
    expect(localizedPath('/products', 'en')).toBe('/en/products');
    expect(localizedPath('/sectors/commerce', 'es')).toBe('/es/sectors/commerce');
    expect(localizedPath('contact', 'es')).toBe('/es/contact');
  });

  it('reconnaît les pages publiques traduites (et seulement elles)', () => {
    for (const path of PUBLIC_STATIC_PATHS) expect(isPublicPath(path)).toBe(true);
    expect(isPublicPath('/products/')).toBe(true);
    expect(isPublicPath('/sectors/commerce')).toBe(true);
    expect(isPublicPath('/blog/un-article-fr')).toBe(true);
    for (const path of ['/dashboard', '/auth/login', '/auth/register', '/setup', '/account', '/api/health', '/sectors/Commerce', '/blog/a/b', '/unknown']) {
      expect(isPublicPath(path)).toBe(false);
    }
    expect(isPostPath('/blog/un-article')).toBe(true);
    expect(isPostPath('/blog')).toBe(false);
  });

  it('adapte les liens internes à la langue de la page, sans toucher au reste', () => {
    expect(localizeHref('/products', 'en')).toBe('/en/products');
    expect(localizeHref('/products#modules', 'es')).toBe('/es/products#modules');
    expect(localizeHref('/contact?x=1', 'en')).toBe('/en/contact?x=1');
    expect(localizeHref('/', 'es')).toBe('/es');
    expect(localizeHref('/products', 'fr')).toBe('/products');
    expect(localizeHref('/sectors/commerce', 'en')).toBe('/en/sectors/commerce');
    // écrans privés, liens externes, ancres, e-mail, liens déjà préfixés : inchangés
    for (const href of ['/auth/register', '/auth/register?sector=commerce', '/dashboard', 'https://example.com/products', '//example.com/x', '#sectors', 'mailto:a@b.c', '/en/products', '/es/blog']) {
      expect(localizeHref(href, 'en')).toBe(href);
    }
    // un lien vers un article va à la version de l'article, quelle que soit la langue de la page
    expect(localizeHref('/blog/un-article-fr', 'en')).toBe('/blog/un-article-fr');
    expect(localizeHref('/blog/un-article-es', 'fr')).toBe('/es/blog/un-article-es');
    expect(localizeHref('/blog/un-article', 'es')).toBe('/en/blog/un-article');
  });

  it("le menu de langue mène à la même page dans l'autre langue (les articles : au blog de la langue)", () => {
    expect(switchLanguagePath('/products', 'en')).toBe('/en/products');
    expect(switchLanguagePath('/en/products', 'fr')).toBe('/products');
    expect(switchLanguagePath('/es/sectors/commerce', 'en')).toBe('/en/sectors/commerce');
    expect(switchLanguagePath('/en', 'es')).toBe('/es');
    expect(switchLanguagePath('/', 'es')).toBe('/es');
    expect(switchLanguagePath('/blog/un-article-fr', 'en')).toBe('/en/blog');
    expect(switchLanguagePath('/en/blog/un-article', 'fr')).toBe('/blog');
    expect(switchLanguagePath('/auth/login', 'en')).toBe('/auth/login');
    expect(switchLanguagePath('/dashboard/sales', 'es')).toBe('/dashboard/sales');
    // page introuvable sous /en ou /es (404) : le lien mène à l'accueil de la langue choisie, pas à la même adresse cassée
    expect(switchLanguagePath('/en/inconnue', 'fr')).toBe('/');
    expect(switchLanguagePath('/en/inconnue', 'es')).toBe('/es');
    expect(switchLanguagePath('/es/auth/login', 'en')).toBe('/en');
  });

  it("la langue d'un article se lit dans son identifiant", () => {
    expect(postLangFromSlug('mon-article-fr')).toBe('fr');
    expect(postLangFromSlug('mon-article-es')).toBe('es');
    expect(postLangFromSlug('mon-article')).toBe('en');
    expect(postPath('mon-article-fr')).toBe('/blog/mon-article-fr');
    expect(postPath('mon-article-es')).toBe('/es/blog/mon-article-es');
    expect(postPath('mon-article')).toBe('/en/blog/mon-article');
  });

  it("la règle « suffixe = langue » est vraie pour tous les articles du catalogue (70)", () => {
    const posts = postsIndex as Array<{ slug: string; lang: string; base: string }>;
    expect(posts.length).toBeGreaterThanOrEqual(70);
    const wrong = posts.filter((post) => postLangFromSlug(post.slug) !== post.lang).map((post) => `${post.slug} (${post.lang})`);
    expect(wrong).toEqual([]);
    // une seule adresse par article et par langue
    const urls = posts.map((post) => postPath(post.slug));
    expect(new Set(urls).size).toBe(urls.length);
    // un identifiant « base » n'a pas deux articles dans la même langue
    const keys = posts.map((post) => `${post.base}|${post.lang}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('next.config.js : réécritures, redirections et en-têtes des adresses par langue', () => {
  const config = require('../next.config.js');

  it("chaque page publique existe sous /en et /es (réécriture vers la page sans préfixe) et rien d'autre", async () => {
    const rewrites = (await config.rewrites()).beforeFiles as Array<{ source: string; destination: string }>;
    const expected: Array<[string, string]> = [];
    for (const lang of ['en', 'es']) {
      expected.push([`/${lang}`, '/']);
      for (const path of PUBLIC_STATIC_PATHS.filter((p) => p !== '/')) expected.push([`/${lang}${path}`, path]);
      expected.push([`/${lang}/blog/:slug`, '/blog/:slug']);
      expected.push([`/${lang}/sectors/:slug`, '/sectors/:slug']);
      expected.push([`/${lang}/markets/:slug`, '/markets/:slug']);
    }
    expect(rewrites.map((r) => [r.source, r.destination])).toEqual(expected);
  });

  it("/fr et /fr/… redirigent définitivement vers l'adresse sans préfixe ; la redirection d'hôte n'existe pas hors production", async () => {
    const redirects = (await config.redirects()) as Array<{ source: string; destination: string; permanent: boolean; has?: unknown }>;
    expect(redirects).toContainEqual({ source: '/fr', destination: '/', permanent: true });
    expect(redirects).toContainEqual({ source: '/fr/:path*', destination: '/:path*', permanent: true });
    expect(redirects.some((r) => r.has)).toBe(false);
  });

  it('les écrans privés sont en noindex ; les pages publiques et /auth/register ne le sont pas', async () => {
    const headers = (await config.headers()) as Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    const noindex = headers.filter((rule) => rule.headers.some((h) => h.key === 'X-Robots-Tag' && /noindex/.test(h.value))).map((rule) => rule.source);
    for (const source of ['/auth/login', '/auth/forgot-password', '/auth/verify-email', '/reset-password', '/setup', '/account/:path*', '/dashboard/:path*', '/admin/:path*', '/transporteur/:path*']) {
      expect(noindex).toContain(source);
    }
    expect(noindex).not.toContain('/auth/register');
    for (const path of PUBLIC_STATIC_PATHS) expect(noindex).not.toContain(path);
  });

  it("l'image du hero (nom à empreinte) est en cache un an ; les vidéos une semaine", async () => {
    const headers = (await config.headers()) as Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    const find = (source: string) => headers.find((rule) => rule.source === source)?.headers.find((h) => h.key === 'Cache-Control')?.value;
    expect(find('/images/hero/:path*')).toBe('public, max-age=31536000, immutable');
    expect(find('/videos/:path*')).toMatch(/max-age=604800/);
    // la règle du hero vient APRÈS la règle générale des images : sa valeur l'emporte
    const order = headers.map((rule) => rule.source);
    expect(order.indexOf('/images/hero/:path*')).toBeGreaterThan(order.indexOf('/images/:path*'));
  });
});
