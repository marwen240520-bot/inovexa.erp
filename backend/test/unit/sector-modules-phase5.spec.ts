import { lotTokens, traceChain, TraceRow } from '../../src/modules/sector-modules/sector-modules.tools';
import { stockPostingOf } from '../../src/modules/sector-modules/sector-modules.stock';
import { findModuleByCode } from './sector-helpers';

const row = (id: number, module: string, data: Record<string, unknown>): TraceRow => ({ id, module, reference: `R${id}`, title: `t${id}`, party: null, status: 'x', quantity: 1, recordDate: null, data });

describe('traçabilité des lots', () => {
  const rows = [
    row(1, 'agrifood.harvests', { lot: 'A1' }), row(2, 'agrifood.harvests', { lot: 'A2' }), row(3, 'agrifood.harvests', { lot: 'Z9' }),
    row(4, 'agrifood.batches', { lot_no: 'L-100', origin: 'a1, A2' }), row(5, 'agrifood.batches', { lot_no: 'L-200', origin: 'z9' }),
    row(6, 'agrifood.export_files', { lots: 'l-100; L-200' }), row(7, 'agrifood.export_files', { lots: 'L-200' }),
  ];
  it('découpe les numéros sans tenir compte de la casse', () => expect(lotTokens(' A1 ,b2;;C3\n')).toEqual(['a1', 'b2', 'c3']));
  it('un lot fabriqué retrouve ses apports et ses expéditions', () => {
    const t = traceChain(rows, 'L-100');
    expect(t.batches.map((r) => r.id)).toEqual([4]);
    expect(t.intakes.map((r) => r.id)).toEqual([1, 2]);
    expect(t.exports.map((r) => r.id)).toEqual([6]);
  });
  it('un lot d’apport retrouve les lots fabriqués avec lui puis leurs expéditions', () => {
    const t = traceChain(rows, 'a1');
    expect(t.batches.map((r) => r.id)).toEqual([4]);
    expect(t.exports.map((r) => r.id)).toEqual([6]);
  });
  it('un lot inconnu ne retrouve rien', () => {
    const t = traceChain(rows, 'nope');
    expect([t.intakes, t.batches, t.exports].every((x) => x.length === 0)).toBe(true);
  });
});

describe('modules du dernier lot', () => {
  it('l’arrivage grossiste convertit les colis en unités', () => {
    const p = stockPostingOf('wholesale.arrivals');
    expect(p?.direction).toBe('in');
    expect(p?.unitsField).toBe('units_per_parcel');
    expect(findModuleByCode('wholesale.arrivals')?.fields.some((f) => f.key === 'units_per_parcel')).toBe(true);
  });
  it('les budgets et métrés BTP existent', () => {
    expect(findModuleByCode('construction.budgets')).toBeTruthy();
    expect(findModuleByCode('construction.quantities')?.fields.some((f) => f.key === 'unit_price')).toBe(true);
  });
});
