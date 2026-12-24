// lib/site/privateMetadata.ts
// Métadonnées des écrans privés ou transitoires (connexion, mot de passe oublié, vérification d'e-mail, réinitialisation, configuration, compte) :
// titre dans la langue de la personne et « noindex, nofollow ». Le serveur envoie aussi l'en-tête X-Robots-Tag (next.config.js) : les deux se complètent
// (les écrans ne sont plus bloqués dans robots.txt, pour que les robots puissent lire cette consigne).
import type { Metadata } from "next";
import type { Lang } from "@/lib/i18n";
import { getRequestLanguage } from "@/lib/requestLanguage";
import { SITE_NAME } from "@/lib/site/seo";

export type PrivateScreen = "login" | "forgot-password" | "verify-email" | "reset-password" | "setup" | "account";

export const PRIVATE_TITLES: Record<PrivateScreen, Record<Lang, string>> = {
  login: { fr: "Connexion", en: "Sign in", es: "Iniciar sesión" },
  "forgot-password": { fr: "Mot de passe oublié", en: "Forgot your password", es: "Contraseña olvidada" },
  "verify-email": { fr: "Vérification de l'e-mail", en: "Verify your email", es: "Verificación del correo" },
  "reset-password": { fr: "Nouveau mot de passe", en: "Set a new password", es: "Nueva contraseña" },
  setup: { fr: "Configuration du compte", en: "Account setup", es: "Configuración de la cuenta" },
  account: { fr: "Mon compte", en: "My account", es: "Mi cuenta" },
};

export async function privateMetadata(screen: PrivateScreen): Promise<Metadata> {
  const lang = await getRequestLanguage();
  return { title: `${PRIVATE_TITLES[screen][lang]} | ${SITE_NAME}`, robots: { index: false, follow: false } };
}
