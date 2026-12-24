// app/robots.ts — robots.txt : les pages publiques sont ouvertes aux moteurs de recherche, les espaces privés non.
// Les écrans de connexion, de réinitialisation, de configuration et « Mon compte » ne sont PAS interdits ici : un moteur ne peut lire
// la balise « noindex » d'une page que s'il a le droit de l'explorer (une page interdite peut quand même être indexée, sans contenu,
// si un lien y mène). Ils portent donc « noindex » (next.config.js : en-tête X-Robots-Tag ; layouts : balise meta) — voir docs/SEO.md.
// Plus de ligne « Host: » : directive propre à Yandex, ignorée par Google et par Bing.
import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site/siteUrl";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // /api/ n'est pas du HTML ; les trois espaces ci-dessous sont derrière une connexion : rien à explorer.
        disallow: ["/api/", "/dashboard/", "/admin/", "/transporteur/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
