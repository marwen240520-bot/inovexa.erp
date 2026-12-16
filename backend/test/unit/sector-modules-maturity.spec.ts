import { ALL_PACKS } from '../../src/modules/sector-modules/sector-modules.defs';
import { BILLABLE } from '../../src/modules/sector-modules/sector-modules.billing';
import { workflowOf } from '../../src/modules/sector-modules/sector-modules.links';
import { ADVANCED_RULES, maturityOf } from '../../src/modules/sector-modules/sector-modules.maturity';
import { STOCK_POSTINGS } from '../../src/modules/sector-modules/sector-modules.stock';

const CODES = ALL_PACKS.flatMap((p) => p.modules.map((m) => m.code));

describe('maturité des modules métier', () => {
  it('chaque règle avancée, écriture de stock et facturation vise un module qui existe', () => {
    for (const code of [...Object.keys(ADVANCED_RULES), ...Object.keys(STOCK_POSTINGS), ...Object.keys(BILLABLE)]) {
      expect(CODES).toContain(code);
    }
  });

  it('classe les 91 modules sans trou : niveau 1, 2 ou 3', () => {
    expect(CODES).toHaveLength(91);
    const counts = { 1: 0, 2: 0, 3: 0 };
    for (const code of CODES) counts[maturityOf(code)]++;
    expect(counts[1] + counts[2] + counts[3]).toBe(91);
    // Les trois niveaux existent : un catalogue sans niveau 3 (ou sans niveau 1) annoncerait autre chose que le code.
    expect(counts[3]).toBeGreaterThan(0);
    expect(counts[2]).toBeGreaterThan(0);
    expect(counts[1]).toBeGreaterThan(0);
  });

  it('un module avec règle, écriture de stock ou facturation est de niveau 3 ; un workflow seul, de niveau 2', () => {
    expect(maturityOf('manufacturing.work_orders')).toBe(3);
    expect(maturityOf('wholesale.arrivals')).toBe(3);
    for (const code of Object.keys(STOCK_POSTINGS)) expect(maturityOf(code)).toBe(3);
    for (const code of Object.keys(BILLABLE)) expect(maturityOf(code)).toBe(3);
    const workflowOnly = CODES.find((c) => workflowOf(c) && !ADVANCED_RULES[c] && !STOCK_POSTINGS[c] && !BILLABLE[c]);
    if (workflowOnly) expect(maturityOf(workflowOnly)).toBe(2);
  });

  it('un code inconnu reste au niveau 1 (jamais de promesse sans définition)', () => {
    expect(maturityOf('inconnu.module')).toBe(1);
  });
});
