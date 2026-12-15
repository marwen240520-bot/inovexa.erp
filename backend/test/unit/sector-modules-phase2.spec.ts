import { ALL_PACKS, findModule } from '../../src/modules/sector-modules/sector-modules.defs';
import { LINK_INFO, MODULE_LINKS, WORKFLOWS, nextStatuses, transitionError } from '../../src/modules/sector-modules/sector-modules.links';
import { diffRecord } from '../../src/modules/sector-modules/sector-modules.service';

const allModules = ALL_PACKS.flatMap((p) => p.modules);
const byCode = new Map(allModules.map((m) => [m.code, m]));

describe('relations des modules de secteur', () => {
  it('chaque module relié existe, et son parent est un autre module du MÊME secteur', () => {
    for (const [code, links] of Object.entries(MODULE_LINKS)) {
      const def = byCode.get(code);
      expect({ code, exists: !!def }).toEqual({ code, exists: true });
      if (links.parent) {
        const pack = ALL_PACKS.find((p) => p.code === def!.sector)!;
        const parent = findModule(pack, links.parent);
        expect({ code, parent: links.parent, found: !!parent }).toEqual({ code, parent: links.parent, found: true });
        expect(parent!.code).not.toBe(code);
      }
    }
  });

  it('pas de cycle de parents entre modules', () => {
    for (const def of allModules) {
      const seen = new Set<string>();
      let cur: string | undefined = def.code;
      while (cur) {
        expect({ code: def.code, cycle: seen.has(cur) }).toEqual({ code: def.code, cycle: false });
        seen.add(cur);
        const parent: string | undefined = MODULE_LINKS[cur]?.parent;
        cur = parent ? `${def.sector}.${parent}` : undefined;
      }
    }
  });

  it('chaque type de lien exige un droit de lecture sur la fiche et pointe une table du cœur', () => {
    for (const info of Object.values(LINK_INFO)) {
      expect(info.permission).toMatch(/^[a-z]+:view$/);
      expect(['clients', 'suppliers', 'products', 'employees']).toContain(info.table);
    }
  });

  it('un module avec une étiquette client / fournisseur reçoit le lien correspondant', () => {
    const wantClient = ['hospitality.bookings', 'ecommerce.web_orders', 'automotive.repair_orders', 'realestate.rent', 'services.engagements'];
    for (const c of wantClient) expect(MODULE_LINKS[c].kinds).toContain('client');
    for (const c of ['commerce.replenishment', 'wholesale.arrivals', 'manufacturing.material_needs', 'restaurant.deliveries']) expect(MODULE_LINKS[c].kinds).toContain('supplier');
  });
});

describe('workflows de statut', () => {
  it('chaque workflow ne cite que des statuts réels du module, et couvre tous ses statuts', () => {
    for (const [code, flow] of Object.entries(WORKFLOWS)) {
      const def = byCode.get(code)!;
      expect({ code, exists: !!def }).toEqual({ code, exists: true });
      const values = def.statuses.map((s) => s.value);
      expect({ code, from: Object.keys(flow).sort() }).toEqual({ code, from: [...values].sort() });
      for (const [from, tos] of Object.entries(flow)) for (const to of tos) expect({ code, from, to, ok: values.includes(to) }).toEqual({ code, from, to, ok: true });
    }
  });

  it('un statut final ou neutralisé est terminal, sauf passages explicitement prévus', () => {
    const allowedExit = new Set(['ecommerce.web_orders:delivered', 'commerce.returns:approved', 'manufacturing.quality:failed']);
    for (const [code, flow] of Object.entries(WORKFLOWS)) {
      const def = byCode.get(code)!;
      for (const s of def.statuses.filter((x) => x.done || x.void)) {
        const outs = flow[s.value] ?? [];
        if (outs.length && !allowedExit.has(`${code}:${s.value}`)) {
          // Sortir d'un état final n'est permis que vers un autre état final (ex. livré → retourné).
          expect({ code, from: s.value, outs: outs.filter((o) => !def.statuses.find((x) => x.value === o)?.done) }).toEqual({ code, from: s.value, outs: [] });
        }
      }
    }
  });

  it('chaque statut non final a une suite : aucune impasse', () => {
    for (const [code, flow] of Object.entries(WORKFLOWS)) {
      const def = byCode.get(code)!;
      for (const s of def.statuses.filter((x) => !x.done)) expect({ code, from: s.value, hasNext: (flow[s.value] ?? []).length > 0 }).toEqual({ code, from: s.value, hasNext: true });
    }
  });

  it('chaque statut est atteignable depuis le premier', () => {
    for (const [code, flow] of Object.entries(WORKFLOWS)) {
      const def = byCode.get(code)!;
      const seen = new Set([def.statuses[0].value]);
      const todo = [def.statuses[0].value];
      while (todo.length) for (const n of flow[todo.pop()!] ?? []) if (!seen.has(n)) { seen.add(n); todo.push(n); }
      expect({ code, unreachable: def.statuses.map((s) => s.value).filter((v) => !seen.has(v)) }).toEqual({ code, unreachable: [] });
    }
  });

  const wo = byCode.get('manufacturing.work_orders')!;
  it('planifié → terminé est refusé avec la suite possible ; planifié → lancé est permis', () => {
    expect(transitionError(wo, 'planned', 'done')).toMatch(/interdit.*Lancé/);
    expect(transitionError(wo, 'planned', 'released')).toBeNull();
    expect(transitionError(wo, 'planned', 'planned')).toBeNull();
  });

  it('un état final ne se rouvre pas et le message le dit', () => {
    expect(transitionError(wo, 'done', 'in_progress')).toMatch(/état final/);
    expect(transitionError(wo, 'cancelled', 'planned')).toMatch(/état final/);
  });

  it('réservation : confirmée → absent permis, annulée → confirmée interdit', () => {
    const b = byCode.get('hospitality.bookings')!;
    expect(transitionError(b, 'confirmed', 'no_show')).toBeNull();
    expect(transitionError(b, 'cancelled', 'confirmed')).not.toBeNull();
  });

  it('un module sans workflow garde un cycle libre', () => {
    const rooms = byCode.get('hospitality.rooms')!;
    expect(transitionError(rooms, 'clean', 'maintenance')).toBeNull();
    expect(nextStatuses(rooms, 'clean')).toEqual(rooms.statuses.map((s) => s.value));
  });

  it('les statuts proposés dans le formulaire incluent l’état actuel', () => {
    expect(nextStatuses(wo, 'released')).toEqual(['released', 'in_progress', 'planned', 'cancelled']);
    expect(nextStatuses(wo, 'done')).toEqual(['done']);
  });
});

describe('historique des relations', () => {
  const base = { title: 'A', party: null, status: 'planned', amount: 0, quantity: 0, recordDate: null, dueDate: null, data: {} };
  it('un lien ajouté, changé ou retiré apparaît avant → après', () => {
    expect(diffRecord({ ...base, productId: null, parentId: 3 }, { ...base, productId: 7, parentId: null })).toEqual({ productId: [null, 7], parentId: [3, null] });
  });
  it('sans changement de lien, rien', () => {
    expect(diffRecord({ ...base, clientId: 4 }, { ...base, clientId: 4 })).toEqual({});
  });
});
