import { bomCost, planConsumption, unitCostOf } from '../../src/modules/sector-modules/sector-modules.manufacturing';

describe('Fabrication : calculs', () => {
  const lines = [{ productId: 1, quantity: 2 }, { productId: 2, quantity: 0.5 }];

  it('consomme au prorata de la production', () => {
    expect(planConsumption(lines, 10, 20, 0)).toEqual([{ productId: 1, quantity: 4 }, { productId: 2, quantity: 1 }]);
  });
  it('les rebuts consomment aussi des matières', () => {
    expect(planConsumption(lines, 10, 20, 5)).toEqual([{ productId: 1, quantity: 5 }, { productId: 2, quantity: 1.25 }]);
  });
  it('arrondit à 3 décimales et ignore une quantité nulle', () => {
    expect(planConsumption([{ productId: 1, quantity: 1 }], 3, 1, 0)).toEqual([{ productId: 1, quantity: 0.333 }]);
    expect(planConsumption([{ productId: 1, quantity: 0.0001 }], 1, 1, 0)).toEqual([]);
  });
  it('refuse des entrées incohérentes', () => {
    expect(() => planConsumption(lines, 0, 1, 0)).toThrow();
    expect(() => planConsumption(lines, 1, 0, 0)).toThrow();
    expect(() => planConsumption(lines, 1, 1, -1)).toThrow();
  });
  it('coût de revient = matières ÷ unités bonnes ; coût de nomenclature = Σ quantité × coût', () => {
    expect(unitCostOf([{ quantity: 4, unitCost: 2.5 }, { quantity: 1, unitCost: 10 }], 20)).toEqual({ total: 20, unit: 1 });
    expect(unitCostOf([], 0)).toEqual({ total: 0, unit: 0 });
    expect(bomCost(lines, (id) => (id === 1 ? 3 : 4))).toBe(8);
  });
});
