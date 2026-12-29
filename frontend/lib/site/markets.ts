// lib/site/markets.ts
// Pages « marché » (/markets et /markets/<code>) : Inovexa ERP pour une région (Tunisie, Afrique du Nord, Golfe, Moyen-Orient, Europe, Amérique du Sud).
// Chaque page dit sans détour ce que l'ERP gère dans la région (devise et décimales, taux de TVA libres, identifiant fiscal libre, langues de l'interface
// et des PDF). Il n'y a plus de bloc « ce que l'ERP ne fait pas encore » : ce qui n'existe pas n'est jamais promis (« ce que vous pouvez faire » ne cite que
// des fonctions réelles) et les limites utiles (une devise par société, pas d'e-facturation hors Tunisie, pas d'arabe) restent dites dans les questions fréquentes.
// Les faits viennent de docs/INTERNATIONAL.md, de lib/catalog.ts et de lib/editions.ts ; les taux de TVA cités sont des exemples « à valider avec votre
// comptable ». Aucun chiffre, client ni témoignage inventé. Contenu : content/site/markets/<code>.json (fr / en / es).
// Pur (sans serveur) : testé par tests/site-markets.test.ts.
import europe from "@/content/site/markets/europe.json";
import gulf from "@/content/site/markets/gulf.json";
import middleEast from "@/content/site/markets/middle-east.json";
import northAfrica from "@/content/site/markets/north-africa.json";
import southAmerica from "@/content/site/markets/south-america.json";
import tunisia from "@/content/site/markets/tunisia.json";
import postsIndex from "@/content/site/posts/index.json";
import { EDITIONS, editionName, editionTagline } from "@/lib/editions";
import type { Lang } from "@/lib/i18n";
import { MARKET_CODES, MARKET_NAMES, isMarketCode, type MarketCode } from "@/lib/site/marketCodes";
import { localizedPath, postPath } from "@/lib/site/paths";

export { MARKET_CODES, MARKET_NAMES, isMarketCode, type MarketCode };

export interface MarketRow {
  label: string;
  value: string;
}

export interface MarketFaq {
  q: string;
  a: string;
}

/** Texte d'un marché dans une langue (content/site/markets/<code>.json). */
export interface MarketText {
  name: string;
  countries: string[];
  summary: string;
  seoTitle: string;
  seoDescription: string;
  h1: string;
  lead: string;
  setup: MarketRow[];
  can: string[];
  faq: MarketFaq[];
}

export interface MarketFile {
  code: string;
  currencies: string[];
  sectors: string[];
  articles: string[];
  fr: MarketText;
  en: MarketText;
  es: MarketText;
}

const FILES = {
  tunisia,
  "north-africa": northAfrica,
  gulf,
  "middle-east": middleEast,
  europe,
  "south-america": southAmerica,
} as unknown as Record<MarketCode, MarketFile>;

/** Fichier de contenu d'un marché (les trois langues). */
export function marketFile(code: MarketCode): MarketFile {
  return FILES[code];
}

interface MarketTexts {
  eyebrow: string;
  hubTitle: string;
  hubLead: string;
  hubSeoTitle: string;
  hubSeoDescription: string;
  countriesLabel: string;
  currenciesLabel: string;
  setupTitle: string;
  setupLead: string;
  canTitle: string;
  sectorsTitle: string;
  sectorsLead: string;
  articlesTitle: string;
  othersTitle: string;
  seeMarket: string;
  allMarkets: string;
  allSectors: string;
  hubSectorsTitle: string;
  hubSectorsLead: string;
  hubHonestTitle: string;
  hubHonest: string[];
  ctaTitle: string;
  ctaText: string;
  ctaButton: string;
  faqTitle: string;
  seeEdition: string;
}

export const MARKET_TEXTS: Record<Lang, MarketTexts> = {
  fr: {
    eyebrow: "Marché",
    hubTitle: "Un ERP gratuit pour les entreprises de votre région",
    hubLead:
      "Inovexa ERP est conçu à Tunis et ouvert aux sociétés de tous les pays : chacune choisit sa devise, ses taux de TVA et son identifiant fiscal. Voici, région par région, ce qui est géré : réglages du pays, éditions métier utiles et questions fréquentes.",
    hubSeoTitle: "ERP par pays et région : Tunisie, Golfe, Europe | Inovexa",
    hubSeoDescription:
      "ERP gratuit et 100 % en ligne : Tunisie, Afrique du Nord, Golfe, Moyen-Orient, Europe, Amérique du Sud. Devise, TVA et éditions métier de votre région.",
    countriesLabel: "Pays concernés",
    currenciesLabel: "Devises",
    setupTitle: "À régler pour votre pays",
    setupLead: "À l'inscription, ou plus tard dans les paramètres de la société.",
    canTitle: "Ce que vous pouvez faire",
    sectorsTitle: "Éditions métier utiles dans cette région",
    sectorsLead: "Chaque édition ajoute ses propres modules aux modules de gestion communs. Toutes sont gratuites.",
    articlesTitle: "À lire aussi",
    othersTitle: "Autres régions",
    seeMarket: "Voir cette région",
    allMarkets: "Toutes les régions",
    allSectors: "Voir tous les secteurs",
    hubSectorsTitle: "Aussi par métier",
    hubSectorsLead: "Quel que soit votre pays, choisissez l'édition de votre métier : ses modules sont activés dès l'inscription.",
    hubHonestTitle: "Ce qui est vrai partout",
    hubHonest: [
      "Gratuit, 100 % en ligne, sans carte bancaire, avec des utilisateurs illimités et tous les modules.",
      "Une société = une devise : pas de factures en devise étrangère ni de taux de change.",
      "Interface en français, en anglais et en espagnol ; documents PDF dans ces trois langues, au choix de chaque société.",
      "Les règles propres à la Tunisie (timbre, retenue à la source, fichier TEIF d'El Fatoora, paie CNSS et IRPP) ne s'appliquent qu'aux sociétés tunisiennes.",
    ],
    ctaTitle: "Ouvrez votre compte gratuit",
    ctaText: "Gratuit, sans carte bancaire : choisissez votre pays, votre devise et votre secteur à l'inscription.",
    ctaButton: "Créer mon compte gratuit",
    faqTitle: "Questions fréquentes",
    seeEdition: "Voir l'édition",
  },
  en: {
    eyebrow: "Market",
    hubTitle: "A free ERP for businesses in your region",
    hubLead:
      "Inovexa ERP is designed in Tunis and open to companies in every country: each one picks its currency, its VAT rates and its tax ID. Here is, region by region, what is covered: country settings, useful industry editions and frequently asked questions.",
    hubSeoTitle: "ERP by Country and Region: Tunisia, Gulf, Europe | Inovexa",
    hubSeoDescription:
      "Free, 100% online ERP: Tunisia, North Africa, the Gulf, the Middle East, Europe, South America. Currency, VAT and industry editions for your region.",
    countriesLabel: "Countries",
    currenciesLabel: "Currencies",
    setupTitle: "What to set for your country",
    setupLead: "At sign-up, or later in the company settings.",
    canTitle: "What you can do",
    sectorsTitle: "Industry editions that matter in this region",
    sectorsLead: "Each edition adds its own modules to the shared management modules. All are free.",
    articlesTitle: "Further reading",
    othersTitle: "Other regions",
    seeMarket: "See this region",
    allMarkets: "All regions",
    allSectors: "See all industries",
    hubSectorsTitle: "Also by industry",
    hubSectorsLead: "Whatever your country, pick the edition for your trade: its modules are switched on from sign-up.",
    hubHonestTitle: "What is true everywhere",
    hubHonest: [
      "Free, 100% online, no bank card, unlimited users and every module.",
      "One company = one currency: no foreign-currency invoices and no exchange rates.",
      "Interface in French, English and Spanish; PDF documents in those three languages, as each company chooses.",
      "The rules specific to Tunisia (stamp duty, withholding tax, the El Fatoora TEIF file, CNSS and IRPP payroll) only apply to Tunisian companies.",
    ],
    ctaTitle: "Open your free account",
    ctaText: "Free, no bank card: choose your country, your currency and your industry at sign-up.",
    ctaButton: "Create my free account",
    faqTitle: "Frequently asked questions",
    seeEdition: "See the edition",
  },
  es: {
    eyebrow: "Mercado",
    hubTitle: "Un ERP gratuito para las empresas de su región",
    hubLead:
      "Inovexa ERP está diseñado en Túnez y abierto a empresas de todos los países: cada una elige su moneda, sus tipos de IVA y su identificación fiscal. Aquí tiene, región por región, lo que está cubierto: ajustes del país, ediciones sectoriales útiles y preguntas frecuentes.",
    hubSeoTitle: "ERP por país y región: Túnez, Golfo, Europa | Inovexa",
    hubSeoDescription:
      "ERP gratuito y 100 % en línea: Túnez, norte de África, Golfo, Oriente Medio, Europa, Sudamérica. Moneda, IVA y ediciones sectoriales de su región.",
    countriesLabel: "Países",
    currenciesLabel: "Monedas",
    setupTitle: "Qué ajustar para su país",
    setupLead: "Al registrarse, o más tarde en los parámetros de la empresa.",
    canTitle: "Lo que puede hacer",
    sectorsTitle: "Ediciones sectoriales útiles en esta región",
    sectorsLead: "Cada edición añade sus propios módulos a los módulos de gestión comunes. Todas son gratuitas.",
    articlesTitle: "Para leer también",
    othersTitle: "Otras regiones",
    seeMarket: "Ver esta región",
    allMarkets: "Todas las regiones",
    allSectors: "Ver todos los sectores",
    hubSectorsTitle: "También por oficio",
    hubSectorsLead: "Sea cual sea su país, elija la edición de su oficio: sus módulos se activan desde el registro.",
    hubHonestTitle: "Lo que es cierto en todas partes",
    hubHonest: [
      "Gratis, 100 % en línea, sin tarjeta, con usuarios ilimitados y todos los módulos.",
      "Una empresa = una moneda: sin facturas en divisa extranjera ni tipos de cambio.",
      "Interfaz en español, francés e inglés; documentos PDF en esos tres idiomas, a elección de cada empresa.",
      "Las reglas propias de Túnez (timbre, retención en origen, archivo TEIF de El Fatoora, nómina CNSS e IRPP) solo se aplican a las empresas tunecinas.",
    ],
    ctaTitle: "Abra su cuenta gratuita",
    ctaText: "Gratis y sin tarjeta: elija su país, su moneda y su sector al registrarse.",
    ctaButton: "Crear mi cuenta gratuita",
    faqTitle: "Preguntas frecuentes",
    seeEdition: "Ver la edición",
  },
};

export interface MarketSector {
  code: string;
  name: string;
  tagline: string;
  href: string;
}

export interface MarketArticle {
  slug: string;
  title: string;
  description: string;
  href: string;
}

export interface MarketLink {
  code: MarketCode;
  name: string;
  countries: string;
  summary: string;
  href: string;
}

export interface MarketPage extends MarketText {
  code: MarketCode;
  currencies: string[];
  sectors: MarketSector[];
  articles: MarketArticle[];
  others: MarketLink[];
}

/** Texte d'un marché dans une langue. */
export function marketText(code: MarketCode, lang: Lang): MarketText {
  return marketFile(code)[lang];
}

/** Adresse d'une page marché dans une langue (/markets/gulf, /en/markets/gulf, /es/markets/gulf). */
export function marketHref(code: MarketCode, lang: Lang): string {
  return localizedPath(`/markets/${code}`, lang);
}

/** Les six marchés sous forme de liens (page d'index, pied de page, « autres régions »). */
export function marketLinks(lang: Lang, except?: MarketCode): MarketLink[] {
  return MARKET_CODES.filter((code) => code !== except).map((code) => {
    const text = marketText(code, lang);
    return { code, name: text.name, countries: text.countries.join(", "), summary: text.summary, href: marketHref(code, lang) };
  });
}

function marketSectors(file: MarketFile, lang: Lang): MarketSector[] {
  return file.sectors
    .filter((code) => Boolean(EDITIONS[code]))
    .map((code) => ({ code, name: editionName(code, lang), tagline: editionTagline(code, lang), href: localizedPath(`/sectors/${code}`, lang) }));
}

/** Articles de blog liés au marché, dans la langue de la page seulement (un article n'existe que dans sa langue). */
function marketArticles(file: MarketFile, lang: Lang): MarketArticle[] {
  const heads = postsIndex as unknown as { slug: string; lang: string; base: string; title: string; description: string }[];
  const out: MarketArticle[] = [];
  for (const base of file.articles) {
    const head = heads.find((post) => post.base === base && post.lang === lang);
    if (head) out.push({ slug: head.slug, title: head.title, description: head.description, href: postPath(head.slug) });
  }
  return out;
}

export function marketPage(code: string, lang: Lang): MarketPage | null {
  if (!isMarketCode(code)) return null;
  const file = marketFile(code);
  return {
    ...file[lang],
    code,
    currencies: file.currencies,
    sectors: marketSectors(file, lang),
    articles: marketArticles(file, lang),
    others: marketLinks(lang, code),
  };
}
