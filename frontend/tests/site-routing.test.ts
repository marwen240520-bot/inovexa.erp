import { describe, expect, it } from 'vitest';
import postsIndex from '@/content/site/posts/index.json';
import { SECTORS } from '@/lib/catalog';
import { MISSING_PAGE_PATH, canonicalPostLocation, isMissingSitePage } from '@/lib/site/knownPaths';
import { postPath } from '@/lib/site/paths';
import { LANG_REQUEST_HEADER, decideSiteLanguage, isBotUserAgent, preferredLanguage } from '@/lib/site/langRouting';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const get = (pathname: string, extra: Partial<Parameters<typeof decideSiteLanguage>[0]> = {}) => decideSiteLanguage({ pathname, method: 'GET', userAgent: CHROME, ...extra });

describe('langue des pages publiques d\'après leur adresse', () => {
  it("l'en-tête de requête s'appelle x-lang", () => expect(LANG_REQUEST_HEADER).toBe('x-lang'));

  it("/en/… et /es/… : l'adresse décide, jamais le cookie ni le navigateur ; le cookie mémorise la langue", () => {
    expect(get('/en/products', { cookieLang: 'es', acceptLanguage: 'fr-FR' })).toEqual({ kind: 'pass', lang: 'en', setCookie: 'en', varies: false });
    expect(get('/es', { acceptLanguage: 'en' })).toEqual({ kind: 'pass', lang: 'es', setCookie: 'es', varies: false });
    // déjà mémorisé : pas de nouveau cookie
    expect(get('/en/blog', { cookieLang: 'en' })).toEqual({ kind: 'pass', lang: 'en', setCookie: undefined, varies: false });
    // une page qui n'existe pas sous /en : la langue de l'adresse sert à la 404, mais ne s'enregistre pas
    expect(get('/en/unknown-page')).toEqual({ kind: 'pass', lang: 'en', setCookie: undefined, varies: false });
  });

  it('/fr/… redirige définitivement vers l\'adresse sans préfixe', () => {
    expect(get('/fr/products')).toEqual({ kind: 'redirect', location: '/products', status: 308, varies: false });
    expect(get('/fr')).toEqual({ kind: 'redirect', location: '/', status: 308, varies: false });
    expect(get('/fr/blog/un-article-fr')).toEqual({ kind: 'redirect', location: '/blog/un-article-fr', status: 308, varies: false });
  });

  it('sans préférence : français, sans redirection ; seule la racine varie selon langue, cookie et robot', () => {
    expect(get('/')).toEqual({ kind: 'pass', lang: 'fr', varies: true });
    expect(get('/products')).toEqual({ kind: 'pass', lang: 'fr', varies: false });
    expect(get('/sectors/commerce', { acceptLanguage: 'fr-FR,fr;q=0.9' })).toEqual({ kind: 'pass', lang: 'fr', varies: false });
  });

  it("racine : le navigateur ou le cookie demandent une autre langue → redirection temporaire vers /en ou /es", () => {
    expect(get('/', { acceptLanguage: 'en-US,en;q=0.9' })).toEqual({ kind: 'redirect', location: '/en', status: 307, varies: true });
    expect(get('/', { acceptLanguage: 'es-ES,es;q=0.9' })).toEqual({ kind: 'redirect', location: '/es', status: 307, varies: true });
    expect(get('/', { cookieLang: 'es' })).toEqual({ kind: 'redirect', location: '/es', status: 307, varies: true });
    // le cookie l'emporte sur le navigateur, dans les deux sens
    expect(get('/', { cookieLang: 'fr', acceptLanguage: 'en' })).toEqual({ kind: 'pass', lang: 'fr', varies: true });
    expect(get('/', { cookieLang: 'en', acceptLanguage: 'fr' })).toEqual({ kind: 'redirect', location: '/en', status: 307, varies: true });
    // première langue gérée de la liste (l'allemand n'est pas géré)
    expect(get('/', { acceptLanguage: 'de-DE,de;q=0.9,es;q=0.8' })).toEqual({ kind: 'redirect', location: '/es', status: 307, varies: true });
    expect(get('/', { acceptLanguage: 'de-DE,de;q=0.9' })).toEqual({ kind: 'pass', lang: 'fr', varies: true });
    // cookie invalide : ignoré
    expect(get('/', { cookieLang: 'xx', acceptLanguage: 'fr' })).toEqual({ kind: 'pass', lang: 'fr', varies: true });
  });

  it("pages profondes (v17) : l'adresse décide, jamais le navigateur ni le cookie — pas de redirection, pas de Vary", () => {
    const deep = ['/products', '/about', '/contact', '/privacy', '/terms', '/blog', '/sectors', '/sectors/commerce', '/markets', '/markets/tunisia', '/blog/un-article-fr'];
    for (const path of deep) {
      for (const extra of [{ acceptLanguage: 'en-US,en;q=0.9' }, { acceptLanguage: 'es-ES,es;q=0.9' }, { cookieLang: 'en' }, { cookieLang: 'es', acceptLanguage: 'en' }]) {
        expect(get(path, extra), `${path} ${JSON.stringify(extra)}`).toEqual({ kind: 'pass', lang: 'fr', varies: false });
      }
    }
  });

  it('les robots et les aperçus de liens reçoivent le français, jamais une redirection', () => {
    const bots = [
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      'WhatsApp/2.23.20 A',
      'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/109 Mobile Safari/537.36 Chrome-Lighthouse',
      'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
    ];
    for (const userAgent of bots) {
      expect(isBotUserAgent(userAgent)).toBe(true);
      expect(get('/', { userAgent, acceptLanguage: 'en', cookieLang: 'es' })).toEqual({ kind: 'pass', lang: 'fr', varies: true });
      expect(get('/products', { userAgent, acceptLanguage: 'en', cookieLang: 'es' })).toEqual({ kind: 'pass', lang: 'fr', varies: false });
    }
    expect(isBotUserAgent(CHROME)).toBe(false);
    expect(isBotUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Mobile/15E148 Instagram 300.0 Safari')).toBe(false);
    expect(isBotUserAgent(undefined)).toBe(false);
  });

  it('seules les lectures sont redirigées', () => {
    expect(decideSiteLanguage({ pathname: '/', method: 'POST', acceptLanguage: 'en', userAgent: CHROME })).toEqual({ kind: 'pass', lang: 'fr', varies: true });
    expect(decideSiteLanguage({ pathname: '/', method: 'HEAD', acceptLanguage: 'en', userAgent: CHROME })).toMatchObject({ kind: 'redirect', status: 307 });
  });

  it("un article n'est jamais redirigé d'après la personne : sa langue est celle de son adresse (la page le redirige elle-même)", () => {
    expect(get('/blog/un-article', { cookieLang: 'es', acceptLanguage: 'es' })).toEqual({ kind: 'pass', lang: 'fr', varies: false });
    expect(get('/blog/un-article-fr', { acceptLanguage: 'en' })).toEqual({ kind: 'pass', lang: 'fr', varies: false });
  });

  it("les autres pages (connexion, tableau de bord, inscription…) n'ont pas de langue imposée par l'adresse", () => {
    for (const path of ['/auth/login', '/auth/register', '/dashboard', '/dashboard/sales', '/setup', '/account', '/api/health']) {
      expect(get(path, { cookieLang: 'es', acceptLanguage: 'en' })).toEqual({ kind: 'pass', lang: null, varies: false });
    }
  });

  it("choix de la langue du navigateur : première langue gérée, qualité ignorée, majuscules tolérées", () => {
    expect(preferredLanguage('EN-gb,fr;q=0.8')).toBe('en');
    expect(preferredLanguage('fr-CH, fr;q=0.9, en;q=0.8')).toBe('fr');
    expect(preferredLanguage('ja,zh;q=0.8')).toBeNull();
    expect(preferredLanguage('')).toBeNull();
    expect(preferredLanguage(null)).toBeNull();
  });
});

describe('adresses sans page (vrai statut 404 posé par le proxy)', () => {
  it('une édition ou un article inconnu est « manquant », avec ou sans préfixe de langue', () => {
    for (const path of ['/sectors/nope', '/en/sectors/nope', '/es/sectors/nope', '/fr/sectors/nope', '/blog/does-not-exist', '/en/blog/does-not-exist', '/es/blog/does-not-exist']) {
      expect(isMissingSitePage(path), path).toBe(true);
    }
    // la casse compte : les codes d'édition et les identifiants d'article sont en minuscules
    expect(isMissingSitePage('/sectors/Commerce')).toBe(true);
    expect(isMissingSitePage('/blog/caf%C3%A9')).toBe(true);
  });

  it('les 19 éditions et les 88 articles existent, dans toutes les langues', () => {
    const codes = SECTORS.map((sector) => sector.code);
    expect(codes).toHaveLength(19);
    for (const code of codes) for (const prefix of ['', '/en', '/es']) expect(isMissingSitePage(`${prefix}/sectors/${code}`), `${prefix}/sectors/${code}`).toBe(false);
    const slugs = (postsIndex as unknown as { slug: string }[]).map((post) => post.slug);
    expect(slugs).toHaveLength(88);
    // un article reste « existant » à l'adresse d'une autre langue : la page le redirige (308) vers l'adresse de sa langue
    for (const slug of slugs) for (const prefix of ['', '/en', '/es']) expect(isMissingSitePage(`${prefix}/blog/${slug}`), `${prefix}/blog/${slug}`).toBe(false);
  });

  it("les autres adresses ne sont pas jugées : le routage de Next décide (404 naturel, ou page existante)", () => {
    for (const path of ['/', '/en', '/products', '/en/products', '/sectors', '/en/sectors', '/blog', '/es/blog', '/sectors/commerce/extra', '/blog/a/b', '/unknown', '/en/unknown', '/dashboard/sales', '/auth/login', '/api/health']) {
      expect(isMissingSitePage(path), path).toBe(false);
    }
  });

  it("la barre oblique finale est ignorée ; la réécriture vise un chemin qu'aucune page n'occupe", () => {
    expect(isMissingSitePage('/sectors/nope/')).toBe(true);
    expect(isMissingSitePage('/sectors/commerce/')).toBe(false);
    expect(MISSING_PAGE_PATH.startsWith('/')).toBe(true);
    expect(isMissingSitePage(MISSING_PAGE_PATH)).toBe(false);
    expect(get(MISSING_PAGE_PATH)).toEqual({ kind: 'pass', lang: null, varies: false });
  });
});

describe('articles : une seule adresse, celle de leur langue (308 posé par le proxy)', () => {
  const slugs = (postsIndex as unknown as { slug: string }[]).map((post) => post.slug);

  it('chaque article est à son adresse : aucune redirection', () => {
    for (const slug of slugs) expect(canonicalPostLocation(postPath(slug)), slug).toBeNull();
  });

  it('anciennes adresses : les articles anglais et espagnols passent sous /en et /es, les français restent', () => {
    expect(canonicalPostLocation('/blog/best-erp-software')).toBe('/en/blog/best-erp-software');
    expect(canonicalPostLocation('/blog/erp-news-autonomous-enterprise-2026-es')).toBe('/es/blog/erp-news-autonomous-enterprise-2026-es');
    expect(canonicalPostLocation('/blog/erp-news-autonomous-enterprise-2026-fr')).toBeNull();
  });

  it("article demandé dans la mauvaise langue : renvoyé à l'adresse de sa langue, pour les 88 articles et les trois préfixes", () => {
    for (const slug of slugs) {
      const canonical = postPath(slug);
      for (const wrong of ['/blog', '/en/blog', '/es/blog']) {
        const requested = `${wrong}/${slug}`;
        expect(canonicalPostLocation(requested), requested).toBe(requested === canonical ? null : canonical);
      }
    }
  });

  it('barre oblique finale ignorée ; article inconnu ou autre page : pas concernés', () => {
    expect(canonicalPostLocation('/blog/best-erp-software/')).toBe('/en/blog/best-erp-software');
    expect(canonicalPostLocation('/en/blog/best-erp-software/')).toBeNull();
    for (const path of ['/blog/does-not-exist', '/en/blog/does-not-exist', '/blog', '/en/blog', '/', '/sectors/commerce', '/products', '/auth/login']) {
      expect(canonicalPostLocation(path), path).toBeNull();
    }
  });
});
