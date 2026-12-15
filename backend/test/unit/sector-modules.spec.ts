import { DEFAULT_SECTORS } from '../../src/modules/saas/saas-defaults';
import { ALL_PACKS, SECTOR_CODES, findModule, packFor } from '../../src/modules/sector-modules/sector-modules.defs';
import { CORE_META, cleanRecordInput, evalKpi, isIsoDate, lastMonths } from '../../src/modules/sector-modules/sector-modules.service';

describe('définitions des modules par secteur', () => {
  it('un jeu de modules par secteur de la plateforme, et seulement ceux-là', () => {
    expect([...SECTOR_CODES].sort()).toEqual(DEFAULT_SECTORS.map((s) => s.code).sort());
    expect(ALL_PACKS).toHaveLength(DEFAULT_SECTORS.length);
  });

  it('un secteur inconnu ou absent retombe sur « Autre activité »', () => {
    expect(packFor('inexistant').code).toBe('other');
    expect(packFor(null).code).toBe('other');
  });

  it.each(ALL_PACKS.map((p) => [p.code, p] as const))('%s : définitions cohérentes', (_code, pack) => {
    expect(pack.modules.length).toBeGreaterThanOrEqual(3);
    for (const lang of ['fr', 'en', 'es'] as const) expect(pack.edition[lang]).toMatch(/^Inovexa ERP /);
    const keys = new Set<string>();
    const prefixes = new Set<string>();
    for (const m of pack.modules) {
      expect(m.sector).toBe(pack.code);
      expect(m.code).toBe(`${pack.code}.${m.key}`);
      expect(keys.has(m.key)).toBe(false);
      expect(prefixes.has(m.refPrefix)).toBe(false);
      keys.add(m.key);
      prefixes.add(m.refPrefix);
      expect(`sr:${m.code}`.length).toBeLessThanOrEqual(40); // clé de numérotation
      expect(m.statuses.length).toBeGreaterThan(0);
      // Un module à échéance doit avoir un statut final : sinon une pièce traitée resterait « en retard » pour toujours.
      // (Exception voulue : une date de révision, comme celle des limites de crédit, reste « en retard » tant qu'on ne la repousse pas.)
      if (m.due && m.code !== 'wholesale.credit_limits') expect(m.statuses.some((s) => s.done)).toBe(true);
      expect(new Set(m.statuses.map((s) => s.value)).size).toBe(m.statuses.length);
      const fieldKeys = new Set<string>();
      for (const f of m.fields) {
        expect(fieldKeys.has(f.key)).toBe(false);
        expect(f.key).not.toBe('notes');
        fieldKeys.add(f.key);
        for (const lang of ['fr', 'en', 'es'] as const) expect(f.label[lang].length).toBeGreaterThan(0);
        if (f.type === 'select') expect(f.options?.length).toBeGreaterThan(1);
      }
      for (const lang of ['fr', 'en', 'es'] as const) expect(m.label[lang].length).toBeGreaterThan(1);
    }
    expect(findModule(pack, pack.chart)).toBeDefined();
    expect(pack.kpis.length).toBeGreaterThanOrEqual(3);
    for (const k of pack.kpis) {
      const m = findModule(pack, k.module);
      expect(m).toBeDefined();
      if (k.metric === 'amount') expect(m!.amount).toBeDefined();
      if (k.metric === 'quantity') expect(m!.quantity).toBeDefined();
      if (k.scope === 'overdue') expect(m!.due).toBeDefined();
      if (typeof k.scope === 'object') for (const s of k.scope.status) expect(m!.statuses.map((x) => x.value)).toContain(s);
    }
    for (const id of pack.core) expect(CORE_META[id]).toBeDefined();
  });
});

describe('saisie d’un enregistrement', () => {
  const pack = packFor('manufacturing');
  const def = pack.modules[0];

  it('exige un titre, refuse un statut inconnu et ignore les champs inconnus', () => {
    expect(() => cleanRecordInput(def, {}, false)).toThrow();
    expect(() => cleanRecordInput(def, { title: 'X', status: 'nope' }, false)).toThrow();
    const ok = cleanRecordInput(def, { title: ' Série A ', evil: 1, data: { inconnu: 1 } }, false);
    expect(ok.title).toBe('Série A');
    expect(ok.status).toBe(def.statuses[0].value);
    expect(ok.data).toEqual({});
  });

  it('arrondit les montants et refuse les dates impossibles', () => {
    const withAmount = pack.modules.find((m) => m.amount)!;
    expect(cleanRecordInput(withAmount, { title: 'X', amount: '12,345' }, false).amount).toBe(12.35);
    expect(() => cleanRecordInput(withAmount, { title: 'X', amount: 'abc' }, false)).toThrow();
    const withDate = pack.modules.find((m) => m.due)!;
    expect(() => cleanRecordInput(withDate, { title: 'X', dueDate: '2026-02-31' }, false)).toThrow();
    expect(cleanRecordInput(withDate, { title: 'X', dueDate: '2026-02-28' }, false).dueDate).toBe('2026-02-28');
    expect(cleanRecordInput(withDate, { title: 'X', dueDate: '' }, false).dueDate).toBeNull();
  });

  it('modification partielle : seuls les champs fournis sont renvoyés', () => {
    expect(cleanRecordInput(def, { status: def.statuses[1].value }, true)).toEqual({ status: def.statuses[1].value });
  });

  it('isIsoDate', () => {
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2027-02-29')).toBe(false);
    expect(isIsoDate('29/02/2028')).toBe(false);
  });
});

describe('tableau de bord', () => {
  it('lastMonths renvoie 6 mois consécutifs, le courant en dernier', () => {
    expect(lastMonths(6, new Date('2026-12-15T10:00:00Z'))).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(lastMonths(3, new Date('2026-01-31T10:00:00Z'))).toEqual(['2025-11', '2025-12', '2026-01']);
  });

  it('evalKpi respecte la portée (ouverts / terminés / en retard / mois)', () => {
    const pack = packFor('manufacturing');
    const def = pack.modules[0];
    const open = def.statuses.find((s) => !s.done)!.value;
    const done = def.statuses.find((s) => s.done)!.value;
    const row = (status: string, n: number, on: number, mn: number) => ({ module: def.code, status, n, a: n * 10, q: n, on, oa: on * 10, oq: on, mn, ma: mn * 10, mq: mn });
    const rows = [row(open, 5, 2, 1), row(done, 3, 1, 3)];
    const base = { id: 'k', label: { fr: 'k', en: 'k', es: 'k' }, module: def.key, metric: 'count' as const };
    expect(evalKpi({ ...base, scope: 'all' }, pack, rows)).toBe(8);
    expect(evalKpi({ ...base, scope: 'open' }, pack, rows)).toBe(5);
    expect(evalKpi({ ...base, scope: 'done' }, pack, rows)).toBe(3);
    expect(evalKpi({ ...base, scope: 'overdue' }, pack, rows)).toBe(2); // un retard déjà terminé ne compte pas
    expect(evalKpi({ ...base, scope: 'month' }, pack, rows)).toBe(4);
    expect(evalKpi({ ...base, scope: { status: [done] } }, pack, rows)).toBe(3);
    expect(evalKpi({ ...base, metric: 'amount', scope: 'open' }, pack, rows)).toBe(50);
  });
});
