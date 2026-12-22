"use client";
import React from "react";
import Link from "next/link";
import {
  type DeltaTone, type HomeKpi, type HomeKpiTone, deltaTone, formatDelta, formatKpiValue, kpiDelta, pickText,
} from "@/lib/homeOverview";

const VALUE_TONE: Record<HomeKpiTone, string> = {
  good: "text-[var(--theme-success,#10b981)]",
  bad: "text-[var(--theme-danger,#ef4444)]",
  warn: "text-[#d97706]",
  info: "text-[var(--theme-text)]",
};
const DELTA_TONE: Record<DeltaTone, string> = {
  good: "text-[var(--theme-success,#10b981)]",
  bad: "text-[var(--theme-danger,#ef4444)]",
  neutral: "text-[var(--theme-text-secondary)]",
};
const ARROW = { up: "▲", down: "▼", flat: "▬" } as const;

/** Taille de la valeur : plus le texte affiché est long (« −1 621,000 DT »), plus la police diminue, pour qu'un montant tienne sur une ligne. */
const VALUE_SIZE = { md: ["text-[19px]", "text-[17px]", "text-[15px]"], lg: ["text-[26px]", "text-[21px]", "text-[18px]"] } as const;
export const valueSize = (size: "md" | "lg", value: string): string => VALUE_SIZE[size][value.length <= 10 ? 0 : value.length <= 12 ? 1 : 2];

export interface TileDelta { text: string; direction: keyof typeof ARROW; tone: DeltaTone }

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--theme-primary)]";

/**
 * Un indicateur : son nom, sa valeur et (quand elle a un sens) son évolution par rapport au mois précédent.
 * C'est un lien : il ouvre la page que l'indicateur résume (`data-kpi` : identifiant de l'indicateur, `data-href` : sa page).
 */
export default function KpiTile({ id, href, label, value, tone, delta, deltaHint, size = "md" }: {
  id: string; href: string; label: string; value: string; tone: HomeKpiTone; delta?: TileDelta | null; deltaHint?: string; size?: "md" | "lg";
}) {
  const large = size === "lg";
  return (
    <Link
      href={href}
      prefetch={false}
      data-kpi={id}
      data-href={href}
      className={`flex min-w-0 flex-col gap-0.5 rounded-xl border border-[var(--theme-border)] bg-[var(--theme-surface)] text-[var(--theme-text)] no-underline transition-colors hover:border-[var(--theme-primary)] hover:bg-[var(--theme-surface-hover)] ${FOCUS} ${large ? "px-4 py-3.5" : "px-3 py-2.5"}`}
    >
      <span className={`font-semibold leading-snug text-[var(--theme-text-secondary)] ${large ? "text-[13px]" : "text-xs"}`}>{label}</span>
      <span className={`break-words font-extrabold leading-tight ${VALUE_TONE[tone]} ${valueSize(size, value)}`}>{value}</span>
      {delta && (
        <span className={`text-[11px] font-semibold tabular-nums ${DELTA_TONE[delta.tone]}`}>
          <span aria-hidden="true" className="mr-1">{ARROW[delta.direction]}</span>{delta.text}
          {deltaHint && <span className="sr-only"> {deltaHint}</span>}
        </span>
      )}
    </Link>
  );
}

/** Contexte d'affichage commun aux indicateurs d'un écran : langue, formats, montant de la société, texte de l'évolution. */
export interface KpiContext { language: string; locale: string; money: (n: number) => string; deltaHint: string }

/** Indicateur du serveur → tuile (valeur formatée, évolution, couleur). */
export function renderKpi(k: HomeKpi, ctx: KpiContext, size: "md" | "lg" = "md") {
  const delta = kpiDelta(k);
  return (
    <KpiTile
      key={k.id}
      id={k.id}
      href={k.href}
      label={pickText(k.label, ctx.language)}
      value={formatKpiValue(k, ctx.money, ctx.locale)}
      tone={k.tone}
      delta={delta ? { text: formatDelta(delta, ctx.locale), direction: delta.direction, tone: deltaTone(k.id, delta) } : null}
      deltaHint={ctx.deltaHint}
      size={size}
    />
  );
}
