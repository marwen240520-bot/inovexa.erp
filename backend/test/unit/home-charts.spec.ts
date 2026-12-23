/**
 * Accueil unique : graphiques de chaque module ouvert (src/modules/home/home.charts.ts).
 * Aucun réseau, aucune base : le catalogue réel, PermissionsService réel et une base simulée.
 * (Les requêtes SQL elles-mêmes sont exécutées sur le vrai schéma, avec des chiffres exacts, par test/e2e/home.e2e.js.)
 */
import { HOME_CHARTS, HomeChartDef, OTHERS, UNSET, shapeChart } from '../../src/modules/home/home.charts';
import { HOME_KPIS } from '../../src/modules/home/home.kpis';
import { HomeService } from '../../src/modules/home/home.service';
import { PermissionsService } from '../../src/modules/auth/permissions.service';
import { CORE_MODULES, MODULE_KEYS, modulesFromList } from '../../src/modules/saas/account-access';
import type { AuthUser } from '../../src/common/authed-request';

const permissions = new PermissionsService();

const owner = (modules: Record<string, boolean> | null = null): AuthUser => ({
  userId: 7, actorId: 7, email: 'owner@example.com', role: 'client', isTeamMember: false, permissions: [],
  account: { status: 'active', blocked: false, reason: null }, modules,
});
const member = (role: string, extra: string[] = [], modules: Record<string, boolean> | null = null): AuthUser => ({
  ...owner(modules), actorId: 9, role, isTeamMember: true, permissions: extra,
});

const SELECTABLE = MODULE_KEYS.filter((k) => !CORE_MODULES.includes(k));
const byId = (id: string): HomeChartDef => HOME_CHARTS.find((c) => c.id === id)!;
const KINDS = ['bars', 'hbars', 'donut', 'segments', 'progress'];
const TONES = ['good', 'warn', 'bad', 'info', 'accent', 'alt', 'muted'];

/** Base simulée : répond selon le graphique dont elle reçoit la requête ; on garde les requêtes reçues pour les inspecter. */
function fakeDb(failFor: (def: HomeChartDef) => boolean = () => false) {
  const calls: Array<{ id: string; sql: string; params: unknown[] }> = [];
  const query = jest.fn(async (sql: string, params: unknown[] = []) => {
    const def = HOME_CHARTS.find((c) => c.sql === sql)!;
    calls.push({ id: def.id, sql, params });
    if (failFor(def)) throw new Error('relation absente');
    if (def.kind === 'bars') return [0, 1, 2].map((i) => ({ key: `2026-1${i}-01`, v1: 3 + i, v2: 2 }));
    if (def.kind === 'progress') return [{ key: '4', label: 'Objectif', value: 50, current: 5, target: 10, unit: 'DT' }];
    return [{ key: Object.keys(def.keys ?? {})[0] ?? 'Produit A', value: 3 }, { key: null, value: 1 }];
  });
  return { ds: { query } as never, calls, query };
}
const service = (db = fakeDb()) => ({ svc: new HomeService(db.ds, permissions), db });

describe('Catalogue des graphiques de l’accueil', () => {
  it('chaque graphique est bien formé : identifiant unique, module connu, page du tableau de bord, textes dans les trois langues', () => {
    const ids = new Set<string>();
    for (const c of HOME_CHARTS) {
      expect(c.id).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(ids.has(c.id)).toBe(false);
      ids.add(c.id);
      expect(MODULE_KEYS as readonly string[]).toContain(c.module);
      expect(CORE_MODULES).not.toContain(c.module);
      expect(KINDS).toContain(c.kind);
      expect(c.href.startsWith('/dashboard/')).toBe(true);
      for (const text of [c.title, c.hint]) for (const lang of ['fr', 'en', 'es'] as const) expect({ id: c.id, lang, long: text[lang].length > 2 }).toEqual({ id: c.id, lang, long: true });
      expect(c.sql.trim().length).toBeGreaterThan(20);
      for (const [key, meta] of Object.entries(c.keys ?? {})) {
        for (const lang of ['fr', 'en', 'es'] as const) expect({ id: c.id, key, lang, long: meta.label[lang].length > 1 }).toEqual({ id: c.id, key, lang, long: true });
        if (meta.tone) expect(TONES).toContain(meta.tone);
      }
      for (const f of c.fill ?? []) expect(Object.keys(c.keys ?? {})).toContain(f);
      if (c.order) expect(Object.keys(c.keys ?? {}).length).toBeGreaterThan(1);
    }
    expect(HOME_CHARTS.length).toBeGreaterThanOrEqual(23);
  });

  it('dans un même graphique, deux états différents n’ont jamais la même couleur (le gris « autres » mis à part) : l’œil doit pouvoir les distinguer', () => {
    for (const c of HOME_CHARTS) {
      const seen = new Map<string, string>();
      for (const [key, meta] of Object.entries(c.keys ?? {})) {
        if (!meta.tone || meta.tone === 'muted') continue;
        expect({ chart: c.id, tone: meta.tone, also: seen.get(meta.tone) }).toEqual({ chart: c.id, tone: meta.tone, also: undefined });
        seen.set(meta.tone, key);
      }
    }
  });

  it('les barres ont une tranche de temps et autant de séries que de colonnes « vN » lues ; les autres genres n’ont pas de série', () => {
    for (const c of HOME_CHARTS) {
      if (c.kind === 'bars') {
        expect(['month', 'day']).toContain(c.unit);
        expect(c.series!.length).toBeGreaterThanOrEqual(1);
        expect(c.series!.length).toBeLessThanOrEqual(2);
        const cols = [...new Set([...c.sql.matchAll(/\bAS v(\d)\b/g)].map((m) => Number(m[1])))].sort();
        expect({ id: c.id, cols }).toEqual({ id: c.id, cols: c.series!.map((_, i) => i + 1) });
        expect(c.sql).toContain(`AS key`);
        for (const s of c.series!) expect(TONES).toContain(s.tone);
      } else {
        expect({ id: c.id, series: c.series }).toEqual({ id: c.id, series: undefined });
        expect({ id: c.id, signed: c.signed }).toEqual({ id: c.id, signed: undefined });
        expect(c.sql).toMatch(/\bAS (key|value)\b/);
      }
    }
    // Résultat et marge : valeurs négatives possibles (barres sous la ligne zéro).
    expect(byId('finance_result_6m').signed).toBe(true);
    expect(byId('business_margin_6m').signed).toBe(true);
    expect(byId('sales_revenue_6m').signed).toBeUndefined();
  });

  it('UN graphique au moins pour CHAQUE entrée du menu qui a des indicateurs, et pour chacun des 19 modules au choix', () => {
    const entries = [...new Set(HOME_KPIS.map((k) => k.entry))];
    expect(entries.length).toBe(23);
    for (const e of entries) expect({ entry: e, charts: HOME_CHARTS.filter((c) => c.entry === e).length > 0 }).toEqual({ entry: e, charts: true });
    for (const m of SELECTABLE) expect({ module: m, charts: HOME_CHARTS.some((c) => c.module === m) }).toEqual({ module: m, charts: true });
  });

  it('un graphique n’est jamais orphelin : chaque graphique visible a, dans son bloc, un indicateur visible (même entrée, même module, droits compris)', () => {
    for (const c of HOME_CHARTS) {
      const sibling = HOME_KPIS.find((k) => k.entry === c.entry && k.module === c.module && k.perm.every((p) => c.perm.includes(p)));
      expect({ id: c.id, entry: c.entry, sibling: sibling?.id ?? null }).toEqual({ id: c.id, entry: c.entry, sibling: expect.any(String) });
    }
  });

  it('isolation : chaque table lue est filtrée sur la société ($1), chaque jointure reste dans la même société', () => {
    for (const c of HOME_CHARTS) {
      const tables = (c.sql.match(/\bFROM "[a-z_]+"/g) ?? []).length;
      const filters = (c.sql.match(/"(?:userId|clientId)"\s*=\s*\$1/g) ?? []).length;
      expect({ id: c.id, filtered: filters >= tables && filters > 0 }).toEqual({ id: c.id, filtered: true });
      for (const join of c.sql.match(/JOIN "[a-z_]+" [a-z]+ ON [^)]*?(?= LEFT| JOIN| WHERE|\)|$)/g) ?? []) {
        expect({ id: c.id, join, sameCompany: /"userId" = [a-z]\."userId"/.test(join) }).toMatchObject({ sameCompany: true });
      }
      // Aucune valeur saisie n'entre dans le texte de la requête : seuls $1 (société) et, pour l'assistant, $2 et $3.
      expect(c.sql).not.toMatch(/\$[4-9]/);
      expect(/\$2/.test(c.sql)).toBe(c.actor === true);
    }
    expect(byId('logistics_status').sql).toContain('"clientId" = $1');
  });

  it('les règles de comptage des indicateurs sont reprises : ni annulé dans les ventes, achats et commandes, pièces validées pour les factures', () => {
    for (const id of ['sales_revenue_6m', 'sales_methods', 'purchases_spend_6m', 'pos_7d', 'finance_result_6m', 'analytics_top_products', 'business_margin_6m', 'suppliers_top']) {
      expect({ id, live: /IS DISTINCT FROM 'cancelled'/.test(byId(id).sql) }).toEqual({ id, live: true });
    }
    expect(byId('documents_payment').sql).toContain(`"lockedAt" IS NOT NULL AND "status" <> 'cancelled'`);
    expect(byId('documents_payment').sql).toContain(`"type" = 'invoice'`);
    expect(byId('appointments_7d').sql).toContain(`"status" <> 'cancelled'`);
    expect(byId('pos_7d').sql).toContain('"posSessionId" IS NOT NULL');
    // Résultat = ventes − achats − dépenses ; marge = ventes − quantité × coût moyen (même définition que les indicateurs).
    expect(byId('finance_result_6m').sql).toMatch(/-"total"[\s\S]*-"amount"/);
    expect(byId('business_margin_6m').sql).toContain(`COALESCE(p."avgCost", 0)`);
  });
});

describe('shapeChart : barres', () => {
  it('une valeur par série et par tranche ; une tranche absente de la lecture vaut 0 ; « empty » seulement si tout est à 0', () => {
    const view = shapeChart(byId('stock_flow_6m'), [{ key: '2026-10-01', v1: '12.5', v2: 4 }, { key: '2026-11-01', v1: 0, v2: null }]);
    expect(view.kind).toBe('bars');
    expect(view.unit).toBe('month');
    expect(view.series!.map((s) => s.tone)).toEqual(['good', 'warn']);
    expect(view.points).toEqual([{ key: '2026-10-01', values: [12.5, 4] }, { key: '2026-11-01', values: [0, 0] }]);
    expect(view.empty).toBe(false);
    expect(shapeChart(byId('sales_revenue_6m'), [{ key: '2026-12-01', v1: 0 }]).empty).toBe(true);
    expect(shapeChart(byId('sales_revenue_6m'), []).empty).toBe(true);
  });

  it('les valeurs négatives sont gardées (résultat, marge) et le graphique le signale', () => {
    const view = shapeChart(byId('finance_result_6m'), [{ key: '2026-11-01', v1: -1621 }, { key: '2026-12-01', v1: 300 }]);
    expect(view.signed).toBe(true);
    expect(view.points!.map((p) => p.values[0])).toEqual([-1621, 300]);
    expect(view.empty).toBe(false);
  });

  it('lecture impossible : graphique « indisponible », vide, sans casser la forme', () => {
    const view = shapeChart(byId('sales_revenue_6m'), null);
    expect(view).toMatchObject({ id: 'sales_revenue_6m', unavailable: true, empty: true, points: [] });
  });
});

describe('shapeChart : anneau, segments, classement et avancement', () => {
  it('clés connues → libellé traduit et ton ; noms propres → affichés tels quels ; « Autres » → part grise', () => {
    const view = shapeChart(byId('categories_products'), [{ key: 'Boissons', value: 5 }, { key: '', value: 2 }, { key: null, value: 7 }]);
    expect(view.slices).toEqual([
      { key: 'Boissons', value: 5, name: 'Boissons' },
      { key: '', value: 2, label: byId('categories_products').keys![''].label },
      { key: null, value: 7, label: OTHERS, tone: 'muted' },
    ]);
    expect(view.total).toBe(14);
    expect(view.empty).toBe(false);
    // Une clé vide sans libellé prévu reçoit « Non renseigné » ; sans catégorie, c'est le libellé du catalogue.
    expect(shapeChart(byId('hr_departments'), [{ key: '', value: 1 }]).slices![0].label!.fr).toBe('Sans service');
    expect(shapeChart(byId('orders_status'), [{ key: '', value: 1 }]).slices![0].label).toEqual(UNSET);
  });

  it('au plus une part grise par graphique : « Sans catégorie », « Sans service », « Non précisé »… prennent une couleur de la palette, jamais le gris de « Autres » (deux parts grises dans une légende ne se distinguent pas)', () => {
    for (const c of HOME_CHARTS.filter((x) => ['donut', 'hbars', 'segments'].includes(x.kind))) {
      // Les répartitions « 5 plus grandes + Autres » peuvent livrer une clé vide, des noms propres et la part « Autres » (clé NULL) ; les autres, seulement leurs états.
      const top = c.sql.includes('ROW_NUMBER');
      const rows = [...Object.keys(c.keys ?? {}).map((key) => ({ key, value: 3 })), ...(top ? [{ key: '', value: 2 }, { key: 'Un nom propre', value: 4 }, { key: null, value: 1 }] : [])];
      const grey = shapeChart(c, rows).slices!.filter((s) => s.tone === 'muted').map((s) => s.key);
      expect({ chart: c.id, grey: grey.length <= 1 }).toEqual({ chart: c.id, grey: true });
      // Dans une répartition « Autres », le gris est justement la part « Autres ».
      if (top) expect({ chart: c.id, grey }).toEqual({ chart: c.id, grey: [null] });
    }
  });

  it('segments : rangés dans l’ordre du catalogue, les clés listées d’office apparaissent à 0, une part à 0 non listée disparaît', () => {
    const view = shapeChart(byId('products_stock_state'), [{ key: 'ok', value: 80 }, { key: 'untracked', value: 4 }, { key: 'low', value: 3 }]);
    expect(view.slices!.map((s) => [s.key, s.value])).toEqual([['out', 0], ['low', 3], ['ok', 80], ['untracked', 4]]);
    expect(view.slices!.map((s) => s.tone)).toEqual(['bad', 'warn', 'good', 'muted']);
    expect(view.total).toBe(87);
    // Aucune ligne : les trois états listés d'office restent à 0, le graphique est vide.
    const none = shapeChart(byId('products_stock_state'), []);
    expect(none.slices!.map((s) => [s.key, s.value])).toEqual([['out', 0], ['low', 0], ['ok', 0]]);
    expect(none.empty).toBe(true);
    // Commandes : pas de clé listée d'office ; une valeur à 0 disparaît ; un statut inconnu passe après les connus.
    const orders = shapeChart(byId('orders_status'), [{ key: 'weird', value: 1 }, { key: 'delivered', value: 9 }, { key: 'pending', value: 2 }, { key: 'cancelled', value: 0 }]);
    expect(orders.slices!.map((s) => s.key)).toEqual(['pending', 'delivered', 'weird']);
    expect(orders.slices![2]).toMatchObject({ name: 'weird' });
  });

  it('factures : payées, partielles et impayées sont toujours listées, dans cet ordre, avec leur ton', () => {
    const view = shapeChart(byId('documents_payment'), [{ key: 'unpaid', value: 2169.132 }, { key: 'paid', value: 1084.566 }]);
    expect(view.slices!.map((s) => [s.key, s.tone])).toEqual([['paid', 'good'], ['partial', 'warn'], ['unpaid', 'bad']]);
    expect(view.total).toBeCloseTo(3253.698, 3);
  });

  it('classement : l’ordre de la requête est gardé (le plus grand d’abord)', () => {
    const view = shapeChart(byId('suppliers_top'), [{ key: 'Alpha', value: 90 }, { key: 'Beta', value: 40 }]);
    expect(view.slices!.map((s) => s.name)).toEqual(['Alpha', 'Beta']);
    expect(view.total).toBe(130);
  });

  it('avancement : titre, pourcentage, valeur atteinte, cible et unité ; vide s’il n’y a aucun objectif en cours', () => {
    const view = shapeChart(byId('objectives_progress'), [{ key: '4', label: 'Ventes de décembre', value: 62, current: 6200, target: 10000, unit: 'DT' }, { key: '5', label: 'Clients', value: 0, current: 0, target: 40, unit: '' }]);
    expect(view.slices).toEqual([
      { key: '4', value: 62, name: 'Ventes de décembre', current: 6200, target: 10000, unit: 'DT' },
      { key: '5', value: 0, name: 'Clients', current: 0, target: 40 },
    ]);
    expect(view.total).toBeUndefined();
    expect(view.empty).toBe(false);
    expect(shapeChart(byId('objectives_progress'), []).empty).toBe(true);
  });

  it('lecture impossible : « indisponible », vide, sans part', () => {
    expect(shapeChart(byId('orders_status'), null)).toMatchObject({ unavailable: true, empty: true, slices: [] });
  });
});

describe('HomeService.visibleCharts : modules ouverts et droits', () => {
  it('compte jamais configuré (aucun module précisé) : le propriétaire reçoit tout le catalogue', () => {
    const { svc } = service();
    expect(svc.visibleCharts(owner(null)).map((c) => c.id)).toEqual(HOME_CHARTS.map((c) => c.id));
    expect(svc.visibleCharts(owner({})).length).toBe(HOME_CHARTS.length);
  });

  it('un module fermé n’a AUCUN graphique ; un module ouvert a les siens (et seulement eux)', () => {
    const { svc } = service();
    for (const m of SELECTABLE) {
      const only = svc.visibleCharts(owner(modulesFromList([m])));
      expect({ m, n: only.length > 0 }).toEqual({ m, n: true });
      expect(only.every((c) => c.module === m)).toBe(true);
    }
    expect(svc.visibleCharts(owner(modulesFromList([])))).toEqual([]);
    const ids = svc.visibleCharts(owner(modulesFromList(['sales']))).map((c) => c.id);
    expect(ids).toEqual(['sales_revenue_6m', 'sales_methods']);
    expect(ids).not.toContain('stock_flow_6m');
    expect(ids).not.toContain('finance_result_6m');
  });

  it('les mêmes règles que les indicateurs : un module ouvert ouvre les graphiques des entrées qui ont des indicateurs', () => {
    const { svc } = service();
    for (const m of SELECTABLE) {
      const entriesWithKpis = new Set(svc.visibleKpis(owner(modulesFromList([m]))).map((k) => k.entry));
      for (const c of svc.visibleCharts(owner(modulesFromList([m])))) expect({ id: c.id, hasKpi: entriesWithKpis.has(c.entry) }).toEqual({ id: c.id, hasKpi: true });
    }
  });

  it('membre d’équipe : seulement ce que ses droits permettent de lire', () => {
    const { svc } = service();
    const open = (role: string, extra: string[] = []) => svc.visibleCharts(member(role, extra)).map((c) => c.id);
    const keeper = open('storekeeper');
    expect(keeper).toEqual(expect.arrayContaining(['stock_flow_6m', 'products_stock_state', 'logistics_status', 'purchases_spend_6m']));
    for (const id of ['finance_result_6m', 'finance_expenses', 'accounting_entries_6m', 'hr_departments', 'business_margin_6m', 'analytics_top_products']) expect(keeper).not.toContain(id);
    const employee = open('employee');
    expect(employee).toEqual(expect.arrayContaining(['sales_revenue_6m', 'clients_new_6m', 'products_stock_state']));
    for (const id of ['stock_flow_6m', 'finance_result_6m', 'suppliers_top', 'documents_payment']) expect(employee).not.toContain(id);
    const accountant = open('accountant');
    expect(accountant).toEqual(expect.arrayContaining(['finance_result_6m', 'finance_expenses', 'accounting_entries_6m', 'business_margin_6m']));
    // Un droit retiré par le propriétaire ferme le graphique ; un droit ajouté l'ouvre.
    expect(open('accountant', ['-accounting:view'])).not.toContain('accounting_entries_6m');
    expect(open('employee', ['hr:view'])).toContain('hr_departments');
    // L'assistant est ouvert à toute l'équipe.
    expect(open('employee')).toContain('ai_questions_7d');
  });

  it('administrateur de la plateforme et transporteur : pas d’accueil de société, donc aucun graphique', () => {
    const { svc } = service();
    expect(svc.visibleCharts({ ...owner(null), role: 'admin' })).toEqual([]);
    expect(svc.visibleCharts({ ...owner(null), role: 'super_admin' })).toEqual([]);
    expect(svc.visibleCharts(member('transporteur'))).toEqual([]);
  });
});

describe('HomeService.charts', () => {
  it('une requête par graphique visible, société seule en paramètre (l’assistant : société, personne, propriétaire ?)', async () => {
    const { svc, db } = service();
    const out = await svc.charts(owner(null));
    expect(db.calls.length).toBe(HOME_CHARTS.length);
    expect(out.charts.map((c) => c.id)).toEqual(HOME_CHARTS.map((c) => c.id));
    for (const c of db.calls) expect(c.params).toEqual(c.id === 'ai_questions_7d' ? [7, 7, true] : [7]);
    expect(out.charts.every((c) => !c.unavailable)).toBe(true);
    // Les barres reçoivent leurs points, les autres leurs parts.
    expect(out.charts.find((c) => c.id === 'sales_revenue_6m')!.points!.length).toBe(3);
    expect(out.charts.find((c) => c.id === 'orders_status')!.slices!.length).toBeGreaterThan(0);
    expect(typeof out.generatedAt).toBe('string');
  });

  it('un membre n’est jamais mis au rang de propriétaire pour l’assistant : ses anciens messages sans auteur restent au propriétaire', async () => {
    const { svc, db } = service();
    await svc.charts(member('employee'));
    expect(db.calls.find((c) => c.id === 'ai_questions_7d')!.params).toEqual([7, 9, false]);
  });

  it('un module fermé n’est ni lu ni envoyé ; un graphique sans droit non plus', async () => {
    const { svc, db } = service();
    const out = await svc.charts(owner(modulesFromList(['sales'])));
    expect(out.charts.map((c) => c.module)).toEqual(['sales', 'sales']);
    expect(db.calls.map((c) => c.id)).toEqual(['sales_revenue_6m', 'sales_methods']);
    expect(db.calls.every((c) => !c.sql.includes('"stock_movements"'))).toBe(true);

    const denied = fakeDb();
    const mine = await new HomeService(denied.ds, permissions).charts(member('employee', [], modulesFromList(['stock', 'sales'])));
    expect(mine.charts.map((c) => c.module)).toEqual(['sales', 'sales']); // le stock est ouvert mais l'employé ne le lit pas
    expect(denied.calls.some((c) => c.sql.includes('"stock_movements"'))).toBe(false);
  });

  it('un graphique illisible ne casse pas le reste : il est « indisponible », les autres sont servis', async () => {
    const db = fakeDb((def) => def.id === 'stock_flow_6m');
    const { svc } = service(db);
    const out = await svc.charts(owner(null));
    const flow = out.charts.find((c) => c.id === 'stock_flow_6m')!;
    expect(flow).toMatchObject({ unavailable: true, empty: true });
    expect(out.charts.find((c) => c.id === 'sales_revenue_6m')!.unavailable).toBeUndefined();
    expect(out.charts.length).toBe(HOME_CHARTS.length);
  });

  it('administrateur de la plateforme : aucune requête, aucun graphique', async () => {
    const { svc, db } = service();
    const out = await svc.charts({ ...owner(null), role: 'admin' });
    expect(out.charts).toEqual([]);
    expect(db.calls.length).toBe(0);
  });

  it('les lectures partent par petits groupes : jamais plus de six requêtes en même temps', async () => {
    let running = 0;
    let peak = 0;
    const db = fakeDb();
    const inner = db.query.getMockImplementation()!;
    db.query.mockImplementation(async (sql: string, params: unknown[] = []) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      const rows = await inner(sql, params);
      running -= 1;
      return rows;
    });
    await new HomeService(db.ds, permissions).charts(owner(null));
    expect(peak).toBe(6);
  });
});
