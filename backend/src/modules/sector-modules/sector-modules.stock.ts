/**
 * Modules dont un enregistrement MOUVEMENTE le stock une fois (bouton « Entrer / Sortir du stock »), à partir de certains statuts.
 * Le produit (fiche du catalogue) et une quantité > 0 sont obligatoires ; une sortie ne rend jamais le stock négatif.
 */
export interface StockPosting {
  direction: 'in' | 'out';
  /** Statuts à partir desquels le mouvement est permis. */
  statuses: string[];
  /** Code du motif dans le journal de stock (30 caractères au plus : receipt, return, loss…). */
  reason: string;
  /** Libellé détaillé écrit dans la note du mouvement. */
  label: string;
  /** Entrée : le coût unitaire est montant ÷ quantité (met à jour le coût moyen). */
  costFromAmount?: boolean;
  /** Champ du module qui convertit la quantité saisie (colis) en unités de stock : unités = quantité × champ. */
  unitsField?: string;
}

export const STOCK_POSTINGS: Record<string, StockPosting> = {
  'commerce.replenishment': { direction: 'in', statuses: ['received'], reason: 'receipt', label: 'Réapprovisionnement reçu', costFromAmount: true },
  'manufacturing.material_needs': { direction: 'in', statuses: ['received'], reason: 'receipt', label: 'Matière reçue', costFromAmount: true },
  'wholesale.arrivals': { direction: 'in', statuses: ['received'], reason: 'receipt', label: 'Arrivage reçu (colis → unités)', costFromAmount: true, unitsField: 'units_per_parcel' },
  'commerce.returns': { direction: 'in', statuses: ['refunded'], reason: 'return', label: 'Retour client remis en stock' },
  'automotive.parts_requests': { direction: 'out', statuses: ['mounted'], reason: 'manual', label: 'Pièce montée sur un véhicule' },
  'restaurant.waste': { direction: 'out', statuses: ['recorded'], reason: 'loss', label: 'Perte ou gaspillage' },
  'healthcare.expiry_watch': { direction: 'out', statuses: ['returned', 'credited', 'destroyed'], reason: 'loss', label: 'Produit périmé retiré du stock' },
};

export const stockPostingOf = (code: string): StockPosting | null => STOCK_POSTINGS[code] ?? null;

/** Coût unitaire d'une entrée : montant ÷ quantité, arrondi à 4 décimales ; undefined si le montant ou la quantité est nul. */
export function unitCostFrom(amount: number, quantity: number): number | undefined {
  if (!(amount > 0) || !(quantity > 0)) return undefined;
  return Math.round((amount / quantity) * 10000) / 10000;
}
