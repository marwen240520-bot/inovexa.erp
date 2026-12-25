'use strict';

// Anciennes adresses « .html » de l'ancien site (export docs/contenu-site, 25 novembre 2026) → pages actuelles.
// CommonJS volontairement (comme siteHost.js) : lue par next.config.js, qui ne peut pas importer de TypeScript, et par les tests.
//
// L'ancien site était fait de fichiers statiques : /products.html, /about.html, /blog.html, /blog-<article>.html… Google les a indexés
// (c'est là que sont les impressions de la Search Console), puis le nouveau site les a laissés en 404 : le classement acquis se perdait.
// Chaque ancienne adresse redirige maintenant, EN UNE FOIS et en 301, vers la page qui la remplace :
//   • la langue est celle de l'ancienne page : les pages d'origine étaient en anglais ; un article « …-fr.html » / « …-es.html » mène à
//     sa version française / espagnole (même règle de langue que lib/site/paths.ts : suffixe -fr / -es, sinon anglais) ;
//     exceptions : « /index.html » et « /pricing.html » gardent la cible de la première version de ces redirections (commit 03b0e9d,
//     mis en ligne le 24 décembre 2026) : l'accueil français et l'accueil anglais ;
//   • seules les adresses connues sont redirigées (8 pages + les 63 articles de l'ancien site) : une autre adresse en « .html » (par exemple le
//     fichier de vérification de la Search Console, public/google….html) n'est jamais touchée.
// Sur « inovexa-erp.com » (sans www), la redirection mène directement à « www.inovexa-erp.com » : une seule étape au lieu de deux.
const posts = require('../../content/site/posts/index.json');

/** Pages de l'ancien site (hors articles) → page actuelle, en anglais (langue des pages d'origine). */
const LEGACY_PAGES = {
  // Accueil et tarifs : cibles du commit 03b0e9d, conservées telles quelles (l'accueil français ; l'accueil anglais, car l'ERP est gratuit
  // et il n'y a plus de page des tarifs).
  '/index.html': '/',
  '/pricing.html': '/en',
  '/products.html': '/en/products',
  '/about.html': '/en/about',
  '/contact.html': '/en/contact',
  '/blog.html': '/en/blog',
  '/privacy.html': '/en/privacy',
  '/terms.html': '/en/terms',
};

/** Langue d'un article d'après son identifiant (même règle que postLangFromSlug dans lib/site/paths.ts). */
function postLanguage(slug) {
  if (/-fr$/.test(slug)) return 'fr';
  if (/-es$/.test(slug)) return 'es';
  return 'en';
}

/** Adresse actuelle d'un article (même résultat que postPath dans lib/site/paths.ts). */
function currentPostPath(slug) {
  const lang = postLanguage(slug);
  return lang === 'fr' ? `/blog/${slug}` : `/${lang}/blog/${slug}`;
}

/** Table complète : ancienne adresse → adresse actuelle (sans hôte). */
function legacyHtmlMap() {
  const map = { ...LEGACY_PAGES };
  // Les articles publiés après l'export (« legacy: false » dans index.json) n'ont jamais eu d'adresse « .html » : rien à rediriger.
  for (const post of posts) if (post.legacy !== false) map[`/blog-${post.slug}.html`] = currentPostPath(post.slug);
  return map;
}

/**
 * Adresse actuelle d'une ancienne adresse « .html », ou null si elle n'en est pas une (ou n'est pas connue).
 * La comparaison ignore la casse et la barre oblique finale, comme le fait un navigateur qui complète une adresse saisie à la main.
 * @param {string} pathname chemin demandé, sans requête ni ancre
 * @returns {string | null}
 */
function legacyHtmlTarget(pathname) {
  const clean = String(pathname || '').replace(/\/+$/, '').toLowerCase();
  if (!clean.endsWith('.html')) return null;
  const map = legacyHtmlMap();
  return Object.prototype.hasOwnProperty.call(map, clean) ? map[clean] : null;
}

/**
 * Redirections de Next.js (301) pour toutes les anciennes adresses « .html ».
 * @param {{ canonicalOrigin?: string, twinHost?: string | null }} [options]
 *   canonicalOrigin : origine du site (https://www.exemple.com) ; twinHost : l'hôte « jumeau » (exemple.com) quand il en existe un.
 *   Avec les deux, les requêtes arrivées sur l'hôte jumeau reçoivent directement l'adresse absolue de l'hôte canonique (une seule redirection) ;
 *   les autres (hôte canonique, localhost, aperçus) reçoivent l'adresse relative.
 * @returns {Array<{ source: string, destination: string, statusCode: 301, has?: Array<{ type: 'host', value: string }> }>}
 */
function legacyHtmlRedirects(options) {
  const { canonicalOrigin, twinHost } = options || {};
  const rules = [];
  const map = legacyHtmlMap();
  const withTwin = Boolean(canonicalOrigin && twinHost);
  for (const [from, to] of Object.entries(map)) {
    // Les caractères « . » et « - » n'ont pas de sens particulier dans la source d'une redirection de Next ; seul « : » et « ( » en ont.
    if (withTwin) {
      rules.push({ source: from, has: [{ type: 'host', value: String(twinHost).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }], destination: `${canonicalOrigin}${to}`, statusCode: 301 });
    }
    rules.push({ source: from, destination: to, statusCode: 301 });
  }
  return rules;
}

module.exports = { LEGACY_PAGES, legacyHtmlMap, legacyHtmlTarget, legacyHtmlRedirects, postLanguage, currentPostPath };
