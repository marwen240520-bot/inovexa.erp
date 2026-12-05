"use client";

import React from "react";
import PageSkeleton, { useInAppShell } from "@/components/ui/PageSkeleton";

/**
 * Taille du logo des écrans de chargement plein écran, en px.
 * C'est LA valeur à changer pour agrandir ou réduire le logo de chargement (loader de route et page d'accueil).
 * Le logo fait 256 px : jusqu'à 128 il reste net sur les écrans haute densité.
 */
export const FULLSCREEN_SPINNER_SIZE = 115;

type SpinnerProps = {
  /** Diamètre en px (défaut 44, FULLSCREEN_SPINNER_SIZE en fullScreen). */
  size?: number;
  /** Conservé pour compatibilité (non utilisé par le loader logo). */
  thickness?: number;
  /** Centre le loader dans un overlay plein écran (écrans de chargement de page). */
  fullScreen?: boolean;
  className?: string;
  style?: React.CSSProperties;
};

/**
 * Loader UNIQUE de l'application — le logo Inovexa en rotation 3D,
 * cohérent avec l'animation du logo de la page d'accueil.
 *
 * Usage :
 *   - écran de chargement de page : <Spinner fullScreen />
 *   - inline (bouton, carte)      : <Spinner size={18} />
 *
 * Dans l'interface de l'application (barre latérale visible), <Spinner fullScreen />
 * affiche un squelette du contenu à la place du logo : la mise en page ne saute plus
 * et l'utilisateur voit tout de suite la structure de la page qui arrive.
 */
export default function Spinner({
  size,
  fullScreen = false,
  className,
  style,
}: SpinnerProps) {
  const inAppShell = useInAppShell();
  const finalSize = size ?? (fullScreen ? FULLSCREEN_SPINNER_SIZE : 44);

  if (fullScreen && inAppShell) {
    return <PageSkeleton />;
  }

  const logo = (
    <span
      role="status"
      aria-label="loading"
      className={className}
      style={{
        display: "inline-block",
        width: finalSize,
        height: finalSize,
        perspective: `${finalSize * 8}px`,
        ...style,
      }}
    >
      <img
        src="/images/logo.png"
        alt=""
        aria-hidden="true"
        width={finalSize}
        height={finalSize}
        decoding="async"
        draggable={false}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          animation: "inovexa-logo-spin 1.4s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite",
          filter: "drop-shadow(0 0 12px rgba(138, 43, 226, 0.55))",
          willChange: "transform",
          userSelect: "none",
        }}
      />
    </span>
  );

  const keyframes = (
    <style
      dangerouslySetInnerHTML={{
        __html: `
      @keyframes inovexa-logo-spin {
        0%   { transform: rotateY(0deg); }
        100% { transform: rotateY(360deg); }
      }
      @media (prefers-reduced-motion: reduce) {
        [role="status"] img { animation: inovexa-logo-pulse 1.6s ease-in-out infinite !important; }
      }
      @keyframes inovexa-logo-pulse {
        0%, 100% { opacity: 0.45; }
        50%      { opacity: 1; }
      }
    `,
      }}
    />
  );

  if (fullScreen) {
    return (
      <div
        style={{
          minHeight: "100vh",
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--theme-background, var(--theme-background))",
        }}
      >
        {logo}
        {keyframes}
      </div>
    );
  }

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {logo}
      {keyframes}
    </span>
  );
}
