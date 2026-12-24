"use client";
// components/home/DemoVideoSection.tsx — section « Démonstration vidéo » de la page d'accueil.
// Trilingue (fr / en / es) : la vidéo suit la langue du site. Elle est lue sans sous-titres : aucun élément <track>
// n'est rendu, donc le lecteur n'affiche ni sous-titres ni bouton « CC » (les titres sont déjà dans l'image).
// Le titre (« Découvrez INOVEXA ERP en vidéo ») et sa phrase d'introduction sont centrés en haut, juste au-dessus de la
// vidéo. La vidéo est 20 % plus petite qu'avant : 832 px de large au plus (au lieu de 1040 px) ; sur un écran plus
// étroit, elle occupe toute la largeur disponible, comme avant.
// Fichiers attendus dans public/videos/ : inovexa-demo-{fr,en,es}.mp4 (rien d'autre : ni .vtt, ni affiche).
// Sans affiche, « preload="metadata" » et le suffixe « #t=0.001 » du fichier font afficher sa première image avant la
// lecture (le suffixe est nécessaire sur iPhone/iPad) ; seules les métadonnées sont chargées, pas la vidéo entière.
// Pour héberger les vidéos hors du dépôt (CDN, stockage objet), définir NEXT_PUBLIC_DEMO_VIDEO_BASE.
import React from "react";
import { useLanguage } from "@/contexts/LanguageContext";

type L = "fr" | "en" | "es";
const BASE = process.env.NEXT_PUBLIC_DEMO_VIDEO_BASE || "/videos";
const TEXTS: Record<L, { eyebrow: string; title: string; lead: string; label: string }> = {
  fr: { eyebrow: "Démonstration", title: "Découvrez INOVEXA ERP en vidéo", lead: "Une visite guidée de la plateforme, de la gestion commerciale à l'assistant IA.", label: "Vidéo de démonstration d'INOVEXA ERP" },
  en: { eyebrow: "Demo", title: "See INOVEXA ERP in action", lead: "A guided tour of the platform, from sales management to the AI assistant.", label: "INOVEXA ERP demo video" },
  es: { eyebrow: "Demostración", title: "Descubra INOVEXA ERP en vídeo", lead: "Una visita guiada de la plataforma, de la gestión comercial al asistente IA.", label: "Vídeo de demostración de INOVEXA ERP" },
};

export default function DemoVideoSection() {
  const { language } = useLanguage();
  const lang: L = language === "fr" || language === "es" ? language : "en";
  const t = TEXTS[lang];
  return (
    <section className="hp-section hp-tint" aria-labelledby="hp-demo-title">
      <div className="hp-wrap">
        {/* Titre et introduction centrés en haut de la vidéo */}
        <header className="hp-head hp-demo-head">
          <p className="hp-eyebrow">{t.eyebrow}</p>
          <h2 id="hp-demo-title" className="hp-h2">{t.title}</h2>
          <p className="hp-lead">{t.lead}</p>
        </header>
        <div className="hp-demo-frame">
          {/* key = langue : le lecteur est rechargé quand le visiteur change de langue */}
          <video key={lang} className="hp-demo-video" controls playsInline preload="metadata" aria-label={t.label}>
            <source src={`${BASE}/inovexa-demo-${lang}.mp4#t=0.001`} type="video/mp4" />
          </video>
        </div>
      </div>
      <style>{`
        /* Titre centré au-dessus de la vidéo, sur la même largeur qu'elle */
        .hp-demo-head { max-width: 832px; margin-inline: auto; text-align: center; }
        .hp-demo-head .hp-h2, .hp-demo-head .hp-lead { margin-inline: auto; }
        .hp-demo-head .hp-lead { max-width: 640px; }
        /* 20 % plus petite : 1040 px × 0,8 = 832 px */
        .hp-demo-frame { max-width: 832px; margin: 0 auto; border-radius: 18px; overflow: hidden; background: #0b1030; box-shadow: 0 26px 70px rgba(46, 16, 101, 0.26), 0 0 0 1px rgba(102, 126, 234, 0.35); }
        .hp-demo-video { display: block; width: 100%; aspect-ratio: 16 / 9; background: #0b1030; }
      `}</style>
    </section>
  );
}
