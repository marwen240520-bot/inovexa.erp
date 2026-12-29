// app/page.tsx — page d'accueil (enveloppe serveur).
//
// Le contenu de la page est dans components/home/HomePage.tsx (composant client). Ce fichier ajoute ce qui doit se
// trouver dans le HTML envoyé par le serveur pour les moteurs de recherche et les aperçus de partage : titre et
// description dans la langue de l'adresse (/ français, /en anglais, /es espagnol — même page, voir proxy.ts et
// lib/site/paths.ts), adresse canonique, hreflang, balises Open Graph / Twitter et données structurées JSON-LD
// (organisation, site, page, application, vidéo de démonstration).
//
// Le marché de la personne : le premier écran, le titre et la description de la page parlent au marché du visiteur (Tunisie : El Fatoora,
// TVA, paie CNSS ; Golfe : devises et décimales ; etc.). Le pays vient de l'en-tête « x-vercel-ip-country » (lib/site/countryMarket.ts), lu ici
// au moment de fabriquer la page : le texte est déjà dans le HTML (aucun clignotement) et rien n'est enregistré. Sans pays connu — poste de
// développement, moteurs de recherche qui explorent depuis les États-Unis, pays sans page marché — c'est le texte général qui s'affiche.
// L'adresse, l'adresse canonique et les hreflang ne changent pas ; la page est dynamique (nonce CSP) : aucune copie partagée ne mélange les pays.
import type { Metadata } from "next";
import { headers } from "next/headers";
import HomePage from "@/components/home/HomePage";
import { homeSeo } from "@/components/home/homeSeo";
import JsonLd from "@/components/site/JsonLd";
import SiteAnalytics from "@/components/site/SiteAnalytics";
import { ALL_MODULES, MODULE_INFO, pick } from "@/lib/catalog";
import { getSiteLang } from "@/lib/site/content";
import { COUNTRY_HEADER, marketForCountry } from "@/lib/site/countryMarket";
import type { MarketCode } from "@/lib/site/marketCodes";
import { DEMO_VIDEO_DURATION, DEMO_VIDEO_TEXTS, DEMO_VIDEO_UPLOAD_DATE, demoVideoPath, demoVideoThumbnailPath } from "@/lib/site/demoVideo";
import { localizedPath } from "@/lib/site/paths";
import { buildPageMetadata, pageGraph, pathsForPage, softwareApplicationLd, videoLd } from "@/lib/site/seo";
import { absoluteUrl } from "@/lib/site/siteUrl";

/** Marché de la personne d'après son pays, ou null (texte général). */
async function visitorMarket(): Promise<MarketCode | null> {
  return marketForCountry((await headers()).get(COUNTRY_HEADER));
}

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getSiteLang();
  const seo = homeSeo(lang, await visitorMarket());
  return buildPageMetadata({ lang, title: seo.title, description: seo.description, paths: pathsForPage("/") });
}

export default async function Page() {
  const lang = await getSiteLang();
  const market = await visitorMarket();
  const seo = homeSeo(lang, market);
  const path = localizedPath("/", lang);
  const video = DEMO_VIDEO_TEXTS[lang];
  const videoFile = demoVideoPath(lang);
  const graph = pageGraph({
    page: { lang, path, title: seo.title, description: seo.description },
    extra: [
      softwareApplicationLd({ lang, path, description: seo.description, features: ALL_MODULES.map((key) => pick(MODULE_INFO[key].label, lang)) }),
      videoLd({
        lang,
        name: video.title,
        description: video.lead,
        contentUrl: videoFile.startsWith("http") ? videoFile : absoluteUrl(videoFile),
        thumbnailUrl: absoluteUrl(demoVideoThumbnailPath(lang)),
        uploadDate: DEMO_VIDEO_UPLOAD_DATE,
        duration: DEMO_VIDEO_DURATION,
      }),
    ],
  });
  return (
    <>
      <JsonLd data={graph} />
      <HomePage market={market} />
      <SiteAnalytics lang={lang} />
    </>
  );
}
