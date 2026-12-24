// lib/site/rememberLanguage.ts
// Mémorise la langue choisie (cookie « lang » lu par le serveur, localStorage) AVANT de naviguer vers l'adresse de cette langue :
// sans cela, le proxy (qui renvoie vers la langue du cookie) ramènerait la personne à la langue précédente. Côté navigateur seulement.
import { LANG_COOKIE, isSupportedLanguage } from "@/lib/i18n";

export function rememberLanguage(lang: string): void {
  if (!isSupportedLanguage(lang)) return;
  try {
    localStorage.setItem("language", lang);
  } catch {
    /* stockage indisponible */
  }
  try {
    document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    /* ignoré */
  }
}
