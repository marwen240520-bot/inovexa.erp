// lib/site/sectorStories.ts
// Contenu PROPRE à chaque secteur (content/site/sectors/<code>.json, une édition = un fichier avec ses trois langues) : texte d'introduction,
// trois situations de tous les jours avec les modules concernés, trois questions fréquentes propres au métier, articles liés.
// Tout est rédigé à partir du catalogue réel (docs/CATALOGUE-SECTEURS.md : statuts, règles exécutées par le serveur, champs) : aucun chiffre,
// client, avis ni fonctionnalité inventés, et les limites sont dites (une société = une devise, pas de dossier médical…).
// Un module cité s'écrit « cle » (module de l'édition, ex. « promotions ») ou « core:code » (module de gestion, ex. « core:pos ») ; le test
// tests/site-sector-stories.test.ts vérifie que chaque référence existe et que deux secteurs ne partagent aucun paragraphe.
// Pur (sans serveur) : lu par lib/site/sectorPages.ts.
import type { Lang } from "@/lib/i18n";
import agrifood from "@/content/site/sectors/agrifood.json";
import automotive from "@/content/site/sectors/automotive.json";
import beauty from "@/content/site/sectors/beauty.json";
import commerce from "@/content/site/sectors/commerce.json";
import construction from "@/content/site/sectors/construction.json";
import ecommerce from "@/content/site/sectors/ecommerce.json";
import education from "@/content/site/sectors/education.json";
import energy from "@/content/site/sectors/energy.json";
import healthcare from "@/content/site/sectors/healthcare.json";
import hospitality from "@/content/site/sectors/hospitality.json";
import logistics from "@/content/site/sectors/logistics.json";
import manufacturing from "@/content/site/sectors/manufacturing.json";
import nonprofit from "@/content/site/sectors/nonprofit.json";
import other from "@/content/site/sectors/other.json";
import realestate from "@/content/site/sectors/realestate.json";
import restaurant from "@/content/site/sectors/restaurant.json";
import services from "@/content/site/sectors/services.json";
import textile from "@/content/site/sectors/textile.json";
import wholesale from "@/content/site/sectors/wholesale.json";

export interface StoryScenario {
  title: string;
  text: string;
  /** « cle » (module de l'édition) ou « core:code » (module de gestion du catalogue). */
  modules: string[];
}

export interface SectorStory {
  intro: string[];
  scenarios: StoryScenario[];
  faq: { q: string; a: string }[];
}

export interface SectorStoryFile {
  code: string;
  /** Identifiants communs (« base ») des articles du blog à proposer ; seuls ceux qui existent dans la langue de la page sont affichés. */
  articles: string[];
  fr: SectorStory;
  en: SectorStory;
  es: SectorStory;
}

export const SECTOR_STORIES: Record<string, SectorStoryFile> = { agrifood, automotive, beauty, commerce, construction, ecommerce, education, energy, healthcare, hospitality, logistics, manufacturing, nonprofit, other, realestate, restaurant, services, textile, wholesale } as unknown as Record<string, SectorStoryFile>;

/** Le contenu d'un secteur dans une langue, ou null si le secteur n'a pas de fichier. */
export function sectorStory(code: string, lang: Lang): SectorStory | null {
  const file = SECTOR_STORIES[code];
  return file ? file[lang] ?? file.fr : null;
}

/** Articles liés à un secteur : identifiants communs (base) des articles du blog. */
export function sectorArticleBases(code: string): string[] {
  return SECTOR_STORIES[code]?.articles ?? [];
}
