import { BILLABLE } from './sector-modules.billing';
import { workflowOf } from './sector-modules.links';
import { STOCK_POSTINGS } from './sector-modules.stock';
import { MODULE_RULES } from './sector-modules.rules';

/**
 * Maturité d'un module métier de secteur — source UNIQUE des niveaux annoncés par le catalogue (docs/CATALOGUE-SECTEURS.md)
 * et par l'audit d'inventaire (docs/AUDIT-INVENTAIRE.md).
 *
 *  - Niveau 1 : suivi structuré (champs, statuts libres, archivage, historique, droits, liens vers le cœur).
 *  - Niveau 2 : niveau 1 + workflow (seules les transitions du cycle réel sont permises).
 *  - Niveau 3 : règle métier EXÉCUTÉE par le serveur (calcul, disponibilité, traçabilité, écriture de stock, facture en
 *    brouillon). Un niveau 3 n'est « vérifié » que si une suite e2e l'exerce (voir test/e2e/sector.e2e.js).
 *
 * Ajouter une règle métier à un module = l'ajouter ici (le test sector-modules-maturity.spec.ts refuse un code inconnu).
 */
export type Maturity = 1 | 2 | 3;

/** Module → règle métier avancée (texte lu dans le catalogue). Les écritures de stock et facturations (STOCK_POSTINGS, BILLABLE) comptent aussi. */
export const ADVANCED_RULES: Readonly<Record<string, string>> = {
  // Règles du fichier sector-modules.rules.ts (valeurs calculées ou refus côté serveur) : leur texte vient de là.
  ...Object.fromEntries(Object.entries(MODULE_RULES).map(([code, rule]) => [code, rule.text])),
  'manufacturing.bom': 'composants (produits du stock × quantités) et coût estimé recalculé',
  'restaurant.recipes': 'ingrédients (produits du stock × quantités), coût matière et coût par portion',
  'hospitality.bookings': 'une chambre ne se réserve pas deux fois (disponibilités), facturation en brouillon',
  'hospitality.rooms': 'disponibilité par période (chambre libre, occupée, en travaux)',
  'realestate.leases': 'génération de l’échéancier de loyers (rejouable sans doublon)',
  'wholesale.arrivals': 'conversion des colis en unités (colis × unités par colis) et entrée en stock au coût unitaire',
  'construction.budgets': 'budget approuvé par chantier et lot, comparé aux métrés et aux situations (synthèse budgétaire)',
  'construction.quantities': 'valeur exécutée = quantité × prix unitaire, dépassement de budget signalé',
  'textile.collections': 'nomenclature du modèle (tissus et fournitures × quantités) et coût de revient',
  'textile.production_orders': 'besoins matières = nomenclature du modèle × pièces, avec stock disponible et manque',
  'agrifood.harvests': 'numéro de lot d’apport, base de la traçabilité',
  'agrifood.batches': 'traçabilité d’un lot dans les deux sens (apports → lot fabriqué → expéditions)',
  'agrifood.export_files': 'lots expédiés, rattachés à la traçabilité',
  'construction.progress_claims': 'avancement cumulé cohérent d’une situation à l’autre, n° unique par chantier, facturation en brouillon',
  'manufacturing.work_orders': 'terminer = sortie des matières, entrée du produit fini au coût de revient, une seule fois (tout ou rien)',
};

export function maturityOf(moduleCode: string): Maturity {
  if (ADVANCED_RULES[moduleCode] || STOCK_POSTINGS[moduleCode] || BILLABLE[moduleCode]) return 3;
  return workflowOf(moduleCode) ? 2 : 1;
}
