// components/ui/CountryFlag.tsx
// Drapeau d'un pays : image SVG servie par le site (public/flags, voir lib/flags.ts). Décorative (alt vide) : le nom du pays est toujours
// écrit à côté, un lecteur d'écran ne le lit donc qu'une fois. Ne montre rien si le pays n'a pas de drapeau.
// Mise en forme : classe « fl », définie dans components/setup/flagSelectStyles.ts.
import React from "react";
import { flagSrc } from "@/lib/flags";

interface CountryFlagProps {
  /** Code ISO du pays sur 2 lettres. */
  code: string | null | undefined;
  /** Chargement immédiat (drapeau du champ) ; sinon différé tant qu'il n'est pas près de l'écran (longue liste). */
  eager?: boolean;
}

export default function CountryFlag({ code, eager = false }: CountryFlagProps) {
  const src = flagSrc(code);
  if (!src) return null;
  return <img className="fl" src={src} alt="" width={24} height={16} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} data-flag={String(code).toUpperCase()} />;
}
