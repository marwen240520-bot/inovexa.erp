import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { HOME_SEO } from '@/components/home/homeSeo';
import fr from '@/content/site/i18n/fr.json';
import en from '@/content/site/i18n/en.json';
import es from '@/content/site/i18n/es.json';
import { SUPPORTED_LANGUAGES, type Lang } from '@/lib/i18n';
import { DEMO_VIDEO_DURATION, DEMO_VIDEO_SECONDS, DEMO_VIDEO_UPLOAD_DATE, demoVideoPath, demoVideoThumbnailPath } from '@/lib/site/demoVideo';
import { HERO_AVIF_SRCSET, HERO_FALLBACK, HERO_HEIGHT, HERO_WEBP_SRCSET, HERO_WIDTH } from '@/lib/site/heroImages';
import { PAGE_UPDATED } from '@/lib/site/pageDates';
import { PAGE_SEO, type SeoPageName } from '@/lib/site/pageSeo';
import { PRIVATE_TITLES } from '@/lib/site/privateMetadata';
import {
  blogPostingLd, breadcrumbLd, buildPageMetadata, fitMetaDescription, fitMetaTitle, hreflangMap, itemListLd, ogImage, organizationLd, pageGraph, pathsForPage, softwareApplicationLd, videoLd, websiteLd,
} from '@/lib/site/seo';
import { hostRedirects, normaliseSiteUrl, twinHost } from '@/lib/site/siteHost';
import { SITE_URL, absoluteUrl } from '@/lib/site/siteUrl';

const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const onDisk = (webPath: string) => path.join(PUBLIC_DIR, webPath.replace(/^\//, ''));
const pageNames = Object.keys(PAGE_SEO) as SeoPageName[];

describe('titres et descriptions : longueurs que Google affiche en entier', () => {
  it('chaque page, chaque langue : titre de 60 caractères au plus, description de 110 à 160', () => {
    const problems: string[] = [];
    for (const name of pageNames) {
      for (const lang of SUPPORTED_LANGUAGES) {
        const { title, description } = PAGE_SEO[name][lang];
        if (title.length > 60 || title.length < 20) problems.push(`${name}/${lang} titre ${title.length}`);
        if (description.length < 110 || description.length > 160) problems.push(`${name}/${lang} description ${description.length}`);
      }
    }
    for (const lang of SUPPORTED_LANGUAGES) {
      const { title, description } = HOME_SEO[lang];
      if (title.length > 60) problems.push(`accueil/${lang} titre ${title.length}`);
      if (description.length < 110 || description.length > 160) problems.push(`accueil/${lang} description ${description.length}`);
    }
    expect(problems).toEqual([]);
  });

  it("aucun titre ni aucune description en double dans une langue (accueil compris)", () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const titles = [...pageNames.map((name) => PAGE_SEO[name][lang].title), HOME_SEO[lang].title];
      const descriptions = [...pageNames.map((name) => PAGE_SEO[name][lang].description), HOME_SEO[lang].description];
      expect(new Set(titles).size).toBe(titles.length);
      expect(new Set(descriptions).size).toBe(descriptions.length);
    }
  });

  it('chaque écran privé a un titre dans les trois langues', () => {
    for (const screen of Object.values(PRIVATE_TITLES)) for (const lang of SUPPORTED_LANGUAGES) expect(screen[lang].length).toBeGreaterThan(3);
  });
});

describe('longueur des titres et descriptions : raccourcis sans rien inventer', () => {
  it('un titre qui tient (60 caractères) est rendu tel quel, avec ses espaces normalisés', () => {
    expect(fitMetaTitle('Inovexa ERP : ERP gratuit, en ligne')).toBe('Inovexa ERP : ERP gratuit, en ligne');
    expect(fitMetaTitle('  Un   titre \n court ')).toBe('Un titre court');
    expect(fitMetaTitle('A'.repeat(60))).toBe('A'.repeat(60));
  });

  it('un titre trop long perd d\'abord la marque finale, puis la parenthèse finale, puis ce qui suit le « : »', () => {
    expect(fitMetaTitle("ERP News: The 'Autonomous Enterprise' Race Heats Up – Inovexa")).toBe("ERP News: The 'Autonomous Enterprise' Race Heats Up");
    expect(fitMetaTitle('12 Best Open-Source ERP Systems in 2026 (Free and Self-Hosted)')).toBe('12 Best Open-Source ERP Systems in 2026');
    expect(fitMetaTitle("Coûts cachés de l'ERP en 2026 : ce que SAP et NetSuite ne disent pas")).toBe("Coûts cachés de l'ERP en 2026");
    expect(fitMetaTitle('Costos ocultos del ERP 2026: lo que SAP y NetSuite no te dicen')).toBe('Costos ocultos del ERP 2026');
  });

  it('dernier recours : coupé à la limite d\'un mot avec « … », jamais au-delà de 60 caractères', () => {
    const long = fitMetaTitle('Un très long titre sans aucun séparateur ni parenthèse qui dépasse largement les soixante caractères permis');
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith('…')).toBe(true);
    expect(long).not.toMatch(/\s…$/);
    const unbroken = fitMetaTitle('x'.repeat(90));
    expect(unbroken.length).toBe(60);
  });

  it('une description de plus de 160 caractères est coupée à la limite d\'un mot ; sinon elle est intacte', () => {
    const original = 'How growing SMEs in Europe and Africa are closing the ERP gap: data, funding programs, and a 90-day playbook for Tunisia, Morocco, Italy, Spain, France, and Greece.';
    expect(original.length).toBe(164);
    const cut = fitMetaDescription(original);
    expect(cut.length).toBeLessThanOrEqual(160);
    expect(cut.endsWith('…')).toBe(true);
    expect(original.startsWith(cut.slice(0, -1))).toBe(true);
    expect(fitMetaDescription('Courte description.')).toBe('Courte description.');
    expect(fitMetaDescription('a'.repeat(160))).toBe('a'.repeat(160));
  });

  it('buildPageMetadata applique la limite au titre et à la description (page, Open Graph et Twitter)', () => {
    const meta = buildPageMetadata({
      lang: 'en', title: 'Cloud ERP Adoption Rises Among SMEs in Europe and Africa – Inovexa', description: 'd'.repeat(30) + ' ' + 'mot '.repeat(40),
      paths: { en: '/en/blog/x' },
    });
    const title = meta.title as string;
    expect(title).toBe('Cloud ERP Adoption Rises Among SMEs in Europe and Africa');
    expect((meta.description as string).length).toBeLessThanOrEqual(160);
    expect((meta.openGraph as { title: string }).title).toBe(title);
    expect((meta.twitter as { title: string }).title).toBe(title);
    expect((meta.twitter as { description: string }).description).toBe(meta.description);
  });

  it('les 70 articles : titre de 60 caractères au plus et description de 160 au plus, dans leur langue, une fois raccourcis', () => {
    const dir = path.resolve(__dirname, '..', 'content', 'site', 'posts');
    const files = fs.readdirSync(dir).filter((name) => name.endsWith('.json') && name !== 'index.json');
    expect(files).toHaveLength(70);
    const titles = new Set<string>();
    for (const name of files) {
      const post = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')) as { seoTitle?: string; title: string; description: string };
      const title = fitMetaTitle(post.seoTitle || `${post.title} | Inovexa ERP`);
      expect(title.length, `${name} : « ${title} »`).toBeLessThanOrEqual(60);
      expect(title.length, name).toBeGreaterThan(15);
      expect(fitMetaDescription(post.description).length, name).toBeLessThanOrEqual(160);
      titles.add(title);
    }
    // aucun doublon de titre entre articles : le raccourcissement ne rend jamais deux titres identiques
    expect(titles.size).toBe(70);
  });
});

describe('métadonnées : adresse canonique, hreflang, Open Graph, Twitter', () => {
  it("une page existe dans les trois langues : canonique de sa langue, mêmes hreflang quelle que soit la langue demandée", () => {
    const expected = { fr: `${SITE_URL}/products`, en: `${SITE_URL}/en/products`, es: `${SITE_URL}/es/products`, 'x-default': `${SITE_URL}/en/products` };
    for (const lang of SUPPORTED_LANGUAGES) {
      const meta = buildPageMetadata({ lang, title: 'T', description: 'D', paths: pathsForPage('/products') });
      expect(meta.alternates?.canonical).toBe(expected[lang]);
      expect(meta.alternates?.languages).toEqual(expected);
      expect(meta.openGraph).toMatchObject({ url: expected[lang], siteName: 'Inovexa ERP', type: 'website' });
      expect(meta.twitter).toMatchObject({ card: 'summary_large_image' });
    }
  });

  it("le x-default est l'anglais (repli des marchés dont la langue n'est pas gérée) ; l'accueil est « / », « /en », « /es »", () => {
    const map = hreflangMap(pathsForPage('/'));
    expect(map['x-default']).toBe(`${SITE_URL}/en`);
    expect(map.fr).toBe(`${SITE_URL}/`);
    expect(map.en).toBe(`${SITE_URL}/en`);
    expect(map.es).toBe(`${SITE_URL}/es`);
  });

  it('og:locale et langues alternatives', () => {
    const meta = buildPageMetadata({ lang: 'es', title: 'T', description: 'D', paths: pathsForPage('/') });
    expect(meta.openGraph).toMatchObject({ locale: 'es_ES', alternateLocale: ['fr_FR', 'en_US'] });
  });

  it("un article n'a que ses versions existantes ; type « article » avec date de publication", () => {
    const meta = buildPageMetadata({
      lang: 'en', title: 'T', description: 'D', paths: { en: '/en/blog/a-post' }, type: 'article', published: '2026-03-01', section: 'Guide',
    });
    expect(meta.alternates?.languages).toEqual({ en: `${SITE_URL}/en/blog/a-post`, 'x-default': `${SITE_URL}/en/blog/a-post` });
    expect(meta.openGraph).toMatchObject({ type: 'article', publishedTime: '2026-03-01', section: 'Guide' });
  });

  it('une page à adresse unique (inscription) : canonique seulement, pas de hreflang', () => {
    const meta = buildPageMetadata({ lang: 'fr', title: 'T', description: 'D', paths: { fr: '/auth/register' }, singleUrl: true });
    expect(meta.alternates).toEqual({ canonical: `${SITE_URL}/auth/register` });
  });

  it("la langue demandée doit avoir une adresse", () => {
    expect(() => buildPageMetadata({ lang: 'es', title: 'T', description: 'D', paths: { en: '/en' } })).toThrow();
  });

  it('image de partage absolue de 1200×630 dans chaque langue', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const image = ogImage(lang);
      expect(image.url).toBe(`${SITE_URL}/images/og/inovexa-erp-${lang}.png`);
      expect([image.width, image.height]).toEqual([1200, 630]);
      expect(image.alt.length).toBeGreaterThan(10);
    }
  });
});

describe('données structurées JSON-LD', () => {
  const lang: Lang = 'en';
  const graph = pageGraph({
    page: { lang, path: '/en/sectors/commerce', title: 'T', description: 'D' },
    crumbs: [
      { name: 'Home', path: '/en' },
      { name: 'Industries', path: '/en/sectors' },
      { name: 'Commerce', path: '/en/sectors/commerce' },
    ],
    extra: [softwareApplicationLd({ lang, path: '/en/sectors/commerce', description: 'D', features: ['Sales'] })],
  });
  const nodes = graph['@graph'] as Array<Record<string, any>>;

  it('graphe : organisation, site, page, fil d\'Ariane, application — identifiants uniques et liés', () => {
    expect(graph['@context']).toBe('https://schema.org');
    expect(nodes.map((n) => n['@type'])).toEqual(['Organization', 'WebSite', 'WebPage', 'BreadcrumbList', 'SoftwareApplication']);
    const ids = nodes.map((n) => n['@id']);
    expect(new Set(ids).size).toBe(ids.length);
    const page = nodes[2];
    expect(page.url).toBe(`${SITE_URL}/en/sectors/commerce`);
    expect(page.breadcrumb).toEqual({ '@id': `${SITE_URL}/en/sectors/commerce#breadcrumb` });
    expect(page.isPartOf).toEqual({ '@id': websiteLd()['@id'] });
    expect(nodes[1].publisher).toEqual({ '@id': organizationLd()['@id'] });
  });

  it("organisation : réseaux, contact et adresse réels (Tunis), logo en image", () => {
    const org = organizationLd() as Record<string, any>;
    expect(org.sameAs).toEqual(expect.arrayContaining(['https://x.com/Inovexa_erp/', 'https://www.tiktok.com/@inovexa.erp']));
    expect(org.address).toEqual({ '@type': 'PostalAddress', addressLocality: 'Tunis', addressCountry: 'TN' });
    expect(org.email).toBe('contact@inovexa-erp.com');
    expect(org.logo.url).toBe(`${SITE_URL}/images/logo.png`);
    expect(org.contactPoint[0].availableLanguage).toEqual(['French', 'English', 'Spanish']);
  });

  it("fil d'Ariane : positions 1, 2, 3 et adresses absolues", () => {
    const list = breadcrumbLd([{ name: 'A', path: '/' }, { name: 'B', path: '/en/x' }], '/en/x') as Record<string, any>;
    expect(list.itemListElement.map((i: any) => i.position)).toEqual([1, 2]);
    expect(list.itemListElement.every((i: any) => i.item.startsWith(SITE_URL))).toBe(true);
  });

  it("l'application est gratuite : offre à 0, accessible gratuitement", () => {
    const app = nodes[4];
    expect(app.isAccessibleForFree).toBe(true);
    expect(app.offers).toMatchObject({ '@type': 'Offer', price: '0' });
    expect(app.featureList).toEqual(['Sales']);
  });

  it("vidéo : durée ISO 8601 cohérente avec les secondes, date valide, aperçu et fichier en adresses absolues", () => {
    expect(DEMO_VIDEO_DURATION).toBe(`PT${Math.floor(DEMO_VIDEO_SECONDS / 60)}M${DEMO_VIDEO_SECONDS % 60}S`);
    expect(Number.isNaN(Date.parse(DEMO_VIDEO_UPLOAD_DATE))).toBe(false);
    const video = videoLd({
      lang: 'fr', name: 'N', description: 'D', contentUrl: absoluteUrl(demoVideoPath('fr')), thumbnailUrl: absoluteUrl(demoVideoThumbnailPath('fr')),
      uploadDate: DEMO_VIDEO_UPLOAD_DATE, duration: DEMO_VIDEO_DURATION,
    }) as Record<string, any>;
    expect(video['@type']).toBe('VideoObject');
    expect(video.thumbnailUrl[0]).toBe(`${SITE_URL}/images/video/inovexa-demo-fr.jpg`);
    expect(video.contentUrl).toBe(`${SITE_URL}/videos/inovexa-demo-fr.mp4`);
  });

  it("article : l'auteur est l'organisation, jamais une personne inventée", () => {
    const post = blogPostingLd({ lang: 'fr', path: '/blog/x-fr', title: 'T', description: 'D', published: '2026-02-03', section: 'Guide' }) as Record<string, any>;
    expect(post.author['@type']).toBe('Organization');
    expect(post.author.name).toBe('Inovexa ERP Team');
    expect(post.datePublished).toBe('2026-02-03');
    expect(post.image[0]).toBe(`${SITE_URL}/images/og/inovexa-erp-fr.png`);
  });

  it('liste d\'éléments numérotée à partir de 1', () => {
    const list = itemListLd([{ name: 'A', path: '/a' }, { name: 'B', path: '/b' }]) as Record<string, any>;
    expect(list.itemListElement.map((i: any) => [i.position, i.url])).toEqual([[1, `${SITE_URL}/a`], [2, `${SITE_URL}/b`]]);
  });
});

describe('hôte du site : une seule adresse (www)', () => {
  it("l'adresse par défaut est celle de la documentation, en www", () => {
    expect(normaliseSiteUrl(undefined)).toBe('https://www.inovexa-erp.com');
    expect(normaliseSiteUrl('')).toBe('https://www.inovexa-erp.com');
    expect(normaliseSiteUrl('   ')).toBe('https://www.inovexa-erp.com');
    expect(normaliseSiteUrl('inovexa-erp.com')).toBe('https://inovexa-erp.com');
    expect(normaliseSiteUrl('https://exemple.tn/chemin/')).toBe('https://exemple.tn');
    expect(normaliseSiteUrl('http://localhost:3000/')).toBe('http://localhost:3000');
    expect(normaliseSiteUrl('http://')).toBe('https://www.inovexa-erp.com');
  });

  it("l'hôte « jumeau » : www ↔ sans www, jamais pour localhost, une IP ou un sous-domaine", () => {
    expect(twinHost('www.inovexa-erp.com')).toBe('inovexa-erp.com');
    expect(twinHost('inovexa-erp.com')).toBe('www.inovexa-erp.com');
    expect(twinHost('exemple.com.tn')).toBe('www.exemple.com.tn');
    expect(twinHost('www.exemple.com.tn')).toBe('exemple.com.tn');
    for (const host of ['localhost', '127.0.0.1', '192.168.1.10', 'app.exemple.com', 'a.b.exemple.com', '[::1]', 'localhost:3000', '', 'www']) {
      expect(twinHost(host)).toBeNull();
    }
  });

  it("la redirection ramène l'hôte jumeau vers l'hôte canonique (301, chemin conservé) ; désactivable ; absente en local", () => {
    const rules = hostRedirects('https://www.inovexa-erp.com');
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({ source: '/:path*', destination: 'https://www.inovexa-erp.com/:path*', permanent: true });
    const host = new RegExp(`^${rules[0].has[0].value}$`);
    expect(host.test('inovexa-erp.com')).toBe(true);
    expect(host.test('inovexaXerp.com')).toBe(false);
    expect(host.test('www.inovexa-erp.com')).toBe(false);
    // site publié sans www : c'est l'hôte www qui est ramené vers lui
    expect(hostRedirects('https://inovexa-erp.com')[0].destination).toBe('https://inovexa-erp.com/:path*');
    expect(hostRedirects('https://www.inovexa-erp.com', 'off')).toEqual([]);
    expect(hostRedirects('https://www.inovexa-erp.com', ' OFF ')).toEqual([]);
    expect(hostRedirects('http://localhost:3000')).toEqual([]);
    expect(hostRedirects('https://app.exemple.com')).toEqual([]);
  });
});

describe('plan du site (sitemap.xml) et robots.txt', () => {
  const entries = sitemap();
  const byUrl = new Map(entries.map((entry) => [entry.url, entry]));

  it('173 adresses : 9 pages × 3 langues, l\'inscription, 19 secteurs × 3 langues, 6 régions × 3 langues, 70 articles ; toutes uniques et en https absolu', () => {
    expect(entries).toHaveLength(9 * 3 + 1 + 19 * 3 + 6 * 3 + 70);
    expect(byUrl.size).toBe(entries.length);
    expect(entries.every((entry) => entry.url.startsWith(`${SITE_URL}/`))).toBe(true);
    expect(entries.filter((entry) => entry.url === `${SITE_URL}/auth/register`)).toHaveLength(1);
  });

  it("aucun écran privé n'y figure", () => {
    const forbidden = ['/dashboard', '/admin', '/transporteur', '/auth/login', '/auth/forgot-password', '/auth/verify-email', '/account', '/setup', '/reset-password', '/api'];
    for (const entry of entries) {
      for (const prefix of forbidden) expect(entry.url.startsWith(`${SITE_URL}${prefix}`), entry.url).toBe(false);
    }
  });

  it('chaque version listée existe dans le plan, et les versions se renvoient l\'une à l\'autre (réciprocité hreflang)', () => {
    const problems: string[] = [];
    for (const entry of entries) {
      const languages = entry.alternates?.languages as Record<string, string> | undefined;
      if (!languages) continue;
      if (!Object.values(languages).includes(entry.url)) problems.push(`${entry.url} absent de ses propres alternatives`);
      for (const target of Object.values(languages)) {
        const other = byUrl.get(target);
        if (!other) { problems.push(`${entry.url} → ${target} : adresse absente du plan`); continue; }
        expect(JSON.stringify(other.alternates?.languages)).toBe(JSON.stringify(languages));
      }
      // x-default : l'anglais quand il existe, sinon le français
      const fallback = languages.en ?? languages.fr;
      if (fallback) expect(languages['x-default']).toBe(fallback);
    }
    expect(problems).toEqual([]);
  });

  it("les adresses de l'accueil et des pages : fr sans préfixe, /en/…, /es/…", () => {
    for (const path of ['', '/products', '/sectors', '/about', '/contact', '/privacy', '/terms', '/blog']) {
      expect(byUrl.has(`${SITE_URL}${path || '/'}`), `fr ${path}`).toBe(true);
      expect(byUrl.has(`${SITE_URL}/en${path}`), `en ${path}`).toBe(true);
      expect(byUrl.has(`${SITE_URL}/es${path}`), `es ${path}`).toBe(true);
    }
    expect(byUrl.has(`${SITE_URL}/sectors/commerce`)).toBe(true);
    expect(byUrl.has(`${SITE_URL}/en/sectors/healthcare`)).toBe(true);
    expect(byUrl.has(`${SITE_URL}/es/sectors/other`)).toBe(true);
  });

  it('les articles sont à leur adresse de langue ; ceux qui existent en trois langues se renvoient l\'un à l\'autre', () => {
    const posts = entries.filter((entry) => /\/blog\/[^/]+$/.test(entry.url));
    expect(posts).toHaveLength(70);
    const french = posts.filter((entry) => /-fr$/.test(entry.url));
    const spanish = posts.filter((entry) => /-es$/.test(entry.url));
    const english = posts.filter((entry) => !/-(fr|es)$/.test(entry.url));
    expect([french.length, spanish.length, english.length]).toEqual([19, 12, 39]);
    expect(spanish.every((entry) => entry.url.includes('/es/blog/'))).toBe(true);
    expect(english.every((entry) => entry.url.includes('/en/blog/'))).toBe(true);
    expect(french.every((entry) => !/\/(en|es)\/blog\//.test(entry.url))).toBe(true);
    // 12 articles français sont des traductions (renvoi croisé en, es, fr) ; 7 n'existent qu'en français (leur adresse et x-default, qui est alors le français)
    const frenchOnly = french.filter((entry) => Object.keys(entry.alternates?.languages ?? {}).length === 2);
    expect(frenchOnly).toHaveLength(7);
    expect(frenchOnly.every((entry) => Object.keys(entry.alternates?.languages ?? {}).sort().join() === 'fr,x-default' && entry.alternates?.languages?.['x-default'] === entry.url)).toBe(true);
    expect(french.filter((entry) => !frenchOnly.includes(entry)).every((entry) => Object.keys(entry.alternates?.languages ?? {}).sort().join() === 'en,es,fr,x-default')).toBe(true);
    // article disponible dans une seule langue : sa propre adresse et x-default
    const single = english.filter((entry) => Object.keys(entry.alternates?.languages ?? {}).length === 2);
    expect(single).toHaveLength(27);
  });

  it("« lastmod » seulement quand il est vrai : pages listées dans PAGE_UPDATED et articles (date de publication)", () => {
    const withDate = entries.filter((entry) => entry.lastModified);
    for (const entry of withDate) {
      const when = new Date(entry.lastModified as Date);
      expect(Number.isNaN(when.getTime())).toBe(false);
      expect(when.getTime()).toBeLessThanOrEqual(Date.now());
    }
    for (const entry of entries) {
      const isPost = /\/blog\/[^/]+$/.test(entry.url);
      if (isPost) continue;
      const rel = entry.url.replace(SITE_URL, '').replace(/^\/(en|es)(?=\/|$)/, '') || '/';
      const key = rel.startsWith('/sectors/') ? '/sectors' : rel.startsWith('/markets/') ? '/markets' : rel;
      expect(Boolean(entry.lastModified), entry.url).toBe(key in PAGE_UPDATED);
    }
  });

  it("l'accueil de chaque langue annonce sa vidéo de démonstration (aperçu et fichier en adresses absolues)", () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const entry = byUrl.get(`${SITE_URL}${lang === 'fr' ? '/' : `/${lang}`}`);
      expect(entry?.videos).toHaveLength(1);
      const video = entry!.videos![0];
      expect(video.thumbnail_loc).toBe(`${SITE_URL}/images/video/inovexa-demo-${lang}.jpg`);
      expect(video.content_loc).toBe(`${SITE_URL}/videos/inovexa-demo-${lang}.mp4`);
      expect(video.duration).toBe(DEMO_VIDEO_SECONDS);
    }
    expect(entries.filter((entry) => entry.videos)).toHaveLength(3);
  });

  it("robots.txt : tout est ouvert sauf l'API et les trois espaces connectés ; les écrans « noindex » restent explorables ; pas de Host", () => {
    const rules = robots();
    const rule = (Array.isArray(rules.rules) ? rules.rules[0] : rules.rules) as { userAgent: string; allow: string; disallow: string[] };
    expect(rule.userAgent).toBe('*');
    expect(rule.allow).toBe('/');
    expect(rule.disallow).toEqual(['/api/', '/dashboard/', '/admin/', '/transporteur/']);
    expect(rules.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    expect((rules as Record<string, unknown>).host).toBeUndefined();
  });
});

describe('fichiers de référencement présents dans public/ (aucune adresse annoncée sans fichier)', () => {
  it('images de partage 1200×630, une par langue', async () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const file = onDisk(new URL(ogImage(lang).url).pathname);
      expect(fs.existsSync(file), file).toBe(true);
      const meta = await sharp(file).metadata();
      expect([meta.width, meta.height, meta.format]).toEqual([1200, 630, 'png']);
      expect(fs.statSync(file).size).toBeLessThan(300 * 1024);
    }
  });

  it('vignettes (1280×720) et fichiers des vidéos de démonstration', async () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const thumb = onDisk(demoVideoThumbnailPath(lang));
      expect(fs.existsSync(thumb), thumb).toBe(true);
      const meta = await sharp(thumb).metadata();
      expect([meta.width, meta.height, meta.format]).toEqual([1280, 720, 'jpeg']);
      const video = onDisk(demoVideoPath(lang));
      expect(fs.existsSync(video), video).toBe(true);
      expect(fs.statSync(video).size).toBeGreaterThan(1_000_000);
    }
  });

  it("l'image de fond de l'accueil : AVIF et WebP en 4 largeurs, même cadrage que l'original, poids bornés", async () => {
    const original = await sharp(onDisk('/images/3.png')).metadata();
    expect([original.width, original.height]).toEqual([HERO_WIDTH, HERO_HEIGHT]);
    for (const [srcset, format] of [[HERO_AVIF_SRCSET, 'heif'], [HERO_WEBP_SRCSET, 'webp']] as const) {
      const items = srcset.split(',').map((part) => part.trim().split(' '));
      expect(items.map(([, w]) => w)).toEqual(['640w', '960w', '1280w', '1672w']);
      for (const [url, descriptor] of items) {
        const file = onDisk(url);
        expect(fs.existsSync(file), url).toBe(true);
        const meta = await sharp(file).metadata();
        const width = Number(descriptor.replace('w', ''));
        expect(meta.width).toBe(width);
        expect(meta.format).toBe(format);
        // même rapport largeur / hauteur que l'original (à un pixel près) : le cadrage « cover » et l'orbite des secteurs restent alignés
        expect(Math.abs((meta.height as number) - (HERO_HEIGHT * width) / HERO_WIDTH)).toBeLessThanOrEqual(1);
        expect(url).toMatch(/hero-\d+-[0-9a-f]{10}\.(avif|webp)$/);
        expect(fs.statSync(file).size).toBeLessThan(80 * 1024); // le PNG d'origine pèse 1,2 Mo
      }
    }
    expect(fs.existsSync(onDisk(HERO_FALLBACK))).toBe(true);
  });

  it('icônes du manifeste, icône Apple et logo allégé', async () => {
    const data = manifest();
    expect(data).toMatchObject({ name: 'Inovexa ERP', start_url: '/', scope: '/', display: 'standalone', lang: 'fr' });
    expect(data.icons?.map((icon) => icon.sizes)).toEqual(['192x192', '512x512', '512x512']);
    expect(data.icons?.some((icon) => icon.purpose === 'maskable')).toBe(true);
    for (const icon of data.icons ?? []) {
      const meta = await sharp(onDisk(icon.src)).metadata();
      expect(`${meta.width}x${meta.height}`).toBe(icon.sizes);
    }
    const apple = await sharp(onDisk('/images/icons/apple-touch-icon.png')).metadata();
    expect([apple.width, apple.height]).toEqual([180, 180]);
    const logo = await sharp(onDisk('/images/logo-92.png')).metadata();
    expect([logo.width, logo.height]).toEqual([92, 77]);
    expect(fs.statSync(onDisk('/images/logo-92.png')).size).toBeLessThan(10 * 1024);
  });
});

describe('textes du site ajoutés pour les adresses par langue', () => {
  it('les clés existent dans les trois langues', () => {
    const dicts = { fr, en, es } as Record<string, any>;
    for (const lang of SUPPORTED_LANGUAGES) {
      const d = dicts[lang];
      for (const value of [d.nav.sectors, d.footer.allIndustries, d.footer.language, d.breadcrumb.label, d.blog.otherLanguage, d.blog.allPosts, d.notFound.title, d.notFound.message, d.notFound.goHome]) {
        expect(typeof value === 'string' && value.length > 1, lang).toBe(true);
      }
    }
  });
});
