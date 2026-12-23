/**
 * Guide de démarrage « 100 % dynamique » (GET et PATCH /onboarding?v=2) — règles PURES (aucun accès à la base), testées dans
 * test/unit/onboarding-tasks.spec.ts.
 *
 * Le guide d'origine (sans `v=2`, onboarding.ts) est une liste fixe d'étapes. Ici, la liste se construit d'après ce que la société
 * a réellement ouvert, et compte AU PLUS 6 tâches (CHECKLIST_SIZE) :
 *   1. la fiche de la société — réglages du compte, toujours ouverts : c'est la première tâche de tout le monde ;
 *   2. une tâche par MODULE ERP OUVERT (premier client, premier produit, premier devis, première vente, premier achat…), dans
 *      l'ordre de TASKS : les modules fermés ne proposent rien ;
 *   3. une tâche par MODULE DU MÉTIER du secteur (premier enregistrement, dans l'ordre du jeu de modules du secteur) pour
 *      compléter la liste — et c'est toute la liste quand aucun module ERP n'est ouvert ;
 *   4. la photo de profil, en dernier recours (une liste courte ne reste pas vide de sens).
 * La liste ne dépend que des modules ouverts et du secteur : elle est stable d'un affichage à l'autre. Une tâche faite reste dans
 * la liste (« 4 sur 6 terminées »). Ouvrir ou fermer un module, ou changer de secteur, recompose la liste au prochain affichage ; ce
 * qui était déjà fait (`reached`) ou passé (`checked`) le reste.
 */
import { isModuleEnabled } from '../saas/account-access';
import type { Localized } from '../sector-modules/sector-modules.types';
import { CoreTaskKey, OnboardingState, TaskKey, sectorTaskKey } from './onboarding';

/** Nombre de tâches du guide. */
export const CHECKLIST_SIZE = 6;

export type TaskKind = 'setup' | 'module' | 'sector';

export interface TaskDef {
  key: CoreTaskKey;
  /** `setup` : réglages du compte, toujours ouverts ; `module` : proposée tant qu'un des modules ci-dessous est ouvert. */
  kind: 'setup' | 'module';
  modules: string[];
  /** Place dans la liste : la plus petite d'abord. */
  rank: number;
}

/** Rang des tâches des modules du métier : après toutes celles des modules ERP, avant la photo de profil. */
export const SECTOR_RANK = 500;

/**
 * Catalogue des tâches des modules ERP, dans l'ordre où elles sont proposées. Le navigateur porte le texte, la page et le guide
 * de chaque tâche (frontend/components/onboarding/shared.tsx) ; la base constate chacune (onboarding.module.ts).
 * `analytics` n'a pas de tâche : ce module ne fait que lire.
 */
export const TASKS: TaskDef[] = [
  { key: 'company', kind: 'setup', modules: [], rank: 10 },
  { key: 'client', kind: 'module', modules: ['clients'], rank: 20 },
  { key: 'product', kind: 'module', modules: ['products'], rank: 30 },
  { key: 'document', kind: 'module', modules: ['invoices'], rank: 40 },
  { key: 'sale', kind: 'module', modules: ['sales', 'pos'], rank: 50 },
  { key: 'purchase', kind: 'module', modules: ['purchases'], rank: 60 },
  { key: 'supplier', kind: 'module', modules: ['suppliers'], rank: 65 },
  { key: 'stock', kind: 'module', modules: ['stock'], rank: 70 },
  { key: 'finance', kind: 'module', modules: ['finance'], rank: 80 },
  { key: 'hr', kind: 'module', modules: ['hr'], rank: 90 },
  { key: 'ai', kind: 'module', modules: ['ai'], rank: 100 },
  { key: 'order', kind: 'module', modules: ['orders'], rank: 110 },
  { key: 'appointment', kind: 'module', modules: ['appointments'], rank: 120 },
  { key: 'project', kind: 'module', modules: ['projects'], rank: 130 },
  { key: 'shipment', kind: 'module', modules: ['logistics'], rank: 140 },
  { key: 'objective', kind: 'module', modules: ['objectives'], rank: 150 },
  { key: 'report', kind: 'module', modules: ['reports'], rank: 160 },
  { key: 'category', kind: 'module', modules: ['categories'], rank: 170 },
  { key: 'avatar', kind: 'setup', modules: [], rank: 900 },
];

/** Un module du métier de la société (jeu de modules de son secteur), tel que le serveur le connaît. */
export interface SectorModuleInfo {
  /** Clé courte dans le secteur (« bookings »). */
  key: string;
  /** Code complet, stocké dans sector_records.module (« hospitality.bookings »). */
  code: string;
  label: Localized;
  /** Un enregistrement, au singulier et en minuscules. */
  one: Localized;
}

/** Une tâche retenue pour la liste. */
export interface TaskPick {
  key: TaskKey;
  kind: TaskKind;
  /** Module ERP ouvert à l'origine de la tâche (kind « module »), ou clé du module du métier (kind « sector ») ; null pour les réglages. */
  module: string | null;
  /** Module du métier seulement : libellés (dans les 3 langues) et code complet des enregistrements. */
  label?: Localized;
  one?: Localized;
  code?: string;
}

/**
 * Les (au plus) `size` tâches de la société : fiche société, tâches des modules ERP ouverts, tâches des modules du métier, photo de profil.
 * `modules` : modules ouverts (users.modules ; vide = tout est ouvert). `sectorModules` : le jeu de modules de son secteur.
 */
export function selectTasks(modules: Record<string, boolean> | null | undefined, sectorModules: SectorModuleInfo[], size = CHECKLIST_SIZE): TaskPick[] {
  const on = (key: string) => isModuleEnabled(modules, key);
  const candidates: Array<TaskPick & { rank: number }> = [];
  for (const def of TASKS) {
    if (def.kind === 'setup') {
      candidates.push({ key: def.key, kind: 'setup', module: null, rank: def.rank });
      continue;
    }
    const open = def.modules.find(on);
    if (open) candidates.push({ key: def.key, kind: 'module', module: open, rank: def.rank });
  }
  sectorModules.forEach((m, index) => {
    candidates.push({ key: sectorTaskKey(m.key), kind: 'sector', module: m.key, label: m.label, one: m.one, code: m.code, rank: SECTOR_RANK + index });
  });
  return candidates
    .sort((a, b) => a.rank - b.rank)
    .slice(0, Math.max(0, size))
    .map(({ rank: _rank, ...pick }) => pick);
}

/** Réponse de la base pour les tâches encore ouvertes (true = constatée dans les données de la société). */
export type TaskFacts = Partial<Record<string, boolean>>;

/** Tâches de la liste dont il faut encore interroger la base (ni constatées, ni cochées). */
export function pendingTasks(state: OnboardingState, picks: TaskPick[]): TaskPick[] {
  const known = new Set<TaskKey>([...(state.reached || []), ...(state.checked || [])]);
  return picks.filter((pick) => !known.has(pick.key));
}

/** Tâches que la base vient de constater pour la première fois (à garder dans `reached`). */
export function newlyReachedTasks(state: OnboardingState, picks: TaskPick[], facts: TaskFacts): TaskKey[] {
  const reached = new Set<TaskKey>(state.reached || []);
  return picks.filter((pick) => facts[pick.key] === true && !reached.has(pick.key)).map((pick) => pick.key);
}

export interface TaskStep {
  key: TaskKey;
  kind: TaskKind;
  module: string | null;
  done: boolean;
  /** Cochée à la main (« Passer »), sans trace dans les données. */
  manual: boolean;
  /** Module du métier seulement : de quoi écrire le titre dans la langue de l'écran. */
  label?: Localized;
  one?: Localized;
}

/**
 * D'où viennent les tâches de la liste : `modules` (modules ERP ouverts), `sector` (aucun module ERP : ceux du métier),
 * `mixed` (les deux). La fiche société et la photo de profil ne comptent pas : elles sont toujours là.
 */
export type TaskSource = 'modules' | 'mixed' | 'sector';

export interface TaskChecklist {
  hidden: boolean;
  source: TaskSource;
  steps: TaskStep[];
  done: number;
  total: number;
  completed: boolean;
}

export function sourceOf(picks: TaskPick[]): TaskSource {
  const fromModules = picks.some((p) => p.kind === 'module');
  const fromSector = picks.some((p) => p.kind === 'sector');
  if (fromSector && !fromModules) return 'sector';
  return fromSector ? 'mixed' : 'modules';
}

/** Guide du propriétaire : chaque tâche est faite d'après les données, ou cochée à la main. */
export function buildTaskChecklist(state: OnboardingState, facts: TaskFacts, picks: TaskPick[]): TaskChecklist {
  const reached = new Set<TaskKey>(state.reached || []);
  const checked = new Set<TaskKey>(state.checked || []);
  const steps: TaskStep[] = picks.map((pick) => {
    const inData = facts[pick.key] === true || reached.has(pick.key);
    const step: TaskStep = { key: pick.key, kind: pick.kind, module: pick.module, done: inData || checked.has(pick.key), manual: !inData && checked.has(pick.key) };
    if (pick.kind === 'sector') {
      step.label = pick.label;
      step.one = pick.one;
    }
    return step;
  });
  const done = steps.filter((s) => s.done).length;
  return { hidden: !!state.checklistHiddenAt, source: sourceOf(picks), steps, done, total: steps.length, completed: steps.length > 0 && done === steps.length };
}
