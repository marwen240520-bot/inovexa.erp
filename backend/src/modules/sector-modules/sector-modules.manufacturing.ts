/** Calculs purs de la fabrication (sans base de données : testés à part). */

/** Modules dont les enregistrements portent des lignes de composants ou d'ingrédients (produits du stock × quantités). */
export const LINE_MODULE_CODES: readonly string[] = ['manufacturing.bom', 'restaurant.recipes', 'textile.collections'];

export interface BomLine { productId: number; quantity: number }

const r3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

/**
 * Matières à sortir du stock pour fabriquer `produced` unités bonnes et `scrap` unités rebutées avec une nomenclature donnant
 * `output` unités par lot : chaque composant est consommé au prorata de (produites + rebutées) / sortie du lot.
 */
export function planConsumption(lines: BomLine[], output: number, produced: number, scrap: number): BomLine[] {
  if (!(output > 0)) throw new Error('La quantité produite par lot de la nomenclature doit être supérieure à 0.');
  if (!(produced > 0)) throw new Error('La quantité produite doit être supérieure à 0.');
  if (!(scrap >= 0)) throw new Error('Les rebuts ne peuvent pas être négatifs.');
  const factor = (produced + scrap) / output;
  return lines.map((l) => ({ productId: l.productId, quantity: r3(l.quantity * factor) })).filter((l) => l.quantity > 0);
}

/** Coût de revient unitaire du produit fini : coût des matières sorties ÷ unités bonnes. */
export function unitCostOf(consumed: Array<{ quantity: number; unitCost: number }>, produced: number): { total: number; unit: number } {
  const total = Math.round(consumed.reduce((s, c) => s + c.quantity * c.unitCost, 0) * 100) / 100;
  return { total, unit: produced > 0 ? Math.round((total / produced) * 10000) / 10000 : 0 };
}

/** Coût estimé d'une nomenclature (par lot) = Σ quantité × coût moyen des composants. */
export function bomCost(lines: BomLine[], costOf: (productId: number) => number): number {
  return Math.round(lines.reduce((s, l) => s + l.quantity * costOf(l.productId), 0) * 100) / 100;
}
