"use client";
// hooks/useSectorOptions.ts
// Secteurs d'activité proposés par le serveur (l'administrateur peut en ajouter ou en désactiver), dans la langue de l'écran ;
// à défaut — serveur injoignable, liste vide —, ceux du catalogue du site. Utilisé par l'inscription (lien « Créer mon compte »
// d'une édition) et par l'assistant de configuration (choix de l'édition).
import { useEffect, useMemo, useState } from "react";
import { SECTORS, pick } from "@/lib/catalog";
import { publicGet, sectorName, type Sector } from "@/lib/saas";

export interface SectorOption { code: string; label: string; modules: string[] }

export function useSectorOptions(language: string): SectorOption[] {
  const [apiSectors, setApiSectors] = useState<Sector[] | null>(null);

  useEffect(() => {
    let alive = true;
    publicGet<Sector[]>("/public/sectors")
      .then((list) => { if (alive && Array.isArray(list) && list.length) setApiSectors(list); })
      .catch(() => { /* le catalogue du site reste proposé */ });
    return () => { alive = false; };
  }, []);

  return useMemo(
    () => apiSectors
      ? apiSectors.map((s) => {
        // Nom espagnol : le serveur ne garde que le français et l'anglais.
        const known = SECTORS.find((c) => c.code === s.code);
        return { code: s.code, label: language === "es" && known ? known.name.es : sectorName(s, language), modules: s.modules || [] };
      })
      : SECTORS.map((s) => ({ code: s.code, label: pick(s.name, language), modules: s.modules })),
    [apiSectors, language],
  );
}
