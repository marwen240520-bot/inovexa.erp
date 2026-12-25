// lib/site/clusters.ts
// Maillage interne du blog : chaque article appartient à un « cluster » (un thème) qui le relie aux pages d'Inovexa qu'un lecteur de ce thème
// veut voir ensuite : deux pays ou régions (/markets/<code>) et deux secteurs (/sectors/<code>). Chaque article affiche ces quatre liens
// (components/site/PostNextSteps.tsx), en plus de son appel à l'action et de ses articles liés.
// Les textes affichés (nom, résumé) viennent des pages cibles elles-mêmes (markets.ts, editions.ts) : rien n'est écrit ici.
// Pur (sans serveur) : testé par tests/site-clusters.test.ts, qui vérifie que tous les articles ont un cluster et que tous les liens existent.
import postsIndex from "@/content/site/posts/index.json";
import { EDITIONS, editionName, editionTagline } from "@/lib/editions";
import type { Lang } from "@/lib/i18n";
import { isMarketCode, type MarketCode } from "@/lib/site/marketCodes";
import { marketText } from "@/lib/site/markets";

export type ClusterId = "tunisie" | "europe" | "choisir" | "stock" | "fabrication" | "ia" | "cloud" | "croissance" | "finance-rh";

export interface Cluster {
  /** Pages « marché » proposées après l'article (au plus deux). */
  markets: MarketCode[];
  /** Codes des éditions sectorielles proposées après l'article (au plus deux). */
  sectors: string[];
}

export const CLUSTERS: Record<ClusterId, Cluster> = {
  // Guides et obligations propres à la Tunisie (prix, choix, El Fatoora, classement des ERP)
  tunisie: { markets: ["tunisia", "north-africa"], sectors: ["commerce", "services"] },
  // Guides par pays d'Europe et actualité méditerranéenne
  europe: { markets: ["europe", "north-africa"], sectors: ["commerce", "services"] },
  // Choisir, comparer, chiffrer, mettre en place un ERP
  choisir: { markets: ["tunisia", "europe"], sectors: ["commerce", "services"] },
  // Stock, achats, chaîne d'approvisionnement
  stock: { markets: ["tunisia", "europe"], sectors: ["commerce", "wholesale"] },
  // Fabrication, textile, industrie
  fabrication: { markets: ["tunisia", "north-africa"], sectors: ["manufacturing", "textile"] },
  // Intelligence artificielle et agents dans l'ERP
  ia: { markets: ["europe", "gulf"], sectors: ["services", "ecommerce"] },
  // Cloud, sécurité, architecture modulaire, tendances
  cloud: { markets: ["tunisia", "north-africa"], sectors: ["commerce", "services"] },
  // Croissance : startups, SaaS, PME en croissance, plusieurs devises
  croissance: { markets: ["europe", "south-america"], sectors: ["services", "ecommerce"] },
  // Finance et ressources humaines
  "finance-rh": { markets: ["tunisia", "europe"], sectors: ["services", "commerce"] },
};

/** Cluster de chaque article, par identifiant commun aux versions en/fr/es (« base » de posts/index.json). */
export const POST_CLUSTER: Record<string, ClusterId> = {
  "agentic-erp-2026": "ia",
  "ai-erp-2026": "ia",
  "ai-finance-erp": "finance-rh",
  "ai-hr-erp": "finance-rh",
  "best-erp-software": "choisir",
  "best-open-source-erp": "choisir",
  "cloud-erp-africa": "cloud",
  "cloud-erp-security": "cloud",
  "comment-choisir-un-erp-pme-tunisie": "tunisie",
  "composable-erp-modular": "cloud",
  "digital-transformation-sme": "croissance",
  "el-fatoora-facture-electronique-erp": "tunisie",
  "erp-cloud-ou-sur-site": "cloud",
  "erp-for-saas-companies": "croissance",
  "erp-for-startups": "croissance",
  "erp-hidden-costs": "choisir",
  "erp-implementation-failures": "choisir",
  "erp-implementation-guide": "choisir",
  "erp-integrations-apps": "choisir",
  "erp-manufacturing-africa": "fabrication",
  "erp-news-agentic-reality-check-2026": "ia",
  "erp-news-ai-finance-agents-2026": "finance-rh",
  "erp-news-ai-governance-2026": "ia",
  "erp-news-autonomous-enterprise-2026": "ia",
  "erp-news-composable-api-2026": "cloud",
  "erp-news-mediterranean-cloud-2026": "europe",
  "erp-roi-benefits": "choisir",
  "erp-small-business": "croissance",
  "erp-trends-2026": "cloud",
  "erp-vs-spreadsheets": "choisir",
  "eviter-rupture-surstock-pme": "stock",
  "gestion-achats-fournisseurs": "stock",
  "how-to-choose-erp": "choisir",
  "inventory-management-erp": "stock",
  "logiciel-gestion-de-stock": "stock",
  "mediterranean-sme-erp": "europe",
  "ml-supply-chain": "stock",
  "multi-currency-erp": "croissance",
  "netsuite-alternatives": "choisir",
  "prix-erp-tunisie": "tunisie",
  "top-erp-france": "europe",
  "top-erp-spain": "europe",
  "top-erp-tunisia": "tunisie",
  "top-erp-uk": "europe",
  "tunisia-textile-erp": "fabrication",
  "what-is-erp": "choisir",
};

/** Cluster d'un article ; « choisir » (guides généraux) pour un article pas encore classé. */
export function clusterOf(base: string): ClusterId {
  return POST_CLUSTER[base] ?? "choisir";
}

export interface NextStep {
  kind: "market" | "sector";
  code: string;
  name: string;
  summary: string;
  /** Adresse sans préfixe de langue (« /markets/tunisia ») : SiteLink la traduit dans la langue de la page. */
  href: string;
}

/** Les pages qui suivent un article : ses deux marchés puis ses deux secteurs, dans la langue de l'article. */
export function nextSteps(base: string, lang: Lang): NextStep[] {
  const cluster = CLUSTERS[clusterOf(base)];
  const steps: NextStep[] = [];
  for (const code of cluster.markets) {
    if (!isMarketCode(code)) continue;
    const text = marketText(code, lang);
    steps.push({ kind: "market", code, name: text.name, summary: text.summary, href: `/markets/${code}` });
  }
  for (const code of cluster.sectors) {
    if (!EDITIONS[code]) continue;
    steps.push({ kind: "sector", code, name: editionName(code, lang), summary: editionTagline(code, lang), href: `/sectors/${code}` });
  }
  return steps;
}

/** Identifiants communs (« base ») de tous les articles du catalogue : sert aux tests. */
export function allPostBases(): string[] {
  return Array.from(new Set((postsIndex as unknown as { base: string }[]).map((post) => post.base)));
}
