'use strict';

// Adresse publique du site et hôte « jumeau » (www.exemple.com ↔ exemple.com) — logique pure, sans dépendance.
// CommonJS volontairement : elle est lue à la fois par next.config.js (redirection de l'hôte non canonique, qui ne
// peut pas importer de TypeScript) et par lib/site/siteUrl.ts (liens canoniques, sitemap, données structurées).

/** Adresse du site quand NEXT_PUBLIC_SITE_URL n'est pas définie : la même que celle de docs/MISE-EN-PRODUCTION.md. */
const DEFAULT_SITE_URL = 'https://www.inovexa-erp.com';

/**
 * Origine du site (sans chemin ni barre oblique finale) à partir de la variable d'environnement ;
 * « inovexa-erp.com » sans protocole est accepté (https par défaut) ; valeur vide ou invalide → adresse par défaut.
 * @param {string | undefined} raw
 * @returns {string}
 */
function normaliseSiteUrl(raw) {
  const value = (raw || '').trim();
  if (!value) return DEFAULT_SITE_URL;
  try {
    return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

// Seconds niveaux publics courants (exemple.com.tn, exemple.co.uk) : sans eux, « exemple.com.tn » serait pris pour un sous-domaine.
const SECOND_LEVELS = new Set(['co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'nat']);

/**
 * Hôte « jumeau » d'un nom de domaine : www.exemple.com → exemple.com, et exemple.com → www.exemple.com.
 * Renvoie null quand le jumeau n'a pas de sens : localhost, adresse IP, sous-domaine autre que www (app.exemple.com).
 * @param {string} hostname nom d'hôte sans port
 * @returns {string | null}
 */
function twinHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase();
  if (!host || host.includes(':') || host.includes('[')) return null; // IPv6 ou port
  const labels = host.split('.');
  if (labels.length < 2 || labels.some((part) => part === '')) return null; // « localhost », « a..b »
  if (labels.every((part) => /^\d+$/.test(part))) return null; // 192.168.0.1
  if (labels[0] === 'www') return labels.length >= 3 ? labels.slice(1).join('.') : null;
  const isRegistrable =
    labels.length === 2 || (labels.length === 3 && labels[2].length === 2 && SECOND_LEVELS.has(labels[1]));
  return isRegistrable ? `www.${host}` : null;
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Redirections de Next.js qui ramènent l'hôte « jumeau » (exemple.com quand le site est sur www.exemple.com, ou l'inverse)
 * vers l'hôte canonique, en 301, chemin et paramètres conservés : une seule adresse par page pour Google, au lieu de deux
 * copies identiques. Rien pour localhost, une adresse IP ou un sous-domaine. SITE_HOST_REDIRECT=off (au build) la désactive.
 * @param {string} siteUrl origine canonique (voir normaliseSiteUrl)
 * @param {string | undefined} [flag] valeur de SITE_HOST_REDIRECT
 * @returns {Array<{ source: string, has: Array<{ type: 'host', value: string }>, destination: string, permanent: true }>}
 */
function hostRedirects(siteUrl, flag) {
  if (String(flag || '').trim().toLowerCase() === 'off') return [];
  let origin;
  try {
    origin = new URL(siteUrl);
  } catch {
    return [];
  }
  const twin = twinHost(origin.hostname);
  if (!twin) return [];
  return [
    {
      source: '/:path*',
      has: [{ type: 'host', value: escapeRegex(twin) }],
      destination: `${origin.origin}/:path*`,
      permanent: true,
    },
  ];
}

module.exports = { DEFAULT_SITE_URL, normaliseSiteUrl, twinHost, hostRedirects };
