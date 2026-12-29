// lib/site/analytics.ts
// Mesure d'audience Google Analytics 4 des PAGES PUBLIQUES du site (accueil, produits, secteurs, marchés, blog, mentions légales).
//
// INACTIVE tant que la variable NEXT_PUBLIC_GA_MEASUREMENT_ID n'est pas définie : sans identifiant, aucune bannière, aucun script, aucune
// requête vers Google, aucune règle de sécurité ajoutée. Avec un identifiant « G-XXXXXXXXXX » :
//   - une bannière demande l'accord du visiteur (Accepter / Refuser, même importance) ;
//   - AUCUN script de Google n'est chargé et aucun cookie de mesure n'est déposé avant l'accord ;
//   - le choix est gardé dans le navigateur (localStorage) et peut être changé depuis le lien « Gérer les cookies » du pied de page ;
//   - les écrans connectés d'Inovexa ERP (tableau de bord, comptabilité, stock…) ne sont jamais mesurés : le composant n'est monté que
//     dans la mise en page des pages publiques et dans l'accueil.
// Voir docs/ANALYTICS.md. Fonctions pures et constantes : utilisées par le proxy (règles de sécurité), les composants et les tests.

/** Identifiant de mesure GA4 : « G- » suivi de lettres majuscules et de chiffres (ex. « G-ABCDE12345 »). Rien d'autre n'est accepté :
 *  l'identifiant est placé dans une adresse et dans un script. */
const MEASUREMENT_ID = /^G-[A-Z0-9]{6,20}$/;

/** Identifiant valide (espaces retirés, majuscules), ou « null » : vide, mal formé, ancien identifiant « UA-… », adresse, code… */
export function normaliseMeasurementId(value: string | null | undefined): string | null {
  const id = (value ?? "").trim().toUpperCase();
  return MEASUREMENT_ID.test(id) ? id : null;
}

/** Identifiant de mesure de ce déploiement : variable NEXT_PUBLIC_GA_MEASUREMENT_ID, figée dans le code au build. « null » = mesure inactive. */
export const GA_MEASUREMENT_ID: string | null = normaliseMeasurementId(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID);

/** Clé du navigateur (localStorage) où le choix du visiteur est gardé. */
export const CONSENT_STORAGE_KEY = "inovexa:analytics-consent";
/** Événement du navigateur qui rouvre la bannière (lien « Gérer les cookies » du pied de page). */
export const OPEN_SETTINGS_EVENT = "inovexa:open-cookie-settings";

export type ConsentChoice = "granted" | "denied";

/** Choix mémorisé, ou « null » (pas encore choisi, stockage absent ou bloqué : la bannière s'affiche). */
export function readConsent(storage: Pick<Storage, "getItem"> | null | undefined): ConsentChoice | null {
  try {
    const value = storage?.getItem(CONSENT_STORAGE_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

/** Mémorise le choix ; « false » si le navigateur refuse (navigation privée, stockage plein ou bloqué) : le choix vaut alors pour la page seulement. */
export function writeConsent(storage: Pick<Storage, "setItem"> | null | undefined, choice: ConsentChoice): boolean {
  try {
    if (!storage) return false;
    storage.setItem(CONSENT_STORAGE_KEY, choice);
    return true;
  } catch {
    return false;
  }
}

/** Origines que Google demande d'autoriser pour Google Analytics SANS publicité (guide « Content Security Policy » de Google Tag Platform :
 *  script-src-elem, img-src, connect-src). Pas de joker à droite du nom d'hôte, ce que la syntaxe CSP interdit. */
export const ANALYTICS_CSP = {
  script: ["https://www.googletagmanager.com"],
  img: ["https://www.googletagmanager.com", "https://*.google-analytics.com"],
  connect: ["https://www.googletagmanager.com", "https://*.google-analytics.com", "https://*.google.com"],
} as const;

/** Sources à ajouter à la politique de sécurité d'une page : vides quand la mesure est inactive ou que la page n'est pas publique. */
export function analyticsCspSources(active: boolean): { script: string[]; img: string[]; connect: string[] } {
  if (!active) return { script: [], img: [], connect: [] };
  return { script: [...ANALYTICS_CSP.script], img: [...ANALYTICS_CSP.img], connect: [...ANALYTICS_CSP.connect] };
}

/** Adresse du script gtag.js de Google pour un identifiant (déjà validé par normaliseMeasurementId). */
export function gtagSrc(id: string): string {
  return `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
}

/** Script d'initialisation de la balise, exécuté APRÈS l'accord. Mesure seule : stockage publicitaire refusé, signaux Google et
 *  personnalisation publicitaire désactivés (la politique de sécurité n'autorise d'ailleurs que la mesure). */
export function gtagInitScript(id: string): string {
  const safeId = JSON.stringify(id);
  return [
    "window.dataLayer=window.dataLayer||[];",
    "function gtag(){window.dataLayer.push(arguments);}",
    "window.gtag=gtag;",
    `window[${JSON.stringify("ga-disable-" + id)}]=false;`,
    "gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});",
    "gtag('js',new Date());",
    `gtag('config',${safeId},{allow_google_signals:false,allow_ad_personalization_signals:false});`,
  ].join("");
}

/** Noms des cookies de mesure de Google Analytics 4 : « _ga » et « _ga_<identifiant sans G-> » (ex. « _ga_ABCDE12345 »). */
export function isAnalyticsCookieName(name: string, id: string): boolean {
  const clean = name.trim();
  return clean === "_ga" || clean === "_ga_" + id.replace(/^G-/, "");
}

/** Domaines sous lesquels Google a pu déposer ses cookies : « www.inovexa-erp.com », « .inovexa-erp.com », « .com » est exclu. */
export function cookieDomains(hostname: string): string[] {
  const parts = hostname.split(".").filter(Boolean);
  const out = new Set<string>([hostname]);
  for (let i = 0; i < parts.length - 1; i += 1) out.add("." + parts.slice(i).join("."));
  return [...out].filter((domain) => domain.replace(/^\./, "").includes("."));
}

/** Efface les cookies de mesure (hôte et domaines parents) quand le visiteur refuse ou retire son accord. */
export function expireAnalyticsCookies(doc: Pick<Document, "cookie">, hostname: string, id: string): void {
  try {
    const names = doc.cookie.split(";").map((part) => part.split("=")[0]).filter((name) => isAnalyticsCookieName(name, id));
    for (const name of names) {
      for (const domain of cookieDomains(hostname)) {
        doc.cookie = `${name.trim()}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${domain}`;
      }
      doc.cookie = `${name.trim()}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  } catch {
    /* cookies indisponibles : rien à effacer */
  }
}
