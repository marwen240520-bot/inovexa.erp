// components/home/orbit.ts
// Orbite du premier écran de l'accueil : UNE icône par secteur d'activité (les 19 éditions d'Inovexa ERP), posées sur l'image
// de fond autour du portable. Le nom du secteur s'affiche au survol et l'icône mène à la fiche de l'édition (page Produits).
//
// Les positions sont exprimées en pixels de l'image de fond (1672 × 941) ; la couche .hp-orbit-box de HomePage reproduit le cadrage
// « object-fit: cover » de l'image, si bien que les icônes restent collées au portable quelle que soit la taille de l'écran.
// Géométrie : deux arcs centrés sur (1300 ; 625) — 9 icônes sur l'arc intérieur (rayon 360, pas de 70,4 px) et 10 sur l'arc
// extérieur (rayon 455, pas de 80,9 px) — la même que l'ancienne orbite des modules : le pas angulaire est conservé, la rangée
// est centrée dans l'arc. Les coordonnées sont écrites en dur (et non calculées) pour que le serveur et le navigateur
// produisent exactement le même HTML ; tests/orbit.test.ts vérifie qu'elles restent sur leurs arcs et qu'aucun secteur ne manque.

export const ORBIT_IMG_W = 1672;
export const ORBIT_IMG_H = 941;

export interface OrbitItem { code: string; x: number; y: number }

/** Arc intérieur puis arc extérieur, de gauche à droite, dans l'ordre du catalogue des éditions (lib/editions.ts). */
export const ORBIT_ITEMS: readonly OrbitItem[] = [
  // Arc intérieur (rayon 360)
  { code: "commerce", x: 1018.7, y: 400.3 },
  { code: "wholesale", x: 1067.8, y: 349.9 },
  { code: "ecommerce", x: 1125.8, y: 310.0 },
  { code: "automotive", x: 1190.4, y: 282.1 },
  { code: "manufacturing", x: 1259.2, y: 267.3 },
  { code: "textile", x: 1329.6, y: 266.2 },
  { code: "agrifood", x: 1398.9, y: 278.8 },
  { code: "construction", x: 1464.4, y: 304.7 },
  { code: "energy", x: 1523.6, y: 342.8 },
  // Arc extérieur (rayon 455)
  { code: "healthcare", x: 941.9, y: 344.2 },
  { code: "beauty", x: 997.3, y: 285.3 },
  { code: "restaurant", x: 1062.3, y: 237.0 },
  { code: "hospitality", x: 1134.7, y: 201.1 },
  { code: "education", x: 1212.4, y: 178.5 },
  { code: "services", x: 1292.9, y: 170.1 },
  { code: "realestate", x: 1373.5, y: 176.0 },
  { code: "nonprofit", x: 1451.9, y: 196.1 },
  { code: "logistics", x: 1525.4, y: 229.8 },
  { code: "other", x: 1591.9, y: 275.9 },
];

/** À partir de cette abscisse, l'info-bulle s'ouvre vers la gauche pour ne pas sortir de l'écran. */
export const ORBIT_END_X = 1590;

/** Centre et rayons des deux arcs (utilisés par les tests et par le tracé des lignes dans HomePage). */
export const ORBIT_CENTER = { x: 1300, y: 625 } as const;
export const ORBIT_INNER_RADIUS = 360;
export const ORBIT_OUTER_RADIUS = 455;
