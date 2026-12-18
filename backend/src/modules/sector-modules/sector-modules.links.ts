import { ModuleDef } from './sector-modules.types';

/**
 * Relations réelles d'un module de secteur : avec les fiches du cœur de l'ERP (client, fournisseur, produit, employé) et avec un
 * AUTRE enregistrement du secteur (le « parent » : l'ordre de fabrication part d'une nomenclature, le loyer d'un bail…).
 * Une relation est un identifiant vérifié côté serveur dans la société — plus un nom saisi à la main.
 */
export type LinkKind = 'client' | 'supplier' | 'product' | 'employee';
export const LINK_KINDS: readonly LinkKind[] = ['client', 'supplier', 'product', 'employee'];

export interface LinkInfo {
  /** Table du cœur, colonne de l'enregistrement, droit de lecture exigé pour proposer et enregistrer ce lien. */
  table: string;
  column: 'clientId' | 'supplierId' | 'productId' | 'employeeId';
  permission: string;
}
export const LINK_INFO: Record<LinkKind, LinkInfo> = {
  client: { table: 'clients', column: 'clientId', permission: 'clients:view' },
  supplier: { table: 'suppliers', column: 'supplierId', permission: 'suppliers:view' },
  product: { table: 'products', column: 'productId', permission: 'products:view' },
  employee: { table: 'employees', column: 'employeeId', permission: 'hr:view' },
};

export interface ModuleLinks {
  kinds: LinkKind[];
  /** Clé du module (même secteur) dont un enregistrement est le parent de celui-ci. */
  parent?: string;
}

const L = (kinds: LinkKind[], parent?: string): ModuleLinks => ({ kinds, ...(parent ? { parent } : {}) });

export const MODULE_LINKS: Record<string, ModuleLinks> = {
  // Commerce
  'commerce.promotions': L(['product']), 'commerce.loyalty': L(['client']), 'commerce.returns': L(['client', 'product']),
  'commerce.replenishment': L(['supplier', 'product']),
  // Négoce de gros
  'wholesale.rounds': L(['employee']), 'wholesale.credit_limits': L(['client']), 'wholesale.arrivals': L(['supplier', 'product']), 'wholesale.rebates': L(['client']),
  'wholesale.reseller_prices': L(['client', 'product']),
  // E-commerce
  'ecommerce.web_orders': L(['client', 'product']), 'ecommerce.returns': L(['client', 'product'], 'web_orders'),
  // Automobile
  'automotive.repair_orders': L(['client', 'employee']), 'automotive.vehicles': L(['client']), 'automotive.parts_requests': L(['supplier', 'product'], 'repair_orders'),
  'automotive.warranties': L(['client'], 'repair_orders'),
  // Industrie
  'manufacturing.bom': L(['product']), 'manufacturing.work_orders': L(['product', 'employee'], 'bom'), 'manufacturing.maintenance': L(['employee']),
  'manufacturing.quality': L(['employee', 'product'], 'work_orders'), 'manufacturing.material_needs': L(['supplier', 'product'], 'work_orders'),
  // Textile
  'textile.collections': L(['product']), 'textile.fabrics': L(['supplier', 'product']), 'textile.production_orders': L(['client', 'product'], 'collections'), 'textile.quality': L(['employee'], 'production_orders'),
  // Agroalimentaire
  'agrifood.batches': L(['product']), 'agrifood.export_files': L(['client']),
  // BTP
  'construction.site_diary': L(['employee']), 'construction.progress_claims': L(['client']), 'construction.subcontractors': L(['supplier']), 'construction.safety': L(['employee']),
  // Énergie
  'energy.installations': L(['client']), 'energy.interventions': L(['employee'], 'installations'), 'energy.service_contracts': L(['client'], 'installations'),
  'energy.meter_readings': L(['client'], 'installations'), 'energy.subsidies': L(['client']),
  // Santé
  'healthcare.expiry_watch': L(['supplier', 'product']), 'healthcare.wholesaler_orders': L(['supplier']),
  // Beauté
  'beauty.memberships': L(['client']), 'beauty.commissions': L(['employee']),
  // Restauration
  'restaurant.recipes': L(['product']), 'restaurant.waste': L(['product', 'employee']), 'restaurant.deliveries': L(['supplier']), 'restaurant.events': L(['client']),
  'restaurant.hygiene': L(['employee']),
  // Hôtellerie
  'hospitality.bookings': L(['client']), 'hospitality.guest_requests': L(['client'], 'bookings'),
  // Formation
  'education.sessions': L(['employee']), 'education.trainers': L(['employee']), 'education.tuition': L([], 'enrollments'), 'education.certificates': L([], 'enrollments'),
  // Services
  'services.proposals': L(['client']), 'services.engagements': L(['client']), 'services.timesheets': L(['employee'], 'engagements'), 'services.retainers': L(['client']),
  // Immobilier
  'realestate.properties': L(['client']), 'realestate.leases': L(['client'], 'properties'), 'realestate.rent': L(['client'], 'leases'), 'realestate.mandates': L(['client'], 'properties'),
  // Associations
  'nonprofit.activities': L(['employee']),
  // Logistique
  'logistics.fleet': L(['employee']), 'logistics.rounds': L(['employee']), 'logistics.claims': L(['client']), 'logistics.customs': L(['client']),
};

export const linksOf = (moduleCode: string): ModuleLinks => MODULE_LINKS[moduleCode] ?? { kinds: [] };

// ─── Workflows : transitions de statut autorisées ────────────────────────────

/** from → statuts suivants permis. Un module absent d'ici a un cycle libre (hors règles générales ci-dessous). */
export const WORKFLOWS: Record<string, Record<string, string[]>> = {
  'manufacturing.work_orders': { planned: ['released', 'cancelled'], released: ['in_progress', 'planned', 'cancelled'], in_progress: ['done', 'cancelled'], done: [], cancelled: [] },
  'manufacturing.material_needs': { needed: ['ordered', 'cancelled'], ordered: ['received', 'cancelled'], received: [], cancelled: [] },
  'manufacturing.quality': { to_check: ['passed', 'failed'], failed: ['rework'], rework: ['to_check'], passed: [] },
  'hospitality.bookings': { option: ['confirmed', 'cancelled'], confirmed: ['checked_in', 'cancelled', 'no_show'], checked_in: ['checked_out'], checked_out: [], cancelled: [], no_show: [] },
  'construction.progress_claims': { draft: ['submitted'], submitted: ['approved', 'draft'], approved: ['invoiced'], invoiced: ['paid'], paid: [] },
  'commerce.returns': { requested: ['approved', 'rejected'], approved: ['refunded', 'rejected'], refunded: [], rejected: [] },
  'ecommerce.web_orders': { new: ['packed', 'cancelled'], packed: ['shipped', 'cancelled'], shipped: ['delivered', 'returned'], delivered: ['returned'], returned: [], cancelled: [] },
  'automotive.repair_orders': { quote: ['approved', 'cancelled'], approved: ['in_repair', 'cancelled'], in_repair: ['ready', 'cancelled'], ready: ['delivered'], delivered: [], cancelled: [] },
  'nonprofit.grants': { draft: ['submitted'], submitted: ['awarded', 'rejected', 'draft'], awarded: ['implementation'], implementation: ['closed'], closed: [], rejected: [] },
  'nonprofit.donations': { pledged: ['received'], received: [] },
  'realestate.leases': { active: ['to_renew', 'ended'], to_renew: ['active', 'ended'], ended: [] },
  'realestate.rent': { due: ['paid'], paid: [] },
  'education.enrollments': { pre: ['enrolled', 'withdrawn'], enrolled: ['suspended', 'graduated', 'withdrawn'], suspended: ['enrolled', 'withdrawn'], graduated: [], withdrawn: [] },
  // Phase 4 : cycles à conséquence (argent, accord, conformité) où sauter une étape n'a pas de sens. Une correction reste possible
  // pour les personnes qui ont le droit de restauration (forceStatus), et elle est tracée dans l'historique.
  'wholesale.rounds': { planned: ['loaded', 'cancelled'], loaded: ['on_route', 'planned', 'cancelled'], on_route: ['delivered', 'cancelled'], delivered: [], cancelled: [] },
  'wholesale.rebates': { to_compute: ['approved'], approved: ['paid', 'to_compute'], paid: [] },
  'ecommerce.cod_collections': { to_collect: ['collected', 'disputed'], collected: ['remitted', 'disputed'], disputed: ['collected', 'remitted'], remitted: [] },
  'ecommerce.returns': { requested: ['received', 'rejected'], received: ['refunded', 'rejected'], refunded: [], rejected: [] },
  'automotive.warranties': { open: ['approved', 'rejected'], approved: ['closed'], rejected: [], closed: [] },
  'manufacturing.maintenance': { planned: ['in_progress', 'postponed'], in_progress: ['done', 'postponed'], postponed: ['planned', 'in_progress'], done: [] },
  'construction.subcontractors': { submitted: ['approved', 'rejected'], approved: ['paid', 'rejected'], paid: [], rejected: [] },
  'energy.installations': { survey: ['quote', 'cancelled'], quote: ['installing', 'survey', 'cancelled'], installing: ['commissioned', 'cancelled'], commissioned: [], cancelled: [] },
  'energy.subsidies': { preparing: ['submitted'], submitted: ['approved', 'rejected', 'preparing'], approved: ['paid'], paid: [], rejected: [] },
  'healthcare.insurance_claims': { to_file: ['submitted'], submitted: ['paid', 'rejected'], paid: [], rejected: [] },
  'healthcare.wholesaler_orders': { draft: ['ordered', 'cancelled'], ordered: ['received', 'cancelled'], received: [], cancelled: [] },
  'beauty.commissions': { to_pay: ['paid'], paid: [] },
  'restaurant.deliveries': { to_check: ['accepted', 'refused'], accepted: [], refused: [] },
  'education.sessions': { planned: ['open', 'cancelled'], open: ['in_progress', 'cancelled'], in_progress: ['completed', 'cancelled'], completed: [], cancelled: [] },
  'education.trainers': { to_pay: ['paid'], paid: [] },
  'education.certificates': { requested: ['issued'], issued: [] },
  'services.proposals': { lead: ['qualified', 'lost'], qualified: ['sent', 'lost'], sent: ['won', 'lost', 'qualified'], won: [], lost: [] },
  'nonprofit.donor_reports': { to_write: ['in_review'], in_review: ['sent', 'to_write'], sent: [] },
  'logistics.rounds': { planned: ['on_route', 'cancelled'], on_route: ['completed', 'cancelled'], completed: [], cancelled: [] },
  'logistics.claims': { open: ['investigating', 'rejected'], investigating: ['settled', 'rejected'], settled: [], rejected: [] },
  'logistics.customs': { preparing: ['filed'], filed: ['cleared', 'blocked'], blocked: ['filed', 'cleared'], cleared: [] },
  'other.contracts': { draft: ['active', 'ended'], active: ['to_renew', 'ended'], to_renew: ['active', 'ended'], ended: [] },
};

export const workflowOf = (moduleCode: string): Record<string, string[]> | null => WORKFLOWS[moduleCode] ?? null;

/** Statuts atteignables depuis `from` (le statut actuel y est toujours : on peut modifier sans changer d'état). */
export function nextStatuses(def: ModuleDef, from: string): string[] {
  const flow = workflowOf(def.code);
  return flow ? [from, ...(flow[from] ?? [])] : def.statuses.map((s) => s.value);
}

/** Message d'erreur si le passage `from → to` n'est pas permis par le workflow du module, sinon null. */
export function transitionError(def: ModuleDef, from: string, to: string): string | null {
  if (from === to) return null;
  const flow = workflowOf(def.code);
  if (!flow) return null;
  if ((flow[from] ?? []).includes(to)) return null;
  const label = (v: string) => def.statuses.find((s) => s.value === v)?.label.fr ?? v;
  const next = (flow[from] ?? []).map(label);
  return `Passage « ${label(from)} » → « ${label(to)} » interdit${next.length ? ` (suite possible : ${next.join(', ')})` : ` (« ${label(from)} » est un état final)`}.`;
}
