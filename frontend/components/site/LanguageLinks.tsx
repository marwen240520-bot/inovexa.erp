"use client";
// components/site/LanguageLinks.tsx
// Pied de page : « Langue : Français · English · Español », de vrais liens vers la même page dans chaque langue (les moteurs de
// recherche les suivent, en plus des balises hreflang). Le clic mémorise la langue (cookie) puis le navigateur charge l'adresse
// de cette langue : une navigation complète, parce que l'en-tête, le pied de page et <html lang> sont rendus par le serveur.
import { usePathname } from "next/navigation";
import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES, type Lang } from "@/lib/i18n";
import { switchLanguagePath } from "@/lib/site/paths";
import { rememberLanguage } from "@/lib/site/rememberLanguage";

export default function LanguageLinks({ current, label }: { current: Lang; label: string }) {
  const pathname = usePathname() || "/";
  return (
    <nav className="st-footer-langs" aria-label={label}>
      <span className="st-footer-langs-label">{label}</span>
      {SUPPORTED_LANGUAGES.map((code) =>
        code === current ? (
          <span key={code} className="st-footer-lang is-current" lang={code} aria-current="true">
            {LANGUAGE_NAMES[code]}
          </span>
        ) : (
          <a key={code} className="st-footer-lang" href={switchLanguagePath(pathname, code)} hrefLang={code} lang={code} onClick={() => rememberLanguage(code)}>
            {LANGUAGE_NAMES[code]}
          </a>
        ),
      )}
    </nav>
  );
}
