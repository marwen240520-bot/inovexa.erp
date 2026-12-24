// app/manifest.ts — manifeste d'application web (/manifest.webmanifest) : nom, couleurs et icônes quand Inovexa ERP est ajouté à l'écran d'accueil
// d'un téléphone ou installé depuis le navigateur. Les icônes sont générées par scripts/generate-seo-images.mjs.
import type { MetadataRoute } from "next";
import { HOME_SEO } from "@/components/home/homeSeo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Inovexa ERP",
    short_name: "Inovexa",
    description: HOME_SEO.fr.description,
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#4f3fd8",
    icons: [
      { src: "/images/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/images/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/images/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
