"use client";
// components/site/useLocalizedHref.ts
// Adapte un lien interne à la langue de l'écran : « /products » devient « /en/products » sur une page anglaise (voir lib/site/paths.ts).
// Pour les composants clients des pages publiques (accueil, choix d'édition). Les liens vers les écrans privés (/auth/…, /dashboard) restent tels quels.
import { useCallback } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { isSupportedLanguage } from "@/lib/i18n";
import { DEFAULT_SITE_LANG, localizeHref } from "@/lib/site/paths";

export function useLocalizedHref(): (href: string) => string {
  const { language } = useLanguage();
  const lang = isSupportedLanguage(language) ? language : DEFAULT_SITE_LANG;
  return useCallback((href: string) => localizeHref(href, lang), [lang]);
}
