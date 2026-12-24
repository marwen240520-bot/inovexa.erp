// lib/site/demoVideo.ts
// Vidéo de démonstration de la page d'accueil : un fichier par langue (public/videos/inovexa-demo-{fr,en,es}.mp4, 1920×1080, 1 min 00 s).
// Adresses, textes et métadonnées partagés par le lecteur (components/home/DemoVideoSection.tsx) et les données structurées de l'accueil
// (VideoObject, app/page.tsx) : une seule source, vérifiée par tests/site-seo.test.ts (fichiers présents, durée, dimensions).
// Sans sous-titres : la vidéo porte ses titres dans l'image. Pour héberger les fichiers hors du dépôt, définir NEXT_PUBLIC_DEMO_VIDEO_BASE.
import type { Lang } from "@/lib/i18n";

export const DEMO_VIDEO_BASE = process.env.NEXT_PUBLIC_DEMO_VIDEO_BASE || "/videos";
/** Date d'ajout des vidéos au dépôt (premier commit des fichiers). */
export const DEMO_VIDEO_UPLOAD_DATE = "2026-12-08";
/** Durée mesurée sur les fichiers avec ffprobe : 60,000 s dans les trois langues (en secondes, puis au format ISO 8601). */
export const DEMO_VIDEO_SECONDS = 60;
export const DEMO_VIDEO_DURATION = "PT1M0S";

export interface DemoVideoText {
  eyebrow: string;
  title: string;
  lead: string;
  label: string;
}

export const DEMO_VIDEO_TEXTS: Record<Lang, DemoVideoText> = {
  fr: { eyebrow: "Démonstration", title: "Découvrez INOVEXA ERP en vidéo", lead: "Une visite guidée de la plateforme, de la gestion commerciale à l'assistant IA.", label: "Vidéo de démonstration d'INOVEXA ERP" },
  en: { eyebrow: "Demo", title: "See INOVEXA ERP in action", lead: "A guided tour of the platform, from sales management to the AI assistant.", label: "INOVEXA ERP demo video" },
  es: { eyebrow: "Demostración", title: "Descubra INOVEXA ERP en vídeo", lead: "Una visita guiada de la plataforma, de la gestión comercial al asistente IA.", label: "Vídeo de demostración de INOVEXA ERP" },
};

/** Chemin (ou adresse absolue si la vidéo est hébergée ailleurs) du fichier vidéo d'une langue. */
export function demoVideoPath(lang: Lang): string {
  return `${DEMO_VIDEO_BASE}/inovexa-demo-${lang}.mp4`;
}

/** Image d'aperçu (une image de la vidéo) utilisée par les données structurées et le plan du site. */
export function demoVideoThumbnailPath(lang: Lang): string {
  return `/images/video/inovexa-demo-${lang}.jpg`;
}
