// Classes communes aux blocs du tableau de bord unique (page /dashboard). Tailwind ne lit que `components/dashboard/*` (voir tailwind.config.js) :
// ce fichier est dans le dossier, ses classes sont donc bien générées.

/** Titre d'un grand bloc de la page (Vue d'ensemble, Actions rapides, Activité, Indicateurs de vos modules) : même taille et même couleur partout. */
export const SECTION_TITLE = "m-0 text-[15px] font-bold text-[var(--theme-text)]";

/** Ligne de précision sous un titre de bloc. */
export const SECTION_HINT = "m-0 mt-0.5 text-xs text-[var(--theme-text-secondary)]";

/** Anneau de focus au clavier (même rendu pour toutes les commandes de la page). */
export const FOCUS_RING = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)]";

/** Anneau de focus à l'intérieur de l'élément (une tuile collée à ses voisines ne laisse pas de place à un anneau extérieur). */
export const FOCUS_RING_INSET = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--theme-primary)]";

/**
 * Marge de défilement d'un bloc qu'on atteint par une ancre (pastille de la barre de navigation, « /dashboard#metier ») : la barre collée
 * en haut de l'écran ne doit pas recouvrir son titre.
 */
export const SCROLL_MARGIN = "scroll-mt-[72px]";

/** Ombre légère d'une carte au repos, et plus marquée au survol. */
export const CARD_SHADOW = "shadow-[0_1px_2px_rgba(16,24,40,.04)]";
