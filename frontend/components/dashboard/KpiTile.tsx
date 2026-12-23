"use client";
import React from "react";
import Link from "next/link";
import {
  type DeltaTone, type HomeKpi, type HomeKpiTone, deltaTone, formatDelta, formatKpiValue, kpiDelta, pickText,
} from "@/lib/homeOverview";
import Sparkline from "@/components/dashboard/Sparkline";
import { CARD_SHADOW, FOCUS_RING, FOCUS_RING_INSET } from "@/components/dashboard/styles";

const VALUE_TONE: Record<HomeKpiTone, string> = {
  good: "text-[var(--theme-success,#10b981)]",
  bad: "text-[var(--theme-danger,#ef4444)]",
  warn: "text-[#d97706]",
  info: "text-[var(--theme-text)]",
};

/** Pastille d'évolution : texte de la couleur du sens (variables du thème, contraste suffisant) sur une teinte légère de la même couleur. */
const DELTA_PILL: Record<DeltaTone, string> = {
  good: "bg-[color-mix(in_srgb,var(--theme-success,#10b981)_14%,transparent)] text-[var(--theme-success,#10b981)]",
  bad: "bg-[color-mix(in_srgb,var(--theme-danger,#ef4444)_12%,transparent)] text-[var(--theme-danger,#ef4444)]",
  neutral: "bg-[color-mix(in_srgb,var(--theme-text-secondary)_12%,transparent)] text-[var(--theme-text)]",
};
const ARROW = { up: "▲", down: "▼", flat: "▬" } as const;

/**
 * Trois présentations d'un même indicateur :
 *  - `headline` : tuile encadrée des chiffres clés du haut de page (valeur en grand, évolution, courbe sur six mois) ;
 *  - `plain`    : chiffre posé à même la carte d'un module (pas de cadre dans le cadre) ;
 *  - `row`      : ligne d'une liste (les indicateurs de la carte qu'on déplie : nom à gauche, valeur à droite).
 */
export type KpiVariant = "headline" | "plain" | "row";

/** Courbe d'un chiffre clé : ses valeurs, « pending » pendant la lecture des graphiques (place réservée), ou rien. */
export type KpiSpark = number[] | "pending" | null | undefined;

/** Taille de la valeur : plus le texte affiché est long (« −1 621,000 DT »), plus la police diminue, pour qu'un montant tienne sur une ligne. */
const VALUE_SIZE: Record<KpiVariant, readonly [string, string, string]> = {
  headline: ["text-[26px]", "text-[21px]", "text-[18px]"],
  plain: ["text-[21px]", "text-[18px]", "text-[15px]"],
  row: ["text-[13px]", "text-[13px]", "text-[13px]"],
};
export const valueSize = (variant: KpiVariant, value: string): string => VALUE_SIZE[variant][value.length <= 10 ? 0 : value.length <= 12 ? 1 : 2];

export interface TileDelta { text: string; direction: keyof typeof ARROW; tone: DeltaTone }

/**
 * Un indicateur : son nom, sa valeur et (quand elle a un sens) son évolution par rapport au mois précédent.
 * C'est un lien : il ouvre la page que l'indicateur résume (`data-kpi` : identifiant de l'indicateur, `data-href` : sa page).
 * Le nom, la valeur et l'évolution portent chacun leur attribut (`data-kpi-label`, `data-kpi-value`, `data-kpi-delta`) : les tests les lisent par là,
 * pas par leur rang dans la tuile.
 */
export default function KpiTile({ id, href, label, value, tone, delta, deltaHint, deltaShort, variant = "plain", spark, reserveDelta }: {
  id: string; href: string; label: string; value: string; tone: HomeKpiTone; delta?: TileDelta | null; deltaHint?: string; deltaShort?: string;
  variant?: KpiVariant; spark?: KpiSpark;
  /** `plain` : un autre chiffre de la même ligne a une évolution ; on garde la ligne de l'évolution pour que les valeurs restent alignées entre les chiffres. */
  reserveDelta?: boolean;
}) {
  const pill = delta ? (
    <span data-kpi-delta className={`inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-4 tabular-nums ${DELTA_PILL[delta.tone]}`}>
      <span aria-hidden="true" className="text-[9px] leading-none">{ARROW[delta.direction]}</span>{delta.text}
      {deltaHint && <span className="sr-only"> {deltaHint}</span>}
    </span>
  ) : null;
  const base = { href, prefetch: false as const, "data-kpi": id, "data-href": href };

  if (variant === "row") {
    return (
      <Link {...base} className={`flex min-h-[40px] min-w-0 items-center justify-between gap-3 border-t border-[var(--theme-border)] px-1 py-1.5 text-[var(--theme-text)] no-underline transition-colors first:border-t-0 hover:bg-[var(--theme-surface-hover)] ${FOCUS_RING_INSET}`}>
        <span data-kpi-label className="min-w-0 flex-1 text-xs leading-snug text-[var(--theme-text-secondary)]">{label}</span>
        <span className="flex shrink-0 items-center gap-2">
          <span data-kpi-value className={`font-bold tabular-nums ${VALUE_TONE[tone]} ${valueSize("row", value)}`}>{value}</span>
          {pill}
        </span>
      </Link>
    );
  }

  if (variant === "headline") {
    return (
      <Link {...base} className={`flex min-w-0 flex-col rounded-xl border border-[var(--theme-border)] bg-[var(--theme-surface)] px-4 py-3.5 text-[var(--theme-text)] no-underline ${CARD_SHADOW} transition-[border-color,box-shadow] hover:border-[var(--theme-primary)] hover:shadow-[0_6px_18px_-8px_rgba(16,24,40,.22)] ${FOCUS_RING_INSET}`}>
        <span data-kpi-label className="text-[13px] font-semibold leading-snug text-[var(--theme-text-secondary)]">{label}</span>
        <span data-kpi-value className={`mt-1 break-words font-extrabold leading-tight ${VALUE_TONE[tone]} ${valueSize("headline", value)}`}>{value}</span>
        {pill && (
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {pill}
            {deltaShort && <span aria-hidden="true" className="text-[11px] text-[var(--theme-text-secondary)]">{deltaShort}</span>}
          </span>
        )}
        {spark && (
          <span className="mt-auto block pt-3">
            {spark === "pending" ? <span aria-hidden="true" data-spark-pending className="block h-8 animate-pulse rounded-md bg-[var(--theme-surface-hover)]" /> : <Sparkline values={spark} tone={tone} />}
          </span>
        )}
      </Link>
    );
  }

  // `plain` : le nom, la valeur et l'évolution sont trois rangées de la sous-grille de la ligne : quand un nom passe sur deux lignes ou
  // qu'un chiffre voisin n'a pas d'évolution, les valeurs restent sur la même ligne d'un chiffre à l'autre.
  const rows = pill || reserveDelta ? "row-span-3" : "row-span-2";
  return (
    <Link {...base} className={`grid min-w-0 grid-rows-subgrid ${rows} gap-y-1 rounded-lg px-2 py-1.5 text-[var(--theme-text)] no-underline transition-colors hover:bg-[var(--theme-surface-hover)] ${FOCUS_RING}`}>
      <span data-kpi-label className="text-xs font-medium leading-snug text-[var(--theme-text-secondary)]">{label}</span>
      <span data-kpi-value className={`self-end break-words font-extrabold leading-tight ${VALUE_TONE[tone]} ${valueSize("plain", value)}`}>{value}</span>
      {pill ?? (reserveDelta ? <span aria-hidden="true" /> : null)}
    </Link>
  );
}

/** Contexte d'affichage commun aux indicateurs d'un écran : langue, formats, montant de la société, textes de l'évolution (complet pour les lecteurs d'écran, court à l'écran). */
export interface KpiContext { language: string; locale: string; money: (n: number) => string; deltaHint: string; deltaShort: string }

/** Indicateur du serveur → tuile (valeur formatée, évolution, couleur). */
export function renderKpi(k: HomeKpi, ctx: KpiContext, variant: KpiVariant = "plain", spark?: KpiSpark, reserveDelta?: boolean) {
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
      deltaShort={ctx.deltaShort}
      variant={variant}
      spark={spark}
      reserveDelta={reserveDelta}
    />
  );
}
