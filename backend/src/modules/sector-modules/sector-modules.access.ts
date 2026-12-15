import { PermissionHolder } from '../auth/permissions.service';

/**
 * Droits des modules de secteur : par module ET par action.
 *
 * Chaque module appartient à une famille de données :
 *  - (aucune)  « opérationnel » : droit `sector:<action>` ;
 *  - finance   créances, crédit, loyers, scolarité, dons, subventions, situations…     → `sector_finance:<action>`
 *  - hr        rémunérations, commissions, taux horaires, vacations                  → `sector_hr:<action>`
 *  - personal  données personnelles (adhérents, prospects, apprenants, bénéficiaires…) → `sector_personal:<action>`
 * Il faut le droit opérationnel (porte d'entrée, vérifiée par le garde global) ET celui de la famille du module.
 * Actions : view, create, edit, delete (= ARCHIVER : rien n'est supprimé), restore. Le propriétaire a tout ; le responsable (« * ») aussi.
 */
export type Family = 'finance' | 'hr' | 'personal';
export type SectorAction = 'view' | 'create' | 'edit' | 'delete' | 'restore';
export const FAMILIES: readonly Family[] = ['finance', 'hr', 'personal'];

export const MODULE_FAMILY: Record<string, Family> = {
  // Finance
  'commerce.cash_audit': 'finance', 'wholesale.credit_limits': 'finance', 'wholesale.rebates': 'finance', 'ecommerce.cod_collections': 'finance',
  'construction.progress_claims': 'finance', 'construction.budgets': 'finance', 'construction.quantities': 'finance', 'construction.subcontractors': 'finance', 'healthcare.insurance_claims': 'finance',
  'hospitality.agencies': 'finance', 'education.tuition': 'finance', 'realestate.leases': 'finance', 'realestate.rent': 'finance',
  'nonprofit.grants': 'finance', 'nonprofit.donations': 'finance', 'services.retainers': 'finance',
  // Rémunérations
  'beauty.commissions': 'hr', 'education.trainers': 'hr', 'services.timesheets': 'hr',
  // Données personnelles
  'commerce.loyalty': 'personal', 'automotive.vehicles': 'personal', 'education.enrollments': 'personal', 'education.certificates': 'personal',
  'realestate.leads': 'personal', 'nonprofit.members': 'personal', 'nonprofit.activities': 'personal',
};

export const familyOf = (moduleCode: string): Family | null => MODULE_FAMILY[moduleCode] ?? null;
export const familyResource = (family: Family) => `sector_${family}`;

/** Droits exigés pour faire `action` sur un module : le droit général + celui de sa famille. */
export const permissionsFor = (moduleCode: string, action: SectorAction): string[] => {
  const family = familyOf(moduleCode);
  return family ? [`sector:${action}`, `${familyResource(family)}:${action}`] : [`sector:${action}`];
};

export type Can = (holder: PermissionHolder, permission: string) => boolean;
/** Premier droit manquant, ou null si l'action est permise. */
export const missingFor = (can: Can, holder: PermissionHolder, moduleCode: string, action: SectorAction): string | null =>
  permissionsFor(moduleCode, action).find((p) => !can(holder, p)) ?? null;
