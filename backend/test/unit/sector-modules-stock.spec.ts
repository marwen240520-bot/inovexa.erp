import { STOCK_POSTINGS, stockPostingOf, unitCostFrom } from '../../src/modules/sector-modules/sector-modules.stock';
import { BILLABLE } from '../../src/modules/sector-modules/sector-modules.billing';
import { transitionError } from '../../src/modules/sector-modules/sector-modules.links';
import { findModuleByCode } from './sector-helpers';

describe('Mouvements de stock et facturation des modules de secteur', () => {
  it('chaque module à mouvement de stock existe, a un produit lié, une quantité et des statuts valides', () => {
    for (const [code, rule] of Object.entries(STOCK_POSTINGS)) {
      const def = findModuleByCode(code);
      expect(def).toBeDefined();
      expect(def!.quantity).toBeDefined();
      for (const s of rule.statuses) {
        const st = def!.statuses.find((x) => x.value === s);
        expect(`${code}:${s}:${!!st}`).toBe(`${code}:${s}:true`);
        expect(`${code}:${s}:void=${!!st?.void}`).toBe(`${code}:${s}:void=false`);
      }
    }
  });
  it('un module sans règle ne mouvemente pas le stock', () => {
    expect(stockPostingOf('realestate.rent')).toBeNull();
    expect(stockPostingOf('restaurant.waste')?.direction).toBe('out');
  });
  it('coût unitaire = montant ÷ quantité', () => {
    expect(unitCostFrom(100, 8)).toBe(12.5);
    expect(unitCostFrom(10, 3)).toBe(3.3333);
    expect(unitCostFrom(0, 3)).toBeUndefined();
    expect(unitCostFrom(10, 0)).toBeUndefined();
  });
  it('les modules facturables ajoutés ont un statut « facturé » permis par leur cycle', () => {
    for (const [code, b] of Object.entries(BILLABLE)) {
      const def = findModuleByCode(code)!;
      expect(def).toBeDefined();
      if (b.then) expect(transitionError(def, b.statuses[0], b.then)).toBeNull();
    }
  });
});

describe('pièces montées (automobile)', () => {
  it('sort du stock quand la demande est « mounted »', () => {
    const p = stockPostingOf('automotive.parts_requests');
    expect(p?.direction).toBe('out');
    expect(p?.statuses).toContain('mounted');
  });
});
