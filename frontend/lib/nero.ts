// lib/nero.ts
// Nero, la mascotte d'Inovexa : l'assistant IA et le guide de l'application (visite guidée, guides des pages).
// UN SEUL endroit pour son nom et ses images. Pour renommer le personnage, changer NERO_NAME : les textes qui le
// citent (onboardingTexts.ts, AssistantChat.tsx, …) lisent cette constante.
//
// Images : /public/images/nero/ (WebP à fond transparent, ombre au sol retirée).
//  - 5 poses « corps entier », toutes sur le même cadrage : Nero garde la même taille d'une pose à l'autre ;
//  - un avatar rond (tête et épaules) pour les boutons et les en-têtes, et un visage plus serré pour les très petites tailles.

export const NERO_NAME = "Nero";

export type NeroPose =
  | "idle"      // accueil : sourire neutre, bras le long du corps
  | "wave"      // salut : il fait coucou
  | "success"   // réussite : bras levés, confettis, coche verte
  | "thinking"  // analyse : il touche le bouton lumineux de l'IA
  | "alert";    // alerte : surpris, triangle d'avertissement

const BASE = "/images/nero";

export const NERO_POSES: Record<NeroPose, string> = {
  idle: `${BASE}/nero-idle.webp`,
  wave: `${BASE}/nero-wave.webp`,
  success: `${BASE}/nero-success.webp`,
  thinking: `${BASE}/nero-thinking.webp`,
  alert: `${BASE}/nero-alert.webp`,
};

/** Avatar rond (192 px) : boutons, en-têtes, pastilles de 28 px et plus. */
export const NERO_AVATAR = `${BASE}/nero-avatar.webp`;
/** Visage serré (96 px) : très petites tailles (menu latéral, barre du bas), où la tête entière devient illisible. */
export const NERO_FACE = `${BASE}/nero-face.webp`;

/** Largeur / hauteur des poses (400 × 415 px) : la largeur suit la hauteur demandée. */
export const NERO_POSE_RATIO = 400 / 415;

/** En dessous de cette taille (px), l'avatar passe automatiquement au visage serré. */
export const NERO_FACE_BELOW = 30;
