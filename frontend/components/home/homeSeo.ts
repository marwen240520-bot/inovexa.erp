// components/home/homeSeo.ts
// Titre et description de la page d'accueil pour les moteurs de recherche et les aperçus de partage, par langue.
// Le titre reste sous ~60 caractères et la description sous ~160 pour ne pas être coupés dans les résultats.
//
// HOME_SEO est le texte GÉNÉRAL : c'est celui que voient les moteurs de recherche (ils explorent surtout depuis les États-Unis, pays qui n'a
// pas de page marché) et tout visiteur dont le pays n'est pas cité sur une page marché. Un visiteur d'un des six marchés (Tunisie, Afrique du
// Nord, Golfe, Moyen-Orient, Europe, Amérique du Sud) reçoit le titre et la description de son marché (homeMarkets.ts › HOME_SEO_BY_MARKET).
// L'adresse (/, /en, /es), l'adresse canonique et les hreflang ne changent jamais : chaque marché garde sa page indexable, /markets/<code>.
import type { MarketCode } from "@/lib/site/marketCodes";
import { HOME_SEO_BY_MARKET } from "./homeMarkets";
import type { HomeLang } from "./homeTexts";

export interface HomeSeo {
  title: string;
  description: string;
  /** Code de langue des balises Open Graph (og:locale). */
  locale: string;
}

export const HOME_SEO: Record<HomeLang, HomeSeo> = {
  fr: {
    title: "ERP gratuit en ligne | Inovexa ERP Tunisie et international",
    description:
      "ERP gratuit et 100 % en ligne : ventes, stock, achats, factures, comptabilité et caisse. El Fatoora et paie CNSS en Tunisie, votre devise partout ailleurs.",
    locale: "fr_FR",
  },
  en: {
    title: "Free Online ERP Software | Inovexa ERP for Any Country",
    description:
      "Inovexa ERP is free, 100% online ERP software: sales, stock, purchasing, invoices, accounting and point of sale in your currency, with your VAT rates.",
    locale: "en_US",
  },
  es: {
    title: "ERP gratuito en línea | Inovexa ERP para cualquier país",
    description:
      "Inovexa ERP es un ERP gratuito y 100 % en línea: ventas, stock, compras, facturas, contabilidad y caja en su moneda y con sus tipos de IVA, desde Túnez.",
    locale: "es_ES",
  },
};

/** Titre et description de l'accueil pour un marché (texte général quand `market` est null). La langue Open Graph reste celle de la page. */
export function homeSeo(lang: HomeLang, market: MarketCode | null | undefined): HomeSeo {
  const general = HOME_SEO[lang];
  if (!market) return general;
  const { title, description } = HOME_SEO_BY_MARKET[lang][market];
  return { title, description, locale: general.locale };
}
