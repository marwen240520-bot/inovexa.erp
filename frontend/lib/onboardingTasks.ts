// lib/onboardingTasks.ts
// Guide « Bien démarrer avec Inovexa ERP » 100 % dynamique : ce que le navigateur sait faire d'une tâche choisie par le serveur
// (GET /onboarding?v=2) — la page où elle se fait, son guide, ses textes dans la langue de l'écran. Règles PURES (aucun React, aucun
// accès au réseau), testées dans tests/onboarding-tasks.test.ts. Le serveur décide QUELLES tâches (d'après les modules ouverts, sinon
// d'après les modules du métier) ; ici on les affiche — et une clé inconnue (serveur plus récent que l'écran) est simplement ignorée.
import type { GuideKey, OnboardingTexts } from "./onboardingTexts";

/** Étapes d'origine (liste sans v=2, ou ancien serveur). */
export type StepKey = "avatar" | "company" | "client" | "product" | "document" | "sale" | "ai";
/** Tâches des autres modules ERP ouverts. */
export type ModuleTaskKey = "category" | "supplier" | "purchase" | "order" | "stock" | "finance" | "hr" | "appointment" | "project" | "shipment" | "objective" | "report";
export type CoreTaskKey = StepKey | ModuleTaskKey;
/** Tâche d'un module du métier : « sector: » puis la clé du module dans le jeu de modules du secteur (ex. sector:bookings). */
export type SectorTaskKey = `sector:${string}`;
export type TaskKey = CoreTaskKey | SectorTaskKey;

export const STEP_KEYS: readonly StepKey[] = ["avatar", "company", "client", "product", "document", "sale", "ai"];
export const MODULE_TASK_KEYS: readonly ModuleTaskKey[] = ["category", "supplier", "purchase", "order", "stock", "finance", "hr", "appointment", "project", "shipment", "objective", "report"];

const SECTOR_TASK_KEY = /^sector:([a-z][a-z0-9_]{0,39})$/;
export const isCoreTaskKey = (v: unknown): v is CoreTaskKey => typeof v === "string" && ((STEP_KEYS as readonly string[]).includes(v) || (MODULE_TASK_KEYS as readonly string[]).includes(v));
export const isSectorTaskKey = (v: unknown): v is SectorTaskKey => typeof v === "string" && SECTOR_TASK_KEY.test(v);
export const isTaskKey = (v: unknown): v is TaskKey => isCoreTaskKey(v) || isSectorTaskKey(v);
/** Clé du module du métier d'une tâche « sector:<module> ». */
export const sectorModuleOf = (key: string): string | null => SECTOR_TASK_KEY.exec(key)?.[1] ?? null;

/** Texte dans les trois langues de l'interface (les modules du métier arrivent ainsi du serveur). */
export type Localized = { fr: string; en: string; es: string };
const localized = (text: Localized | undefined | null, lang: string): string => (text ? text[lang as keyof Localized] || text.fr || "" : "");

/** Ce que le navigateur reçoit d'une tâche du guide. */
export interface TaskLike {
  key: string;
  /** Tâche d'un module du métier : son nom (pluriel) et un enregistrement (singulier), dans les trois langues. */
  label?: Localized;
  one?: Localized;
}

export interface TaskTarget {
  href: string;
  /** Guide pas à pas du module ; aucun pour une tâche d'un module du métier (le bouton « Voir le guide » disparaît). */
  guide: GuideKey | null;
}

/**
 * Page où se fait la tâche, et guide qui l'explique. `posOpen` : le module Caisse est ouvert (la première vente se fait alors à la caisse).
 * Une clé inconnue : null (rien à afficher).
 */
export function taskTarget(key: string, posOpen: boolean): TaskTarget | null {
  switch (key) {
    case "avatar": return { href: "/dashboard/profile", guide: "profile" };
    case "company": return { href: "/dashboard/company", guide: "company" };
    case "client": return { href: "/dashboard/clients", guide: "clients" };
    case "product": return { href: "/dashboard/products", guide: "products" };
    case "document": return { href: "/dashboard/documents/new?type=quote", guide: "sales" };
    case "sale": return posOpen ? { href: "/dashboard/pos", guide: "pos" } : { href: "/dashboard/sales", guide: "sales" };
    case "ai": return { href: "/dashboard/ai/chat", guide: "ai" };
    case "category": return { href: "/dashboard/categories", guide: "products" };
    case "supplier": return { href: "/dashboard/suppliers", guide: "purchases" };
    case "purchase": return { href: "/dashboard/purchases", guide: "purchases" };
    case "order": return { href: "/dashboard/orders", guide: "sales" };
    case "stock": return { href: "/dashboard/stock", guide: "stock" };
    case "finance": return { href: "/dashboard/finance/expenses", guide: "finance" };
    case "hr": return { href: "/dashboard/hr", guide: "hr" };
    case "appointment": return { href: "/dashboard/appointments", guide: "appointments" };
    case "project": return { href: "/dashboard/projects", guide: "projects" };
    case "shipment": return { href: "/dashboard/logistics/shipments", guide: "logistics" };
    case "objective": return { href: "/dashboard/objectives", guide: "reports" };
    case "report": return { href: "/dashboard/reports/generate", guide: "reports" };
    default: {
      const moduleKey = sectorModuleOf(key);
      return moduleKey ? { href: `/dashboard/sector/${moduleKey}`, guide: null } : null;
    }
  }
}

export interface TaskTexts {
  title: string;
  text: string;
  action: string;
}

/** Remplace {cle} par sa valeur (une valeur qui contient « $& » reste écrite telle quelle). */
const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, k) => (values[k] === undefined ? `{${k}}` : values[k]));

/**
 * Textes d'une tâche dans la langue de l'écran : ceux de l'étape ou du module ERP, ou le modèle des modules du métier rempli avec le nom
 * du module et de ses enregistrements (donnés par le serveur). Une clé inconnue : null.
 */
export function taskTexts(task: TaskLike, checklist: OnboardingTexts["checklist"], lang: string): TaskTexts | null {
  const known = (checklist.steps as Record<string, TaskTexts | undefined>)[task.key];
  if (known && isCoreTaskKey(task.key)) return known;
  if (!isSectorTaskKey(task.key)) return null;
  const label = localized(task.label, lang) || sectorModuleOf(task.key) || "";
  const one = localized(task.one, lang) || label;
  const values = { label, one };
  return { title: fill(checklist.sector.title, values), text: fill(checklist.sector.text, values), action: fill(checklist.sector.action, values) };
}

export type TaskSource = "modules" | "mixed" | "sector";

/** Phrase sous le titre du guide : d'où viennent les tâches (le serveur le dit) ; sans cette indication, la phrase d'origine. */
export function checklistSubtitle(checklist: OnboardingTexts["checklist"], source: string | undefined): string {
  return source === "modules" || source === "mixed" || source === "sector" ? checklist.sources[source] : checklist.subtitle;
}
