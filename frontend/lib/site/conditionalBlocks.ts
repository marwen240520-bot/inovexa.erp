// lib/site/conditionalBlocks.ts
// Blocs de contenu qui n'existent que si une fonction du site est active. Un bloc porte « "only": "<fonction>" » dans son fichier JSON
// (ex. content/site/pages/privacy.fr.json : le paragraphe sur Google Analytics n'est affiché que si la mesure d'audience est active ;
// sans identifiant de mesure, il serait faux). Le filtre descend dans les blocs imbriqués (« blocks »). Module pur : sans dépendance.

/** Fonctions du site qui peuvent être inactives. */
export interface SiteFeatures {
  analytics: boolean;
}

type AnyBlock = { t: string; [key: string]: any };

/** Retire les blocs réservés à une fonction inactive ; les autres blocs sont rendus tels quels (copie, le fichier d'origine n'est pas modifié). */
export function dropInactiveBlocks<T extends AnyBlock>(blocks: T[], features: SiteFeatures): T[] {
  const out: T[] = [];
  for (const block of blocks) {
    const only = block.only;
    if (typeof only === "string" && features[only as keyof SiteFeatures] !== true) continue;
    out.push(Array.isArray(block.blocks) ? { ...block, blocks: dropInactiveBlocks(block.blocks as AnyBlock[], features) } : block);
  }
  return out;
}
