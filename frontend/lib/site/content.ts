// lib/site/content.ts
// Contenu des pages publiques (produits, à propos, contact, blog, mentions légales).
// Les fichiers de content/site sont générés à partir de l'export docs/contenu-site (site inovexa-erp.com).
// Module serveur uniquement (pas de "use client").
import { lookup } from "@/lib/i18n";
import { getRequestLanguage } from "@/lib/requestLanguage";
import { GA_MEASUREMENT_ID } from "@/lib/site/analytics";
import { dropInactiveBlocks } from "@/lib/site/conditionalBlocks";
import en from "@/content/site/i18n/en.json";
import fr from "@/content/site/i18n/fr.json";
import es from "@/content/site/i18n/es.json";
import postsIndex from "@/content/site/posts/index.json";

export type SiteLang = "en" | "fr" | "es";
export const SITE_LANGS: SiteLang[] = ["en", "fr", "es"];
export type PageName = "products" | "about" | "contact" | "privacy" | "terms";

/** Texte en ligne : chaîne, ou nœud (b, i, s, code, a, img, br). */
export type Inline = string | { t: string; c?: Inline[]; href?: string; src?: string; alt?: string };
/** Bloc de contenu : hero, section, cards, stats, actions, faq, table, h, p, ul, ol, quote… */
export type Block = { t: string; [key: string]: any };

export interface SitePageData {
  title: string;
  description: string;
  lang: string;
  blocks: Block[];
}

export interface PostHead {
  slug: string;
  lang: SiteLang;
  /** Identifiant commun aux versions en/fr/es d'un même article. */
  base: string;
  title: string;
  description: string;
  kicker: string;
  dateLine: string;
  date: string;
  /** Date (AAAA-MM-JJ) de la dernière mise à jour de fond ; absente tant que l'article n'a pas été revu. */
  modified?: string;
}

export interface Post extends PostHead {
  seoTitle: string;
  blocks: Block[];
  related: { badge: string; title: string; meta: string; href: string }[];
  cta: { title: string; text: string; actions: { href: string; label: string }[] } | null;
}

const DICTS: Record<SiteLang, any> = { en, fr, es };
const POSTS = postsIndex as unknown as PostHead[];

/**
 * Langue de la page publique demandée : celle de son adresse (/products → français, /en/products → anglais, /es/products → espagnol,
 * voir lib/site/paths.ts et proxy.ts) ; hors adresse traduite, cookie « lang » puis navigateur.
 */
export async function getSiteLang(): Promise<SiteLang> {
  return getRequestLanguage();
}

/** Traducteur des textes du site : clé « section.cle », repli sur l'anglais puis sur la clé. */
export function siteT(lang: SiteLang) {
  return (key: string): string => {
    const value = lookup(DICTS[lang], key) ?? lookup(en, key);
    return typeof value === "string" ? value : key;
  };
}

export async function loadPage(name: PageName, lang: SiteLang): Promise<SitePageData> {
  const mod = await import(`@/content/site/pages/${name}.${lang}.json`);
  const page = mod.default as SitePageData;
  // Les paragraphes réservés à une fonction (« only » : mesure d'audience) n'existent que si cette fonction est active.
  return { ...page, blocks: dropInactiveBlocks(page.blocks, { analytics: Boolean(GA_MEASUREMENT_ID) }) };
}

export function plainText(nodes: Inline[] | undefined): string {
  if (!nodes) return "";
  return nodes
    .map((node) => (typeof node === "string" ? node : node.t === "br" ? " " : plainText(node.c)))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** Versions disponibles d'un article (en, et parfois fr / es). */
export function postVariants(base: string): PostHead[] {
  return POSTS.filter((post) => post.base === base);
}

/**
 * Articles affichés dans une langue : la version traduite si elle existe, sinon l'article en anglais. Un article écrit seulement en français
 * (ou seulement en espagnol) n'est listé que dans sa langue : la liste anglaise ne propose pas de texte français, ni l'inverse.
 */
export function listPosts(lang: SiteLang): PostHead[] {
  const bases = Array.from(new Set(POSTS.map((post) => post.base)));
  const picked: PostHead[] = [];
  for (const base of bases) {
    const variants = postVariants(base);
    const post = variants.find((v) => v.lang === lang) ?? variants.find((v) => v.lang === "en");
    if (post) picked.push(post);
  }
  return picked.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug)));
}

export async function loadPost(slug: string): Promise<Post | null> {
  if (!/^[a-z0-9-]+$/.test(slug) || !POSTS.some((post) => post.slug === slug)) return null;
  const mod = await import(`@/content/site/posts/${slug}.json`);
  return mod.default as Post;
}

export interface RelatedItem {
  badge: string;
  title: string;
  meta: string;
  href: string;
}

/**
 * « Articles liés » d'un article : toujours dans la langue de l'article quand c'est possible (les articles liés choisis par la rédaction sont
 * tous anglais ; pour un article français ou espagnol on prend leur traduction si elle existe), complétés au besoin par les articles de la même
 * rubrique puis les plus récents de la même langue. Un article anglais sans traduction n'est proposé qu'en dernier recours.
 */
export function relatedPosts(post: Post, limit = 3): RelatedItem[] {
  const picked: PostHead[] = [];
  const taken = new Set<string>([post.base]);
  const add = (head: PostHead | undefined) => {
    if (!head || taken.has(head.base) || picked.length >= limit) return;
    taken.add(head.base);
    picked.push(head);
  };
  const newestFirst = (a: PostHead, b: PostHead) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug));
  const sameLang = POSTS.filter((head) => head.lang === post.lang).sort(newestFirst);

  const editorial = post.related.map((item) => POSTS.find((head) => head.slug === item.href.replace(/^\/blog\//, ""))).filter((head): head is PostHead => !!head);
  for (const head of editorial) {
    const inLanguage = postVariants(head.base).find((variant) => variant.lang === post.lang);
    if (inLanguage) add(inLanguage);
  }
  for (const head of sameLang) if (head.kicker && head.kicker === post.kicker) add(head);
  for (const head of sameLang) add(head);
  for (const head of editorial) add(head);

  return picked.map((head) => ({ badge: head.kicker, title: head.title, meta: head.dateLine, href: `/blog/${head.slug}` }));
}
