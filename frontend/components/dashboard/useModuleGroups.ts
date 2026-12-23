"use client";
import { useMemo, useSyncExternalStore } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { CLIENT_MODULES, buildSections, getCachedUser, navLabel, subscribeNavCache } from "@/components/Sidebar";
import type { HomeKpi } from "@/lib/homeOverview";

type SidebarItem = ReturnType<typeof buildSections>["groups"][number]["items"][number];

/** Un module ouvert de la société : l'entrée du menu et son nom, traduit comme dans la barre latérale (le métier change « Rendez-vous », « Projets »). */
export interface DashModule extends SidebarItem { name: string }

/** Une rubrique du menu qui a au moins un module ouvert avec des indicateurs. */
export interface DashGroup { id: string; label: string; items: DashModule[] }

/** Rubriques du menu qui regroupent des modules (le métier a son propre bloc, le compte n'a pas d'indicateur). Même ordre que la barre latérale. */
const GROUPS = buildSections(CLIENT_MODULES).groups.filter((g) => g.id !== "sector" && g.id !== "account");

/**
 * Les rubriques du menu qui ont au moins un module ouvert (un module est ouvert quand le serveur a envoyé au moins un indicateur pour lui),
 * dans l'ordre de la barre latérale, avec leurs noms traduits. Les blocs de modules de la page et la barre de navigation en haut de page
 * lisent la même liste : une pastille de la barre correspond toujours à un bloc de la page.
 */
export function useModuleGroups(byEntry: ReadonlyMap<string, HomeKpi[]>): DashGroup[] {
  const { t, language } = useLanguage();
  const user = useSyncExternalStore(subscribeNavCache, getCachedUser, () => null);
  const sector = user?.sector ?? null;
  return useMemo(
    () => GROUPS
      .map((g) => ({
        id: g.id,
        label: navLabel(g.label, language, t, sector),
        items: g.items.filter((item) => byEntry.has(item.id)).map((item) => ({ ...item, name: navLabel(item.label, language, t, sector) })),
      }))
      .filter((g) => g.items.length > 0),
    [byEntry, language, t, sector],
  );
}
