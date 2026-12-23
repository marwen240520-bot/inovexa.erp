import { CORE_MODULES, MODULE_KEYS } from '../../src/modules/saas/account-access';
import {
  MAX_TASK_MARKS, MODULE_TASK_KEYS, STEP_KEYS, applyPatch, availableSteps, buildChecklist, cleanPatch, isCoreTaskKey, isSectorTaskKey, isTaskKey, readState,
  sectorTaskKey,
} from '../../src/modules/onboarding/onboarding';
import {
  CHECKLIST_SIZE, SECTOR_RANK, SectorModuleInfo, TASKS, buildTaskChecklist, newlyReachedTasks, pendingTasks, selectTasks, sourceOf,
} from '../../src/modules/onboarding/onboarding-tasks';
import { CORE_TASK_FACT_SQL } from '../../src/modules/onboarding/onboarding.module';
import { ALL_PACKS, packFor } from '../../src/modules/sector-modules/sector-modules.defs';

/** Modules du métier d'un secteur, tels que le service les passe aux règles. */
const sectorModules = (sector: string | null): SectorModuleInfo[] => packFor(sector).modules.map((m) => ({ key: m.key, code: m.code, label: m.label, one: m.one }));
/** Modules d'une société : seules les clés listées sont ouvertes (en plus des modules de base). */
const only = (...keys: string[]) => Object.fromEntries(MODULE_KEYS.map((k) => [k, CORE_MODULES.includes(k) || keys.includes(k)]));
const keysOf = (modules: Record<string, boolean>, sector: string | null = 'commerce') => selectTasks(modules, sectorModules(sector)).map((p) => p.key);
const SELECTABLE = MODULE_KEYS.filter((k) => !CORE_MODULES.includes(k));

describe('catalogue des tâches', () => {
  it('chaque tâche à clé fixe (étapes d’origine et autres modules) est au catalogue, une seule fois', () => {
    const keys = TASKS.map((t) => t.key).sort();
    expect(keys).toEqual([...STEP_KEYS, ...MODULE_TASK_KEYS].sort());
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('les rangs sont tous différents : l’ordre de la liste ne dépend jamais de l’ordre d’écriture du catalogue', () => {
    const ranks = TASKS.map((t) => t.rank);
    expect(new Set(ranks).size).toBe(ranks.length);
    // La fiche société d’abord, la photo de profil en dernier, les modules du métier entre les deux.
    expect(Math.min(...ranks)).toBe(TASKS.find((t) => t.key === 'company')!.rank);
    expect(Math.max(...ranks)).toBe(TASKS.find((t) => t.key === 'avatar')!.rank);
    const lastErp = Math.max(...TASKS.filter((t) => t.kind === 'module').map((t) => t.rank));
    expect(lastErp).toBeLessThan(SECTOR_RANK);
    expect(TASKS.find((t) => t.key === 'avatar')!.rank).toBeGreaterThan(SECTOR_RANK + 50);
  });

  it('chaque module ERP qui s’ouvre ou se ferme (sauf « analytics », qui ne fait que lire) a sa tâche', () => {
    const covered = new Set(TASKS.flatMap((t) => t.modules));
    for (const key of SELECTABLE) {
      if (key === 'analytics') expect(covered.has(key)).toBe(false);
      else expect(covered.has(key)).toBe(true);
    }
    // Les tâches ne citent que des modules qui existent.
    for (const key of covered) expect(MODULE_KEYS).toContain(key);
  });

  it('chaque tâche à clé fixe a sa requête de constat, qui interroge la société ($1) — et seulement elle', () => {
    for (const task of TASKS) {
      const sql = CORE_TASK_FACT_SQL[task.key];
      expect(sql).toBeTruthy();
      expect(sql).toContain('$1');
      expect(sql).not.toMatch(/\$2/);
      expect(sql).not.toMatch(/;|--|\/\*/);
    }
    expect(Object.keys(CORE_TASK_FACT_SQL).sort()).toEqual(TASKS.map((t) => t.key).sort());
    // Chaque requête reste filtrée par la société : jamais un EXISTS sans condition de société.
    for (const [key, sql] of Object.entries(CORE_TASK_FACT_SQL)) {
      if (key === 'avatar') expect(sql).toContain('"id" = $1');
      else expect(sql).toMatch(/"(userId|clientId)" = \$1/);
    }
  });

  it('les requêtes de constat des modules ne comptent pas ce que l’ERP crée tout seul (stock initial, dépôt principal, ventes, achats)', () => {
    expect(CORE_TASK_FACT_SQL.stock).not.toMatch(/'opening'|'sale'|'purchase'|'pos'|'delivery'|'receipt'/);
    expect(CORE_TASK_FACT_SQL.stock).toContain('stock_counts');
    expect(CORE_TASK_FACT_SQL.stock).not.toContain('"warehouses"');
  });
});

describe('selectTasks — six tâches choisies d’après les modules ouverts', () => {
  it('compte jamais configuré (aucun module enregistré, tout est ouvert) : les six premières tâches des modules ERP', () => {
    expect(keysOf({})).toEqual(['company', 'client', 'product', 'document', 'sale', 'purchase']);
    expect(selectTasks(null, sectorModules('commerce')).map((p) => p.key)).toEqual(['company', 'client', 'product', 'document', 'sale', 'purchase']);
  });

  it('tous les modules ouverts : six tâches de modules ERP (aucune du métier), la fiche société en tête', () => {
    const picks = selectTasks(only(...SELECTABLE), sectorModules('hospitality'));
    expect(picks.map((p) => p.key)).toEqual(['company', 'client', 'product', 'document', 'sale', 'purchase']);
    expect(picks).toHaveLength(CHECKLIST_SIZE);
    expect(picks.every((p) => p.kind !== 'sector')).toBe(true);
    expect(picks[0]).toMatchObject({ key: 'company', kind: 'setup', module: null });
    expect(picks[1]).toMatchObject({ key: 'client', kind: 'module', module: 'clients' });
  });

  it('quelques modules ouverts : leurs tâches d’abord, puis celles du métier pour compléter jusqu’à six', () => {
    expect(keysOf(only('clients', 'products', 'invoices'), 'hospitality')).toEqual(['company', 'client', 'product', 'document', 'sector:bookings', 'sector:rooms']);
    expect(keysOf(only('hr', 'logistics'), 'services')).toEqual(['company', 'hr', 'shipment', 'sector:proposals', 'sector:engagements', 'sector:timesheets']);
  });

  it('aucun module ERP ouvert : la fiche société puis les modules du métier, dans l’ordre de leur secteur', () => {
    expect(keysOf(only(), 'hospitality')).toEqual(['company', 'sector:bookings', 'sector:rooms', 'sector:agencies', 'sector:packages', 'sector:guest_requests']);
    expect(keysOf(only(), 'construction')).toEqual(['company', 'sector:site_diary', 'sector:progress_claims', 'sector:budgets', 'sector:quantities', 'sector:subcontractors']);
    const picks = selectTasks(only(), sectorModules('hospitality'));
    expect(picks.filter((p) => p.kind === 'sector')).toHaveLength(5);
    expect(picks.filter((p) => p.kind === 'module')).toHaveLength(0);
  });

  it('un secteur qui n’a que trois modules : la liste se complète par la photo de profil (cinq tâches)', () => {
    expect(keysOf(only(), 'other')).toEqual(['company', 'sector:contracts', 'sector:assets', 'sector:requests', 'avatar']);
    // Secteur absent ou inconnu (anciens comptes) : le jeu polyvalent.
    expect(keysOf(only(), null)).toEqual(['company', 'sector:contracts', 'sector:assets', 'sector:requests', 'avatar']);
    expect(keysOf(only(), 'secteur-inconnu')).toEqual(['company', 'sector:contracts', 'sector:assets', 'sector:requests', 'avatar']);
  });

  it('la liste suit les modules : un module fermé ne propose rien, un module ouvert propose sa tâche', () => {
    expect(keysOf(only('hr'), 'commerce')).toContain('hr');
    expect(keysOf(only('clients'), 'commerce')).not.toContain('hr');
    // La première vente : la caisse ou la page Ventes (l’un ou l’autre suffit), avec le module réellement ouvert.
    expect(selectTasks(only('pos'), sectorModules('commerce')).find((p) => p.key === 'sale')?.module).toBe('pos');
    expect(selectTasks(only('sales'), sectorModules('commerce')).find((p) => p.key === 'sale')?.module).toBe('sales');
    // « analytics » ne propose rien : ouvert seul, la liste vient du métier.
    expect(keysOf(only('analytics'), 'commerce')).toEqual(['company', 'sector:promotions', 'sector:loyalty', 'sector:returns', 'sector:replenishment', 'sector:cash_audit']);
  });

  it('chaque module ERP ouvert, seul, propose sa tâche en deuxième place (après la fiche société)', () => {
    for (const task of TASKS.filter((t) => t.kind === 'module')) {
      for (const open of task.modules) {
        expect(keysOf(only(open), 'commerce').slice(0, 2)).toEqual(['company', task.key]);
      }
    }
  });

  it('les tâches du métier portent leurs libellés dans les trois langues et le code complet du module', () => {
    const [bookings] = selectTasks(only(), sectorModules('hospitality')).filter((p) => p.kind === 'sector');
    expect(bookings).toEqual({
      key: 'sector:bookings', kind: 'sector', module: 'bookings', code: 'hospitality.bookings',
      label: expect.objectContaining({ fr: expect.any(String), en: expect.any(String), es: expect.any(String) }),
      one: expect.objectContaining({ fr: expect.any(String), en: expect.any(String), es: expect.any(String) }),
    });
    expect(bookings.label!.fr).toBe('Réservations');
  });

  it('chaque secteur : au plus six tâches, toutes différentes, la fiche société d’abord, les clés du métier valides', () => {
    for (const pack of ALL_PACKS) {
      for (const modules of [{}, only(), only('clients'), only(...SELECTABLE)]) {
        const picks = selectTasks(modules, sectorModules(pack.code));
        const keys = picks.map((p) => p.key);
        expect(picks.length).toBeGreaterThanOrEqual(3);
        expect(picks.length).toBeLessThanOrEqual(CHECKLIST_SIZE);
        expect(new Set(keys).size).toBe(keys.length);
        expect(keys[0]).toBe('company');
        for (const p of picks) {
          expect(isTaskKey(p.key)).toBe(true);
          if (p.kind === 'sector') {
            expect(isSectorTaskKey(p.key)).toBe(true);
            expect(pack.modules.map((m) => m.code)).toContain(p.code);
          }
        }
      }
      // Aucun module ERP : tout le reste vient du métier, dans l’ordre du secteur.
      const none = selectTasks(only(), sectorModules(pack.code)).filter((p) => p.kind === 'sector').map((p) => p.module);
      expect(none).toEqual(pack.modules.slice(0, none.length).map((m) => m.key));
      expect(none.length).toBe(Math.min(CHECKLIST_SIZE - 1, pack.modules.length));
    }
  });

  it('est stable (mêmes modules, même liste) et ne modifie pas ce qu’on lui donne', () => {
    const modules = only('clients', 'stock');
    const frozen = JSON.stringify(modules);
    const metier = sectorModules('retail-inconnu');
    const before = JSON.stringify(metier);
    expect(selectTasks(modules, metier)).toEqual(selectTasks(modules, metier));
    expect(JSON.stringify(modules)).toBe(frozen);
    expect(JSON.stringify(metier)).toBe(before);
  });

  it('la taille est un paramètre (0 : liste vide)', () => {
    expect(selectTasks({}, sectorModules('commerce'), 3).map((p) => p.key)).toEqual(['company', 'client', 'product']);
    expect(selectTasks({}, sectorModules('commerce'), 0)).toEqual([]);
  });
});

describe('buildTaskChecklist — fait d’après les données, passé à la main, ou à faire', () => {
  const picks = selectTasks(only('clients', 'products', 'invoices'), sectorModules('hospitality'));

  it('compte neuf : rien n’est fait, six tâches, issues des modules ouverts et du métier', () => {
    const c = buildTaskChecklist({}, {}, picks);
    expect(c.total).toBe(6);
    expect(c.done).toBe(0);
    expect(c.completed).toBe(false);
    expect(c.hidden).toBe(false);
    expect(c.source).toBe('mixed');
    expect(c.steps.map((s) => s.key)).toEqual(['company', 'client', 'product', 'document', 'sector:bookings', 'sector:rooms']);
    expect(c.steps.every((s) => !s.done && !s.manual)).toBe(true);
    // Les libellés du métier ne sont portés que par les tâches du métier.
    expect(c.steps.filter((s) => s.label).map((s) => s.key)).toEqual(['sector:bookings', 'sector:rooms']);
    expect(c.steps[0]).toEqual({ key: 'company', kind: 'setup', module: null, done: false, manual: false });
  });

  it('une tâche constatée dans les données est faite ; une tâche cochée à la main aussi, marquée « manual »', () => {
    const c = buildTaskChecklist({ checked: ['product', 'sector:rooms'] }, { client: true, 'sector:bookings': true, document: false }, picks);
    const by = (key: string) => c.steps.find((s) => s.key === key);
    expect(by('client')).toMatchObject({ done: true, manual: false });
    expect(by('sector:bookings')).toMatchObject({ done: true, manual: false });
    expect(by('product')).toMatchObject({ done: true, manual: true });
    expect(by('sector:rooms')).toMatchObject({ done: true, manual: true });
    expect(by('document')).toMatchObject({ done: false, manual: false });
    expect(c.done).toBe(4);
    expect(c.completed).toBe(false);
  });

  it('une tâche constatée une fois (reached) reste faite, même si la donnée a disparu ; la donnée prime sur « passée »', () => {
    const c = buildTaskChecklist({ reached: ['client', 'company'], checked: ['client'] }, { client: false }, picks);
    expect(c.steps.find((s) => s.key === 'client')).toMatchObject({ done: true, manual: false });
    expect(c.steps.find((s) => s.key === 'company')).toMatchObject({ done: true, manual: false });
  });

  it('toutes les tâches faites : le guide est terminé ; masqué par le propriétaire : « hidden »', () => {
    const facts = Object.fromEntries(picks.map((p) => [p.key, true]));
    const c = buildTaskChecklist({ checklistHiddenAt: '2026-12-01T10:00:00.000Z' }, facts, picks);
    expect(c).toMatchObject({ done: 6, total: 6, completed: true, hidden: true });
  });

  it('la source : modules ERP, métier (aucun module ERP ouvert) ou les deux', () => {
    expect(sourceOf(selectTasks({}, sectorModules('commerce')))).toBe('modules');
    expect(sourceOf(selectTasks(only(), sectorModules('commerce')))).toBe('sector');
    expect(sourceOf(selectTasks(only('clients'), sectorModules('commerce')))).toBe('mixed');
    expect(buildTaskChecklist({}, {}, selectTasks(only(), sectorModules('hospitality'))).source).toBe('sector');
  });
});

describe('pendingTasks et newlyReachedTasks — seules les tâches ouvertes interrogent la base', () => {
  const picks = selectTasks(only('clients', 'products'), sectorModules('services'));

  it('les tâches constatées ou passées ne sont plus interrogées', () => {
    expect(pendingTasks({}, picks).map((p) => p.key)).toEqual(picks.map((p) => p.key));
    expect(pendingTasks({ reached: ['client'], checked: ['sector:proposals'] }, picks).map((p) => p.key)).toEqual(['company', 'product', 'sector:engagements', 'sector:timesheets']);
  });

  it('seules les tâches de la liste, constatées pour la première fois, sont gardées', () => {
    const facts = { client: true, product: false, 'sector:proposals': true, hr: true, company: true };
    expect(newlyReachedTasks({ reached: ['company'] }, picks, facts)).toEqual(['client', 'sector:proposals']);
    expect(newlyReachedTasks({}, picks, {})).toEqual([]);
  });
});

describe('clés de tâches — rien d’autre que des clés connues', () => {
  it('étapes d’origine, tâches des modules ERP et « sector:<module> » sont reconnues', () => {
    for (const key of [...STEP_KEYS, ...MODULE_TASK_KEYS]) {
      expect(isCoreTaskKey(key)).toBe(true);
      expect(isTaskKey(key)).toBe(true);
    }
    for (const key of ['sector:bookings', 'sector:cash_audit', 'sector:a1', sectorTaskKey('guest_requests')]) {
      expect(isSectorTaskKey(key)).toBe(true);
      expect(isTaskKey(key)).toBe(true);
    }
  });

  it('tout le reste est refusé', () => {
    const bad = ['pirate', '', 'sector:', 'sector', 'Sector:bookings', 'sector:Bookings', 'sector:1abc', 'sector:a b', 'sector:a-b', 'sector:a/../b', `sector:${'a'.repeat(41)}`, ' client', 'client ', 'CLIENT', 'analytics', 'dashboard', 42, null, undefined, {}, []];
    for (const key of bad) expect(isTaskKey(key)).toBe(false);
  });

  it('cleanPatch accepte les nouvelles clés, refuse les autres', () => {
    expect(cleanPatch({ check: 'sector:bookings' })).toEqual({ check: 'sector:bookings' });
    expect(cleanPatch({ uncheck: 'hr' })).toEqual({ uncheck: 'hr' });
    expect(cleanPatch({ check: 'supplier' })).toEqual({ check: 'supplier' });
    expect(cleanPatch({ check: 'pirate' })).toBeNull();
    expect(cleanPatch({ check: 'sector:../x' })).toBeNull();
    expect(cleanPatch({ check: ['hr'] })).toBeNull();
    // Réservé au propriétaire, comme pour les étapes d’origine.
    expect(cleanPatch({ check: 'sector:bookings', tipSeen: 'clients' }, { owner: false })).toEqual({ tipSeen: 'clients' });
    expect(cleanPatch({ check: 'sector:bookings' }, { owner: false })).toBeNull();
  });
});

describe('état — les deux familles de clés cohabitent, sans croissance sans limite', () => {
  it('readState garde les étapes d’origine ET les tâches du guide dynamique, écarte le reste', () => {
    const state = readState({ reached: ['client', 'supplier', 'sector:bookings', 'pirate', 'sector:Bad', 3, 'client'], checked: ['hr', 'ai', 'x'] });
    expect(state.reached).toEqual(['client', 'supplier', 'sector:bookings']);
    expect(state.checked).toEqual(['hr', 'ai']);
  });

  it('un ancien écran qui modifie l’état ne fait pas perdre les tâches du nouveau (et inversement)', () => {
    const stored = { reached: ['client', 'sector:bookings', 'supplier'], checked: ['sector:rooms'], welcomeSeenAt: '2026-12-01T10:00:00.000Z' };
    const next = applyPatch(readState(stored), { tipSeen: 'clients' }, '2026-12-02T10:00:00.000Z');
    expect(next.reached).toEqual(['client', 'sector:bookings', 'supplier']);
    expect(next.checked).toEqual(['sector:rooms']);
    expect(next.tips).toEqual(['clients']);
  });

  it('cocher, reprendre : une tâche du métier se passe et se reprend comme une étape d’origine', () => {
    const a = applyPatch({}, { check: 'sector:bookings' }, '2026-12-02T10:00:00.000Z');
    expect(a.checked).toEqual(['sector:bookings']);
    expect(applyPatch(a, { check: 'sector:bookings' }, '2026-12-02T10:00:00.000Z').checked).toEqual(['sector:bookings']);
    expect(applyPatch(a, { uncheck: 'sector:bookings' }, '2026-12-02T10:00:00.000Z').checked).toEqual([]);
  });

  it('au plus MAX_TASK_MARKS tâches gardées (la colonne jsonb ne grossit pas sans fin)', () => {
    const many = Array.from({ length: MAX_TASK_MARKS + 50 }, (_, i) => `sector:m${i}`);
    expect(readState({ reached: many, checked: many }).reached).toHaveLength(MAX_TASK_MARKS);
    expect(readState({ reached: many }).checked).toBeUndefined();
    const full = { checked: many.slice(0, MAX_TASK_MARKS) as `sector:${string}`[] };
    const next = applyPatch(full, { check: 'sector:nouveau' }, '2026-12-02T10:00:00.000Z');
    expect(next.checked).toHaveLength(MAX_TASK_MARKS);
    expect(next.checked![MAX_TASK_MARKS - 1]).toBe('sector:nouveau');
  });
});

describe('la liste d’origine (sans v=2) reste exactement ce qu’elle était', () => {
  it('availableSteps et buildChecklist ignorent les nouvelles tâches, même présentes dans l’état', () => {
    const modules = only('clients', 'products', 'invoices', 'ai');
    expect(availableSteps(modules)).toEqual(['avatar', 'company', 'client', 'product', 'document', 'ai']);
    const state = readState({ reached: ['supplier', 'sector:bookings', 'client'], checked: ['hr'] });
    const c = buildChecklist(state, {}, modules);
    expect(c.steps.map((s) => s.key)).toEqual(['avatar', 'company', 'client', 'product', 'document', 'ai']);
    expect(c.steps.find((s) => s.key === 'client')).toEqual({ key: 'client', done: true, manual: false });
    expect(c.total).toBe(6);
    expect(c.done).toBe(1);
  });
});
