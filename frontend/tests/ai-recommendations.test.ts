import { describe, expect, it } from 'vitest';
import { buildStockRecommendations } from '@/lib/aiRecommendations';

/** Ancien calcul de la page « Assistant IA », recopié mot pour mot : sert de référence (produits × ventes). */
function legacy(products: any[], sales: any[]) {
  return products.filter((p: any) => (p.quantity || 0) < 30).map((p: any) => ({
    productName: p.name,
    currentStock: p.quantity || 0,
    monthlyDemand: Math.max(5, Math.round((sales.filter((s: any) => (s.productName === p.name || s.product === p.name)).reduce((sum: number, s: any) => sum + (s.quantity || 0), 0) / 3) || 5)),
    recommendedStock: Math.max(30, Math.round((p.quantity || 0) * 1.5)),
    urgency: (p.quantity || 0) < 5 ? 'high' : (p.quantity || 0) < 15 ? 'medium' : 'low',
  })).sort((a: any, b: any) => (({ high: 0, medium: 1, low: 2 } as Record<string, number>)[a.urgency as string] ?? 0) - (({ high: 0, medium: 1, low: 2 } as Record<string, number>)[b.urgency as string] ?? 0)).slice(0, 10);
}

// Générateur pseudo-aléatoire déterministe : le test donne le même résultat à chaque exécution.
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

describe('recommandations de réapprovisionnement (assistant IA)', () => {
  it('cas simples : stock bas, demande, urgence, tri', () => {
    const products = [
      { name: 'A', quantity: 2 }, { name: 'B', quantity: 20 }, { name: 'C', quantity: 100 }, { name: 'D', quantity: 10 }, { name: 'E', quantity: 0 },
    ];
    const sales = [
      { productName: 'A', quantity: 9 }, { productName: 'A', quantity: 6 }, { productName: 'B', quantity: 30 }, { product: 'D', quantity: 3 }, { productName: 'Z', quantity: 4 },
    ];
    const out = buildStockRecommendations(products, sales);
    expect(out).toEqual(legacy(products, sales));
    expect(out.map((r) => r.productName)).toEqual(['A', 'E', 'D', 'B']); // urgents d'abord, à urgence égale l'ordre d'origine
    expect(out[0]).toEqual({ productName: 'A', currentStock: 2, monthlyDemand: 5, recommendedStock: 30, urgency: 'high' });
    expect(out.find((r) => r.productName === 'B')?.monthlyDemand).toBe(10); // 30 vendus / 3
  });

  it('une vente compte une seule fois quand `productName` et `product` sont égaux, et pour les deux produits quand ils diffèrent', () => {
    const products = [{ name: 'X', quantity: 1 }, { name: 'Y', quantity: 1 }];
    const sales = [{ productName: 'X', product: 'X', quantity: 30 }, { productName: 'X', product: 'Y', quantity: 60 }];
    const out = buildStockRecommendations(products, sales);
    expect(out).toEqual(legacy(products, sales));
    expect(out.find((r) => r.productName === 'X')?.monthlyDemand).toBe(30); // (30 + 60) / 3
    expect(out.find((r) => r.productName === 'Y')?.monthlyDemand).toBe(20); // 60 / 3
  });

  it('données incomplètes : noms absents, quantités absentes, texte, zéro', () => {
    const products = [{ name: undefined, quantity: 3 }, { name: 'N', quantity: undefined }, { name: 'S', quantity: '12.000' }, { name: 'P', quantity: null }];
    const sales = [{ quantity: 4 }, { productName: undefined, product: undefined, quantity: 5 }, { productName: 'N' }, { productName: 'S', quantity: '2.000' }, { productName: 'S', quantity: 3 }, { product: 'P', quantity: 0 }];
    expect(buildStockRecommendations(products, sales)).toEqual(legacy(products, sales));
  });

  it('listes vides', () => {
    expect(buildStockRecommendations([], [])).toEqual([]);
    expect(buildStockRecommendations([{ name: 'A', quantity: 1 }], [])).toEqual(legacy([{ name: 'A', quantity: 1 }], []));
    expect(buildStockRecommendations([], [{ productName: 'A', quantity: 1 }])).toEqual([]);
  });

  it('au plus 10 recommandations, les plus urgentes d’abord', () => {
    const products = Array.from({ length: 40 }, (_, i) => ({ name: `P${i}`, quantity: i % 30 }));
    const out = buildStockRecommendations(products, []);
    expect(out).toHaveLength(10);
    expect(out).toEqual(legacy(products, []));
    expect(out.every((r) => r.urgency === 'high')).toBe(true);
  });

  it('1 000 jeux aléatoires : même résultat que l’ancien calcul', () => {
    const rand = rng(20261217);
    for (let round = 0; round < 1000; round++) {
      const names = Array.from({ length: 1 + Math.floor(rand() * 8) }, (_, i) => `N${i}`);
      const pick = () => (rand() < 0.1 ? undefined : names[Math.floor(rand() * names.length)]);
      const products = Array.from({ length: Math.floor(rand() * 25) }, () => ({ name: pick() ?? 'N0', quantity: rand() < 0.1 ? undefined : Math.floor(rand() * 60) }));
      const sales = Array.from({ length: Math.floor(rand() * 40) }, () => ({
        productName: pick(), product: rand() < 0.3 ? pick() : undefined, quantity: rand() < 0.1 ? undefined : Math.floor(rand() * 20),
      }));
      expect(buildStockRecommendations(products, sales)).toEqual(legacy(products, sales));
    }
  });

  it('volume : 3 000 produits à stock bas × 100 000 ventes en moins de 2 secondes (l’ancien calcul : plusieurs secondes)', () => {
    const products = Array.from({ length: 3000 }, (_, i) => ({ name: `Produit ${i}`, quantity: i % 30 }));
    const sales = Array.from({ length: 100000 }, (_, i) => ({ productName: `Produit ${(i * 7) % 20000}`, quantity: 1 + (i % 5) }));
    const t = performance.now();
    const out = buildStockRecommendations(products, sales);
    const ms = performance.now() - t;
    expect(out).toHaveLength(10);
    expect(ms).toBeLessThan(2000);
  });
});
