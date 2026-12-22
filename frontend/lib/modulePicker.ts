// lib/modulePicker.ts
// Logique PURE du sélecteur de modules : l'étape « Modules » de l'assistant de configuration (/setup) et la page Paramètres › Modules
// (/dashboard/modules) montrent les mêmes groupes, avec les mêmes règles de sélection. Aucun accès au navigateur ni à React : testée
// par tests/module-picker.test.ts. L'affichage est dans components/modules/ModulePicker.tsx.
import { MODULE_GROUPS, MODULE_INFO, pick, type CatalogModule } from "@/lib/catalog";
import { moduleLabel } from "@/lib/sectorLabels";

/** Modules toujours ouverts (mêmes clés que CORE_MODULES côté serveur) : ils ne se choisissent pas. */
export const CORE_MODULE_KEYS = ["dashboard", "profile", "settings"] as const;
export const isCoreModule = (key: string): boolean => (CORE_MODULE_KEYS as readonly string[]).includes(key);

/** Un groupe de modules à choisir, avec son nom déjà traduit. */
export interface PickerGroup {
  id: string;
  label: string;
  keys: string[];
}

export interface PickerLayout {
  groups: PickerGroup[];
  /** Modules absents du catalogue (jamais vu en pratique) : affichés à la suite, sans groupe. */
  others: string[];
}

/** Tous les modules que l'on peut choisir, dans l'ordre des groupes du catalogue (donc de la barre latérale), sans les modules de base. */
export function selectableModules(): string[] {
  const keys: string[] = [];
  for (const group of MODULE_GROUPS) {
    for (const key of group.modules) if (!isCoreModule(key) && !keys.includes(key)) keys.push(key);
  }
  return keys;
}

/**
 * Répartit les modules proposés en groupes (ceux de la barre latérale). Un groupe sans module disponible n'est pas montré ; les modules de
 * base n'y figurent jamais ; l'ordre des groupes et des modules est celui du catalogue, quel que soit l'ordre de `available`.
 */
export function pickerLayout(available: readonly string[], language: string): PickerLayout {
  const have = new Set(available.filter((key) => !isCoreModule(key)));
  const groups: PickerGroup[] = [];
  for (const group of MODULE_GROUPS) {
    const keys = group.modules.filter((key) => have.has(key)) as string[];
    if (keys.length) groups.push({ id: group.id, label: pick(group.label, language), keys });
  }
  const placed = new Set(groups.flatMap((group) => group.keys));
  return { groups, others: Array.from(have).filter((key) => !placed.has(key)) };
}

export type GroupState = "none" | "some" | "all";

export interface GroupSummary {
  /** Modules choisis dans le groupe. */
  count: number;
  total: number;
  state: GroupState;
}

export function summarize(keys: readonly string[], selected: ReadonlySet<string>): GroupSummary {
  const count = keys.filter((key) => selected.has(key)).length;
  return { count, total: keys.length, state: count === 0 ? "none" : count === keys.length ? "all" : "some" };
}

/** Coche ou décoche un module (copie : l'état d'origine n'est pas modifié). */
export function toggleModule(selected: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(selected);
  if (next.has(key)) next.delete(key); else next.add(key);
  return next;
}

/** Coche (on) ou décoche tous les modules d'un groupe. */
export function setModules(selected: ReadonlySet<string>, keys: readonly string[], on: boolean): Set<string> {
  const next = new Set(selected);
  for (const key of keys) { if (on) next.add(key); else next.delete(key); }
  return next;
}

/** Clic sur la case d'un groupe : tout décoché ou partiel → tout cocher ; tout coché → tout décocher. */
export function toggleGroup(selected: ReadonlySet<string>, keys: readonly string[]): Set<string> {
  return setModules(selected, keys, summarize(keys, selected).state !== "all");
}

/** Modules choisis, dans l'ordre du catalogue, limités à ceux qui existent et ne sont pas de base (ce que l'on envoie au serveur). */
export function orderedSelection(selected: Iterable<string>, available: readonly string[]): string[] {
  const chosen = new Set(selected);
  const known = new Set(available.filter((key) => !isCoreModule(key)));
  const inCatalog = selectableModules().filter((key) => known.has(key) && chosen.has(key));
  const extra = Array.from(known).filter((key) => chosen.has(key) && !inCatalog.includes(key));
  return [...inCatalog, ...extra];
}

/** Modules conseillés par un secteur : ceux du secteur qui existent et ne sont pas de base (un secteur inconnu n'en conseille aucun). */
export function recommendedSelection(sectorModules: readonly string[] | null | undefined, available: readonly string[]): string[] {
  return orderedSelection(sectorModules ?? [], available);
}

/** Texte « {n} sur {total} » d'un groupe, pour la pastille de son en-tête. */
export const groupCountLabel = (summary: GroupSummary): string => `${summary.count} / ${summary.total}`;

/** Nom d'un module tel que la société le lit : les rendez-vous d'un restaurant sont des « Réservations », ses projets des « Événements »… */
export function moduleName(key: string, sector: string | null | undefined, language: string): string {
  if (key === "appointments" || key === "projects") return moduleLabel(key, sector, language);
  const info = MODULE_INFO[key as CatalogModule];
  return info ? pick(info.label, language) : key;
}

/** Description d'une ligne du sélecteur (vide pour un module inconnu du catalogue). */
export function moduleBlurb(key: string, language: string): string {
  const info = MODULE_INFO[key as CatalogModule];
  return info ? pick(info.desc, language) : "";
}
