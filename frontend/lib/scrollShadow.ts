/**
 * « Ombres de défilement » en CSS pur pour un conteneur à défilement horizontal (tableau large) : une ombre apparaît sur le bord
 * où du contenu est caché et disparaît en bout de course. Sur téléphone, où la barre de défilement est invisible, c'est l'indice
 * qu'il y a d'autres colonnes à faire défiler.
 *
 * `surface` = couleur de fond du conteneur : les dégradés « local » (qui suivent le contenu) la reprennent pour masquer l'ombre
 * quand on est au bord ; ceux en « scroll » (fixes) dessinent l'ombre elle-même. Technique « scrolling shadows » de Lea Verou.
 */
import type { CSSProperties } from "react";

export function scrollShadowStyle(surface: string): CSSProperties {
  const shadow = "rgba(127,127,127,.38)"; // gris moyen : visible sur fond clair comme sur fond sombre
  return {
    overflowX: "auto",
    WebkitOverflowScrolling: "touch",
    background: [
      `linear-gradient(to right, ${surface} 30%, transparent) 0 0 / 40px 100% no-repeat local`,
      `linear-gradient(to left, ${surface} 30%, transparent) 100% 0 / 40px 100% no-repeat local`,
      `radial-gradient(farthest-side at 0 50%, ${shadow}, transparent) 0 0 / 14px 100% no-repeat scroll`,
      `radial-gradient(farthest-side at 100% 50%, ${shadow}, transparent) 100% 0 / 14px 100% no-repeat scroll`,
      surface,
    ].join(", "),
  };
}
