import { describe, expect, it } from 'vitest';
// Fonctions pures de l'audit SEO (scripts/seo-audit-core.mjs) : analyse d'un document HTML, du plan du site et des données structurées.
import * as core from '../scripts/seo-audit-core.mjs';

const SITE = 'https://www.inovexa-erp.com';

const PAGE = `<!DOCTYPE html><html lang="fr"><head>
<title>Logiciel ERP &amp; gestion | Inovexa</title>
<meta name="description" content="ERP gratuit, 100 % en ligne"/>
<meta name="robots" content="noindex"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta property="og:title" content="Titre OG"/>
<meta name="twitter:card" content="summary_large_image"/>
<link rel="canonical" href="${SITE}/products"/>
<link rel="alternate" hreflang="fr" href="${SITE}/products"/>
<link rel="alternate" hreflang="en" href="${SITE}/en/products"/>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"Inovexa ERP","url":"${SITE}"}</script>
<script type="application/ld+json">{ceci n'est pas du JSON}</script>
</head><body>
<header><a href="/">Accueil</a></header>
<main>
<h1>Un seul titre</h1><h2>Section</h2><h4>Saut de niveau</h4>
<p>Un deux trois quatre cinq six.</p>
<script>var inutile = "mots mots mots";</script>
<a href="/sectors/commerce#haut">Commerce</a>
<a href="${SITE}/en/products/">Produits</a>
<a href="https://example.org/x">Externe</a>
<a href="mailto:contact@inovexa-erp.com">Courriel</a>
<img src="/a.png" alt="Logo" width="10" height="10" loading="lazy"/>
<img src="/b.png"/>
</main>
<footer><a href="/about">À propos</a></footer>
</body></html>`;

describe('audit SEO : texte et attributs', () => {
  it('décode les entités courantes', () => {
    expect(core.decodeEntities('A &amp; B &quot;c&quot; &#39;d&#39; &lt;e&gt; f&nbsp;g')).toBe('A & B "c" \'d\' <e> f g');
  });

  it("lit les attributs d'une balise (guillemets doubles, simples, sans guillemets, sans valeur)", () => {
    expect(core.parseAttributes('<a href="/x" TARGET=\'_blank\' rel=nofollow hidden>')).toEqual({ href: '/x', target: '_blank', rel: 'nofollow', hidden: '' });
  });

  it('texte visible : sans scripts, styles, SVG ni commentaires', () => {
    expect(core.visibleText('<p>Bonjour <b>le</b> monde</p><script>x()</script><style>p{}</style><!-- c --><svg><text>icône</text></svg>')).toBe('Bonjour le monde');
  });

  it('compte les mots : une suite avec une lettre ou un chiffre, la ponctuation seule ne compte pas', () => {
    expect(core.countWords('Un deux 3 - — , quatre-cinq')).toBe(4);
    expect(core.countWords('')).toBe(0);
  });

  it("adresses internes : sans hôte, sans ancre, sans barre finale ; null pour l'externe, mailto et ancres seules", () => {
    expect(core.internalPath('/sectors/commerce#haut', SITE)).toBe('/sectors/commerce');
    expect(core.internalPath(`${SITE}/en/products/`, SITE)).toBe('/en/products');
    expect(core.internalPath('/', SITE)).toBe('/');
    expect(core.internalPath(SITE, SITE)).toBe('/');
    expect(core.internalPath('/blog?page=2', SITE)).toBe('/blog?page=2');
    for (const href of ['https://example.org/x', '//cdn.example.org/x', 'mailto:a@b.c', 'tel:+21600000000', '#haut', 'javascript:void(0)', '', undefined]) expect(core.internalPath(href, SITE), String(href)).toBeNull();
  });
});

describe('audit SEO : analyse d\'un document HTML', () => {
  const doc = core.parseHtml(PAGE, { site: SITE });

  it('titre, description, robots, viewport, canonical, langue', () => {
    expect(doc.lang).toBe('fr');
    expect(doc.title).toBe('Logiciel ERP & gestion | Inovexa');
    expect(doc.description).toBe('ERP gratuit, 100 % en ligne');
    expect(doc.robots).toBe('noindex');
    expect(doc.viewport).toContain('width=device-width');
    expect(doc.canonical).toBe(`${SITE}/products`);
  });

  it('Open Graph, Twitter et hreflang', () => {
    expect(doc.og).toEqual({ title: 'Titre OG' });
    expect(doc.twitter).toEqual({ card: 'summary_large_image' });
    expect(doc.alternates).toEqual([{ hreflang: 'fr', href: `${SITE}/products` }, { hreflang: 'en', href: `${SITE}/en/products` }]);
  });

  it('données structurées : un bloc valide, un bloc invalide signalé', () => {
    expect(doc.jsonld).toHaveLength(2);
    expect(doc.jsonld[0].data['@type']).toBe('WebSite');
    expect(doc.jsonld[1].error).toBeTruthy();
  });

  it('titres lus dans <main> seulement, avec leur niveau', () => {
    expect(doc.hasMain).toBe(true);
    expect(doc.headings.map((h: { level: number }) => h.level)).toEqual([1, 2, 4]);
    expect(doc.h1).toEqual(['Un seul titre']);
  });

  it('images (alt, taille) et liens (dans <main> ou non, adresse interne)', () => {
    expect(doc.images).toHaveLength(2);
    expect(doc.images[0]).toMatchObject({ hasAlt: true, alt: 'Logo', width: '10', height: '10', loading: 'lazy' });
    expect(doc.images[1].hasAlt).toBe(false);
    const byPath = Object.fromEntries(doc.links.filter((l) => l.path).map((l) => [l.path as string, l.inMain]));
    expect(byPath).toEqual({ '/': false, '/sectors/commerce': true, '/en/products': true, '/about': false });
    expect(doc.links.find((l) => l.href.startsWith('https://example.org'))?.path).toBeNull();
  });

  it('mots de <main> : sans le script', () => {
    // « Un seul titre » (3) + « Section » (1) + « Saut de niveau » (3) + phrase (6) + 3 liens (Commerce, Produits, Externe) + « Courriel » (1)
    expect(doc.words).toBe(3 + 1 + 3 + 6 + 1 + 1 + 1 + 1);
    expect(doc.wordsAll).toBeGreaterThan(doc.words);
  });

  it("sans <main> : le corps entier est analysé", () => {
    const bare = core.parseHtml('<html lang="en"><body><h1>Titre</h1><p>Un deux</p></body></html>', { site: SITE });
    expect(bare.hasMain).toBe(false);
    expect(bare.h1).toEqual(['Titre']);
    expect(bare.words).toBe(3);
  });
});

describe('audit SEO : plan du site et types de pages', () => {
  const XML = `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
<url><loc>${SITE}/products?a=1&amp;b=2</loc><lastmod>2026-12-25</lastmod>
<xhtml:link rel="alternate" hreflang="fr" href="${SITE}/products"/><xhtml:link rel="alternate" hreflang="en" href="${SITE}/en/products"/><video:video><video:title>V</video:title></video:video></url>
<url><loc>${SITE}/about</loc></url></urlset>`;

  it('liste les adresses, la date de modification, les alternatives hreflang et les vidéos', () => {
    const sm = core.parseSitemap(XML);
    expect(sm.kind).toBe('urlset');
    expect(sm.entries).toHaveLength(2);
    expect(sm.entries[0]).toMatchObject({ loc: `${SITE}/products?a=1&b=2`, lastmod: '2026-12-25', videos: 1 });
    expect(sm.entries[0].alternates).toEqual([{ hreflang: 'fr', href: `${SITE}/products` }, { hreflang: 'en', href: `${SITE}/en/products` }]);
    expect(sm.entries[1].lastmod).toBeNull();
  });

  it('reconnaît un index de plans du site', () => {
    const idx = core.parseSitemap(`<sitemapindex><sitemap><loc>${SITE}/sitemap-fr.xml</loc><lastmod>2026-12-01</lastmod></sitemap></sitemapindex>`);
    expect(idx.kind).toBe('index');
    expect(idx.entries[0].loc).toBe(`${SITE}/sitemap-fr.xml`);
  });

  it('type et langue des pages', () => {
    const cases: [string, string, string][] = [
      ['/', 'fr', 'home'], ['/en', 'en', 'home'], ['/es', 'es', 'home'],
      ['/products', 'fr', 'products'], ['/en/about', 'en', 'about'], ['/es/terms', 'es', 'terms'],
      ['/blog', 'fr', 'blog-index'], ['/en/blog/best-erp-software', 'en', 'post'],
      ['/sectors', 'fr', 'sectors-index'], ['/es/sectors/hospitality', 'es', 'sector'],
      ['/markets', 'fr', 'markets-index'], ['/en/markets/gulf', 'en', 'market'],
      ['/auth/register', 'fr', 'register'], ['/whatever', 'fr', 'other'],
    ];
    for (const [path, lang, type] of cases) expect(core.classifyPath(path), path).toMatchObject({ lang, type });
  });
});

describe('audit SEO : ressemblance, doublons, profondeur, CSV', () => {
  it('ressemblance de deux textes par séquences de 5 mots', () => {
    const a = core.shingles('un deux trois quatre cinq six sept huit');
    expect(a.size).toBe(4);
    expect(core.jaccard(a, core.shingles('un deux trois quatre cinq six sept huit'))).toBe(1);
    expect(core.jaccard(a, core.shingles('autre texte sans rien de commun avec le premier'))).toBe(0);
    expect(core.jaccard(new Set(), a)).toBe(0);
    // 4 séquences communes sur 6 distinctes
    expect(core.jaccard(a, core.shingles('un deux trois quatre cinq six sept huit neuf dix'))).toBeCloseTo(4 / 6, 5);
  });

  it('doublons : seulement les groupes de 2 éléments ou plus, les valeurs vides sont ignorées', () => {
    const rows = [{ path: '/a', t: 'X' }, { path: '/b', t: 'X' }, { path: '/c', t: 'Y' }, { path: '/d', t: '' }, { path: '/e', t: '' }];
    expect(core.duplicatesBy(rows, 't')).toEqual([{ value: 'X', urls: ['/a', '/b'] }]);
    expect(core.duplicatesBy(rows, (r: { t: string }) => r.t.toLowerCase())).toHaveLength(1);
  });

  it('profondeur de clic depuis la racine, pages orphelines absentes du résultat', () => {
    const graph = new Map<string, Set<string>>([
      ['/', new Set(['/a', '/b'])],
      ['/a', new Set(['/c', '/inconnue'])],
      ['/b', new Set(['/'])],
      ['/c', new Set()],
      ['/orpheline', new Set(['/c'])],
    ]);
    const depth = core.crawlDepth(graph, ['/']);
    expect(Object.fromEntries(depth)).toEqual({ '/': 0, '/a': 1, '/b': 1, '/c': 2 });
    expect(depth.has('/orpheline')).toBe(false);
    expect(depth.has('/inconnue')).toBe(false);
  });

  it('cellule CSV : guillemets doublés, séparateurs protégés', () => {
    expect(core.csvCell('simple')).toBe('simple');
    expect(core.csvCell('a,b')).toBe('"a,b"');
    expect(core.csvCell('dit "oui"')).toBe('"dit ""oui"""');
    expect(core.csvCell('a;b')).toBe('"a;b"');
    expect(core.csvCell(null)).toBe('');
    expect(core.csvCell(0)).toBe('0');
  });
});

describe('audit SEO : données structurées', () => {
  const run = (data: unknown) => core.validateJsonLd([{ data, error: null }]);

  it("types trouvés et propriétés obligatoires manquantes", () => {
    const ok = run({ '@graph': [{ '@type': 'Organization', name: 'Inovexa ERP', url: SITE }, { '@type': 'WebSite', name: 'Inovexa ERP', url: SITE }] });
    expect(ok.types).toEqual(['Organization', 'WebSite']);
    expect(ok.problems).toEqual([]);
    const ko = run({ '@type': 'SoftwareApplication', name: 'Inovexa ERP' });
    expect(ko.problems).toEqual([{ code: 'propriete-manquante', detail: 'SoftwareApplication : applicationCategory' }]);
  });

  it("un nœud de simple référence (@id seul) n'est pas contrôlé et ne compte pas comme un type", () => {
    const res = run({ '@graph': [{ '@type': 'BlogPosting', headline: 'T', datePublished: '2026-01-01', author: { '@type': 'Organization', name: 'A', url: SITE }, mainEntityOfPage: { '@type': 'WebPage', '@id': `${SITE}/x#webpage` } }] });
    expect(res.problems).toEqual([]);
    expect(res.types).toEqual(['BlogPosting', 'Organization']);
  });

  it("une note ou un avis est signalé (interdit sans avis réels), une position de fil d'Ariane fausse aussi", () => {
    const res = run({ '@type': 'Organization', name: 'A', url: SITE, aggregateRating: { '@type': 'AggregateRating', ratingValue: 5 } });
    expect(res.problems.map((p: { code: string }) => p.code)).toContain('avis-ou-note');
    const bc = run({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'A' }, { '@type': 'ListItem', position: 3, name: 'B' }] });
    expect(bc.problems).toEqual([{ code: 'fil-ariane-position', detail: 'élément 2 : position 3' }]);
  });

  it('un bloc JSON illisible est signalé', () => {
    const res = core.validateJsonLd([{ data: null, error: 'Unexpected token' }]);
    expect(res.problems).toEqual([{ code: 'jsonld-invalide', detail: 'Unexpected token' }]);
  });
});

describe('detectLanguage', () => {
  it('reconnaît une phrase française, anglaise et espagnole', () => {
    expect(core.detectLanguage('Le logiciel de gestion qui vous aide à suivre votre stock et vos factures dans un seul endroit.').lang).toBe('fr');
    expect(core.detectLanguage('The free ERP that helps you track your stock and invoices in one place for your team.').lang).toBe('en');
    expect(core.detectLanguage('El software de gestión que te ayuda a controlar el stock y las facturas de su empresa en un solo lugar.').lang).toBe('es');
  });

  it("ne tranche pas sur un texte trop court ou fait seulement de noms propres", () => {
    expect(core.detectLanguage('Bonjour tout le monde').lang).toBeNull();
    expect(core.detectLanguage('SAP Oracle NetSuite Odoo 2026 Sage Zoho Tally Holded Flowlu').lang).toBeNull();
    expect(core.detectLanguage('').lang).toBeNull();
  });

  it("donne les scores de chaque langue pour qu'on puisse exiger un écart avant de signaler", () => {
    const res = core.detectLanguage('Le logiciel de gestion qui vous aide à suivre votre stock et vos factures dans un seul endroit.');
    expect(res.scores.fr).toBeGreaterThan(res.scores.en + 0.02);
    expect(res.scores.fr).toBeGreaterThan(res.scores.es + 0.02);
  });

  it('une phrase anglaise qui cite des marques reste anglaise', () => {
    expect(core.detectLanguage('The best ERP for SAP, Oracle and NetSuite users is the one that fits your team and your budget.').lang).toBe('en');
  });
});
