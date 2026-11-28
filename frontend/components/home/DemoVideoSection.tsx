"use client";
// components/home/DemoVideoSection.tsx — section « Démonstration vidéo » de la page d'accueil.
// Trilingue (fr / en / es) : la vidéo, les sous-titres et l'affiche suivent la langue du site.
// Fichiers attendus dans public/videos/ : inovexa-demo-{fr,en,es}.mp4, demo-{fr,en,es}.vtt, poster-{fr,en,es}.webp
// Pour héberger les vidéos hors du dépôt (CDN, stockage objet), définir NEXT_PUBLIC_DEMO_VIDEO_BASE.
import React from "react";
import { useLanguage } from "@/contexts/LanguageContext";

type L = "fr" | "en" | "es";
const BASE = process.env.NEXT_PUBLIC_DEMO_VIDEO_BASE || "/videos";
const TEXTS: Record<L, { eyebrow: string; title: string; lead: string; label: string; sub: string }> = {
  fr: { eyebrow: "Démonstration", title: "Découvrez INOVEXA ERP en vidéo", lead: "Une visite guidée de la plateforme, de la gestion commerciale à l'assistant IA.", label: "Vidéo de démonstration d'INOVEXA ERP", sub: "Français" },
  en: { eyebrow: "Demo", title: "See INOVEXA ERP in action", lead: "A guided tour of the platform, from sales management to the AI assistant.", label: "INOVEXA ERP demo video", sub: "English" },
  es: { eyebrow: "Demostración", title: "Descubra INOVEXA ERP en vídeo", lead: "Una visita guiada de la plataforma, de la gestión comercial al asistente IA.", label: "Vídeo de demostración de INOVEXA ERP", sub: "Español" },
};

export default function DemoVideoSection() {
  const { language } = useLanguage();
  const lang: L = language === "fr" || language === "es" ? language : "en";
  const t = TEXTS[lang];
  return (
    <section className="hp-section hp-tint" aria-labelledby="hp-demo-title">
      <div className="hp-wrap">
        <header className="hp-head">
          <p className="hp-eyebrow">{t.eyebrow}</p>
          <h2 id="hp-demo-title" className="hp-h2">{t.title}</h2>
          <p className="hp-lead">{t.lead}</p>
        </header>
        <div className="hp-demo-frame">
          {/* key = langue : le lecteur est rechargé quand le visiteur change de langue */}
          <video key={lang} className="hp-demo-video" controls playsInline preload="none" poster={`${BASE}/poster-${lang}.webp`} aria-label={t.label}>
            <source src={`${BASE}/inovexa-demo-${lang}.mp4`} type="video/mp4" />
            <track kind="subtitles" src={`${BASE}/demo-${lang}.vtt`} srcLang={lang} label={t.sub} default />
          </video>
        </div>
      </div>
      <style>{`
        .hp-demo-frame { max-width: 1040px; margin: 0 auto; border-radius: 20px; overflow: hidden; background: #0b1030; box-shadow: 0 30px 80px rgba(46, 16, 101, 0.28), 0 0 0 1px rgba(102, 126, 234, 0.35); }
        .hp-demo-video { display: block; width: 100%; aspect-ratio: 16 / 9; background: #0b1030; }
      `}</style>
    </section>
  );
}
