// lib/site/paths.ts
// Adresses des pages publiques, une par langue.
//   français (langue par défaut) : sans préfixe        /products      /blog/<article>-fr
//   anglais                      : préfixe /en         /en/products   /en/blog/<article>
//   espagnol                     : préfixe /es         /es/products   /es/blog/<article>-es
// Un article n'existe que dans sa langue : la langue d'un article se lit dans son adresse (suffixe « -fr » / « -es », sinon anglais ;
// la règle est vérifiée sur tout le catalogue d'articles par tests/site-paths.test.ts).
// Fonctions pures, sans dépendance serveur : utilisées par le proxy, les composants, le plan du site et les tests.
import type { Lang } from "@/lib/i18n";

/** Langue servie sans préfixe d'adresse (et valeur « x-default » de hreflang). */
export const DEFAULT_SITE_LANG: Lang = "fr";

/** Pages publiques à adresse fixe, sans préfixe de langue. */
export const PUBLIC_STATIC_PATHS: readonly string[] = ["/", "/products", "/about", "/contact", "/privacy", "/terms", "/blog", "/sectors", "/markets"];

const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
const POST_PATH = new RegExp(`^/blog/(${SLUG})$`);
const SECTOR_PATH = new RegExp(`^/sectors/(${SLUG})$`);
const MARKET_PATH = new RegExp(`^/markets/(${SLUG})$`);
const LANG_PREFIX = /^\/(fr|en|es)(\/.*)?$/;

/** Retire la barre oblique finale (sauf pour la racine) ; ne touche ni à la requête ni à l'ancre. */
function trimSlash(path: string): string {
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

/** Sépare le préfixe de langue éventuel : « /en/products » → { prefix: "en", path: "/products" } ; « /en » → { "en", "/" }. */
export function splitLangPrefix(pathname: string): { prefix: Lang | null; path: string } {
  const clean = trimSlash(pathname || "/");
  const match = LANG_PREFIX.exec(clean);
  if (!match) return { prefix: null, path: clean || "/" };
  const rest = match[2];
  return { prefix: match[1] as Lang, path: rest && rest !== "/" ? rest : "/" };
}

/** Chemin sans préfixe de langue (« /es/blog » → « /blog »). */
export function stripLangPrefix(pathname: string): string {
  return splitLangPrefix(pathname).path;
}

/** Vrai pour une page publique traduite (chemin SANS préfixe de langue) : accueil, produits, secteurs, marchés, blog, mentions légales… */
export function isPublicPath(path: string): boolean {
  const clean = trimSlash(path || "/");
  return PUBLIC_STATIC_PATHS.includes(clean) || POST_PATH.test(clean) || SECTOR_PATH.test(clean) || MARKET_PATH.test(clean);
}

/** Vrai pour la page d'un article « /blog/<slug> » (chemin sans préfixe). */
export function isPostPath(path: string): boolean {
  return POST_PATH.test(trimSlash(path || "/"));
}

/** Adresse d'une page publique dans une langue : localizedPath("/products", "en") → « /en/products » ; français → inchangée. */
export function localizedPath(path: string, lang: Lang): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (lang === DEFAULT_SITE_LANG) return clean;
  return clean === "/" ? `/${lang}` : `/${lang}${clean}`;
}

/** Langue d'un article d'après son identifiant (« xxx-fr » → fr, « xxx-es » → es, sinon en). */
export function postLangFromSlug(slug: string): Lang {
  if (/-fr$/.test(slug)) return "fr";
  if (/-es$/.test(slug)) return "es";
  return "en";
}

/** Adresse d'un article, dans la langue de l'article. */
export function postPath(slug: string): string {
  return localizedPath(`/blog/${slug}`, postLangFromSlug(slug));
}

/**
 * Adapte un lien interne d'une page publique à la langue de la page : « /products » devient « /en/products » sur une page anglaise.
 * Inchangés : liens externes, « mailto: », ancres seules (« #sectors »), pages qui ne sont pas traduites (« /auth/register », « /dashboard »)
 * et liens déjà préfixés. Un lien vers un article va à la version de l'article, quelle que soit la langue de la page qui le contient.
 */
export function localizeHref(href: string, lang: Lang): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const cut = href.search(/[?#]/);
  const pathPart = cut === -1 ? href : href.slice(0, cut);
  const rest = cut === -1 ? "" : href.slice(cut);
  const { prefix, path } = splitLangPrefix(pathPart);
  if (prefix) return href;
  if (!isPublicPath(path)) return href;
  const post = POST_PATH.exec(trimSlash(path));
  if (post) return postPath(post[1]) + rest;
  return localizedPath(trimSlash(path), lang) + rest;
}

/**
 * Page équivalente dans une autre langue (menu de langue). Un article n'existe que dans sa langue : on renvoie à l'index du blog de la
 * langue choisie (la page de l'article propose elle-même ses traductions). Une page non traduite est renvoyée telle quelle.
 */
export function switchLanguagePath(pathname: string, to: Lang): string {
  const { prefix, path } = splitLangPrefix(pathname);
  // Seules les pages publiques existent sous /en et /es : une autre adresse préfixée est une page introuvable (404), le lien mène alors à l'accueil.
  if (!isPublicPath(path)) return prefix ? localizedPath("/", to) : pathname;
  if (isPostPath(path)) return localizedPath("/blog", to);
  return localizedPath(trimSlash(path), to);
}
