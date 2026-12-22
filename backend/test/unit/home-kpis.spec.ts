/**
 * Accueil unique : indicateurs de chaque module ouvert (src/modules/home).
 * Aucun réseau, aucune base : le catalogue réel, PermissionsService réel et une base simulée qui répond « 5 » à chaque colonne.
 * (Les requêtes SQL elles-mêmes sont exécutées sur le vrai schéma par test/e2e/home.e2e.js.)
 */
import { HOME_KPIS, HomeKpiDef, SOURCES, SourceKey, toneOf } from '../../src/modules/home/home.kpis';
import { HomeService } from '../../src/modules/home/home.service';
import { PermissionsService } from '../../src/modules/auth/permissions.service';
import { CORE_MODULES, MODULE_KEYS, modulesFromList } from '../../src/modules/saas/account-access';
import { CORE_META } from '../../src/modules/sector-modules/sector-modules.service';
import type { AuthUser } from '../../src/common/authed-request';

const permissions = new PermissionsService();

const owner = (modules: Record<string, boolean> | null = null): AuthUser => ({
  userId: 7, actorId: 7, email: 'owner@example.com', role: 'client', isTeamMember: false, permissions: [],
  account: { status: 'active', blocked: false, reason: null }, modules,
});
const member = (role: string, extra: string[] = [], modules: Record<string, boolean> | null = null): AuthUser => ({
  ...owner(modules), actorId: 9, role, isTeamMember: true, permissions: extra,
});

/** Base simulée : chaque colonne demandée (AS "id") reçoit 5 ; on garde les requêtes reçues pour les inspecter. */
function fakeDb(failFor: (sql: string) => boolean = () => false) {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const query = jest.fn(async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    if (failFor(sql)) throw new Error('relation absente');
    const row: Record<string, unknown> = {};
    for (const m of sql.matchAll(/AS "([a-z0-9_]+)"/g)) row[m[1]] = 5;
    return [row];
  });
  return { ds: { query } as never, calls, query };
}
const service = (db = fakeDb()) => ({ svc: new HomeService(db.ds, permissions), db });

/** Pages de chaque module (lib/moduleNav.ts : MODULE_MENUS, et les entrées du menu principal sans sous-menu). */
const PAGES: Record<string, string[]> = {
  products: ['/dashboard/products', '/dashboard/products/suggestions'],
  categories: ['/dashboard/categories'],
  stock: ['/dashboard/stock', '/dashboard/stock/levels', '/dashboard/stock/warehouses', '/dashboard/stock/movements', '/dashboard/stock/lots', '/dashboard/stock/counts', '/dashboard/stock/alerts', '/dashboard/stock/rotation', '/dashboard/stock/valuation'],
  sales: ['/dashboard/sales'],
  purchases: ['/dashboard/purchases'],
  pos: ['/dashboard/pos', '/dashboard/pos/sessions'],
  orders: ['/dashboard/orders'],
  clients: ['/dashboard/clients', '/dashboard/clients/overview', '/dashboard/clients/followups', '/dashboard/clients/prices'],
  suppliers: ['/dashboard/suppliers'],
  invoices: [
    '/dashboard/documents', '/dashboard/documents/quotes', '/dashboard/documents/delivery-notes', '/dashboard/documents/credit-notes', '/dashboard/documents/supplier-invoices',
    '/dashboard/documents/purchase-orders', '/dashboard/documents/goods-receipts', '/dashboard/documents/supplier-credit-notes', '/dashboard/documents/payments',
    '/dashboard/documents/payments/clients', '/dashboard/documents/payments/suppliers',
  ],
  hr: ['/dashboard/hr', '/dashboard/hr/payroll', '/dashboard/hr/leaves', '/dashboard/hr/payroll/settings'],
  finance: [
    '/dashboard/finance', '/dashboard/finance/income', '/dashboard/finance/balance', '/dashboard/finance/cashflow', '/dashboard/finance/expenses', '/dashboard/finance/invoices',
    '/dashboard/finance/budget', '/dashboard/finance/ratios',
    // Comptabilité : même module « finance » de la société.
    '/dashboard/accounting/journal', '/dashboard/accounting/balance', '/dashboard/accounting/result', '/dashboard/accounting/vat', '/dashboard/accounting/bank',
  ],
  logistics: ['/dashboard/logistics/shipments', '/dashboard/logistics/carriers', '/dashboard/logistics/analytics'],
  appointments: ['/dashboard/appointments'],
  projects: ['/dashboard/projects'],
  objectives: ['/dashboard/objectives'],
  ai: ['/dashboard/ai', '/dashboard/ai/chat', '/dashboard/ai/forecasts', '/dashboard/ai/recommendations', '/dashboard/ai/analytics'],
  // Rapports : « Générer / Sauvegardés » et les rapports de gestion (Ventes, Marges, Stock) — même module « reports ».
  reports: ['/dashboard/reports/generate', '/dashboard/reports/saved', '/dashboard/reports/business', '/dashboard/reports/business/margins', '/dashboard/reports/business/stock'],
  analytics: [
    '/dashboard/analytics', '/dashboard/analytics/sales', '/dashboard/analytics/products', '/dashboard/analytics/clients', '/dashboard/analytics/orders', '/dashboard/analytics/invoices',
    '/dashboard/analytics/employees', '/dashboard/analytics/logistics',
  ],
};

const SELECTABLE = MODULE_KEYS.filter((k) => !CORE_MODULES.includes(k));

describe('Catalogue des indicateurs de l’accueil', () => {
  it('chaque indicateur est bien formé : identifiant unique, module connu, source connue, page du tableau de bord', () => {
    const ids = new Set<string>();
    for (const k of HOME_KPIS) {
      expect(k.id).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(ids.has(k.id)).toBe(false);
      ids.add(k.id);
      expect(MODULE_KEYS as readonly string[]).toContain(k.module);
      expect(Object.keys(SOURCES)).toContain(k.source);
      expect(k.href.startsWith('/dashboard/')).toBe(true);
      expect(k.label.fr.length).toBeGreaterThan(2);
      expect(k.label.en.length).toBeGreaterThan(2);
      expect(k.label.es.length).toBeGreaterThan(2);
      expect(k.expr.trim().length).toBeGreaterThan(0);
    }
    expect(HOME_KPIS.length).toBeGreaterThanOrEqual(75);
  });

  it('UN indicateur au moins pour CHAQUE page de CHAQUE module (les 19 modules au choix)', () => {
    expect(Object.keys(PAGES).sort()).toEqual([...SELECTABLE].sort());
    for (const [module, pages] of Object.entries(PAGES)) {
      for (const page of pages) {
        const found = HOME_KPIS.filter((k) => k.href === page);
        expect({ page, found: found.length > 0 }).toEqual({ page, found: true });
        // L'indicateur d'une page dépend du module qui possède cette page.
        expect({ page, modules: [...new Set(found.map((k) => k.module))] }).toEqual({ page, modules: [module] });
      }
    }
  });

  it('chaque module au choix a au moins un indicateur ; aucun indicateur ne dépend d’un module de base (toujours ouvert)', () => {
    for (const m of SELECTABLE) expect(HOME_KPIS.some((k) => k.module === m)).toBe(true);
    for (const k of HOME_KPIS) expect(CORE_MODULES).not.toContain(k.module);
  });

  it('aucun indicateur du tableau de bord du métier n’est perdu : le catalogue contient tous ceux du « cœur » de l’ancien tableau de bord du secteur', () => {
    const ids = new Set(HOME_KPIS.map((k) => k.id));
    for (const id of Object.keys(CORE_META)) expect({ id, present: ids.has(id) }).toEqual({ id, present: true });
  });

  it('isolation : aucune table n’est lue sans filtre sur la société ($1 = req.user.userId)', () => {
    for (const [key, src] of Object.entries(SOURCES) as Array<[SourceKey, { from: string; where: string }]>) {
      if (key === 'none') continue;
      expect({ key, filtered: /\$1/.test(src.where) }).toEqual({ key, filtered: true });
    }
    // Les indicateurs « none » lisent plusieurs tables par sous-requêtes : chacune filtre sur la société.
    for (const k of HOME_KPIS) {
      for (const sql of [k.expr, k.prev].filter(Boolean) as string[]) {
        const parts = sql.split(/FROM "/).slice(1);
        for (const part of parts) {
          const head = part.split(')')[0] + part.slice(0, 400);
          expect({ id: k.id, table: part.slice(0, 20), filtered: /"userId"\s*=\s*(\$1|p\."userId")/.test(head) }).toMatchObject({ filtered: true });
        }
      }
      if (k.source === 'none') expect(`${k.expr}${k.prev ?? ''}`).toContain('$1');
    }
  });

  it('la conversation avec l’assistant est personnelle : chacun ne compte que ses propres questions', async () => {
    expect(SOURCES.ia_chats.where).toContain('"actorId" = $2');
    expect(SOURCES.ia_chats.actor).toBe(true);
    const db = fakeDb();
    const keeper = member('storekeeper');
    await new HomeService(db.ds, permissions).overview(keeper);
    const call = db.calls.find((c) => c.sql.includes('FROM "ia_chats"'))!;
    expect(call.params).toEqual([7, 9, false]); // société, membre, pas propriétaire : les anciens messages sans auteur restent au propriétaire
  });

  it('livraisons et transporteurs se filtrent sur la colonne « clientId » (la société), les autres tables sur « userId »', () => {
    expect(SOURCES.shipments.where).toContain('"clientId" = $1');
    expect(SOURCES.transporteurs.where).toContain('"clientId" = $1');
    expect(SOURCES.sales.where).toBe('"userId" = $1');
  });

  it('un indicateur de la paie exige le droit « paie » et la fonction locale de paie', () => {
    const payroll = HOME_KPIS.filter((k) => k.feature === 'payroll');
    expect(payroll.map((k) => k.id).sort()).toEqual(['payroll_missing', 'payroll_month']);
    for (const k of payroll) expect(k.perm).toContain('payroll:view');
  });
});

describe('Couleur d’un indicateur (toneOf)', () => {
  const base = { tone: 'warn' as const };
  it('une alerte à zéro passe au vert, une alerte positive garde sa couleur', () => {
    expect(toneOf({ ...base, alert: true }, 0)).toBe('good');
    expect(toneOf({ ...base, alert: true }, 3)).toBe('warn');
  });
  it('un résultat négatif passe au rouge ; une valeur absente reste neutre', () => {
    expect(toneOf({ tone: 'good', signed: true }, -1)).toBe('bad');
    expect(toneOf({ tone: 'good', signed: true }, 12)).toBe('good');
    expect(toneOf({ tone: 'good' }, null)).toBe('info');
  });
});

describe('HomeService.visibleKpis : modules ouverts et droits', () => {
  it('compte jamais configuré (aucun module précisé) : tout est ouvert, le propriétaire reçoit tout le catalogue', () => {
    const { svc } = service();
    expect(svc.visibleKpis(owner(null)).map((k) => k.id)).toEqual(HOME_KPIS.map((k) => k.id));
    expect(svc.visibleKpis(owner({})).length).toBe(HOME_KPIS.length);
  });

  it('un module fermé n’a AUCUN indicateur ; un module ouvert a les siens', () => {
    const { svc } = service();
    for (const m of SELECTABLE) {
      const only = svc.visibleKpis(owner(modulesFromList([m])));
      expect({ m, n: only.length > 0 }).toEqual({ m, n: true });
      expect(only.every((k) => k.module === m)).toBe(true);
    }
    // Tout fermé sauf les modules de base : rien du tout.
    expect(svc.visibleKpis(owner(modulesFromList([])))).toEqual([]);
    // Ouvrir les ventes seulement : pas de stock, pas de finance.
    const ids = svc.visibleKpis(owner(modulesFromList(['sales']))).map((k) => k.id);
    expect(ids).toEqual(expect.arrayContaining(['revenue_month', 'sales_month']));
    expect(ids).not.toContain('stock_value');
    expect(ids).not.toContain('cash_balance');
  });

  it('le module « Factures et devis » ouvre les indicateurs des documents (et seulement eux)', () => {
    const { svc } = service();
    const ids = svc.visibleKpis(owner(modulesFromList(['invoices']))).map((k) => k.id);
    expect(ids).toEqual(expect.arrayContaining(['invoiced_month', 'quotes_open', 'receivables', 'payables', 'payments_month']));
    expect(ids).not.toContain('revenue_month');
  });

  it('membre d’équipe : seulement ce que ses droits permettent de lire', () => {
    const { svc } = service();
    const open = (role: string, extra: string[] = []) => svc.visibleKpis(member(role, extra)).map((k) => k.id);
    // Magasinier : stock, produits, achats, logistique ; ni finance, ni paie, ni rapports, ni comptabilité.
    const keeper = open('storekeeper');
    expect(keeper).toEqual(expect.arrayContaining(['stock_value', 'products', 'shipments_active', 'purchases_month']));
    for (const id of ['cash_balance', 'result_month', 'payroll_month', 'revenue_growth', 'ledger_gap', 'employees']) expect(keeper).not.toContain(id);
    // Employé : produits, ventes, clients seulement (hors assistant, ouvert à toute l'équipe).
    const employee = open('employee');
    expect(employee).toEqual(expect.arrayContaining(['products', 'revenue_month', 'clients']));
    for (const id of ['stock_value', 'invoiced_month', 'cash_balance', 'suppliers', 'br_margin_month']) expect(employee).not.toContain(id);
    // Comptable : finance, comptabilité, paie, rapports.
    const accountant = open('accountant');
    expect(accountant).toEqual(expect.arrayContaining(['cash_balance', 'ledger_gap', 'payroll_month', 'revenue_growth', 'invoiced_month']));
    // Un droit retiré par le propriétaire ferme l'indicateur ; un droit ajouté l'ouvre.
    expect(open('accountant', ['-payroll:view'])).not.toContain('payroll_month');
    expect(open('employee', ['payroll:view'])).toContain('payroll_month');
    // Un indicateur qui croise deux pages exige les deux droits.
    expect(open('employee', ['finance:view'])).not.toContain('invoices_unpaid');
    expect(open('employee', ['finance:view', 'documents:view'])).toContain('invoices_unpaid');
  });

  it('administrateur de la plateforme et transporteur : pas d’accueil de société', () => {
    const { svc } = service();
    expect(svc.visibleKpis({ ...owner(null), role: 'admin' })).toEqual([]);
    expect(svc.visibleKpis({ ...owner(null), role: 'super_admin' })).toEqual([]);
    expect(svc.visibleKpis(member('transporteur'))).toEqual([]);
  });
});

describe('HomeService.overview', () => {
  it('une requête par table (pas une par indicateur), toujours avec la société seule en paramètre', async () => {
    const { svc, db } = service();
    const out = await svc.overview(owner(null));
    const sources = new Set(HOME_KPIS.map((k) => k.source));
    expect(db.calls.length).toBe(sources.size);
    expect(db.calls.length).toBeLessThan(HOME_KPIS.length);
    // La société seule, sauf la source personnelle de l'assistant : société, personne connectée, propriétaire ?
    for (const c of db.calls) expect(c.params).toEqual(c.sql.includes('FROM "ia_chats"') ? [7, 7, true] : [7]);
    expect(out.kpis.length).toBe(HOME_KPIS.length);
    expect(out.kpis.every((k) => k.value === 5)).toBe(true);
    // Le mois précédent n'est lu que pour les indicateurs qui en ont un.
    const revenue = out.kpis.find((k) => k.id === 'revenue_month')!;
    expect(revenue.previous).toBe(5);
    expect(out.kpis.find((k) => k.id === 'products')!.previous).toBeNull();
    expect(db.calls.some((c) => c.sql.includes('"revenue_month__p"'))).toBe(true);
  });

  it('un module fermé n’est ni lu ni envoyé ; une table sans droit non plus', async () => {
    const { svc, db } = service();
    const out = await svc.overview(owner(modulesFromList(['sales'])));
    expect(out.kpis.map((k) => k.module)).toEqual(['sales', 'sales']);
    expect(db.calls.length).toBe(1);
    expect(db.calls[0].sql).toContain('FROM "sales"');
    expect(db.calls[0].sql).not.toContain('"stock_movements"');

    const deniedDb = fakeDb();
    const denied = await new HomeService(deniedDb.ds, permissions).overview(member('employee', [], modulesFromList(['stock', 'sales'])));
    expect(denied.kpis.map((k) => k.module)).toEqual(['sales', 'sales']); // le stock est ouvert mais l'employé ne le lit pas
    expect(deniedDb.calls.some((c) => c.sql.includes('"stock_lots"'))).toBe(false);
  });

  it('une table illisible ne casse pas le reste : ses indicateurs valent null, les autres sont servis', async () => {
    const db = fakeDb((sql) => sql.includes('FROM "stock_lots"'));
    const { svc } = service(db);
    const out = await svc.overview(owner(null));
    const lots = out.kpis.find((k) => k.id === 'lots_expiring')!;
    expect(lots.value).toBeNull();
    expect(lots.tone).toBe('info');
    expect(out.kpis.find((k) => k.id === 'products')!.value).toBe(5);
  });

  it('la couleur tient compte de la valeur : alerte à zéro = vert, résultat négatif = rouge', async () => {
    const db = fakeDb();
    db.query.mockImplementation(async (sql: string) => {
      const row: Record<string, unknown> = {};
      for (const m of sql.matchAll(/AS "([a-z0-9_]+)"/g)) row[m[1]] = m[1] === 'result_month' ? -40 : 0;
      return [row];
    });
    const { svc } = service(db);
    const out = await svc.overview(owner(null));
    const tone = (id: string) => out.kpis.find((k) => k.id === id)!.tone;
    expect(tone('stock_out')).toBe('good');
    expect(tone('receivables')).toBe('good');
    expect(tone('result_month')).toBe('bad');
    expect(tone('products')).toBe('info');
  });

  it('administrateur de la plateforme : aucune requête, aucun indicateur', async () => {
    const { svc, db } = service();
    const out = await svc.overview({ ...owner(null), role: 'admin' });
    expect(out.kpis).toEqual([]);
    expect(db.calls.length).toBe(0);
  });

  it('les indicateurs de la paie portent la mention de leur fonction locale (l’écran les masque hors Tunisie)', async () => {
    const { svc } = service();
    const out = await svc.overview(owner(null));
    expect(out.kpis.filter((k) => 'feature' in k).map((k) => k.id).sort()).toEqual(['payroll_missing', 'payroll_month']);
  });
});

describe('HomeService.buildQuery', () => {
  it('une colonne par indicateur, plus « __p » pour le mois précédent, filtre de société', () => {
    const { svc } = service();
    const defs = HOME_KPIS.filter((k) => k.source === 'sales');
    const sql = svc.buildQuery('sales', defs);
    expect(sql).toMatch(/^SELECT /);
    expect(sql).toContain('FROM "sales" WHERE "userId" = $1');
    for (const d of defs) expect(sql).toContain(`AS "${d.id}"`);
    expect(sql).toContain('AS "revenue_month__p"');
    // Indicateur sans table propre : pas de FROM, mais des sous-requêtes filtrées sur la société.
    const none = svc.buildQuery('none', HOME_KPIS.filter((k) => k.id === 'cash_balance' || k.id === 'result_month').filter((k) => k.source === 'none'));
    expect(none).not.toMatch(/\) FROM "?[a-z_]+"? WHERE\s*$/);
    expect(none).toContain('$1');
  });
});

describe('HomeService.activity', () => {
  const rowsFor = (sql: string): Array<Record<string, unknown>> => {
    if (sql.includes('generate_series')) return [{ d: '2026-12-01', e: '2027-01-01', sales: 10, purchases: 4 }, { d: '2027-01-01', e: '2027-02-01', sales: 20, purchases: 6 }];
    if (sql.includes('GROUP BY 1')) return [{ name: 'Café', amount: 30 }];
    return [{ kind: 'sale', id: 3, at: new Date('2026-12-20T10:00:00Z'), amount: 12, party: 'Client', status: 'paid', ref: 'T-1', dtype: null }];
  };
  const db = () => {
    const d = fakeDb();
    d.query.mockImplementation(async (sql: string, params: unknown[] = []) => {
      d.calls.push({ sql, params });
      return rowsFor(sql);
    });
    return d;
  };

  it('ventes et achats par tranche, meilleurs produits et clients, dernières pièces — société seule en paramètre', async () => {
    const d = db();
    const out = await new HomeService(d.ds, permissions).activity(owner(null), 'month');
    expect(out.buckets).toEqual([{ from: '2026-12-01', to: '2027-01-01' }, { from: '2027-01-01', to: '2027-02-01' }]);
    expect(out.sales).toEqual([10, 20]);
    expect(out.purchases).toEqual([4, 6]);
    expect(out.topProducts).toEqual([{ name: 'Café', amount: 30 }]);
    expect(out.recent![0]).toMatchObject({ kind: 'sale', id: 3, amount: 12, party: 'Client', ref: 'T-1' });
    for (const c of d.calls) expect(c.params[0]).toBe(7);
  });

  it('ventes fermées ou sans droit : ni tranches de ventes, ni meilleurs produits ; achats ouverts : tranches d’achats', async () => {
    const d = db();
    const out = await new HomeService(d.ds, permissions).activity(owner(modulesFromList(['purchases'])), 'week');
    expect(out.sales).toBeNull();
    expect(out.purchases).not.toBeNull();
    expect(out.topProducts).toBeNull();
    expect(out.recent).toBeNull();
    expect(d.calls.some((c) => c.sql.includes('FROM "sales" WHERE "userId" = $1 AND "createdAt"'))).toBe(false);
  });

  it('un employé ne reçoit pas les achats ; un transporteur ne reçoit rien', async () => {
    const d = db();
    const out = await new HomeService(d.ds, permissions).activity(member('employee'), 'day');
    expect(out.purchases).toBeNull();
    expect(out.sales).not.toBeNull();
    const none = await new HomeService(db().ds, permissions).activity(member('transporteur'), 'year');
    expect(none.buckets).toBeNull();
    expect(none.recent).toBeNull();
  });

  it('chaque période a son découpage : 7 jours, 4 semaines, 12 mois, 4 trimestres, 5 ans', async () => {
    for (const [period, n] of [['day', 7], ['week', 4], ['month', 12], ['quarter', 4], ['year', 5]] as const) {
      const d = db();
      await new HomeService(d.ds, permissions).activity(owner(null), period);
      const sql = d.calls.find((c) => c.sql.includes('generate_series'))!.sql;
      expect(sql).toContain(`* ${n - 1}`);
      // Le début de la série est entre parenthèses : « CURRENT_DATE - 6::timestamp » ne convertirait que le « 6 » (erreur SQL).
      if (period === 'day') expect(sql).toContain('(CURRENT_DATE - 6)::timestamp');
    }
  });
});

describe('Dépendances du catalogue', () => {
  it('les identifiants du catalogue sont exploitables comme alias SQL entre guillemets', () => {
    for (const k of HOME_KPIS as HomeKpiDef[]) expect(`"${k.id}"`).toMatch(/^"[a-z][a-z0-9_]*"$/);
  });
});
