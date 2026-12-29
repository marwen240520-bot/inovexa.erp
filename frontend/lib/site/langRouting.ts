// lib/site/langRouting.ts
// Choix de la langue d'une page publique à partir de son adresse (proxy.ts). Logique pure : testée sans serveur (tests/site-routing.test.ts).
//
//   /en/…  /es/…        → cette langue, toujours (l'adresse décide, jamais le cookie ni le navigateur) ; le cookie « lang » la mémorise ;
//   /fr/…               → redirection définitive vers l'adresse sans préfixe (une seule adresse pour le français) ;
//   /                   → SEULE adresse redirigée d'après la personne : français, SAUF pour une personne qui a choisi une autre langue
//                         (cookie) ou dont le navigateur la demande (Accept-Language) : redirection temporaire vers /en ou /es.
//                         Les robots ne sont JAMAIS redirigés : un moteur de recherche ou un aperçu de lien voit toujours le français ;
//   /products, /blog…   → l'adresse décide (v17) : une page profonde sans préfixe reste en français, quels que soient le cookie et le
//                         navigateur. Une personne qui arrive depuis un résultat de recherche a déjà choisi sa langue (c'est Google qui,
//                         grâce à hreflang, lui a proposé l'adresse de sa langue) : la renvoyer vers une autre langue d'après le
//                         navigateur est une surprise, surtout au Maghreb où beaucoup de navigateurs sont en anglais alors que la
//                         recherche se fait en français. Ces pages ne varient donc plus selon Accept-Language, cookie ni User-Agent ;
//   /blog/<article>     → idem : la langue d'un article est celle de son adresse (la page redirige elle-même un article anglais ou
//                         espagnol vers son adresse préfixée) ;
//   toute autre page    → pas de langue imposée par l'adresse (connexion, tableau de bord… : cookie puis navigateur, comme avant).
import { isSupportedLanguage, type Lang } from "@/lib/i18n";
import { DEFAULT_SITE_LANG, isPublicPath, localizedPath, splitLangPrefix } from "@/lib/site/paths";

/** En-tête de requête posé par proxy.ts : langue de la page publique demandée (lu par le layout racine et par getSiteLang). */
export const LANG_REQUEST_HEADER = "x-lang";

/** Robots d'exploration, aperçus de liens (réseaux sociaux, messageries) et outils d'audit : ils reçoivent le français, sans redirection. */
const BOT_PATTERN =
  /bot\b|crawl|spider|slurp|facebookexternalhit|bingpreview|lighthouse|pagespeed|embedly|whatsapp|skypeuripreview|slack-imgproxy|applebot|inspectiontool|duckduck|yandex|baidu|ahrefs|semrush|mj12|bytespider/i;

export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  return BOT_PATTERN.test(userAgent || "");
}

/** Première langue gérée par le site dans l'en-tête Accept-Language (même règle que pickLanguage), ou null. */
export function preferredLanguage(acceptLanguage: string | null | undefined): Lang | null {
  if (!acceptLanguage) return null;
  for (const part of acceptLanguage.split(",")) {
    const code = part.trim().split(";")[0].split("-")[0].toLowerCase();
    if (isSupportedLanguage(code)) return code;
  }
  return null;
}

export interface LangRequest {
  /** Chemin demandé, sans requête ni ancre (« /en/products »). */
  pathname: string;
  method: string;
  /** Valeur du cookie « lang » (peut être absente ou invalide). */
  cookieLang?: string | null;
  acceptLanguage?: string | null;
  userAgent?: string | null;
}

export type LangDecision =
  /** La page est servie. `lang` : valeur de l'en-tête x-lang (null : page non traduite). `setCookie` : langue à mémoriser. */
  | { kind: "pass"; lang: Lang | null; setCookie?: Lang; varies: boolean }
  /** La personne est renvoyée vers une autre adresse. */
  | { kind: "redirect"; location: string; status: 307 | 308; varies: boolean };

export function decideSiteLanguage(req: LangRequest): LangDecision {
  const { prefix, path } = splitLangPrefix(req.pathname);
  const cookieLang = isSupportedLanguage(req.cookieLang) ? req.cookieLang : null;

  if (prefix === DEFAULT_SITE_LANG) {
    // « /fr/products » → « /products » (l'exécution de next.config.js le fait déjà ; ceci est la garde du proxy).
    return { kind: "redirect", location: path, status: 308, varies: false };
  }
  if (prefix) {
    const isPage = isPublicPath(path);
    return { kind: "pass", lang: prefix, setCookie: isPage && cookieLang !== prefix ? prefix : undefined, varies: false };
  }

  if (!isPublicPath(path)) return { kind: "pass", lang: null, varies: false };

  // Pages profondes (produits, secteurs, marchés, blog, mentions légales…) : l'adresse décide, rien ne varie selon la personne.
  if (path !== "/") return { kind: "pass", lang: DEFAULT_SITE_LANG, varies: false };

  const method = (req.method || "GET").toUpperCase();
  const canRedirect = (method === "GET" || method === "HEAD") && !isBotUserAgent(req.userAgent);
  if (canRedirect) {
    const wanted = cookieLang ?? preferredLanguage(req.acceptLanguage);
    if (wanted && wanted !== DEFAULT_SITE_LANG) {
      return { kind: "redirect", location: localizedPath(path, wanted), status: 307, varies: true };
    }
  }
  return { kind: "pass", lang: DEFAULT_SITE_LANG, varies: true };
}
