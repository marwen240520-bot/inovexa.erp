// contexts/LanguageContext.tsx
"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { LANG_COOKIE, deepMerge, intlLocale, isSupportedLanguage, lookup } from "@/lib/i18n";
import { isPublicPath, stripLangPrefix } from "@/lib/site/paths";

interface LanguageContextType {
  language: string;
  /** Locale Intl de la langue courante (dates, nombres) : "fr-FR", "en-US", "es-ES". */
  locale: string;
  setLanguage: (lang: string) => void;
  changeLanguage: (lang: string) => Promise<void>;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

// Dictionnaires déjà chargés côté client (fusionnés avec l'anglais pour le repli)
const messagesCache: Record<string, any> = {};
let englishPromise: Promise<any> | null = null;

async function fetchJson(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
  return res.json();
}

async function loadMessages(lang: string): Promise<any> {
  if (messagesCache[lang]) return messagesCache[lang];
  if (!englishPromise) englishPromise = fetchJson("/locales/en.json").catch(() => ({}));
  const [en, own] = await Promise.all([
    englishPromise,
    lang === "en" ? englishPromise : fetchJson(`/locales/${lang}.json`),
  ]);
  const merged = lang === "en" ? en : deepMerge(en, own);
  messagesCache[lang] = merged;
  return merged;
}

function persistLanguage(lang: string) {
  try { localStorage.setItem("language", lang); } catch { /* stockage indisponible */ }
  try { document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`; } catch { /* ignoré */ }
}

/** Langue courante posée sur <html> (lecteurs d'écran, césure, correcteur orthographique). */
function applyDocumentLanguage(lang: string) {
  try {
    document.documentElement.lang = lang;
  } catch { /* ignoré */ }
}

/**
 * Les traductions de la langue courante sont fournies par le serveur (app/layout.tsx) :
 * la page est rendue directement traduite, sans spinner ni téléchargement de tous les fichiers
 * fr/en/es au démarrage. Les autres langues ne sont chargées qu'au moment du changement.
 */
export function LanguageProvider({
  children,
  initialLanguage = "fr",
  initialMessages = {},
}: {
  children: React.ReactNode;
  initialLanguage?: string;
  initialMessages?: Record<string, any>;
}) {
  const [state, setState] = useState(() => {
    const lang = isSupportedLanguage(initialLanguage) ? initialLanguage : "fr";
    if (!messagesCache[lang]) messagesCache[lang] = initialMessages;
    return { language: lang as string, messages: initialMessages };
  });
  const requested = useRef(state.language);

  const changeLanguage = useCallback(async (lang: string) => {
    if (!isSupportedLanguage(lang)) throw new Error("Langue non supportée");
    requested.current = lang;
    persistLanguage(lang);
    try {
      const messages = await loadMessages(lang);
      // Ignore une réponse arrivée après un autre changement de langue
      if (requested.current === lang) {
        // L'attribut lang de <html> bascule en même temps que les textes (pas avant leur chargement)
        applyDocumentLanguage(lang);
        setState({ language: lang, messages });
      }
    } catch (error) {
      console.error("Erreur chargement traductions:", error);
    }
  }, []);

  // Migration : langue choisie avant l'existence du cookie (stockée seulement dans localStorage).
  // Jamais sur une page publique traduite : son adresse (/, /en, /es…) fixe sa langue, et la contredire après coup
  // donnerait un contenu qui ne correspond plus à l'adresse (ni à l'<html lang> servi aux moteurs de recherche).
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem("language"); } catch { /* ignoré */ }
    const hasCookie = typeof document !== "undefined" && document.cookie.includes(`${LANG_COOKIE}=`);
    const onPublicPage = isPublicPath(stripLangPrefix(window.location.pathname));
    if (!hasCookie && !onPublicPage && isSupportedLanguage(saved) && saved !== state.language) {
      changeLanguage(saved);
    } else {
      persistLanguage(state.language);
      applyDocumentLanguage(state.language);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { language, messages } = state;

  const t = useCallback(
    (key: string): string => {
      const value = lookup(messages, key);
      return value === undefined || value === null ? key : value;
    },
    [messages]
  );

  const setLanguage = useCallback((lang: string) => { void changeLanguage(lang); }, [changeLanguage]);

  const value = useMemo(
    () => ({ language, locale: intlLocale(language), setLanguage, changeLanguage, t }),
    [language, setLanguage, changeLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}

/**
 * Code de la langue de l'écran (« fr », « en », « es »), ou « fr » hors d'un LanguageProvider : pour les composants
 * partagés (kit des écrans ERP) qui doivent aussi s'afficher dans un test ou un rendu isolé.
 */
export function useLanguageCode(): string {
  return useContext(LanguageContext)?.language ?? "fr";
}
