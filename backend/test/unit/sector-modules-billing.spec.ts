import { ALL_PACKS } from '../../src/modules/sector-modules/sector-modules.defs';
import { BILLABLE, billingOf } from '../../src/modules/sector-modules/sector-modules.billing';
import { transitionError } from '../../src/modules/sector-modules/sector-modules.links';

const findModule = (code: string) => ALL_PACKS.flatMap((p) => p.modules).find((m) => m.code === code);

describe('Facturation depuis les modules métier', () => {
  const codes = Object.keys(BILLABLE);

  it('chaque module facturable existe et possède un montant', () => {
    for (const code of codes) {
      const def = findModule(code);
      expect(def).toBeDefined();
      expect(def!.amount).toBeDefined();
    }
  });

  it('les statuts facturables existent et ne sont jamais des statuts neutralisés (annulé, refusé…)', () => {
    for (const code of codes) {
      const def = findModule(code)!;
      for (const s of BILLABLE[code].statuses) {
        const st = def.statuses.find((x) => x.value === s);
        expect(`${code}:${s}:${!!st}`).toBe(`${code}:${s}:true`);
        expect(`${code}:${s}:void=${!!st?.void}`).toBe(`${code}:${s}:void=false`);
      }
    }
  });

  it('le statut pris après facturation existe et est permis par le workflow', () => {
    for (const code of codes) {
      const b = BILLABLE[code];
      if (!b.then) continue;
      const def = findModule(code)!;
      expect(def.statuses.some((s) => s.value === b.then)).toBe(true);
      expect(transitionError(def, b.statuses[0], b.then)).toBeNull();
    }
  });

  it('le libellé de ligne est renseigné et un module non facturable renvoie null', () => {
    for (const code of codes) expect(billingOf(code)!.line(findModule(code)!, 'X')).toMatch(/X/);
    expect(billingOf('realestate.properties')).toBeNull();
  });
});
