// lib/site/countryMarket.ts
// Du pays du visiteur à l'un des six marchés d'Inovexa ERP (Tunisie, Afrique du Nord, Golfe, Moyen-Orient, Europe, Amérique du Sud).
// Sert à une seule chose : la page d'accueil adapte son titre, son sous-titre et ses garanties au marché de la personne
// (components/home/homeMarkets.ts). Ni la langue, ni l'adresse, ni le contenu des pages marchés n'en dépendent.
//
// D'où vient le pays : l'en-tête « x-vercel-ip-country » que Vercel ajoute à chaque requête (code ISO 3166-1 à deux lettres, déduit de
// l'adresse IP de la personne). Il est lu au moment de fabriquer la page et n'est enregistré nulle part par Inovexa ERP. Hors Vercel
// (poste de développement, tests), l'en-tête n'existe pas : la page garde son texte général. Les moteurs de recherche, qui explorent
// surtout depuis les États-Unis, voient eux aussi le texte général ; chaque marché garde sa propre page indexable (/markets/<code>).
// La page d'accueil est dynamique (nonce CSP différent à chaque requête) : aucune copie partagée ne peut servir le texte d'un pays à un autre.
//
// Les pays ci-dessous sont EXACTEMENT ceux que citent les pages marchés (content/site/markets/<code>.json, champ « countries ») ;
// tests/home-markets.test.ts compare les deux listes. Un pays qui n'est cité sur aucune page marché reçoit le texte général.
import { MARKET_CODES, type MarketCode } from "@/lib/site/marketCodes";

/** En-tête de requête qui porte le pays de la personne (ajouté par Vercel). */
export const COUNTRY_HEADER = "x-vercel-ip-country";

/** Codes pays ISO 3166-1 (deux lettres) de chaque marché. */
export const MARKET_COUNTRIES: Record<MarketCode, readonly string[]> = {
  tunisia: ["TN"],
  "north-africa": ["MA", "DZ", "LY", "EG"],
  gulf: ["SA", "AE", "QA", "KW", "BH", "OM"],
  "middle-east": ["JO", "LB", "IQ", "TR"],
  europe: ["FR", "ES", "IT", "PT", "DE", "BE", "GB", "CH"],
  "south-america": ["AR", "CL", "CO", "PE", "UY", "EC", "PY", "BO"],
};

const MARKET_OF_COUNTRY: ReadonlyMap<string, MarketCode> = new Map(
  MARKET_CODES.flatMap((market) => MARKET_COUNTRIES[market].map((country): [string, MarketCode] => [country, market])),
);

/** Marché d'un pays (code à deux lettres, majuscules ou minuscules), ou null : pays inconnu, absent ou non cité sur une page marché. */
export function marketForCountry(country: string | null | undefined): MarketCode | null {
  if (typeof country !== "string") return null;
  const code = country.trim().toUpperCase();
  return MARKET_OF_COUNTRY.get(code) ?? null;
}
