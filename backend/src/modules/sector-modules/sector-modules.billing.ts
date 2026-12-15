import { ModuleDef } from './sector-modules.types';

/**
 * Modules dont un enregistrement se FACTURE : « Facturer » crée un BROUILLON de facture dans le module Documents (jamais une
 * facture validée : le numéro, le stock et la comptabilité n'interviennent qu'à la validation, par la personne habilitée).
 * `statuses` = états à partir desquels la facturation est permise (on ne facture ni un devis, ni un séjour annulé).
 */
export interface Billing {
  statuses: string[];
  /** Libellé de la ligne de facture. */
  line: (def: ModuleDef, title: string) => string;
  /** Statut pris par l'enregistrement une fois facturé (doit être permis par son workflow). */
  then?: string;
}

const BILL = (statuses: string[], prefix: (def: ModuleDef) => string, then?: string): Billing => ({ statuses, line: (def, title) => `${prefix(def)} — ${title}`, ...(then ? { then } : {}) });

export const BILLABLE: Record<string, Billing> = {
  'construction.progress_claims': BILL(['approved'], () => 'Situation de travaux', 'invoiced'),
  'realestate.rent': BILL(['due'], () => 'Loyer'),
  'services.engagements': BILL(['confirmed', 'in_progress', 'delivered'], () => 'Honoraires'),
  'services.timesheets': BILL(['approved'], () => 'Temps passé', 'billed'),
  'energy.interventions': BILL(['done'], () => 'Intervention'),
  'textile.production_orders': BILL(['packed', 'delivered'], () => 'Commande de production'),
  'agrifood.export_files': BILL(['shipped', 'delivered'], () => 'Dossier export'),
  'ecommerce.web_orders': BILL(['shipped', 'delivered'], () => 'Commande en ligne'),
  'hospitality.bookings': BILL(['confirmed', 'checked_in', 'checked_out'], () => 'Séjour'),
  'automotive.repair_orders': BILL(['approved', 'in_repair', 'ready', 'delivered'], () => 'Réparation'),
  'education.tuition': BILL(['due', 'partial'], () => 'Scolarité'),
  'services.retainers': BILL(['active'], () => 'Honoraires'),
  'energy.service_contracts': BILL(['active', 'expiring'], () => 'Contrat de maintenance'),
  'restaurant.events': BILL(['confirmed', 'done'], () => 'Événement'),
};

export const billingOf = (moduleCode: string): Billing | null => BILLABLE[moduleCode] ?? null;
