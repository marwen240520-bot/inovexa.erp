// lib/site/knownPaths.ts
// Pages publiques à identifiant (/sectors/<édition>, /blog/<article>) : reconnaît les adresses qui ne mènent à rien et celles d'un article
// qui ne portent pas la langue de l'article.
// Utilisé par proxy.ts pour répondre par un VRAI statut (404, ou 308 vers la bonne adresse) : avec notFound() ou permanentRedirect() dans la
// page, le chargement progressif (app/loading.tsx) a déjà envoyé « 200 » quand l'erreur ou la redirection survient (une « soft 404 » pour
// un moteur de recherche, et une redirection faite seulement dans le navigateur, que les moteurs ne suivent pas comme une vraie).
// Pur et léger (aucun accès disque ni serveur) : le proxy l'exécute à chaque requête. Testé par tests/site-routing.test.ts.
import { SECTORS } from "@/lib/catalog";
import postsIndex from "@/content/site/posts/index.json";
import { DEFAULT_SITE_LANG, localizedPath, postPath, splitLangPrefix } from "@/lib/site/paths";

const SECTOR_CODES = new Set<string>(SECTORS.map((sector) => sector.code));
const POST_SLUGS = new Set<string>((postsIndex as unknown as { slug: string }[]).map((post) => post.slug));

const SECTOR_PAGE = /^\/sectors\/([^/]+)$/;
const POST_PAGE = /^\/blog\/([^/]+)$/;

/**
 * Vrai si l'adresse est celle d'une édition ou d'un article qui n'existe pas (avec ou sans préfixe de langue) :
 * « /sectors/xyz », « /en/sectors/xyz », « /blog/xyz », « /es/blog/xyz ». Faux pour toute autre adresse (le routage de Next décide).
 */
export function isMissingSitePage(pathname: string): boolean {
  const { path } = splitLangPrefix(pathname);
  const sector = SECTOR_PAGE.exec(path);
  if (sector) return !SECTOR_CODES.has(sector[1]);
  const post = POST_PAGE.exec(path);
  if (post) return !POST_SLUGS.has(post[1]);
  return false;
}

/** Chemin qu'aucune page n'occupe : y réécrire une requête fait répondre le 404 de l'application (app/not-found.tsx), avec le statut 404. */
export const MISSING_PAGE_PATH = "/_page-introuvable";

/**
 * Adresse correcte d'un article quand l'adresse demandée n'est pas la sienne, sinon null. Un article n'existe que dans sa langue
 * (suffixe « -fr » / « -es », sinon anglais) et son adresse porte cette langue : /blog/<article-anglais> → /en/blog/<article-anglais>,
 * /blog/<x>-es → /es/blog/<x>-es, /en/blog/<x>-fr → /blog/<x>-fr. Un article inconnu n'est pas concerné (voir isMissingSitePage).
 */
export function canonicalPostLocation(pathname: string): string | null {
  const { prefix, path } = splitLangPrefix(pathname);
  const post = POST_PAGE.exec(path);
  if (!post || !POST_SLUGS.has(post[1])) return null;
  const requested = localizedPath(path, prefix ?? DEFAULT_SITE_LANG);
  const canonical = postPath(post[1]);
  return requested === canonical ? null : canonical;
}
