"use client";
// components/ui/Nero.tsx
// Nero, la mascotte (voir lib/nero.ts). Trois briques :
//  - <Nero pose size /> : le personnage en entier, dans l'une de ses 5 poses (hauteur = size, la largeur suit) ;
//    pour les fonds sombres ou colorés (le volet violet de l'écran d'accueil) ;
//  - <NeroBadge pose size /> : Nero devant une pastille de la couleur du thème, la tête et les antennes dépassent.
//    Nero est blanc et lavande : sur une carte blanche il se perd sans cette pastille. C'est la brique des cartes, des
//    panneaux et des en-têtes ;
//  - <NeroAvatar size /> : la pastille ronde (tête et épaules) qui remplace l'ancienne icône de l'assistant IA.
// Les images sont décoratives par défaut (alt vide) : le texte voisin ou le libellé du bouton porte le sens.
import React, { type CSSProperties } from "react";
import { NERO_AVATAR, NERO_FACE, NERO_FACE_BELOW, NERO_POSES, NERO_POSE_RATIO, type NeroPose } from "@/lib/nero";

interface NeroProps {
  pose?: NeroPose;
  /** Hauteur affichée, en px. */
  size?: number;
  /** Texte alternatif ; vide = image décorative. */
  alt?: string;
  className?: string;
  style?: CSSProperties;
  /** Image sous la ligne de flottaison : chargée à l'approche de l'écran. */
  lazy?: boolean;
  /** « low » : un décor ne passe pas devant les images du premier écran. */
  fetchPriority?: "high" | "low" | "auto";
}

/** Nero en entier. */
export function Nero({ pose = "idle", size = 96, alt = "", className, style, lazy, fetchPriority }: NeroProps) {
  return (
    <img
      src={NERO_POSES[pose]}
      alt={alt}
      width={Math.round(size * NERO_POSE_RATIO)}
      height={size}
      draggable={false}
      decoding="async"
      loading={lazy ? "lazy" : undefined}
      fetchPriority={fetchPriority}
      className={className}
      style={{ display: "block", flexShrink: 0, width: "auto", height: size, maxWidth: "none", userSelect: "none", ...style }}
    />
  );
}

/** Part de la hauteur de la pastille dont Nero dépasse au-dessus (antennes et haut de la tête). */
const BADGE_POP = 0.14;

interface NeroBadgeProps extends NeroProps {
  /** Diamètre de la pastille, en px (la boîte occupe un peu plus de hauteur : Nero dépasse au-dessus). */
  size?: number;
}

/** Nero devant une pastille aux couleurs du thème. La boîte (size × size·1,14) englobe ce qui dépasse : aucune marge à prévoir. */
export function NeroBadge({ pose = "idle", size = 64, alt = "", className, style, lazy, fetchPriority }: NeroBadgeProps) {
  const height = Math.round(size * (1 + BADGE_POP));
  const image = Math.round(size * 1.3);
  return (
    <span
      className={className}
      style={{ position: "relative", display: "block", flexShrink: 0, width: size, height, ...style }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute", insetInline: 0, bottom: 0, height: size, borderRadius: "50%",
          background: "radial-gradient(circle at 50% 30%, rgba(var(--theme-primary-rgb, 79, 70, 229), .22) 0%, rgba(var(--theme-primary-rgb, 79, 70, 229), .09) 75%)",
          boxShadow: "inset 0 0 0 1px rgba(var(--theme-primary-rgb, 79, 70, 229), .14)",
        }}
      />
      <img
        src={NERO_POSES[pose]}
        alt={alt}
        width={Math.round(image * NERO_POSE_RATIO)}
        height={image}
        draggable={false}
        decoding="async"
        loading={lazy ? "lazy" : undefined}
        fetchPriority={fetchPriority}
        style={{
          position: "absolute", left: "50%", bottom: -Math.round(size * 0.03), height: image, width: "auto", maxWidth: "none",
          transform: "translateX(-50%)", userSelect: "none", filter: "drop-shadow(0 3px 4px rgba(60, 24, 130, .22))",
        }}
      />
    </span>
  );
}

interface NeroAvatarProps {
  /** Diamètre, en px. */
  size?: number;
  /** Fond du rond : le dégradé du thème par défaut. */
  background?: string;
  /** Force le visage serré (true) ou la tête entière (false) ; sinon selon la taille. */
  tight?: boolean;
  alt?: string;
  className?: string;
  style?: CSSProperties;
}

/** Pastille ronde de Nero : tête et épaules sur le dégradé de la couleur du thème. */
export function NeroAvatar({ size = 36, background, tight, alt = "", className, style }: NeroAvatarProps) {
  const face = tight ?? size < NERO_FACE_BELOW;
  return (
    <span
      className={className}
      style={{
        display: "inline-flex", flexShrink: 0, width: size, height: size, borderRadius: "50%", overflow: "hidden",
        background: background ?? "var(--theme-gradient, linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%))",
        ...style,
      }}
    >
      <img
        src={face ? NERO_FACE : NERO_AVATAR}
        alt={alt}
        width={size}
        height={size}
        draggable={false}
        style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", userSelect: "none" }}
      />
    </span>
  );
}
