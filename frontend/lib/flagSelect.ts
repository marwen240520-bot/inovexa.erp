// lib/flagSelect.ts
// Logique pure (sans React ni navigateur) de la liste déroulante à drapeaux (components/setup/FlagSelect.tsx) : déplacement au clavier et
// recherche en tapant le début d'un nom. Séparée de l'écran pour être testée telle quelle (tests/flag-select.test.ts).

/** Texte comparable : sans accents, sans majuscules, apostrophes droites (« Éthiopie » se trouve en tapant « eth », « Côte d’Ivoire » en tapant « cote d' »). */
export const normalizeText = (text: string): string =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘`´]/g, "'").toLowerCase();

/** Durée pendant laquelle les lettres tapées se cumulent en une seule recherche (comme dans une liste native). */
export const TYPEAHEAD_MS = 700;

/** Ce qui vient d'être tapé : la lettre s'ajoute à la précédente si elle la suit de près, sinon une nouvelle recherche commence. */
export interface Typed { text: string; at: number }

export function extendTyped(previous: Typed, char: string, now: number): Typed {
  return { text: now - previous.at <= TYPEAHEAD_MS ? previous.text + char : char, at: now };
}

/** Une recherche est en cours (des lettres ont été tapées il y a peu) : un espace en fait alors partie (« costa r »), au lieu de valider. */
export const isSearching = (typed: Typed, now: number): boolean => typed.text !== "" && now - typed.at <= TYPEAHEAD_MS;

/**
 * Index de la première option dont le nom commence par ce qui a été tapé, en repartant de l'option en cours et en bouclant ; -1 si aucune.
 *  - une seule lettre, ou la même lettre répétée (« t », « tt ») : on passe à l'option SUIVANTE qui commence par cette lettre, ce qui permet de
 *    les parcourir en appuyant plusieurs fois ;
 *  - plusieurs lettres différentes (« mar ») : on cherche à partir de l'option en cours, qui reste choisie tant qu'elle convient encore.
 */
export function typeaheadIndex(labels: readonly string[], typed: string, current: number): number {
  const query = normalizeText(typed);
  if (!query || labels.length === 0) return -1;
  const repeated = [...query].every((char) => char === query[0]);
  const needle = repeated ? query[0] : query;
  const from = repeated ? current + 1 : Math.max(current, 0);
  for (let step = 0; step < labels.length; step++) {
    const index = (from + step) % labels.length;
    if (normalizeText(labels[index]).startsWith(needle)) return index;
  }
  return -1;
}

export type ListKey = "ArrowDown" | "ArrowUp" | "Home" | "End" | "PageDown" | "PageUp";
export const LIST_KEYS: readonly string[] = ["ArrowDown", "ArrowUp", "Home", "End", "PageDown", "PageUp"];

/** Nombre d'options sautées par « Page précédente » et « Page suivante ». */
export const PAGE_STEP = 10;

/** Option en surbrillance après une touche de déplacement ; les extrémités de la liste arrêtent le mouvement (pas de retour au début). */
export function stepIndex(key: ListKey, current: number, count: number): number {
  if (count <= 0) return -1;
  const last = count - 1;
  if (key === "Home") return 0;
  if (key === "End") return last;
  if (current < 0) return 0;
  const delta = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : key === "PageDown" ? PAGE_STEP : -PAGE_STEP;
  return Math.min(last, Math.max(0, current + delta));
}

/** Hauteur de la liste ouverte (trois paliers, réglés en CSS) et côté d'ouverture, selon la place libre sous et au-dessus du champ (en pixels). */
export interface Placement { up: boolean; size: "s" | "m" | "l" }

export function placeList(spaceBelow: number, spaceAbove: number): Placement {
  const sizeFor = (space: number): Placement["size"] => (space >= 340 ? "l" : space >= 260 ? "m" : "s");
  // Sous le champ tant qu'il y a de quoi voir au moins quelques options ; au-dessus seulement si c'est nettement plus spacieux.
  const up = spaceBelow < 220 && spaceAbove > spaceBelow;
  return { up, size: sizeFor(up ? spaceAbove : spaceBelow) };
}
