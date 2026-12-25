// lib/site/seo.ts
// Référencement des pages publiques : métadonnées (titre, description, adresse canonique, hreflang, Open Graph, Twitter) et
// données structurées JSON-LD. Un seul endroit pour que toutes les pages disent la même chose de la même façon.
// Fonctions pures, sans accès au serveur : testées par tests/site-seo.test.ts.
import type { Metadata } from "next";
import { SUPPORTED_LANGUAGES, type Lang } from "@/lib/i18n";
import { DEFAULT_SITE_LANG, localizedPath } from "@/lib/site/paths";
import { SITE_URL, absoluteUrl } from "@/lib/site/siteUrl";

export const SITE_NAME = "Inovexa ERP";
/** Compte X (Twitter) officiel : même adresse que dans le pied de page (components/site/SiteFooter.tsx). */
export const TWITTER_HANDLE = "@Inovexa_erp";

/** Réseaux officiels (pied de page) : « sameAs » de l'organisation. */
export const SOCIAL_PROFILES = [
  "https://www.tiktok.com/@inovexa.erp",
  "https://x.com/Inovexa_erp/",
  "https://www.facebook.com/profile.php?id=61570972464277",
];

export const CONTACT = { email: "contact@inovexa-erp.com", phone: "+216 22 535 181", whatsapp: "+216 26 583 168" };

export const OG_LOCALES: Record<Lang, string> = { fr: "fr_FR", en: "en_US", es: "es_ES" };

/** Texte alternatif de l'image de partage (la même dans chaque langue que son texte). */
const OG_ALT: Record<Lang, string> = {
  fr: "Inovexa ERP – ERP gratuit, 100 % en ligne",
  en: "Inovexa ERP – free, 100% online ERP",
  es: "Inovexa ERP – ERP gratuito, 100 % en línea",
};

/** Image de partage 1200×630 (public/images/og/) : réseaux sociaux, messageries, Google Discover. */
export function ogImage(lang: Lang) {
  return { url: absoluteUrl(`/images/og/inovexa-erp-${lang}.png`), width: 1200, height: 630, alt: OG_ALT[lang] };
}

/** Langue → chemin complet (préfixe compris) de la page dans cette langue. */
export type LangPaths = Partial<Record<Lang, string>>;

/** Une même page « logique » (accueil, produits…) existe dans les trois langues. */
export function pathsForPage(path: string, available: readonly Lang[] = SUPPORTED_LANGUAGES): LangPaths {
  const out: LangPaths = {};
  for (const lang of available) out[lang] = localizedPath(path, lang);
  return out;
}

/**
 * Adresses absolues pour <link rel="alternate" hreflang> : une par langue disponible + « x-default ». x-default est l'anglais quand il existe
 * (langue de repli pour les marchés du Golfe, du Moyen-Orient, d'Europe et d'Amérique du Sud dont la langue n'est ni le français, ni l'anglais, ni
 * l'espagnol), sinon le français, sinon l'espagnol. L'ancien site avait aussi l'anglais pour x-default.
 */
export function hreflangMap(paths: LangPaths): Record<string, string> {
  const out: Record<string, string> = {};
  for (const lang of SUPPORTED_LANGUAGES) {
    const path = paths[lang];
    if (path) out[lang] = absoluteUrl(path);
  }
  const fallback = paths.en ?? paths[DEFAULT_SITE_LANG] ?? paths.es;
  if (fallback) out["x-default"] = absoluteUrl(fallback);
  return out;
}

export interface SeoInput {
  lang: Lang;
  title: string;
  description: string;
  /** Adresse de la page dans chaque langue où elle existe (la page courante comprise). */
  paths: LangPaths;
  type?: "website" | "article";
  /** Article : date de publication (AAAA-MM-JJ) et rubrique. */
  published?: string;
  modified?: string;
  section?: string;
  /** Écran à ne pas référencer. */
  noindex?: boolean;
  /** Page à adresse unique dont la langue dépend de la personne (ex. /auth/register) : pas de balises hreflang, seulement l'adresse canonique. */
  singleUrl?: boolean;
}

const BRAND_SUFFIX = /\s+[–—|-]\s+Inovexa(?:\s+ERP)?$/;
const TRAILING_PARENTHESIS = /\s*\([^()]*\)$/;

/**
 * Titre de page affiché en entier dans les résultats de recherche : 60 caractères au plus. Un titre plus long est raccourci sans rien
 * inventer : d'abord sans la marque finale (« … – Inovexa »), puis sans la parenthèse finale, puis avant le dernier « : » ou « – »
 * (s'il reste au moins 15 caractères), enfin coupé à la limite d'un mot avec « … ». Un titre qui tient est rendu tel quel.
 */
export function fitMetaTitle(title: string, max = 60): string {
  const clean = title.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const steps: Array<(value: string) => string> = [
    (value) => value.replace(BRAND_SUFFIX, ""),
    (value) => value.replace(TRAILING_PARENTHESIS, ""),
    (value) => {
      const cut = Math.max(value.lastIndexOf(" : "), value.lastIndexOf(": "), value.lastIndexOf(" – "));
      return cut >= 15 ? value.slice(0, cut) : value;
    },
  ];
  let current = clean;
  for (const step of steps) {
    current = step(current).trim();
    if (current.length <= max) return current;
  }
  const room = current.slice(0, max - 1);
  const space = room.lastIndexOf(" ");
  return `${(space > 20 ? room.slice(0, space) : room).trimEnd()}…`;
}

/** Description de page : 160 caractères au plus (coupée à la limite d'un mot, avec « … »). Une description qui tient est rendue telle quelle. */
export function fitMetaDescription(description: string, max = 160): string {
  const clean = description.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const room = clean.slice(0, max - 1);
  const space = room.lastIndexOf(" ");
  return `${(space > 100 ? room.slice(0, space) : room).trimEnd().replace(/[,;:.\-–]$/, "")}…`;
}

/** Métadonnées Next.js d'une page publique. */
export function buildPageMetadata(input: SeoInput): Metadata {
  const { lang, paths } = input;
  const title = fitMetaTitle(input.title);
  const description = fitMetaDescription(input.description);
  const path = paths[lang];
  if (!path) throw new Error(`buildPageMetadata : la page n'a pas d'adresse en « ${lang} »`);
  const url = absoluteUrl(path);
  const image = ogImage(lang);
  const alternateLocale = SUPPORTED_LANGUAGES.filter((other) => other !== lang && paths[other]).map((other) => OG_LOCALES[other]);
  const common = {
    url,
    siteName: SITE_NAME,
    title,
    description,
    locale: OG_LOCALES[lang],
    alternateLocale,
    images: [image],
  };
  return {
    title,
    description,
    alternates: input.singleUrl ? { canonical: url } : { canonical: url, languages: hreflangMap(paths) },
    openGraph:
      input.type === "article"
        ? {
            ...common,
            type: "article",
            publishedTime: input.published,
            modifiedTime: input.modified ?? input.published,
            authors: [SITE_NAME],
            section: input.section,
          }
        : { ...common, type: "website" },
    twitter: { card: "summary_large_image", site: TWITTER_HANDLE, title, description, images: [image.url] },
    ...(input.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}

// ───────────────────────── Données structurées (schema.org) ─────────────────────────

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

const LANGUAGE_NAMES_EN: Record<Lang, string> = { fr: "French", en: "English", es: "Spanish" };

/** Éditeur du site : Inovexa ERP, développé et publié par MSAI Systems à Tunis (pages « À propos » et pied de page). */
export function organizationLd() {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    alternateName: "MSAI Systems",
    url: absoluteUrl("/"),
    logo: { "@type": "ImageObject", url: absoluteUrl("/images/logo.png"), width: 256, height: 214 },
    email: CONTACT.email,
    telephone: CONTACT.phone,
    address: { "@type": "PostalAddress", addressLocality: "Tunis", addressCountry: "TN" },
    sameAs: SOCIAL_PROFILES,
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: CONTACT.email,
        telephone: CONTACT.phone,
        availableLanguage: SUPPORTED_LANGUAGES.map((l) => LANGUAGE_NAMES_EN[l]),
      },
    ],
  };
}

export function websiteLd() {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: absoluteUrl("/"),
    name: SITE_NAME,
    inLanguage: [...SUPPORTED_LANGUAGES],
    publisher: { "@id": ORGANIZATION_ID },
  };
}

/** Page courante : « WebPage » ou un type plus précis (AboutPage, ContactPage, CollectionPage, Blog…). */
export function webPageLd(input: {
  type?: "WebPage" | "AboutPage" | "ContactPage" | "CollectionPage" | "Blog";
  lang: Lang;
  path: string;
  title: string;
  description: string;
  breadcrumb?: boolean;
}) {
  const url = absoluteUrl(input.path);
  return {
    "@type": input.type ?? "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: input.title,
    description: input.description,
    inLanguage: input.lang,
    isPartOf: { "@id": WEBSITE_ID },
    about: { "@id": ORGANIZATION_ID },
    ...(input.breadcrumb ? { breadcrumb: { "@id": `${url}#breadcrumb` } } : {}),
  };
}

export interface Crumb {
  name: string;
  /** Chemin de la page (préfixe de langue compris). */
  path: string;
}

/** Fil d'Ariane : le même que celui affiché dans la page. */
export function breadcrumbLd(crumbs: Crumb[], pagePath: string) {
  return {
    "@type": "BreadcrumbList",
    "@id": `${absoluteUrl(pagePath)}#breadcrumb`,
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

export function softwareApplicationLd(input: { lang: Lang; path: string; description: string; features: string[] }) {
  return {
    "@type": "SoftwareApplication",
    "@id": `${absoluteUrl(input.path)}#software`,
    name: SITE_NAME,
    url: absoluteUrl(input.path),
    description: input.description,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    inLanguage: input.lang,
    featureList: input.features,
    // Inovexa ERP est gratuit et 100 % en ligne : l'offre indiquée aux moteurs de recherche est à 0 (la devise est sans effet).
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD", availability: "https://schema.org/OnlineOnly", url: absoluteUrl(input.path) },
    publisher: { "@id": ORGANIZATION_ID },
  };
}

/** Vidéo de démonstration de l'accueil (public/videos/inovexa-demo-<langue>.mp4) : durée ISO 8601 mesurée sur le fichier. */
export function videoLd(input: { lang: Lang; name: string; description: string; contentUrl: string; thumbnailUrl: string; uploadDate: string; duration: string }) {
  return {
    "@type": "VideoObject",
    name: input.name,
    description: input.description,
    thumbnailUrl: [input.thumbnailUrl],
    uploadDate: input.uploadDate,
    duration: input.duration,
    contentUrl: input.contentUrl,
    inLanguage: input.lang,
    publisher: { "@id": ORGANIZATION_ID },
  };
}

/** Article de blog : l'auteur est l'équipe Inovexa (« Inovexa Team » dans les articles), jamais une personne inventée. */
export function blogPostingLd(input: { lang: Lang; path: string; title: string; description: string; published: string; modified?: string; section?: string }) {
  const url = absoluteUrl(input.path);
  return {
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    mainEntityOfPage: { "@type": "WebPage", "@id": `${url}#webpage` },
    headline: input.title,
    description: input.description,
    inLanguage: input.lang,
    datePublished: input.published,
    dateModified: input.modified ?? input.published,
    image: [ogImage(input.lang).url],
    author: { "@type": "Organization", name: `${SITE_NAME} Team`, url: absoluteUrl("/"), "@id": ORGANIZATION_ID },
    publisher: { "@id": ORGANIZATION_ID },
    ...(input.section ? { articleSection: input.section } : {}),
  };
}

/** Liste d'éléments d'une page de collection (secteurs, articles). */
export function itemListLd(items: { name: string; path: string }[]) {
  return {
    "@type": "ItemList",
    itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, url: absoluteUrl(item.path) })),
  };
}

/** Enveloppe « @graph » à injecter dans <script type="application/ld+json">. */
export function ldGraph(...nodes: object[]) {
  return { "@context": "https://schema.org", "@graph": nodes };
}

/**
 * Graphe complet d'une page : organisation, site, page (+ fil d'Ariane et éléments propres à la page). Chaque page est un document à part :
 * l'organisation et le site y sont redéfinis (mêmes « @id » partout) plutôt que simplement cités.
 */
export function pageGraph(input: {
  page: Parameters<typeof webPageLd>[0];
  crumbs?: Crumb[];
  extra?: object[];
}) {
  const crumbs = input.crumbs && input.crumbs.length > 0 ? input.crumbs : undefined;
  return ldGraph(
    organizationLd(),
    websiteLd(),
    webPageLd({ ...input.page, breadcrumb: Boolean(crumbs) }),
    ...(crumbs ? [breadcrumbLd(crumbs, input.page.path)] : []),
    ...(input.extra ?? []),
  );
}
