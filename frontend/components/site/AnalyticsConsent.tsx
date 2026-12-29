// components/site/AnalyticsConsent.tsx
// Bannière d'accord pour la mesure d'audience Google Analytics 4 des pages publiques. Composant client, monté seulement quand un identifiant
// de mesure existe (voir components/site/SiteAnalytics.tsx et lib/site/analytics.ts).
//   - AVANT l'accord : aucun script de Google, aucun cookie de mesure, aucune requête vers Google. Les <Script> ne sont rendus que pour « granted ».
//   - Le choix est gardé dans le navigateur (localStorage) ; si le navigateur le refuse, il vaut pour la page seulement.
//   - Refuser (ou retirer l'accord) : la mesure est coupée aussitôt (« ga-disable-<id> », consentement refusé) et les cookies de mesure sont effacés.
//   - « Accepter » et « Refuser » ont la même taille et le même poids.
"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Script from "next/script";
import {
  OPEN_SETTINGS_EVENT,
  expireAnalyticsCookies,
  gtagInitScript,
  gtagSrc,
  readConsent,
  writeConsent,
  type ConsentChoice,
} from "@/lib/site/analytics";
import "./analytics-consent.css";

export interface AnalyticsConsentLabels {
  title: string;
  text: string;
  accept: string;
  refuse: string;
  learnMore: string;
  region: string;
}

interface Props {
  measurementId: string;
  /** Nonce de la requête (politique de sécurité) : posé sur les deux scripts, comme le demande le guide de Next.js. */
  nonce?: string;
  labels: AnalyticsConsentLabels;
  /** Adresse de la section « cookies » de la politique de confidentialité, dans la langue de la page. */
  privacyHref: string;
}

/** Le stockage du navigateur, ou « null » s'il est bloqué (certains navigateurs lèvent une erreur rien qu'à l'accès). */
function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Événement qui prévient le composant que le choix a changé (dans cet onglet ; l'événement « storage » couvre les autres onglets). */
const CHANGED_EVENT = "inovexa:analytics-consent-changed";
/** Choix de la visite en cours quand le navigateur refuse le stockage : sans lui, la bannière resterait affichée après le clic. */
let memoryChoice: ConsentChoice | null = null;

/** Choix actuel : mémorisé dans le navigateur, sinon celui de la visite, sinon « none » (pas encore choisi). */
function currentChoice(): ConsentChoice | "none" {
  return readConsent(browserStorage()) ?? memoryChoice ?? "none";
}

function subscribe(listener: () => void): () => void {
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGED_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGED_EVENT, listener);
  };
}

/** Lecture côté serveur et pendant l'hydratation : « unknown » = on ne sait pas encore, rien n'est affiché (pas d'écart serveur / navigateur). */
function serverChoice(): "unknown" {
  return "unknown";
}

export default function AnalyticsConsent({ measurementId, nonce, labels, privacyHref }: Props) {
  const stored = useSyncExternalStore(subscribe, currentChoice, serverChoice);
  const choice: ConsentChoice | null = stored === "granted" || stored === "denied" ? stored : null;
  // Rouverte depuis le pied de page (« Gérer les cookies »), même quand un choix existe.
  const [reopened, setReopened] = useState(false);
  const open = stored === "none" || (stored !== "unknown" && reopened);
  const bannerRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef(false);

  useEffect(() => {
    const reopen = () => {
      focusOnOpen.current = true;
      setReopened(true);
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, reopen);
  }, []);

  // Bannière rouverte depuis le pied de page : le clavier et les lecteurs d'écran y arrivent. À l'ouverture de la page, le focus n'est pas volé.
  useEffect(() => {
    if (open && focusOnOpen.current) {
      focusOnOpen.current = false;
      bannerRef.current?.focus();
    }
  }, [open]);

  const decide = useCallback(
    (value: ConsentChoice) => {
      writeConsent(browserStorage(), value);
      memoryChoice = value;
      setReopened(false);
      window.dispatchEvent(new Event(CHANGED_EVENT));
      // Si la balise a déjà été chargée pendant cette visite (l'accord a été donné puis retiré, ou l'inverse) : on la coupe ou on la rouvre.
      const w = window as unknown as Record<string, unknown>;
      const gtag = typeof w.gtag === "function" ? (w.gtag as (...args: unknown[]) => void) : null;
      if (value === "denied") {
        w["ga-disable-" + measurementId] = true;
        gtag?.("consent", "update", { analytics_storage: "denied" });
        expireAnalyticsCookies(document, window.location.hostname, measurementId);
      } else {
        w["ga-disable-" + measurementId] = false;
        gtag?.("consent", "update", { analytics_storage: "granted" });
      }
    },
    [measurementId],
  );

  return (
    <>
      {choice === "granted" ? (
        <>
          <Script id="ga4-init" strategy="afterInteractive" nonce={nonce}>
            {gtagInitScript(measurementId)}
          </Script>
          <Script id="ga4-src" src={gtagSrc(measurementId)} strategy="afterInteractive" nonce={nonce} />
        </>
      ) : null}
      {open ? (
        <div ref={bannerRef} className="ac-banner" role="region" aria-label={labels.region} tabIndex={-1}>
          <p className="ac-title">{labels.title}</p>
          <p className="ac-text">
            {labels.text}{" "}
            <Link href={privacyHref}>{labels.learnMore}</Link>
          </p>
          <div className="ac-actions">
            <button type="button" className="ac-btn ac-btn-accept" onClick={() => decide("granted")}>
              {labels.accept}
            </button>
            <button type="button" className="ac-btn ac-btn-refuse" onClick={() => decide("denied")}>
              {labels.refuse}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
