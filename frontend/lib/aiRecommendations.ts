/**
 * Recommandations de réapprovisionnement de l'assistant IA (produits sous 30 unités).
 *
 * Avant : pour CHAQUE produit à stock bas, la liste complète des ventes était parcourue (produits × ventes : avec 3 000 produits à
 * stock bas et 150 000 ventes, 450 millions de comparaisons, plusieurs secondes de page figée). Maintenant : les quantités vendues
 * sont additionnées UNE fois par nom de produit (ventes + produits comparés), puis chaque produit n'y fait qu'une lecture.
 * Résultat strictement identique à l'ancien calcul (voir tests/ai-recommendations.test.ts).
 */
export type StockRecommendation = {
  productName: string;
  currentStock: number;
  monthlyDemand: number;
  recommendedStock: number;
  urgency: 'high' | 'medium' | 'low';
};

const URGENCY_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

/** Somme des quantités vendues par nom de produit : une vente compte pour `productName` ET pour `product` (une seule fois si égaux). */
export function soldQuantityByName(sales: any[]): Map<unknown, any> {
  const byName = new Map<unknown, any>();
  for (const s of sales) {
    const add = (key: unknown) => byName.set(key, (byName.has(key) ? byName.get(key) : 0) + (s.quantity || 0));
    add(s.productName);
    if (s.product !== s.productName) add(s.product);
  }
  return byName;
}

/** `limit` : nombre de recommandations conservées (les plus urgentes d'abord) — 10 sur la page de l'assistant. */
export function buildStockRecommendations(products: any[], sales: any[], limit = 10): StockRecommendation[] {
  const sold = soldQuantityByName(sales);
  return products
    .filter((p: any) => (p.quantity || 0) < 30)
    .map((p: any) => ({
      productName: p.name,
      currentStock: p.quantity || 0,
      monthlyDemand: Math.max(5, Math.round(((sold.has(p.name) ? sold.get(p.name) : 0) / 3) || 5)),
      recommendedStock: Math.max(30, Math.round((p.quantity || 0) * 1.5)),
      urgency: ((p.quantity || 0) < 5 ? 'high' : (p.quantity || 0) < 15 ? 'medium' : 'low') as StockRecommendation['urgency'],
    }))
    .sort((a: any, b: any) => (URGENCY_ORDER[a.urgency] ?? 0) - (URGENCY_ORDER[b.urgency] ?? 0))
    .slice(0, limit);
}
