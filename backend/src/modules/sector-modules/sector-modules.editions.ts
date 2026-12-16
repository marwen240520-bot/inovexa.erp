/**
 * Catalogue public des éditions Inovexa (une par secteur) : nom commercial, accroche et modules métier, dans les trois langues.
 * Il sert à fabriquer `frontend/lib/editionModules.ts` (script `scripts/docs/edition-modules.ts`) : le choix de l'édition à
 * l'inscription et la page Produits n'ont donc jamais une liste de modules écrite à la main qui pourrait diverger du serveur.
 * Données publiques et statiques : aucune donnée de société.
 */
import { ALL_PACKS } from './sector-modules.defs';
import { billingOf } from './sector-modules.billing';
import { workflowOf } from './sector-modules.links';
import { LINE_MODULE_CODES } from './sector-modules.manufacturing';
import { stockPostingOf } from './sector-modules.stock';
import type { Localized } from './sector-modules.types';

/** Ce qu'un module sait faire avec le cœur de l'ERP (mentionné tel quel sur le site, donc seulement ce que le code fait). */
export type EditionBadge = 'invoice' | 'stock' | 'workflow' | 'lines';

export interface EditionModule { key: string; label: Localized; badges: EditionBadge[] }
export interface EditionEntry { code: string; name: Localized; tagline: Localized; modules: EditionModule[] }

/** Modules qui mouvementent le stock par une action dédiée (terminer une fabrication, servir un plat), hors STOCK_POSTINGS. */
const STOCK_ACTION_MODULES: readonly string[] = ['manufacturing.work_orders', 'restaurant.recipes'];

export function editionCatalog(): EditionEntry[] {
  return ALL_PACKS.map((pack) => ({
    code: pack.code,
    name: pack.edition,
    tagline: pack.tagline,
    modules: pack.modules.map((m) => {
      const badges: EditionBadge[] = [];
      if (billingOf(m.code)) badges.push('invoice');
      if (stockPostingOf(m.code) || STOCK_ACTION_MODULES.includes(m.code)) badges.push('stock');
      if (workflowOf(m.code)) badges.push('workflow');
      if (LINE_MODULE_CODES.includes(m.code)) badges.push('lines');
      return { key: m.key, label: m.label, badges };
    }),
  }));
}

const q = (s: string) => JSON.stringify(s);
const loc = (l: Localized) => `{ fr: ${q(l.fr)}, en: ${q(l.en)}, es: ${q(l.es)} }`;

/** Contenu exact du fichier `frontend/lib/editionModules.ts` (le test compare ce texte au fichier du dépôt). */
export function renderEditionModules(): string {
  const lines: string[] = [
    '// lib/editionModules.ts',
    '// GÉNÉRÉ par backend/scripts/docs/edition-modules.ts à partir des définitions réelles des secteurs. NE PAS MODIFIER À LA MAIN :',
    '// relancez `npx ts-node -T scripts/docs/edition-modules.ts` dans backend/ après tout changement de secteur ou de module.',
    '// Un test (sector-modules-editions.spec.ts) échoue si ce fichier n\'est plus à jour.',
    '',
    'export type EditionBadge = "invoice" | "stock" | "workflow" | "lines";',
    'export interface EditionModule { key: string; label: { fr: string; en: string; es: string }; badges: EditionBadge[] }',
    'export interface EditionCatalogEntry { name: { fr: string; en: string; es: string }; tagline: { fr: string; en: string; es: string }; modules: EditionModule[] }',
    '',
    'export const EDITION_CATALOG: Record<string, EditionCatalogEntry> = {',
  ];
  for (const e of editionCatalog()) {
    lines.push(`  ${e.code}: {`, `    name: ${loc(e.name)},`, `    tagline: ${loc(e.tagline)},`, '    modules: [');
    for (const m of e.modules) lines.push(`      { key: ${q(m.key)}, label: ${loc(m.label)}, badges: [${m.badges.map(q).join(', ')}] },`);
    lines.push('    ],', '  },');
  }
  lines.push('};', '');
  return lines.join('\n');
}
