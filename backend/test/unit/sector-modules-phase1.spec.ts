import { PermissionsService, PERMISSIONS, ROLES } from '../../src/modules/auth/permissions.service';
import { ALL_PACKS, findModule, packFor } from '../../src/modules/sector-modules/sector-modules.defs';
import { MODULE_FAMILY, missingFor, permissionsFor } from '../../src/modules/sector-modules/sector-modules.access';
import { assertDateOrder, cleanRecordInput, diffRecord, evalKpi } from '../../src/modules/sector-modules/sector-modules.service';

const perms = new PermissionsService();
const can = (h: Parameters<typeof perms.allows>[0], p: string) => perms.allows(h, p);
const member = (role: string, permissions: string[] = []) => ({ role, isTeamMember: true, permissions });
const row = (module: string, status: string, n: number, a: number, mn = n, ma = a) => ({ module, status, n, a, q: 0, on: 0, oa: 0, oq: 0, mn, ma, mq: 0 });

describe('KPI fiables : les opérations annulées, refusées ou non encaissées ne comptent pas', () => {
  const pack = packFor('hospitality');
  const bookings = findModule(pack, 'bookings')!;

  it('le montant du mois ne compte que les séjours confirmés, en cours ou terminés', () => {
    const k = pack.kpis.find((x) => x.module === 'bookings' && x.metric === 'amount' && x.scope === 'month')!;
    expect(k).toBeDefined();
    const rows = [
      row(bookings.code, 'confirmed', 2, 400), row(bookings.code, 'checked_out', 1, 100),
      row(bookings.code, 'cancelled', 3, 900), row(bookings.code, 'no_show', 1, 300), row(bookings.code, 'pending', 1, 50),
    ];
    expect(evalKpi(k, pack, rows)).toBe(500);
  });

  it('un statut neutralisé sort des portées « tous », « ouverts », « mois » et « terminés »', () => {
    const cancelled = bookings.statuses.find((s) => s.value === 'cancelled')!;
    expect(cancelled.void).toBe(true);
    const rows = [row(bookings.code, 'confirmed', 2, 200), row(bookings.code, 'cancelled', 5, 5000)];
    for (const scope of ['all', 'open', 'done', 'month'] as const) {
      const v = evalKpi({ id: 't', label: bookings.label, module: 'bookings', metric: 'amount', scope }, pack, rows);
      expect(v).toBeLessThanOrEqual(200);
    }
  });

  it('un indicateur qui NOMME le statut annulé le compte (ex. taux d’annulation)', () => {
    const rows = [row(bookings.code, 'cancelled', 4, 0)];
    expect(evalKpi({ id: 't', label: bookings.label, module: 'bookings', metric: 'count', scope: { status: ['cancelled'] } }, pack, rows)).toBe(4);
  });

  it('dons : les promesses ne sont pas des dons reçus', () => {
    const np = packFor('nonprofit');
    const k = np.kpis.find((x) => x.module === 'donations' && x.scope === 'month')!;
    expect(k.counted).toEqual(['received']);
    const d = findModule(np, 'donations')!;
    expect(evalKpi(k, np, [row(d.code, 'received', 2, 300), row(d.code, 'pledged', 3, 9000)])).toBe(300);
  });

  it('chaque statut neutralisé est aussi un statut final (une pièce annulée n’est jamais « en retard »)', () => {
    for (const p of ALL_PACKS) for (const m of p.modules) for (const s of m.statuses) if (s.void) expect({ m: m.code, s: s.value, done: !!s.done }).toEqual({ m: m.code, s: s.value, done: true });
  });
});

describe('droits par module et par action', () => {
  it('chaque module classé existe, et le classement ne vise que des modules réels', () => {
    const codes = new Set(ALL_PACKS.flatMap((p) => p.modules.map((m) => m.code)));
    for (const code of Object.keys(MODULE_FAMILY)) expect({ code, exists: codes.has(code) }).toEqual({ code, exists: true });
  });

  it('les ressources et actions des familles sont accordables à un membre d’équipe', () => {
    for (const r of ['sector', 'sector_finance', 'sector_hr', 'sector_personal']) expect(PERMISSIONS.RESOURCES).toContain(r);
    expect(PERMISSIONS.ACTIONS).toContain('restore');
  });

  it('un module financier exige le droit général ET celui de la famille', () => {
    expect(permissionsFor('realestate.rent', 'view')).toEqual(['sector:view', 'sector_finance:view']);
    expect(permissionsFor('manufacturing.work_orders', 'view')).toEqual(['sector:view']);
  });

  it('le lecteur et le magasinier ne voient ni la finance, ni les rémunérations, ni les données personnelles', () => {
    for (const role of [ROLES.VIEWER, ROLES.STOREKEEPER]) {
      expect(missingFor(can, member(role), 'realestate.rent', 'view')).toBe('sector_finance:view');
      expect(missingFor(can, member(role), 'services.timesheets', 'view')).toBe('sector_hr:view');
      expect(missingFor(can, member(role), 'nonprofit.members', 'view')).toBe('sector_personal:view');
      expect(missingFor(can, member(role), 'manufacturing.work_orders', 'view')).toBeNull();
    }
  });

  it('le commercial voit les données personnelles mais pas la finance ni les rémunérations', () => {
    const s = member(ROLES.SALES);
    expect(missingFor(can, s, 'realestate.leads', 'edit')).toBeNull();
    expect(missingFor(can, s, 'realestate.rent', 'view')).not.toBeNull();
    expect(missingFor(can, s, 'beauty.commissions', 'view')).not.toBeNull();
  });

  it('le comptable gère la finance, lit les rémunérations, ne les modifie pas', () => {
    const a = member(ROLES.ACCOUNTANT);
    expect(missingFor(can, a, 'realestate.rent', 'edit')).toBeNull();
    expect(missingFor(can, a, 'beauty.commissions', 'view')).toBeNull();
    expect(missingFor(can, a, 'beauty.commissions', 'edit')).toBe('sector_hr:edit');
  });

  it('archiver et restaurer sont des actions distinctes : le magasinier saisit mais n’archive ni ne restaure', () => {
    const k = member(ROLES.STOREKEEPER);
    expect(missingFor(can, k, 'manufacturing.work_orders', 'create')).toBeNull();
    expect(missingFor(can, k, 'manufacturing.work_orders', 'delete')).toBe('sector:delete');
    expect(missingFor(can, k, 'manufacturing.work_orders', 'restore')).toBe('sector:restore');
  });

  it('le propriétaire a tout ; le propriétaire peut accorder une famille à un membre', () => {
    expect(missingFor(can, { role: ROLES.OWNER, isTeamMember: false, permissions: [] }, 'realestate.rent', 'delete')).toBeNull();
    expect(missingFor(can, member(ROLES.VIEWER, ['sector_finance:view']), 'realestate.rent', 'view')).toBeNull();
    expect(missingFor(can, member(ROLES.VIEWER, ['sector_finance:view']), 'realestate.rent', 'edit')).not.toBeNull();
  });
});

describe('validations métier', () => {
  const manuf = findModule(packFor('manufacturing'), 'work_orders')!;
  const base = { title: 'OF test' };

  it('refuse un montant ou une quantité négatifs', () => {
    const withAmount = ALL_PACKS.flatMap((p) => p.modules).find((m) => m.amount && !m.signedAmount)!;
    expect(() => cleanRecordInput(withAmount, { title: 'x', amount: -1 }, false)).toThrow(/négatif/);
    if (manuf.quantity) expect(() => cleanRecordInput(manuf, { ...base, quantity: -3 }, false)).toThrow(/négatif/);
  });

  it('accepte un écart de caisse négatif et une température négative', () => {
    const cash = findModule(packFor('retail'), 'cash_audit') ?? ALL_PACKS.flatMap((p) => p.modules).find((m) => m.key === 'cash_audit')!;
    expect(cleanRecordInput(cash, { title: 'clôture', amount: -12.5 }, false).amount).toBe(-12.5);
    const cold = ALL_PACKS.flatMap((p) => p.modules).find((m) => m.key === 'cold_chain')!;
    expect(cleanRecordInput(cold, { title: 'relevé', quantity: -18 }, false).quantity).toBe(-18);
  });

  it('borne les taux à 0–100', () => {
    const withRate = ALL_PACKS.flatMap((p) => p.modules).find((m) => m.fields.some((f) => f.key === 'discount' && f.max === 100))!;
    expect(() => cleanRecordInput(withRate, { title: 'x', data: { discount: 120 } }, false)).toThrow(/inférieur ou égal à 100/);
    expect(() => cleanRecordInput(withRate, { title: 'x', data: { discount: -5 } }, false)).toThrow(/supérieur ou égal à 0/);
    expect(cleanRecordInput(withRate, { title: 'x', data: { discount: 15 } }, false).data?.discount).toBe(15);
  });

  it('refuse une échéance antérieure à la date de l’opération', () => {
    const d = ALL_PACKS.flatMap((p) => p.modules).find((m) => m.date && m.due)!;
    expect(() => cleanRecordInput(d, { title: 'x', recordDate: '2026-05-10', dueDate: '2026-05-01' }, false)).toThrow(/ne peut pas précéder/);
    expect(() => assertDateOrder(d, '2026-05-10', '2026-05-09')).toThrow();
    expect(() => assertDateOrder(d, '2026-05-10', '2026-05-10')).not.toThrow();
    expect(() => assertDateOrder(d, null, '2026-05-01')).not.toThrow();
  });

  it('les champs « unique » existent et sont des champs texte', () => {
    const uniques = ALL_PACKS.flatMap((p) => p.modules.flatMap((m) => m.fields.filter((f) => f.unique).map((f) => `${m.code}.${f.key}:${f.type}`)));
    expect(uniques.length).toBeGreaterThanOrEqual(5);
    for (const u of uniques) expect(u.endsWith(':text')).toBe(true);
  });
});

describe('historique des changements', () => {
  const rec = { title: 'A', party: null, status: 'draft', amount: 10, quantity: 0, recordDate: null, dueDate: null, data: { site: 'X', note: 'n' } };

  it('liste uniquement ce qui a changé, avant → après', () => {
    const after = { ...rec, status: 'done', amount: 12, data: { site: 'X', note: 'n', extra: 'y' } };
    expect(diffRecord(rec, after)).toEqual({ status: ['draft', 'done'], amount: [10, 12], 'data.extra': [null, 'y'] });
  });

  it('une modification sans effet ne produit aucun évènement', () => {
    expect(diffRecord(rec, { ...rec, data: { ...rec.data } })).toEqual({});
  });

  it('un champ retiré apparaît avec sa valeur d’avant', () => {
    expect(diffRecord(rec, { ...rec, data: { site: 'X' } })).toEqual({ 'data.note': ['n', null] });
  });
});
