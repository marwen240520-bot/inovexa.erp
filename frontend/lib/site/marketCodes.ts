// lib/site/marketCodes.ts
// Les six pages « marché » (/markets/<code>) : codes et noms courts, rien d'autre.
// Léger (aucun contenu, aucune dépendance) pour pouvoir servir partout : pied de page, proxy (404 d'une adresse inconnue), plan du site, tests.
// Le contenu des pages est dans lib/site/markets.ts ; tests/site-markets.test.ts vérifie que les noms ci-dessous sont ceux des fichiers de contenu.
import type { Lang } from "@/lib/i18n";

export const MARKET_CODES = ["tunisia", "north-africa", "gulf", "middle-east", "europe", "south-america"] as const;

export type MarketCode = (typeof MARKET_CODES)[number];

export function isMarketCode(code: string): code is MarketCode {
  return (MARKET_CODES as readonly string[]).includes(code);
}

/** Nom court de chaque marché dans chaque langue (pied de page, fil d'Ariane, liens). */
export const MARKET_NAMES: Record<MarketCode, Record<Lang, string>> = {
  tunisia: { fr: "Tunisie", en: "Tunisia", es: "Túnez" },
  "north-africa": { fr: "Afrique du Nord", en: "North Africa", es: "Norte de África" },
  gulf: { fr: "Golfe", en: "Gulf", es: "Golfo" },
  "middle-east": { fr: "Moyen-Orient", en: "Middle East", es: "Oriente Medio" },
  europe: { fr: "Europe", en: "Europe", es: "Europa" },
  "south-america": { fr: "Amérique du Sud", en: "South America", es: "Sudamérica" },
};
