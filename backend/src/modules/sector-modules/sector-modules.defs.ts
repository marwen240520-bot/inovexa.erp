import { AGRIFOOD, CONSTRUCTION, ENERGY, MANUFACTURING, TEXTILE } from './defs/industry';
import { BEAUTY, EDUCATION, HEALTHCARE, HOSPITALITY, RESTAURANT } from './defs/hospitality';
import { LOGISTICS, NONPROFIT, OTHER, REALESTATE, SERVICES } from './defs/services';
import { AUTOMOTIVE, COMMERCE, ECOMMERCE, WHOLESALE } from './defs/trade';
import type { ModuleDef, SectorPack } from './sector-modules.types';

/**
 * Tous les secteurs et leurs modules métier. Pour ajouter un module : l'écrire dans le fichier de son secteur (defs/…).
 * Pour ajouter un secteur : créer son SectorPack, l'ajouter ci-dessous, puis le déclarer dans saas-defaults.ts et dans
 * frontend/lib/catalog.ts (voir docs/SECTEURS.md).
 */
export const ALL_PACKS: SectorPack[] = [
  COMMERCE, WHOLESALE, ECOMMERCE, AUTOMOTIVE,
  MANUFACTURING, TEXTILE, AGRIFOOD, CONSTRUCTION, ENERGY,
  HEALTHCARE, BEAUTY, RESTAURANT, HOSPITALITY, EDUCATION,
  SERVICES, REALESTATE, NONPROFIT, LOGISTICS, OTHER,
];

export const SECTOR_PACKS: Record<string, SectorPack> = Object.fromEntries(ALL_PACKS.map((p) => [p.code, p]));
export const SECTOR_CODES: string[] = ALL_PACKS.map((p) => p.code);

/** Le jeu de modules d'un secteur ; un secteur inconnu ou absent (anciens comptes) reçoit le jeu polyvalent. */
export const packFor = (sector?: string | null): SectorPack => (sector && SECTOR_PACKS[sector]) || SECTOR_PACKS.other;

export const findModule = (pack: SectorPack, key: string): ModuleDef | undefined => pack.modules.find((m) => m.key === key);
