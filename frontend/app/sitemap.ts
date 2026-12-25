// app/sitemap.ts — sitemap.xml : une entrée par adresse et par langue, avec ses versions dans les autres langues (hreflang, « x-default » = anglais).
//   pages publiques :  /, /products, /sectors, /markets, /about, /contact, /privacy, /terms, /blog → /…, /en/…, /es/…
//   fiches secteur  :  /sectors/<code> (19 éditions)                                           → /…, /en/…, /es/…
//   fiches marché   :  /markets/<région> (6 régions : Tunisie, Afrique du Nord, Golfe, Moyen-Orient, Europe, Amérique du Sud) → /…, /en/…, /es/…
//   articles        :  une adresse par article, dans la langue de l'article (/blog/<slug>-fr, /en/blog/<slug>, /es/blog/<slug>-es) ;
//                      les articles qui existent dans les trois langues se renvoient l'un à l'autre
//   inscription     :  /auth/register (adresse unique, la langue dépend de la personne)
// Les écrans privés (connexion, tableau de bord…) n'y figurent pas. « lastModified » n'est donné que lorsqu'il est vrai : date de publication d'un
// article, ou date de la dernière modification réelle du contenu d'une page (PAGE_UPDATED) ; jamais « aujourd'hui » par défaut.
import type { MetadataRoute } from "next";
import postsIndex from "@/content/site/posts/index.json";
import { SUPPORTED_LANGUAGES, type Lang } from "@/lib/i18n";
import { postVariants } from "@/lib/site/content";
import { DEMO_VIDEO_SECONDS, DEMO_VIDEO_TEXTS, DEMO_VIDEO_UPLOAD_DATE, demoVideoPath, demoVideoThumbnailPath } from "@/lib/site/demoVideo";
import { PAGE_UPDATED } from "@/lib/site/pageDates";
import { postPath } from "@/lib/site/paths";
import { MARKET_CODES } from "@/lib/site/marketCodes";
import { SECTOR_CODES } from "@/lib/site/sectorPages";
import { hreflangMap, pathsForPage, type LangPaths } from "@/lib/site/seo";
import { absoluteUrl } from "@/lib/site/siteUrl";

type Entry = MetadataRoute.Sitemap[number];
type Frequency = NonNullable<Entry["changeFrequency"]>;

const PAGES: Array<{ path: string; priority: number; changeFrequency: Frequency }> = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/products", priority: 0.9, changeFrequency: "monthly" },
  { path: "/sectors", priority: 0.9, changeFrequency: "monthly" },
  { path: "/markets", priority: 0.8, changeFrequency: "monthly" },
  { path: "/blog", priority: 0.7, changeFrequency: "weekly" },
  { path: "/about", priority: 0.6, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.6, changeFrequency: "yearly" },
  { path: "/privacy", priority: 0.3, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.3, changeFrequency: "yearly" },
];

function validDate(value: string | undefined): Date | undefined {
  const when = value ? new Date(value) : null;
  return when && !Number.isNaN(when.getTime()) ? when : undefined;
}

/** Une entrée par adresse de `paths`, chacune avec la liste complète des versions (même liste que les balises <link rel="alternate"> de la page). */
function entries(paths: LangPaths, extra: Pick<Entry, "changeFrequency" | "priority" | "lastModified">, perLang?: (lang: Lang) => Partial<Entry>): Entry[] {
  const languages = hreflangMap(paths);
  return SUPPORTED_LANGUAGES.filter((lang) => paths[lang]).map((lang) => ({
    url: absoluteUrl(paths[lang] as string),
    alternates: { languages },
    ...extra,
    ...(perLang ? perLang(lang) : {}),
  }));
}

function homeVideos(lang: Lang): Entry["videos"] {
  const text = DEMO_VIDEO_TEXTS[lang];
  const file = demoVideoPath(lang);
  return [
    {
      title: text.title,
      description: text.lead,
      thumbnail_loc: absoluteUrl(demoVideoThumbnailPath(lang)),
      content_loc: file.startsWith("http") ? file : absoluteUrl(file),
      duration: DEMO_VIDEO_SECONDS,
      publication_date: DEMO_VIDEO_UPLOAD_DATE,
      family_friendly: "yes",
    },
  ];
}

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: MetadataRoute.Sitemap = PAGES.flatMap((page) =>
    entries(
      pathsForPage(page.path),
      { changeFrequency: page.changeFrequency, priority: page.priority, lastModified: validDate(PAGE_UPDATED[page.path]) },
      // La vidéo de démonstration est sur l'accueil, dans la langue de chaque version.
      page.path === "/" ? (lang) => ({ videos: homeVideos(lang) }) : undefined,
    ),
  );

  const register: MetadataRoute.Sitemap = [{ url: absoluteUrl("/auth/register"), changeFrequency: "monthly", priority: 0.8 }];

  const sectors: MetadataRoute.Sitemap = SECTOR_CODES.flatMap((code) =>
    entries(pathsForPage(`/sectors/${code}`), { changeFrequency: "monthly", priority: 0.8, lastModified: validDate(PAGE_UPDATED["/sectors"]) }),
  );

  const markets: MetadataRoute.Sitemap = MARKET_CODES.flatMap((code) =>
    entries(pathsForPage(`/markets/${code}`), { changeFrequency: "monthly", priority: 0.8, lastModified: validDate(PAGE_UPDATED["/markets"]) }),
  );

  const posts: MetadataRoute.Sitemap = (postsIndex as Array<{ slug: string; base: string; lang: Lang; date?: string; modified?: string }>).flatMap((post) => {
    const paths: LangPaths = {};
    for (const variant of postVariants(post.base)) paths[variant.lang] = postPath(variant.slug);
    const url = absoluteUrl(postPath(post.slug));
    return [{ url, alternates: { languages: hreflangMap(paths) }, lastModified: validDate(post.modified ?? post.date), changeFrequency: "monthly" as const, priority: 0.5 }];
  });

  return [...pages, ...register, ...sectors, ...markets, ...posts];
}
