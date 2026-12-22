"use client";
import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { SectorIcon } from "@/components/site/SectorIcon";
import { prefetchRouteData } from "@/lib/routeData";
import { ICONS, clientSections, getCachedModules, getCachedUser, navLabel, subscribeNavCache } from "@/components/Sidebar";

const TX: Record<string, { title: string }> = {
  fr: { title: "Vos modules" },
  en: { title: "Your modules" },
  es: { title: "Sus módulos" },
};

/** Colonnes d'une rubrique selon son nombre de modules : une petite rubrique reste étroite, une grande passe sur deux lignes. */
const COLUMNS: Record<number, string> = {
  1: "grid-cols-[repeat(1,92px)]",
  2: "grid-cols-[repeat(2,92px)]",
  3: "grid-cols-[repeat(3,92px)]",
  4: "grid-cols-[repeat(4,92px)]",
};
const columnsFor = (count: number) => COLUMNS[count <= 3 ? count : count <= 6 ? 3 : 4];

const warmed = new Set<string>();

/**
 * Accueil sur ordinateur : un pictogramme par module du compte, rangés par rubrique comme dans la barre latérale.
 * Les modules affichés sont exactement ceux du menu (modules ouverts pour la société, nom du métier dans « Rendez-vous »
 * et « Projets »…) : la liste vient de la barre latérale, qui reste la référence.
 */
export default function ModuleLauncher() {
  const router = useRouter();
  const { t, language } = useLanguage();
  const tx = TX[language] || TX.fr;
  // Profil et modules gardés par la barre latérale ; rien tant qu'elle ne les a pas lus (pas de grille « tout ouvert » d'un instant).
  const user = useSyncExternalStore(subscribeNavCache, getCachedUser, () => null);
  const modules = useSyncExternalStore(subscribeNavCache, getCachedModules, () => null);
  if (!user) return null;

  const sector = user.sector ?? null;
  const { groups } = clientSections(modules);
  if (groups.length === 0) return null;

  // Charge à l'avance la page et ses données quand la souris ou le doigt s'en approche (comme le fait la barre latérale).
  const warm = (path: string) => {
    if (warmed.has(path)) return;
    warmed.add(path);
    prefetchRouteData(path);
    try { router.prefetch(path, { kind: "full" } as unknown as Parameters<typeof router.prefetch>[1]); } catch { /* ignoré */ }
  };

  return (
    <div className="mb-6">
      <h2 id="ix-launcher-title" className="m-0 mb-2.5 text-sm font-bold text-[var(--theme-text-secondary)]">{tx.title}</h2>
      <nav aria-labelledby="ix-launcher-title" className="flex flex-wrap items-start gap-3">
        {groups.map((group) => (
          <div key={group.id} data-group={group.id} className="min-w-0 flex-[1_1_auto] rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface)] px-3 pb-2.5 pt-3">
            <h3 className="m-0 mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--theme-text-secondary)]">
              {navLabel(group.label, language, t, sector)}
            </h3>
            <ul className={`m-0 grid list-none gap-1 p-0 ${columnsFor(group.items.length)}`}>
              {group.items.map((item) => {
                const label = navLabel(item.label, language, t, sector);
                return (
                  <li key={item.id}>
                    <Link
                      href={item.path}
                      prefetch={false}
                      data-module={item.id}
                      onMouseEnter={() => warm(item.path)}
                      onFocus={() => warm(item.path)}
                      onTouchStart={() => warm(item.path)}
                      className="group flex w-full flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center text-[var(--theme-text)] no-underline outline-none transition-colors hover:bg-[var(--theme-surface-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--theme-primary)]"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--theme-primary)_12%,transparent)] text-[var(--theme-primary)] transition-transform group-hover:scale-105 [&_svg]:h-[22px] [&_svg]:w-[22px]"
                      >
                        {item.id === "sector" ? <SectorIcon code={sector ?? "other"} size={22} /> : (ICONS[item.iconKey] ?? ICONS.dashboard)}
                      </span>
                      <span className="line-clamp-2 break-words text-xs font-medium leading-tight">{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}
