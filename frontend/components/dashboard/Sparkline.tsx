"use client";
import React from "react";
import { TONE_COLOR } from "@/lib/homeCharts";
import { sparkShape } from "@/lib/homeLayout";
import type { HomeKpiTone } from "@/lib/homeOverview";

// Courbe d'un chiffre clé sur les six derniers mois (HTML + SVG, sans bibliothèque). Elle illustre le chiffre, elle ne le remplace pas :
// elle est cachée aux lecteurs d'écran (le chiffre et son évolution disent déjà tout), et la valeur exacte de chaque mois est dans le
// graphique du module, plus bas dans la page.

const WIDTH = 120;
const HEIGHT = 32;

/** Couleur de la courbe : celle du chiffre (variables du thème, jamais une couleur en dur : le trait suit le thème clair ou sombre). */
const STROKE: Record<HomeKpiTone, string> = {
  good: TONE_COLOR.good,
  bad: TONE_COLOR.bad,
  warn: TONE_COLOR.warn,
  info: "var(--theme-primary, #4f46e5)",
};

const strokeStyle = (color: string): React.CSSProperties => ({ stroke: color });
const fillStyle = (color: string): React.CSSProperties => ({ fill: color });

export default function Sparkline({ values, tone }: { values: number[]; tone: HomeKpiTone }) {
  const shape = sparkShape(values, WIDTH, HEIGHT);
  if (!shape) return null;
  const color = STROKE[tone];
  return (
    <svg data-spark viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" focusable="false" className="block h-8 w-full">
      <path d={shape.area} fillOpacity={0.12} strokeWidth={0} style={fillStyle(color)} />
      <path d={shape.line} fill="none" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={strokeStyle(color)} />
    </svg>
  );
}
