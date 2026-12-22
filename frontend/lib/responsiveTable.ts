// lib/responsiveTable.ts
// Logique PURE de la transformation « tableau large → cartes » sur téléphone (aucun accès au DOM : testée par tests/responsive-table.test.ts).
// La partie qui lit et écrit la page est components/ui/ResponsiveTables.tsx ; les règles d'affichage sont dans app/mobile.css.
//
// Principe : un tableau qui ne tient pas dans la largeur de l'écran (trois colonnes ou plus) devient une liste de cartes. Chaque cellule reçoit
//  - `data-label`  : le nom de sa colonne, répété dans la carte (« Quantité : 10 »),
//  - `data-m`      : son rôle dans la carte — `select` (case à cocher), `title` (première cellule utile : nom, numéro…), `actions` (boutons),
//                    `only` (cellule unique d'une ligne : « Aucune donnée »), `data` (le reste).

/** Largeur d'écran (px) en dessous de laquelle on parle de téléphone — la même que app/mobile.css. */
export const PHONE_MAX_WIDTH = 767;
export const PHONE_QUERY = `(max-width: ${PHONE_MAX_WIDTH}px)`;
/** En dessous de trois colonnes, un tableau reste un tableau (deux colonnes se lisent bien, même serrées). */
export const MIN_STACK_COLUMNS = 3;

export type CellRole = "select" | "title" | "actions" | "only" | "data";

/** Nom de colonne : espaces réduits, 60 caractères au plus (un en-tête très long ne doit pas manger la carte). */
export function normalizeLabel(text: string | null | undefined): string {
  return String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** Noms de colonnes d'un en-tête, une entrée par colonne (une cellule qui en couvre deux est répétée deux fois). */
export function expandHeaders(headers: ReadonlyArray<{ text: string; colSpan?: number }>): string[] {
  const out: string[] = [];
  for (const header of headers) {
    const span = Math.max(1, Math.min(Math.floor(header.colSpan || 1), 50));
    const label = normalizeLabel(header.text);
    for (let i = 0; i < span; i++) out.push(label);
  }
  return out;
}

/** Nom de colonne de chaque cellule d'une ligne (une cellule qui couvre toute la largeur n'a pas de nom de colonne). */
export function cellLabels(headers: ReadonlyArray<string>, cells: ReadonlyArray<{ colSpan?: number }>): string[] {
  const labels: string[] = [];
  let column = 0;
  for (const cell of cells) {
    const span = Math.max(1, Math.floor(cell.colSpan || 1));
    labels.push(span > 1 && span >= headers.length ? "" : headers[column] ?? "");
    column += span;
  }
  return labels;
}

/**
 * Nombre de lignes que prendra un nom de colonne dans la carte (il occupe 38 % de sa largeur, à 12 px : ≈ 16 caractères par ligne). La carte
 * réserve cette hauteur à la cellule, pour que le nom d'une colonne longue ne déborde pas sur la cellule suivante.
 */
export function labelLines(label: string): 1 | 2 | 3 {
  const length = label.length;
  return length <= 16 ? 1 : length <= 32 ? 2 : 3;
}

/** Colonne de boutons d'action : son en-tête s'appelle « Actions » (ou équivalent) ou reste vide. */
const ACTION_HEADER = /^(actions?|acciones|opérations?|operations?|options?|opciones)$/i;
export const isActionHeader = (label: string): boolean => label === "" || ACTION_HEADER.test(label);

export interface CellFacts {
  /** Texte de la cellule hors boutons et listes (ce qu'on lit). */
  plainText: string;
  /** La cellule contient une image ou un dessin (avatar, icône) : elle a un contenu même sans texte. */
  hasMedia: boolean;
  /** Elle contient des boutons, liens ou listes. */
  hasControls: boolean;
  /** Elle ne contient qu'une case à cocher (sélection de la ligne). */
  onlyCheckbox: boolean;
  colSpan?: number;
}

/**
 * Rôle de chaque cellule d'une ligne. La première cellule « lisible » (ni case à cocher, ni boutons) devient le titre de la carte ;
 * les boutons de la dernière colonne passent en bas ; une ligne d'une seule cellule (« Aucune vente ») reste une simple ligne centrée.
 */
export function cellRoles(cells: ReadonlyArray<CellFacts>, labels: ReadonlyArray<string>): CellRole[] {
  if (cells.length === 1) return ["only"];
  const roles: CellRole[] = cells.map((cell, index) => {
    if (cell.onlyCheckbox) return "select";
    const last = index === cells.length - 1;
    if (cell.hasControls && cell.plainText === "" && last && isActionHeader(labels[index] ?? "")) return "actions";
    return "data";
  });
  // Titre : la première cellule qui porte du texte ; à défaut (colonne d'avatars seule), la première qui porte une image.
  let title = cells.findIndex((cell, index) => roles[index] === "data" && cell.plainText !== "");
  if (title < 0) title = cells.findIndex((cell, index) => roles[index] === "data" && cell.hasMedia);
  if (title >= 0) roles[title] = "title";
  return roles;
}

export interface TableFacts {
  /** Nombre de colonnes (en-tête). */
  columns: number;
  /** Largeur naturelle du tableau et largeur dont il dispose (px). */
  width: number;
  available: number;
  /** `data-stack="off"` : la page demande que ce tableau reste un tableau (matrice, calendrier). */
  optOut?: boolean;
  /** Un en-tête porte un bouton, un lien ou un champ (tri, filtre) : il faut le garder visible. */
  interactiveHeader?: boolean;
}

/** Ce tableau doit-il devenir une liste de cartes ? Seulement s'il déborde de l'écran. */
export function shouldStack(t: TableFacts): boolean {
  if (t.optOut || t.interactiveHeader) return false;
  if (t.columns < MIN_STACK_COLUMNS) return false;
  return t.width > t.available + 1;
}
