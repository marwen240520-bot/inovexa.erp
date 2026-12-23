/**
 * Accueil des nouveaux clients, à la première ouverture de l'ERP — règles PURES (aucun accès à la base), testées dans
 * test/unit/onboarding.spec.ts :
 *  - l'état gardé sur la personne (users.onboarding) et la seule façon de le modifier (cleanPatch + applyPatch) ;
 *  - le guide de démarrage : des étapes qui se cochent toutes seules d'après les données de la société (buildChecklist).
 *    Une étape constatée une fois le reste (« reached ») : la base n'est plus interrogée pour elle ;
 *  - les messages de bienvenue déposés UNE fois dans la cloche, dans la langue de la personne (welcomeMessages).
 * Le service (onboarding.module.ts) lit la base, appelle ces fonctions et enregistre le résultat.
 */
import { isModuleEnabled } from '../saas/account-access';

export const ONBOARDING_LANGS = ['fr', 'en', 'es'] as const;
export type OnboardingLang = (typeof ONBOARDING_LANGS)[number];

/** Étapes du guide de démarrage (le navigateur porte les textes et les liens de chaque étape). */
export const STEP_KEYS = ['avatar', 'company', 'client', 'product', 'document', 'sale', 'ai'] as const;
export type StepKey = (typeof STEP_KEYS)[number];
export const isStepKey = (v: unknown): v is StepKey => typeof v === 'string' && (STEP_KEYS as readonly string[]).includes(v);

/**
 * Guide « dynamique » (GET /onboarding?v=2, voir onboarding-tasks.ts) : en plus des 7 étapes d'origine, une tâche par module ERP
 * ouvert (premier fournisseur, premier achat, premier mouvement de stock…) et une tâche par module du MÉTIER de la société
 * (« sector:<clé du module> »). Les 7 clés d'origine gardent leur sens : ce qui était déjà fait ou passé le reste.
 */
export const MODULE_TASK_KEYS = ['category', 'supplier', 'purchase', 'order', 'stock', 'finance', 'hr', 'appointment', 'project', 'shipment', 'objective', 'report'] as const;
export type ModuleTaskKey = (typeof MODULE_TASK_KEYS)[number];
/** Tâche d'un module ERP (ou étape d'origine) : sa clé est fixe. */
export type CoreTaskKey = StepKey | ModuleTaskKey;
/** Tâche d'un module du métier : « sector: » puis la clé du module dans le jeu de modules du secteur (ex. sector:bookings). */
export type SectorTaskKey = `sector:${string}`;
export type TaskKey = CoreTaskKey | SectorTaskKey;

const SECTOR_TASK_KEY = /^sector:[a-z][a-z0-9_]{0,39}$/;
export const isCoreTaskKey = (v: unknown): v is CoreTaskKey => isStepKey(v) || (typeof v === 'string' && (MODULE_TASK_KEYS as readonly string[]).includes(v));
export const isSectorTaskKey = (v: unknown): v is SectorTaskKey => typeof v === 'string' && SECTOR_TASK_KEY.test(v);
export const isTaskKey = (v: unknown): v is TaskKey => isCoreTaskKey(v) || isSectorTaskKey(v);
export const sectorTaskKey = (moduleKey: string): SectorTaskKey => `sector:${moduleKey}`;
/** Nombre maximal de tâches gardées dans `reached` et dans `checked` (les clés possibles sont bien moins nombreuses). */
export const MAX_TASK_MARKS = 200;

/** Ce que la personne a déjà vu ou fait. Les dates sont des chaînes ISO 8601 (ce que renvoie la colonne jsonb). */
export interface OnboardingState {
  /** Visite guidée terminée ou passée : elle ne s'ouvre plus toute seule (on peut la revoir depuis « Guides et aide »). */
  welcomeSeenAt?: string;
  /** Guide de démarrage masqué du tableau de bord par le propriétaire. */
  checklistHiddenAt?: string;
  /** Messages de bienvenue déjà déposés dans la cloche (jamais deux fois). */
  messagesAt?: string;
  /** Astuces de page déjà lues (clé de la page : clients, products…). */
  tips?: string[];
  /** Astuces de page désactivées. */
  tipsOff?: boolean;
  /** Tâches constatées au moins une fois (données de la société, ou première conversation avec l'assistant IA) : elles restent faites. */
  reached?: TaskKey[];
  /** Tâches passées à la main (« Passer »). */
  checked?: TaskKey[];
  /** Compte ouvert avant l'arrivée de l'accueil : rien ne s'ouvre tout seul. */
  legacy?: boolean;
}

/** Réponse de la base pour les étapes encore ouvertes (true = constatée dans les données de la société). */
export type CompanyFacts = Partial<Record<StepKey, boolean>>;

export interface ChecklistStep {
  key: StepKey;
  done: boolean;
  /** Cochée à la main, sans trace dans les données. */
  manual: boolean;
}

export interface Checklist {
  hidden: boolean;
  steps: ChecklistStep[];
  done: number;
  total: number;
  completed: boolean;
}

/** Clé d'astuce de page : minuscules, chiffres et tirets (ex. « clients », « pos-sessions »). */
const TIP_KEY = /^[a-z][a-z0-9-]{0,39}$/;
export const MAX_TIPS = 200;

const uniq = <T>(list: T[]) => Array.from(new Set(list));

/** Lit l'état enregistré en ne gardant que des valeurs bien formées (une colonne jsonb peut contenir n'importe quoi). */
export function readState(raw: unknown): OnboardingState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const r = raw as Record<string, unknown>;
  const date = (v: unknown) => (typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : undefined);
  const state: OnboardingState = {};
  const welcomeSeenAt = date(r.welcomeSeenAt);
  const checklistHiddenAt = date(r.checklistHiddenAt);
  const messagesAt = date(r.messagesAt);
  if (welcomeSeenAt) state.welcomeSeenAt = welcomeSeenAt;
  if (checklistHiddenAt) state.checklistHiddenAt = checklistHiddenAt;
  if (messagesAt) state.messagesAt = messagesAt;
  if (Array.isArray(r.tips)) state.tips = uniq(r.tips.filter((k): k is string => typeof k === 'string' && TIP_KEY.test(k))).slice(-MAX_TIPS);
  if (r.tipsOff === true) state.tipsOff = true;
  // Les deux familles de clés sont gardées (étapes d'origine ET tâches du guide dynamique) : un ancien écran qui modifie l'état
  // ne fait pas perdre au nouveau ce qui est déjà fait, et inversement.
  if (Array.isArray(r.reached)) state.reached = uniq(r.reached.filter(isTaskKey)).slice(-MAX_TASK_MARKS);
  if (Array.isArray(r.checked)) state.checked = uniq(r.checked.filter(isTaskKey)).slice(-MAX_TASK_MARKS);
  if (r.legacy === true) state.legacy = true;
  return state;
}

/** Étapes proposées à la société selon les modules qu'elle a ouverts (tous gratuits). */
export function availableSteps(modules: Record<string, boolean> | null | undefined): StepKey[] {
  const on = (key: string) => isModuleEnabled(modules, key);
  const steps: StepKey[] = ['avatar', 'company'];
  if (on('clients')) steps.push('client');
  if (on('products')) steps.push('product');
  // La première pièce commerciale ; sans « Factures & devis », la première vente (caisse ou page Ventes).
  if (on('invoices')) steps.push('document');
  else if (on('pos') || on('sales')) steps.push('sale');
  if (on('ai')) steps.push('ai');
  return steps;
}

/** Étapes dont il faut encore interroger la base (ni constatées, ni cochées). */
export function pendingSteps(state: OnboardingState, modules: Record<string, boolean> | null | undefined): StepKey[] {
  const known = new Set<TaskKey>([...(state.reached || []), ...(state.checked || [])]);
  return availableSteps(modules).filter((key) => !known.has(key));
}

/** Étapes que la base vient de constater pour la première fois (à garder dans `reached`). */
export function newlyReached(state: OnboardingState, facts: CompanyFacts): StepKey[] {
  const reached = new Set(state.reached || []);
  return STEP_KEYS.filter((key) => facts[key] === true && !reached.has(key));
}

/** Guide de démarrage du propriétaire : chaque étape est faite d'après les données, ou cochée à la main. */
export function buildChecklist(state: OnboardingState, facts: CompanyFacts, modules: Record<string, boolean> | null | undefined): Checklist {
  const reached = new Set(state.reached || []);
  const checked = new Set(state.checked || []);
  const steps = availableSteps(modules).map((key) => {
    const inData = facts[key] === true || reached.has(key);
    return { key, done: inData || checked.has(key), manual: !inData && checked.has(key) };
  });
  const done = steps.filter((s) => s.done).length;
  return { hidden: !!state.checklistHiddenAt, steps, done, total: steps.length, completed: done === steps.length };
}

// ───────────── Modifications demandées par le navigateur ─────────────

export interface OnboardingPatch {
  /** La visite guidée a été terminée ou passée. */
  welcomeSeen?: true;
  /** Masquer (true) ou réafficher (false) le guide de démarrage. */
  checklistHidden?: boolean;
  /** Astuce de page lue. */
  tipSeen?: string;
  /** Désactiver (true) ou réactiver (false) les astuces de page. */
  tipsOff?: boolean;
  /** Réafficher toutes les astuces déjà lues. */
  tipsReset?: true;
  /** Cocher ou décocher une étape (ou une tâche du guide dynamique) à la main. */
  check?: TaskKey;
  uncheck?: TaskKey;
  /**
   * Première conversation avec l'assistant IA : l'historique est gardé par le navigateur, c'est donc lui qui la signale.
   * L'étape est alors faite (et non « passée »).
   */
  aiUsed?: true;
}

/** Champs réservés au propriétaire : le guide de démarrage est celui de la société. */
export const OWNER_ONLY_FIELDS: Array<keyof OnboardingPatch> = ['checklistHidden', 'check', 'uncheck', 'aiUsed'];

/**
 * Ne garde de la requête que les champs connus et bien formés (`ownerOnly` = false : sans les champs du propriétaire).
 * Renvoie null si rien d'utilisable n'a été envoyé (le contrôleur répond alors 400).
 */
export function cleanPatch(body: unknown, opts: { owner?: boolean } = {}): OnboardingPatch | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const patch: OnboardingPatch = {};
  if (b.welcomeSeen === true) patch.welcomeSeen = true;
  if (typeof b.checklistHidden === 'boolean') patch.checklistHidden = b.checklistHidden;
  if (typeof b.tipSeen === 'string' && TIP_KEY.test(b.tipSeen)) patch.tipSeen = b.tipSeen;
  if (typeof b.tipsOff === 'boolean') patch.tipsOff = b.tipsOff;
  if (b.tipsReset === true) patch.tipsReset = true;
  if (isTaskKey(b.check)) patch.check = b.check;
  if (isTaskKey(b.uncheck)) patch.uncheck = b.uncheck;
  if (b.aiUsed === true) patch.aiUsed = true;
  if (opts.owner === false) for (const key of OWNER_ONLY_FIELDS) delete patch[key];
  return Object.keys(patch).length ? patch : null;
}

/** Nouvel état après une modification (l'état reçu n'est pas modifié). `now` : date ISO de la modification. */
export function applyPatch(state: OnboardingState, patch: OnboardingPatch, now: string): OnboardingState {
  const next: OnboardingState = { ...state };
  if (patch.welcomeSeen && !next.welcomeSeenAt) next.welcomeSeenAt = now;
  if (patch.checklistHidden === true && !next.checklistHiddenAt) next.checklistHiddenAt = now;
  if (patch.checklistHidden === false) delete next.checklistHiddenAt;
  if (patch.tipsReset) next.tips = [];
  if (patch.tipSeen) next.tips = uniq([...(next.tips || []), patch.tipSeen]).slice(-MAX_TIPS);
  if (patch.tipsOff === true) next.tipsOff = true;
  if (patch.tipsOff === false) delete next.tipsOff;
  if (patch.check) next.checked = uniq([...(next.checked || []), patch.check]).slice(-MAX_TASK_MARKS);
  if (patch.uncheck) next.checked = (next.checked || []).filter((k) => k !== patch.uncheck);
  if (patch.aiUsed) next.reached = uniq([...(next.reached || []), 'ai' as const]).slice(-MAX_TASK_MARKS);
  return next;
}

// ───────────── Messages de bienvenue (cloche du tableau de bord) ─────────────

export interface WelcomeMessage {
  /** Clé de déduplication (notifications.dedupeKey) : un même message n'est jamais déposé deux fois. */
  key: string;
  title: string;
  body: string;
  link: string;
}

type MessageKey = 'welcome' | 'import' | 'ai' | 'guides';

const MESSAGES: Record<OnboardingLang, Record<MessageKey, { title: string; body: string }>> = {
  fr: {
    welcome: {
      title: 'Bienvenue sur Inovexa ERP, {name} !',
      body: 'Votre espace est prêt : tous les modules sont gratuits, sans limite d’utilisateurs. Le guide de démarrage de votre tableau de bord vous accompagne pas à pas.',
    },
    import: {
      title: 'Astuce : importez vos clients et vos produits',
      body: 'Vous avez déjà un fichier Excel ou CSV ? Le bouton « Importer » des pages Clients et Produits affiche un aperçu avant d’enregistrer.',
    },
    ai: {
      title: 'Essayez l’assistant IA',
      body: 'Demandez par exemple « Quel est mon chiffre d’affaires ce mois-ci ? » : il répond à partir des données de votre société.',
    },
    guides: {
      title: 'Des guides pas à pas pour chaque module',
      body: 'Factures, stock, caisse, paie… Retrouvez-les à tout moment dans le menu « Guides et aide ».',
    },
  },
  en: {
    welcome: {
      title: 'Welcome to Inovexa ERP, {name}!',
      body: 'Your workspace is ready: every module is free, with unlimited users. The getting-started guide on your dashboard walks you through the essentials.',
    },
    import: {
      title: 'Tip: import your clients and products',
      body: 'Already have an Excel or CSV file? The “Import” button on the Clients and Products pages shows a preview before saving.',
    },
    ai: {
      title: 'Try the AI assistant',
      body: 'Ask, for example, “What is my revenue this month?” — it answers from your company’s data.',
    },
    guides: {
      title: 'Step-by-step guides for every module',
      body: 'Invoices, inventory, checkout, payroll… Find them anytime in the “Guides & help” menu.',
    },
  },
  es: {
    welcome: {
      title: 'Le damos la bienvenida a Inovexa ERP, {name}',
      body: 'Su espacio está listo: todos los módulos son gratuitos, con usuarios ilimitados. La guía de inicio de su panel le acompaña paso a paso.',
    },
    import: {
      title: 'Consejo: importe sus clientes y productos',
      body: '¿Ya tiene un archivo Excel o CSV? El botón «Importar» de las páginas Clientes y Productos muestra una vista previa antes de guardar.',
    },
    ai: {
      title: 'Pruebe el asistente IA',
      body: 'Pregunte, por ejemplo, «¿Cuál es mi facturación este mes?»: responde a partir de los datos de su empresa.',
    },
    guides: {
      title: 'Guías paso a paso para cada módulo',
      body: 'Facturas, inventario, caja, nóminas… Encuéntrelas en cualquier momento en el menú «Guías y ayuda».',
    },
  },
};

/** Langue des messages : la première valeur reconnue (langue de l'écran, puis celle du compte), sinon le français. */
export function pickLang(...candidates: unknown[]): OnboardingLang {
  for (const c of candidates) {
    const v = String(c ?? '').trim().toLowerCase().slice(0, 2);
    if ((ONBOARDING_LANGS as readonly string[]).includes(v)) return v as OnboardingLang;
  }
  return 'fr';
}

/** Nom affiché dans le message d'accueil : une ligne, sans espaces superflus, 60 caractères au plus. */
function displayName(name: unknown): string {
  return String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

/**
 * Messages déposés dans la cloche à la première ouverture, du plus important au moins important. Seuls ceux des modules
 * ouverts par la société sont proposés (importer clients et produits, assistant IA).
 */
export function welcomeMessages(lang: OnboardingLang, opts: { name?: string | null; modules?: Record<string, boolean> | null }): WelcomeMessage[] {
  const texts = MESSAGES[lang] || MESSAGES.fr;
  const on = (key: string) => isModuleEnabled(opts.modules, key);
  const name = displayName(opts.name);
  // Fonction de remplacement : un nom qui contient « $& » ou « $1 » reste écrit tel quel.
  const title = name ? texts.welcome.title.replace('{name}', () => name) : texts.welcome.title.replace(/,? \{name\}/, '');
  const out: WelcomeMessage[] = [{ key: 'welcome:hello', title: title.slice(0, 200), body: texts.welcome.body, link: '/dashboard' }];
  if (on('clients') || on('products')) out.push({ key: 'welcome:import', ...texts.import, link: on('clients') ? '/dashboard/guides#clients' : '/dashboard/guides#products' });
  if (on('ai')) out.push({ key: 'welcome:ai', ...texts.ai, link: '/dashboard/guides#ai' });
  out.push({ key: 'welcome:guides', ...texts.guides, link: '/dashboard/guides' });
  return out;
}
