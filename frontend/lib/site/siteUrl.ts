// lib/site/siteUrl.ts
// Adresse publique du site : liens canoniques, plan du site (sitemap.xml), robots.txt et données structurées.
// Sans NEXT_PUBLIC_SITE_URL, c'est https://www.inovexa-erp.com (l'adresse de docs/MISE-EN-PRODUCTION.md). Pour un autre
// domaine, définissez NEXT_PUBLIC_SITE_URL au BUILD (c'est une variable figée dans le code, voir Dockerfile.frontend).
// La logique pure est dans siteHost.js : next.config.js (redirection de l'hôte jumeau) la lit aussi.
// Pas de "use client" : lisible par les composants serveur.

import { normaliseSiteUrl } from "./siteHost";

/** Origine du site, sans barre oblique finale (ex. « https://www.inovexa-erp.com »). */
export const SITE_URL: string = normaliseSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

/** Adresse complète d'une page du site à partir de son chemin (« /products »). */
export function absoluteUrl(path: string = "/"): string {
  return SITE_URL + (path.startsWith("/") ? path : `/${path}`);
}
