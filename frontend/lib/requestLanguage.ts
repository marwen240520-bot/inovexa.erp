// lib/requestLanguage.ts
// Langue de la requête en cours, côté serveur (composants serveur, generateMetadata, layout racine).
//   1. pages publiques : l'en-tête « x-lang » posé par proxy.ts d'après l'adresse (/products → fr, /en/products → en, /es/… → es) ;
//   2. autres pages (connexion, tableau de bord…) : le cookie « lang », puis l'en-tête Accept-Language, puis le français.
import { cookies, headers } from "next/headers";
import { LANG_COOKIE, isSupportedLanguage, pickLanguage, type Lang } from "@/lib/i18n";
import { LANG_REQUEST_HEADER } from "@/lib/site/langRouting";

export async function getRequestLanguage(): Promise<Lang> {
  const h = await headers();
  const fromAddress = h.get(LANG_REQUEST_HEADER);
  if (isSupportedLanguage(fromAddress)) return fromAddress;
  const jar = await cookies();
  return pickLanguage(jar.get(LANG_COOKIE)?.value, h.get("accept-language"));
}

/**
 * Langue indiquée par l'ADRESSE de la page publique (en-tête « x-lang » posé par proxy.ts), ou null quand le proxy n'a pas tourné
 * (pré-chargement d'un lien) ou que la page n'est pas une page publique traduite. À préférer à getRequestLanguage() quand il faut
 * vérifier que l'adresse est la bonne (article demandé sous le mauvais préfixe de langue).
 */
export async function getAddressLanguage(): Promise<Lang | null> {
  const value = (await headers()).get(LANG_REQUEST_HEADER);
  return isSupportedLanguage(value) ? value : null;
}
