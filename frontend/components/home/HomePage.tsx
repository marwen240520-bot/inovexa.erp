"use client";
// components/home/HomePage.tsx — contenu de la page d'accueil.
// app/page.tsx l'enveloppe côté serveur (titre, description, URL canonique, données structurées) ; ce composant client
// affiche la page.
//
// Une page qui défile : premier écran (image, titre, sous-titre et garanties du MARCHÉ de la personne : app/page.tsx lit son pays et
// passe `market`, homeMarkets.ts a les textes), la bande de témoignages, la vidéo, puis pourquoi Inovexa ERP, les modules, les secteurs,
// « Votre marché » (une carte par page marché), le démarrage en trois étapes, « ERP gratuit » et un dernier appel à créer son compte. Inovexa ERP est GRATUIT : aucune formule, aucun prix, aucun essai limité.
// L'en-tête est celui des pages publiques (components/site/SiteHeader) : il garde sa place en haut de l'écran et
// ne recouvre pas le contenu. Textes en français, anglais et espagnol (components/home/homeTexts.ts) ;
// modules, secteurs et contenu de l'offre gratuite viennent du catalogue commun (lib/catalog.ts).
// À l'ouverture, le logo tourne en plein écran jusqu'à ce que l'image de fond soit téléchargée (voir HomeLoader).
import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import SiteHeader from "@/components/site/SiteHeader";
import { useLocalizedHref } from "@/components/site/useLocalizedHref";
import Spinner, { FULLSCREEN_SPINNER_SIZE } from "@/components/ui/Spinner";
import { ModuleIcon } from "@/components/site/ModuleIcon";
import { SECTOR_ICON_PATHS } from "@/components/site/SectorIcon";
import { ORBIT_END_X, ORBIT_IMG_H, ORBIT_IMG_W, ORBIT_ITEMS } from "@/components/home/orbit";
import { EditionLogo } from "@/components/site/EditionLogo";
import { editionModules, editionName, editionTagline, sortEditions } from "@/lib/editions";
import DemoVideoSection from "@/components/home/DemoVideoSection";
import HomeWelcome from "@/components/home/HomeWelcome";
import { HOME_TEXTS, fillText, type HomeLang } from "@/components/home/homeTexts";
import { HOME_MARKET_CARDS, homeHero } from "@/components/home/homeMarkets";
import { MARKET_CODES, MARKET_NAMES, type MarketCode } from "@/lib/site/marketCodes";
import CookieSettingsButton from "@/components/site/CookieSettingsButton";
import { GA_MEASUREMENT_ID } from "@/lib/site/analytics";
import { ALL_MODULES, FREE_INCLUDED, MODULE_GROUPS, MODULE_INFO, SECTORS, pick, type Localized } from "@/lib/catalog";
import { getStoredUser, getToken, homeFor } from "@/lib/session";
import { Nero, NeroBadge } from "@/components/ui/Nero";
import { HERO_AVIF_SRCSET, HERO_FALLBACK, HERO_HEIGHT, HERO_SIZES, HERO_WEBP_SRCSET, HERO_WIDTH } from "@/lib/site/heroImages";

const HOME_LANGS: HomeLang[] = ["fr", "en", "es"];
/**
 * Ordre des quatre groupes de modules (lib/catalog.ts › MODULE_GROUPS) sur la page d'accueil. La grille se remplit par
 * colonne : colonne de gauche = commercial puis insights, colonne de droite = supply puis finance. Sur un écran étroit
 * (une seule colonne), les groupes s'empilent dans ce même ordre.
 */
const GROUP_ORDER: string[] = ["commercial", "insights", "supply", "finance"];

// ─── Icônes ────────────────────────────────────────────────────────────────────
const stroke = { fill: "none", stroke: "currentColor", strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, focusable: "false" as const };
const IconArrow = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" strokeWidth="2.5" {...stroke}><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
);
const IconCheck = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" strokeWidth="2.8" {...stroke}><polyline points="20 6 9 17 4 12" /></svg>
);
const IconTarget = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" strokeWidth="2" {...stroke}><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="5" /></svg>
);
const IconBars = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" strokeWidth="2" {...stroke}><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>
);
const IconShield = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" strokeWidth="2" {...stroke}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="M9 12l2 2 4-4" /></svg>
);
const IconFlag = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" strokeWidth="2" {...stroke}><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" /></svg>
);
const IconGift = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" strokeWidth="1.9" {...stroke}>
    <rect x="3" y="8" width="18" height="5" rx="1.2" />
    <path d="M5 13v7h14v-7M12 8v12" />
    <path d="M12 8S10.5 4 8 4a2 2 0 0 0 0 4h4zM12 8s1.5-4 4-4a2 2 0 0 1 0 4h-4z" />
  </svg>
);
const FEATURE_ICONS = [IconTarget, IconBars, IconShield, IconFlag];

// ─── Orbite des secteurs (icônes posées sur l'image, nom au survol) ────────────
// Une icône par secteur d'activité (les 19 éditions) : 9 sur l'arc intérieur, 10 sur l'arc extérieur, autour du portable. Positions
// et géométrie : components/home/orbit.ts. Chaque icône mène à la fiche de l'édition (page Produits) ; son nom s'affiche au survol
// et au clavier. Les modules, eux, restent présentés dans la section « Modules » plus bas.
const SECTOR_NAMES: Record<string, Localized> = Object.fromEntries(SECTORS.map((s) => [s.code, s.name]));

function SectorOrbit({ lang, label }: { lang: HomeLang; label: string }) {
  const to = useLocalizedHref();
  const nameOf = (code: string) => (SECTOR_NAMES[code] ? pick(SECTOR_NAMES[code], lang) : code);
  return (
    <div className="hp-orbit">
      <div className="hp-orbit-box">
        <svg className="hp-orbit-lines" viewBox={`0 0 ${ORBIT_IMG_W} ${ORBIT_IMG_H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="hp-orbit-icon-grad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#7B5CFF" />
              <stop offset="1" stopColor="#4B37E2" />
            </linearGradient>
            <linearGradient id="hp-orbit-line-in" gradientUnits="userSpaceOnUse" x1="982" y1="0" x2="1572" y2="0">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="0.12" stopColor="#ffffff" stopOpacity="0.85" />
              <stop offset="0.88" stopColor="#ffffff" stopOpacity="0.85" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="hp-orbit-line-out" gradientUnits="userSpaceOnUse" x1="902" y1="0" x2="1643" y2="0">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="0.12" stopColor="#ffffff" stopOpacity="0.5" />
              <stop offset="0.88" stopColor="#ffffff" stopOpacity="0.5" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <filter id="hp-orbit-glow" x="-5%" y="-5%" width="110%" height="110%">
              <feGaussianBlur stdDeviation="1.6" result="b" />
              <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <path d="M 982.1 456.0 A 360 360 0 0 1 1571.7 388.8" fill="none" stroke="url(#hp-orbit-line-in)" strokeWidth="1.4" filter="url(#hp-orbit-glow)" />
          <path d="M 902.0 404.4 A 455 455 0 0 1 1643.4 326.5" fill="none" stroke="url(#hp-orbit-line-out)" strokeWidth="1.2" filter="url(#hp-orbit-glow)" />
        </svg>

        <ul className="hp-orbit-list" aria-label={label}>
          {ORBIT_ITEMS.map((m, i) => (
            <li
              key={m.code}
              className={"hp-orbit-item" + (m.x >= ORBIT_END_X ? " is-end" : "")}
              data-sector={m.code}
              style={{ left: `${(m.x / ORBIT_IMG_W) * 100}%`, top: `${(m.y / ORBIT_IMG_H) * 100}%`, "--i": i } as React.CSSProperties}
            >
              <Link href={to(`/sectors/${m.code}`)} className="hp-orbit-link" aria-label={nameOf(m.code)}>
                <span className="hp-orbit-tile">
                  <svg viewBox="0 0 24 24" fill="none" stroke="url(#hp-orbit-icon-grad)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                    {SECTOR_ICON_PATHS[m.code] ?? SECTOR_ICON_PATHS.other}
                  </svg>
                </span>
                <span className="hp-orbit-tip" aria-hidden="true">{nameOf(m.code)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ─── Bande de témoignages ──────────────────────────────────────────────────────
const initialsOf = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

function TestimonialList({ items, hidden }: { items: { quote: string; name: string; role: string }[]; hidden?: boolean }) {
  return (
    <ul className="hp-testi-list" aria-hidden={hidden || undefined}>
      {items.map((t) => (
        <li key={t.name} className="hp-testi-card">
          <figure>
            <blockquote>{t.quote}</blockquote>
            <figcaption>
              <span className="hp-testi-avatar" aria-hidden="true">{initialsOf(t.name)}</span>
              <span>
                <strong>{t.name}</strong>
                <span className="hp-testi-role">{t.role}</span>
              </span>
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}

// ─── Écran de chargement ───────────────────────────────────────────────────────
// Le logo (loader unique de l'application, components/ui/Spinner) tourne en plein écran le temps que l'image de fond du premier écran
// soit téléchargée ET décodée (22 à 39 Ko : une fraction de seconde) ; la page apparaît ensuite en fondu, image comprise.
// L'attente est courte et bornée : le contenu de l'accueil ne reste jamais caché derrière le logo (moteurs de recherche, connexions lentes) :
//  - image introuvable ou en erreur : la page s'affiche tout de suite ;
//  - image trop lente : la page s'affiche au bout de BG_MAX_WAIT_MS (l'image apparaît quand elle arrive) ;
//  - JavaScript qui ne démarre pas : le CSS affiche la page au bout de BG_NO_SCRIPT_MS.
/** Attente maximale de l'image de fond, en millisecondes. */
const BG_MAX_WAIT_MS = 2_500;
/** Si JavaScript ne démarre pas : délai avant que le CSS affiche la page, en millisecondes. */
const BG_NO_SCRIPT_MS = 4_000;
/** Durée du fondu de sortie, en millisecondes. */
const LOADER_FADE_MS = 350;
/** L'écran de chargement a déjà joué dans cet onglet : au retour sur l'accueil, la page s'affiche directement. */
let loaderDone = false;

type LoaderPhase = "loading" | "leaving" | "gone";

// Styles rendus AVANT le bloc (et non dans STYLES, placé en fin de page) : le logo couvre l'écran dès le premier affichage.
// Même fond que <Spinner fullScreen /> (app/loading.tsx) : aucun saut entre le loader de route et celui-ci.
const LOADER_STYLES = `
  .hp-loader { position: fixed; inset: 0; z-index: 2000; display: flex; align-items: center; justify-content: center; background: var(--theme-background, #f3f4f6); transition: opacity ${LOADER_FADE_MS}ms ease, visibility 0s linear ${LOADER_FADE_MS}ms; }
  .hp-loader[data-state="leaving"] { opacity: 0; visibility: hidden; pointer-events: none; }
  /* Tant que JavaScript n'a pas pris le relais (attribut data-js) : la page s'affiche quand même au bout du délai. */
  .hp-loader:not([data-js]) { animation: hpLoaderFailsafe ${LOADER_FADE_MS}ms ease ${BG_NO_SCRIPT_MS}ms forwards; }
  @keyframes hpLoaderFailsafe { to { opacity: 0; visibility: hidden; } }
  @media (prefers-reduced-motion: reduce) { .hp-loader { transition: none; } }
`;

function HomeLoader({ imgRef, onGone }: { imgRef: React.RefObject<HTMLImageElement | null>; onGone?: () => void }) {
  const [phase, setPhase] = useState<LoaderPhase>(() => (loaderDone ? "gone" : "loading"));
  const loaderRef = useRef<HTMLDivElement>(null);

  // Attend l'image de fond, puis lance le fondu de sortie.
  useEffect(() => {
    if (loaderDone) return undefined;
    const img = imgRef.current;
    const loader = loaderRef.current;
    let settled = false; // une seule sortie : image prête, image en erreur ou délai dépassé
    let timer = 0;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      loaderDone = true;
      setPhase("leaving");
    };
    // Image téléchargée : on attend aussi son décodage, pour qu'elle soit peinte en même temps que le reste de la page.
    const decodeThenFinish = () => {
      const decoded = img && typeof img.decode === "function" ? img.decode().catch(() => undefined) : Promise.resolve();
      decoded.then(finish);
    };

    // JavaScript a démarré : il remplace le délai CSS — sauf si celui-ci a déjà affiché la page (on ne remet pas le logo).
    if (loader && window.getComputedStyle(loader).opacity === "1") loader.setAttribute("data-js", "on");

    timer = window.setTimeout(finish, BG_MAX_WAIT_MS);
    if (!img || img.complete) {
      decodeThenFinish(); // déjà là (cache du navigateur) ou en erreur
    } else {
      img.addEventListener("load", decodeThenFinish);
      img.addEventListener("error", finish);
    }
    return () => {
      settled = true;
      window.clearTimeout(timer);
      img?.removeEventListener("load", decodeThenFinish);
      img?.removeEventListener("error", finish);
    };
  }, [imgRef]);

  // Fondu terminé : l'écran de chargement est retiré de la page (et la page prévenue : le message d'invitation peut apparaître).
  useEffect(() => {
    if (phase !== "leaving") return undefined;
    const timer = window.setTimeout(() => { setPhase("gone"); onGone?.(); }, LOADER_FADE_MS + 50);
    return () => window.clearTimeout(timer);
  }, [phase, onGone]);

  if (phase === "gone") return null;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: LOADER_STYLES }} />
      <div ref={loaderRef} className="hp-loader" data-state={phase}>
        <Spinner size={FULLSCREEN_SPINNER_SIZE} />
      </div>
    </>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────────
/** `market` : marché du visiteur d'après son pays (app/page.tsx ; null = texte général). Il ne change que le premier écran. */
export default function HomePage({ market = null }: { market?: MarketCode | null }): React.ReactElement {
  const { language } = useLanguage();
  const to = useLocalizedHref();
  const lang: HomeLang = HOME_LANGS.includes(language as HomeLang) ? (language as HomeLang) : "en";
  const text = HOME_TEXTS[lang];
  // Premier écran du marché de la personne ; texte général quand son pays n'est pas connu (robots, poste de développement…).
  const hero = homeHero(lang, market);

  // La session n'est connue que dans le navigateur : le premier rendu est celui d'un visiteur.
  // undefined = session pas encore vérifiée ; null = visiteur sans session ; sinon l'adresse de son espace de travail.
  const [workspace, setWorkspace] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    setWorkspace(getToken() ? homeFor(getStoredUser()) : null);
  }, []);

  // Image de fond du premier écran : l'écran de chargement (HomeLoader) attend qu'elle soit téléchargée.
  const bgRef = useRef<HTMLImageElement>(null);
  // La page est visible (écran de chargement retiré) : le message d'invitation peut apparaître à partir de là.
  const [pageShown, setPageShown] = useState(() => loaderDone);
  const onLoaderGone = useCallback(() => setPageShown(true), []);

  const year = new Date().getFullYear();
  // Mêmes entrées que le menu des autres pages publiques (app/(site)/layout.tsx), dans l'adresse de la langue de l'écran.
  const nav = [
    { href: to("/"), label: text.header.home },
    { href: to("/products"), label: text.header.products },
    { href: to("/sectors"), label: text.header.sectors },
    { href: to("/blog"), label: text.header.blog },
    { href: to("/about"), label: text.header.about },
    { href: to("/contact"), label: text.header.contact },
  ];

  return (
    <div className="home-page">
      <HomeLoader imgRef={bgRef} onGone={onLoaderGone} />
      {/* Message d'invitation, au centre de l'écran, page floutée (« commencez gratuitement », inscription ou connexion), sans délai :
          visiteurs sans session seulement. « workspace === null » : la session a été vérifiée et il n'y en a pas (jamais pendant l'hydratation,
          jamais un instant pour un visiteur connecté). */}
      {workspace === null && pageShown && <HomeWelcome text={text.welcome} loginLabel={text.loginCta} />}
      <SiteHeader
        lang={lang}
        nav={nav}
        login={workspace ? undefined : { href: "/auth/login", label: text.header.login }}
        cta={workspace ? { href: workspace, label: text.dashboardCta } : { href: "/auth/register", label: text.header.start }}
        labels={{ language: text.header.language, menu: "Menu" }}
        languages={HOME_LANGS}
      />

      <main>
        {/* ── Premier écran ── */}
        <section className="hp-hero" aria-labelledby="hp-title">
          {/* fetchPriority « high » : le navigateur télécharge l'image de fond en premier (le logo tourne en l'attendant) */}
          {/* Image de fond : AVIF ou WebP (22 à 39 Ko au lieu des 1,2 Mo du PNG d'origine, public/images/3.png), 4 largeurs (lib/site/heroImages.ts,
              généré par scripts/generate-seo-images.mjs). Largeur et hauteur : le navigateur réserve la place avant le téléchargement. */}
          <picture>
            <source type="image/avif" srcSet={HERO_AVIF_SRCSET} sizes={HERO_SIZES} />
            <source type="image/webp" srcSet={HERO_WEBP_SRCSET} sizes={HERO_SIZES} />
            <img ref={bgRef} className="hp-bg-img" src={HERO_FALLBACK} width={HERO_WIDTH} height={HERO_HEIGHT} alt="" aria-hidden="true" draggable={false} decoding="async" fetchPriority="high" />
          </picture>
          <SectorOrbit lang={lang} label={text.orbitLabel} />

          <div className="hp-hero-content">
            {/* Titre (élément le plus grand de l'écran) : glissement seul, sans opacité 0, pour être peint tout de suite.
                Le texte est celui du marché de la personne : il est déjà dans le HTML envoyé par le serveur (aucun clignotement). */}
            <h1 id="hp-title" className="hp-slide hp-title">{hero.title}</h1>
            <p className="hp-rise hp-d2 hp-subtitle">{hero.subtitle}</p>

            <div className="hp-rise hp-d3 hp-actions">
              {workspace ? (
                <>
                  <Link href={workspace} className="hp-cta">
                    {text.dashboardCta}
                    <span className="hp-cta-arrow"><IconArrow /></span>
                  </Link>
                  <Link href={to("/products")} className="hp-ghost">{text.productsCta}</Link>
                </>
              ) : (
                <>
                  <Link href="/auth/register" className="hp-cta">
                    {text.startCta}
                    <span className="hp-cta-arrow"><IconArrow /></span>
                  </Link>
                  <Link href="/auth/login" className="hp-ghost">{text.loginCta}</Link>
                </>
              )}
            </div>

            <ul className="hp-rise hp-d4 hp-trust">
              {hero.trust.map((item) => (
                <li key={item}>
                  <span className="hp-trust-check"><IconCheck /></span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── Témoignages ── */}
        <section className="hp-testi" aria-labelledby="hp-testi-title">
          <header className="hp-testi-head">
            <p className="hp-eyebrow">{text.testimonials.eyebrow}</p>
            <h2 id="hp-testi-title" className="hp-h2">{text.testimonials.title}</h2>
          </header>
          <div className="hp-testi-viewport" role="region" aria-label={text.testimonials.label} tabIndex={0}>
            <div className="hp-testi-track">
              <TestimonialList items={text.testimonials.items} />
              <TestimonialList items={text.testimonials.items} hidden />
            </div>
          </div>
        </section>

        {/* ── Démonstration vidéo ── */}
        <DemoVideoSection />

        {/* ── Pourquoi Inovexa ERP ── */}
        <section className="hp-section" aria-labelledby="hp-why-title">
          <div className="hp-wrap">
            <header className="hp-head">
              <p className="hp-eyebrow">{text.why.eyebrow}</p>
              <h2 id="hp-why-title" className="hp-h2">{text.why.title}</h2>
              <p className="hp-lead">{text.why.lead}</p>
            </header>
            <ul className="hp-cards">
              <li className="hp-card hp-card-ai">
                <NeroBadge pose="thinking" size={84} className="hp-ai-nero" lazy />
                <div>
                  <h3 className="hp-card-title">
                    {text.why.ai.title} <span className="hp-ai-badge">{text.why.ai.badge}</span>
                  </h3>
                  <p className="hp-card-desc">{text.why.ai.desc}</p>
                </div>
              </li>
              {text.why.features.map((f, i) => {
                const Icon = FEATURE_ICONS[i] ?? IconTarget;
                return (
                  <li key={f.title} className="hp-card">
                    <span className="hp-card-icon"><Icon /></span>
                    <div>
                      <h3 className="hp-card-title">{f.title}</h3>
                      <p className="hp-card-desc">{f.desc}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ── Modules ── */}
        <section className="hp-section hp-tint" aria-labelledby="hp-modules-title">
          <div className="hp-wrap">
            <header className="hp-head">
              <p className="hp-eyebrow">{fillText(text.modules.eyebrow, { n: ALL_MODULES.length })}</p>
              <h2 id="hp-modules-title" className="hp-h2">{text.modules.title}</h2>
              <p className="hp-lead">{text.modules.lead}</p>
            </header>
            {/* Quatre cartes de même taille : deux colonnes × deux rangées de même hauteur (la plus haute des quatre) */}
            <div className="hp-groups">
              {GROUP_ORDER.map((id) => {
                const group = MODULE_GROUPS.find((g) => g.id === id);
                if (!group) return null;
                return (
                  <article key={group.id} className="hp-group" data-group={group.id}>
                    <h3 className="hp-group-title">{pick(group.label, lang)}</h3>
                    <ul className="hp-modules">
                      {group.modules.map((key) => (
                        <li key={key}>
                          <span className="hp-module-icon"><ModuleIcon name={key} size={18} /></span>
                          <span>
                            <strong>{pick(MODULE_INFO[key].label, lang)}</strong>
                            <span className="hp-module-desc">{pick(MODULE_INFO[key].desc, lang)}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
            <p className="hp-more"><Link href={to("/products")} className="hp-link">{text.modules.cta} <IconArrow /></Link></p>
          </div>
        </section>

        {/* ── Secteurs ── */}
        <section className="hp-section" aria-labelledby="hp-sectors-title">
          <div className="hp-wrap">
            <header className="hp-head">
              <p className="hp-eyebrow">{fillText(text.sectors.eyebrow, { n: SECTORS.length })}</p>
              <h2 id="hp-sectors-title" className="hp-h2">{text.sectors.title}</h2>
              <p className="hp-lead">{text.sectors.lead}</p>
            </header>
            <ul className="hp-sectors">
              {sortEditions(SECTORS).map((sector) => (
                <li key={sector.code}>
                  <Link href={to(`/sectors/${sector.code}`)} className="hp-sector">
                    <EditionLogo code={sector.code} size="md" />
                    <span className="hp-sector-name">{editionName(sector.code, lang, pick(sector.name, lang))}</span>
                    <span className="hp-sector-tag">{editionTagline(sector.code, lang)}</span>
                    <span className="hp-sector-count">{fillText(text.sectors.count, { n: editionModules(sector.code, lang).length || sector.modules.length })}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="hp-more"><Link href={to("/sectors")} className="hp-link">{text.sectors.cta} <IconArrow /></Link></p>
          </div>
        </section>

        {/* ── Votre marché : une carte par marché, chacune mène à sa page (/markets/<code>) ── */}
        <section className="hp-section hp-markets" aria-labelledby="hp-markets-title">
          <div className="hp-wrap">
            <header className="hp-head">
              <p className="hp-eyebrow">{text.markets.eyebrow}</p>
              <h2 id="hp-markets-title" className="hp-h2">{text.markets.title}</h2>
              <p className="hp-lead">{text.markets.lead}</p>
            </header>
            <ul className="hp-market-grid">
              {MARKET_CODES.map((code) => {
                const card = HOME_MARKET_CARDS[lang][code];
                return (
                  <li key={code}>
                    <Link href={to(`/markets/${code}`)} className="hp-market">
                      <span className="hp-market-name">{MARKET_NAMES[code][lang]}</span>
                      <span className="hp-market-countries">{card.countries}</span>
                      <span className="hp-market-pitch">{card.pitch}</span>
                      <span className="hp-market-open">{text.markets.open} <IconArrow /></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className="hp-more"><Link href={to("/markets")} className="hp-link">{text.markets.all} <IconArrow /></Link></p>
          </div>
        </section>

        {/* ── Démarrage ── */}
        <section className="hp-section hp-tint" aria-labelledby="hp-steps-title">
          <div className="hp-wrap">
            <header className="hp-head">
              <p className="hp-eyebrow">{text.steps.eyebrow}</p>
              <h2 id="hp-steps-title" className="hp-h2">{text.steps.title}</h2>
            </header>
            <ol className="hp-steps">
              {text.steps.items.map((step, i) => (
                <li key={step.title} className="hp-step">
                  <span className="hp-step-num" aria-hidden="true">{i + 1}</span>
                  <h3 className="hp-card-title">{step.title}</h3>
                  <p className="hp-card-desc">{step.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── ERP gratuit · 100 % en ligne ── */}
        <section id="gratuit" className="hp-section" aria-labelledby="hp-free-title">
          <div className="hp-wrap">
            <div className="hp-free">
              <span className="hp-free-icon" aria-hidden="true"><IconGift /></span>
              <div className="hp-free-body">
                <p className="hp-eyebrow">{text.free.eyebrow}</p>
                <h2 id="hp-free-title" className="hp-h2">{text.free.title}</h2>
                <p className="hp-lead">{text.free.lead}</p>
                <ul className="hp-free-list">
                  {FREE_INCLUDED.map((item) => (
                    <li key={item.fr}>
                      <span className="hp-trust-check"><IconCheck /></span>
                      {pick(item, lang)}
                    </li>
                  ))}
                </ul>
                <div className="hp-actions">
                  <Link href={workspace ?? "/auth/register"} className="hp-cta">
                    {workspace ? text.dashboardCta : text.free.cta}
                    <span className="hp-cta-arrow"><IconArrow /></span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Dernier appel ── */}
        <section className="hp-band" aria-labelledby="hp-final-title">
          <Nero pose="success" size={200} className="hp-band-nero" lazy />
          <div className="hp-wrap">
            <h2 id="hp-final-title" className="hp-h2">{text.final.title}</h2>
            <p className="hp-lead">{text.final.lead}</p>
            <div className="hp-actions">
              <Link href={workspace ?? "/auth/register"} className="hp-cta hp-cta-light">
                {workspace ? text.dashboardCta : text.final.primary}
                <span className="hp-cta-arrow"><IconArrow /></span>
              </Link>
              <Link href={to("/products")} className="hp-ghost hp-ghost-light">{text.final.secondary}</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="hp-footer">
        <div className="hp-wrap hp-footer-grid">
          <div>
            <Link href={to("/")} className="st-brand" aria-label="Inovexa ERP">
              <img src="/images/logo-92.png" alt="" width={92} height={77} />
              <span className="st-brand-name" lang="en" dir="ltr"><b>INOV</b>EXA <span>ERP</span></span>
            </Link>
            <p className="hp-footer-tagline">{text.footer.tagline}</p>
          </div>
          <nav aria-label={text.footer.product}>
            <h2 className="hp-footer-title">{text.footer.product}</h2>
            <ul>
              <li><Link href={to("/products")}>{text.header.products}</Link></li>
              <li><Link href={to("/blog")}>{text.header.blog}</Link></li>
            </ul>
          </nav>
          <nav aria-label={text.footer.company}>
            <h2 className="hp-footer-title">{text.footer.company}</h2>
            <ul>
              <li><Link href={to("/about")}>{text.header.about}</Link></li>
              <li><Link href={to("/contact")}>{text.header.contact}</Link></li>
            </ul>
          </nav>
          <nav aria-label={text.footer.account}>
            <h2 className="hp-footer-title">{text.footer.account}</h2>
            <ul>
              <li><Link href="/auth/login">{text.header.login}</Link></li>
              <li><Link href="/auth/register">{text.footer.signup}</Link></li>
              <li><a href="mailto:contact@inovexa-erp.com" dir="ltr">contact@inovexa-erp.com</a></li>
              <li><a href="tel:+21626583168" dir="ltr">+216 26 583 168</a></li>
            </ul>
          </nav>
        </div>
        <div className="hp-wrap hp-footer-legal">
          <p suppressHydrationWarning>
            © {year} Inovexa ERP. {text.footer.rights} · {text.footer.partOf}{" "}
            <a href="https://msai-systems.com" target="_blank" rel="noopener noreferrer">MSAI Systems</a>
          </p>
          <p>
            <Link href={to("/privacy")}>{text.footer.privacy}</Link>
            <Link href={to("/terms")}>{text.footer.terms}</Link>
            {GA_MEASUREMENT_ID ? <CookieSettingsButton label={text.footer.cookies} /> : null}
          </p>
        </div>
      </footer>

      <style dangerouslySetInnerHTML={{ __html: STYLES }} />
    </div>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────
const STYLES = `
  .home-page {
    --hp-bg: #f8f7ff;
    --hp-text: #1E1035;
    --hp-muted: #3d3560;
    --hp-accent: #5b3fe0;
    --hp-accent-deep: #2E1065;
    --hp-line: rgba(91, 63, 224, 0.16);
    --hp-glass: rgba(255, 255, 255, 0.78);
    --hp-wave: linear-gradient(90deg, #6a54e7 0%, #8450e7 28%, #e659b0 62%, #fb7b6f 82%, #fdba69 100%);
    --hp-pad: clamp(16px, 4vw, 56px);
    /* Hauteur de l'en-tête (barre + liseré) : voir components/site/site-header.css */
    --hp-header: 67px;
    color-scheme: light;
    min-height: 100dvh;
    background: var(--hp-bg);
    color: var(--hp-text);
    font-family: var(--font-poppins), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    font-size: 16px;
    line-height: 1.6;
    -webkit-font-smoothing: antialiased;
    /* « clip » : rien ne déborde sur les côtés, sans créer de zone de défilement (l'en-tête reste collé en haut) */
    overflow-x: clip;
  }
  .home-page *, .home-page *::before, .home-page *::after { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  .home-page :focus-visible { outline: 2px solid #7c5cff; outline-offset: 3px; border-radius: 10px; }
  .home-page ul, .home-page ol { list-style: none; margin: 0; padding: 0; }
  .home-page h1, .home-page h2, .home-page h3, .home-page p { margin: 0; }
  .hp-wrap { width: 100%; max-width: 1180px; margin: 0 auto; }

  /* ══ Premier écran ══ */
  .hp-hero {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: calc(100vh - var(--hp-header));
    min-height: calc(100dvh - var(--hp-header));
    padding: clamp(16px, 2.3vh, 28px) var(--hp-pad) clamp(64px, 15vh, 150px);
  }
  /* Image plein cadre, ancrée à DROITE : le portable reste toujours visible */
  .hp-bg-img { position: absolute; inset: 0; z-index: -3; width: 100%; height: 100%; object-fit: cover; object-position: 100% 55%; user-select: none; -webkit-user-drag: none; }
  /* Aucun voile sur l'image : elle s'affiche telle quelle, avec toutes ses couleurs. Le titre reste lisible parce que la partie
     gauche de l'image est claire ; les petits écrans sont réglés plus bas (voir « Tablette et téléphone »). */

  .hp-hero-content { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: flex-start; width: 100%; max-width: min(720px, 52vw); }
  .hp-title { margin: 0 !important; font-size: clamp(32px, min(4.6vw, 7.4vh), 68px); font-weight: 700; line-height: 1.07; letter-spacing: -0.03em; text-wrap: balance; color: var(--hp-text); }
  .hp-subtitle { margin-top: clamp(14px, 2.2vh, 22px) !important; max-width: 600px; color: var(--hp-muted); font-size: clamp(16px, min(1.35vw, 2.6vh), 20px); line-height: 1.55; }

  /* Boutons */
  .hp-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 14px; margin-top: clamp(22px, 3.6vh, 36px); }
  .hp-cta, .hp-ghost { display: inline-flex; align-items: center; justify-content: center; min-height: 54px; padding: 10px 28px; border-radius: 999px; font-family: inherit; font-size: 16.5px; line-height: 1.25; text-align: center; text-decoration: none; cursor: pointer; }
  .hp-cta { gap: 10px; border: 0; background: var(--hp-accent-deep); color: #fff !important; font-weight: 700; box-shadow: 0 12px 34px rgba(76, 29, 149, 0.34); transition: transform 0.2s, box-shadow 0.2s; }
  .hp-cta:hover { transform: translateY(-2px); box-shadow: 0 16px 40px rgba(76, 29, 149, 0.42); }
  .hp-cta:active { transform: translateY(0); }
  .hp-cta-arrow { display: inline-flex; transition: transform 0.2s; }
  .hp-cta:hover .hp-cta-arrow { transform: translateX(3px); }
  .hp-ghost { border: 1px solid rgba(46, 16, 101, 0.28); background: rgba(255, 255, 255, 0.6); color: var(--hp-text) !important; font-weight: 600; backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); transition: background 0.2s, border-color 0.2s; }
  .hp-ghost:hover { background: #fff; border-color: rgba(46, 16, 101, 0.5); }

  /* Garanties sous les boutons */
  .hp-trust { display: flex; flex-wrap: wrap; gap: 8px 22px; margin-top: clamp(18px, 3vh, 28px) !important; color: var(--hp-text); font-size: 16.5px; font-weight: 500; }
  .hp-trust li { display: inline-flex; align-items: center; gap: 8px; }
  .hp-trust-check { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 22px; height: 22px; border-radius: 50%; background: rgba(34, 197, 94, 0.16); color: #15803d; }

  /* ── Orbite des modules : même cadrage que .hp-bg-img (object-fit: cover ; object-position: 100% 55%) ── */
  .hp-orbit { position: absolute; inset: 0; z-index: 1; pointer-events: none; container-type: size; }
  .hp-orbit-box {
    --u: max(calc(100vw / 1672), calc(100vh / 941));
    position: absolute;
    width: calc(1672 * var(--u));
    height: calc(941 * var(--u));
    left: calc(100vw - 1672 * var(--u));
    top: calc((100vh - 941 * var(--u)) * 0.55);
  }
  @supports (width: 1cqw) {
    .hp-orbit-box {
      --u: max(calc(100cqw / 1672), calc(100cqh / 941));
      left: calc(100cqw - 1672 * var(--u));
      top: calc((100cqh - 941 * var(--u)) * 0.55);
    }
  }
  .hp-orbit-lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .home-page .hp-orbit-list { position: absolute; inset: 0; }
  .hp-orbit-item { position: absolute; width: calc(48 * var(--u)); height: calc(48 * var(--u)); transform: translate(-50%, -50%); pointer-events: auto; animation: hpOrbitIn 0.5s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(380ms + var(--i, 0) * 28ms); }
  .hp-orbit-item:hover, .hp-orbit-item:focus-within { z-index: 3; }
  .hp-orbit-link { display: block; width: 100%; height: 100%; color: inherit; text-decoration: none; border-radius: calc(13 * var(--u)); outline: none; }
  .hp-orbit-link:focus-visible { box-shadow: 0 0 0 3px #fff, 0 0 0 6px rgba(75, 55, 226, 0.75); }
  .hp-orbit-tile { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; border-radius: calc(13 * var(--u)); background: linear-gradient(150deg, rgba(255, 255, 255, 0.86) 0%, rgba(255, 255, 255, 0.6) 100%); border: 1px solid rgba(255, 255, 255, 0.8); box-shadow: 0 10px 24px rgba(40, 30, 150, 0.14), 0 0 20px rgba(255, 255, 255, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.85); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); color: #4B37E2; transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s, border-color 0.22s; }
  .hp-orbit-tile svg { width: 50%; height: 50%; overflow: visible; }
  .hp-orbit-item:hover .hp-orbit-tile, .hp-orbit-item:focus-within .hp-orbit-tile { transform: translateY(-3px) scale(1.12); border-color: rgba(109, 40, 217, 0.45); box-shadow: 0 16px 32px rgba(40, 30, 150, 0.24), 0 0 26px rgba(255, 255, 255, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.9); }
  .hp-orbit-tip { position: absolute; left: 50%; top: calc(100% + 12px); transform: translate(-50%, -6px); padding: 6px 12px; border-radius: 999px; background: #2E1065; color: #fff; font-size: 15px; font-weight: 600; line-height: 1.2; white-space: nowrap; box-shadow: 0 10px 24px rgba(17, 12, 46, 0.25); opacity: 0; pointer-events: none; transition: opacity 0.18s ease, transform 0.18s ease; }
  .hp-orbit-tip::after { content: ""; position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); border: 6px solid transparent; border-bottom-color: #2E1065; }
  .hp-orbit-item:hover .hp-orbit-tip, .hp-orbit-item:focus-within .hp-orbit-tip { opacity: 1; transform: translate(-50%, 0); }
  /* Dernière icône, près du bord droit : bulle alignée à droite pour ne pas être coupée */
  .hp-orbit-item.is-end .hp-orbit-tip { left: auto; right: -6px; transform: translate(0, -6px); }
  .hp-orbit-item.is-end:hover .hp-orbit-tip, .hp-orbit-item.is-end:focus-within .hp-orbit-tip { transform: translate(0, 0); }
  .hp-orbit-item.is-end .hp-orbit-tip::after { left: auto; right: calc(24 * var(--u)); transform: none; }
  @keyframes hpOrbitIn { from { opacity: 0; transform: translate(-50%, -50%) scale(0.85); } to { opacity: 1; transform: translate(-50%, -50%); } }

  /* Le texte s'arrête avant la première icône de l'orbite (bord gauche = 100vw − 768,7 px d'image × échelle du fond) */
  @media (min-width: 1200px) {
    .hp-hero-content { max-width: min(720px, 52vw, calc(100vw - 777.6 * max(100vw / 1672, (100vh - var(--hp-header)) / 941) - var(--hp-pad) - 32px)); }
  }

  /* Tablette et téléphone : le texte occupe la largeur, l'orbite est masquée */
  @media (max-width: 1199px) {
    .hp-orbit { display: none; }
    .hp-hero-content { max-width: 680px; }
  }
  @media (max-width: 1199px) and (orientation: portrait) { .hp-bg-img { object-position: 0% center; } }
  @media (max-width: 640px) {
    .hp-hero { justify-content: flex-start; padding-top: 36px; padding-bottom: 56px; }
    .hp-actions { flex-direction: column; align-items: stretch; width: 100%; }
    .hp-cta, .hp-ghost { width: 100%; min-height: 52px; }
    .hp-trust { flex-direction: column; gap: 8px; }
  }
  /* Ordinateur peu haut : espacements resserrés pour que le premier écran reste entier */
  @media (min-width: 1200px) and (max-height: 700px) {
    .hp-hero { padding-top: 22px; padding-bottom: 30px; }
    .hp-cta, .hp-ghost { min-height: 48px; }
  }

  /* ══ Bande de témoignages ══ */
  .hp-testi { padding: clamp(36px, 5vw, 64px) 0; background: linear-gradient(180deg, #f6f4ff 0%, #eef0ff 100%); border-bottom: 1px solid var(--hp-line); }
  .hp-testi-head { max-width: 1180px; margin: 0 auto clamp(20px, 2.6vw, 32px); padding: 0 var(--hp-pad); text-align: center; }
  .hp-testi-head .hp-eyebrow { margin-bottom: 12px !important; }
  .hp-testi-viewport { overflow: hidden; padding: 6px 0 14px; -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 6%, #000 94%, transparent 100%); mask-image: linear-gradient(90deg, transparent 0, #000 6%, #000 94%, transparent 100%); }
  .hp-testi-track { display: flex; gap: 16px; width: max-content; animation: hpMarquee 70s linear infinite; }
  .hp-testi-viewport:hover .hp-testi-track, .hp-testi-viewport:focus-within .hp-testi-track, .hp-testi-viewport:focus .hp-testi-track { animation-play-state: paused; }
  .hp-testi-list { display: flex; gap: 16px; }
  .hp-testi-card { flex: 0 0 auto; width: clamp(270px, 28vw, 360px); display: flex; }
  .hp-testi-card figure { margin: 0; display: flex; flex-direction: column; justify-content: space-between; gap: 18px; width: 100%; padding: 22px; border-radius: 18px; background: #fff; border: 1px solid var(--hp-line); box-shadow: 0 10px 30px rgba(62, 84, 190, 0.08); }
  .hp-testi-card blockquote { position: relative; margin: 0; padding-top: 30px; color: var(--hp-text); font-size: 16.5px; line-height: 1.55; font-weight: 500; }
  .hp-testi-card blockquote::before { content: "\\201C"; position: absolute; top: -6px; left: -2px; font-size: 54px; line-height: 1; font-weight: 700; color: var(--hp-accent); opacity: 0.35; }
  .hp-testi-card figcaption { display: flex; align-items: center; gap: 12px; }
  .hp-testi-card figcaption strong { display: block; font-size: 15.5px; line-height: 1.3; }
  .hp-testi-role { display: block; color: var(--hp-muted); font-size: 14.5px; line-height: 1.3; }
  .hp-testi-avatar { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 42px; height: 42px; border-radius: 50%; background: var(--hp-wave); color: #fff; font-size: 14.5px; font-weight: 700; letter-spacing: 0.5px; }
  @keyframes hpMarquee { to { transform: translateX(calc(-50% - 8px)); } }

  /* ══ Sections ══ */
  .hp-section { padding: clamp(52px, 7.5vw, 104px) var(--hp-pad); background: #fff; }
  .hp-section.hp-tint { background: linear-gradient(180deg, #f6f4ff 0%, #eef0ff 100%); }
  .hp-head { max-width: 760px; margin-bottom: clamp(26px, 3.6vw, 44px); }
  .hp-eyebrow { display: inline-block; margin-bottom: 14px !important; padding: 6px 14px; border-radius: 999px; background: rgba(91, 63, 224, 0.09); color: var(--hp-accent); font-size: 14.5px; font-weight: 700; letter-spacing: 0.3px; }
  .hp-h2 { font-size: clamp(26px, 3.2vw, 40px); font-weight: 700; line-height: 1.14; letter-spacing: -0.02em; text-wrap: balance; }
  .hp-lead { margin-top: 12px !important; color: var(--hp-muted); font-size: clamp(17px, 1.4vw, 20px); line-height: 1.6; }
  .hp-more { margin-top: clamp(22px, 3vw, 34px) !important; }
  .hp-link { display: inline-flex; align-items: center; gap: 8px; color: var(--hp-accent); font-weight: 700; text-decoration: none; }
  .hp-link:hover { text-decoration: underline; text-underline-offset: 4px; }

  /* Cartes « pourquoi » */
  .hp-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
  .hp-card { display: flex; flex-direction: column; gap: 14px; padding: 22px; border-radius: 18px; background: #fff; border: 1px solid var(--hp-line); box-shadow: 0 10px 30px rgba(62, 84, 190, 0.08); transition: transform 0.2s, box-shadow 0.2s; }
  .hp-card:hover { transform: translateY(-3px); box-shadow: 0 16px 38px rgba(62, 84, 190, 0.14); }
  .hp-card-icon { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 46px; height: 46px; border-radius: 13px; background: rgba(91, 63, 224, 0.09); color: var(--hp-accent); }
  .hp-card-title { font-size: 19px; font-weight: 700; line-height: 1.3; color: var(--hp-text); }
  .hp-card-desc { margin-top: 6px !important; color: var(--hp-muted); font-size: 16.5px; line-height: 1.55; }
  /* Carte mise en avant : pleine largeur, contour aux couleurs de la vague */
  .hp-card.hp-card-ai { grid-column: 1 / -1; flex-direction: row; align-items: center; gap: 18px; border: 1.5px solid transparent; background: linear-gradient(120deg, #ffffff 0%, #f5f0ff 55%, #ecfeff 100%) padding-box, var(--hp-wave) border-box; }
  .hp-ai-badge { display: inline-flex; vertical-align: middle; margin-inline-start: 6px; padding: 3px 10px; border-radius: 999px; background: rgba(91, 63, 224, 0.1); color: var(--hp-accent); font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; line-height: 1.4; white-space: nowrap; }

  /* Modules, par groupe */
  /* Quatre cartes identiques : 2 colonnes égales × 2 rangées « 1fr » (les deux rangées prennent la hauteur de la plus haute
     carte) ; la grille se remplit par colonne, donc commercial/insights à gauche et supply/finance à droite. Les cartes
     s'étirent (pas d'align-items: start) et leur contenu reste aligné en haut. */
  .hp-groups { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(2, 1fr); grid-auto-flow: column; gap: 18px; }
  .hp-group { padding: 24px; border-radius: 20px; background: rgba(255, 255, 255, 0.9); border: 1px solid rgba(255, 255, 255, 0.95); box-shadow: 0 12px 32px rgba(62, 84, 190, 0.1); }
  .hp-group-title { margin-bottom: 14px !important; padding-bottom: 12px; border-bottom: 1px solid var(--hp-line); font-size: 19px; font-weight: 700; }
  .hp-modules { display: grid; gap: 14px; }
  .hp-modules li { display: flex; align-items: center; gap: 12px; }
  .hp-module-icon { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 36px; height: 36px; border-radius: 10px; background: rgba(91, 63, 224, 0.09); color: var(--hp-accent); }
  .hp-modules strong { display: block; font-size: 17px; font-weight: 700; line-height: 1.35; }
  .hp-module-desc { display: block; margin-top: 2px; color: var(--hp-muted); font-size: 15.5px; line-height: 1.5; }

  /* Secteurs */
  .hp-sectors { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 14px; }
  .hp-sector { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; height: 100%; padding: 18px; border-radius: 16px; background: #fff; border: 1px solid var(--hp-line); color: var(--hp-text); text-decoration: none; transition: transform 0.2s, border-color 0.2s, box-shadow 0.2s; }
  .hp-sector:hover { transform: translateY(-3px); border-color: rgba(91, 63, 224, 0.5); box-shadow: 0 14px 30px rgba(62, 84, 190, 0.14); }
  .hp-sector-icon { display: inline-flex; align-items: center; justify-content: center; width: 42px; height: 42px; border-radius: 12px; background: linear-gradient(140deg, rgba(106, 84, 231, 0.14), rgba(230, 89, 176, 0.14)); color: var(--hp-accent); }
  .hp-sector-name { font-size: 17px; font-weight: 700; line-height: 1.3; }
  .hp-sector-tag { color: var(--hp-muted); font-size: 14px; line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
  .hp-sector-count { margin-top: auto; color: var(--hp-accent); font-size: 14px; font-weight: 700; }

  /* Votre marché : la section prolonge celle des secteurs (même fond blanc, pas de second grand espace au-dessus) */
  .hp-markets { padding-top: 0; }
  .hp-market-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
  .hp-market { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; height: 100%; padding: 22px; border-radius: 18px; background: #fff; border: 1px solid var(--hp-line); box-shadow: 0 10px 30px rgba(62, 84, 190, 0.08); color: var(--hp-text); text-decoration: none; transition: transform 0.2s, border-color 0.2s, box-shadow 0.2s; }
  .hp-market:hover { transform: translateY(-3px); border-color: rgba(91, 63, 224, 0.5); box-shadow: 0 14px 30px rgba(62, 84, 190, 0.14); }
  .hp-market-name { font-size: 19px; font-weight: 700; line-height: 1.3; }
  .hp-market-countries { color: var(--hp-accent); font-size: 14.5px; font-weight: 600; line-height: 1.4; }
  .hp-market-pitch { color: var(--hp-muted); font-size: 16px; line-height: 1.55; }
  .hp-market-open { display: inline-flex; align-items: center; gap: 6px; margin-top: auto; padding-top: 6px; color: var(--hp-accent); font-size: 15px; font-weight: 700; }

  /* Étapes */
  .hp-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; counter-reset: none; }
  .hp-step { padding: 26px 24px; border-radius: 20px; background: rgba(255, 255, 255, 0.92); border: 1px solid rgba(255, 255, 255, 0.95); box-shadow: 0 12px 32px rgba(62, 84, 190, 0.1); }
  .hp-step-num { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; margin-bottom: 16px; border-radius: 50%; background: var(--hp-wave); color: #fff; font-size: 17px; font-weight: 800; }

  /* ERP gratuit · 100 % en ligne */
  .hp-free { display: flex; gap: clamp(18px, 2.6vw, 30px); align-items: flex-start; padding: clamp(24px, 3.6vw, 44px); border-radius: 24px; border: 2px solid transparent; background: linear-gradient(120deg, #ffffff 0%, #f5f0ff 55%, #ecfeff 100%) padding-box, var(--hp-wave) border-box; box-shadow: 0 20px 48px rgba(91, 63, 224, 0.14); }
  .hp-free-icon { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 58px; height: 58px; border-radius: 16px; background: linear-gradient(140deg, #6D28D9 0%, #A21CAF 100%); color: #fff; box-shadow: 0 12px 26px rgba(109, 40, 217, 0.3); }
  .hp-free-body { min-width: 0; flex: 1; }
  .hp-free-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 12px 26px; margin-top: clamp(20px, 2.6vw, 28px) !important; font-size: 16.5px; font-weight: 500; }
  .hp-free-list li { display: flex; align-items: flex-start; gap: 10px; line-height: 1.45; }
  .hp-free-list .hp-trust-check { margin-top: calc((1.45em - 22px) / 2); }

  /* Dernier appel */
  .hp-band { position: relative; overflow: hidden; padding: clamp(52px, 7vw, 92px) var(--hp-pad); background: linear-gradient(105deg, #2c21a8 0%, #5a35d6 44%, #a53fd0 72%, #ea4f96 90%, #fda85a 100%); color: #fff; }
  .hp-band .hp-wrap { position: relative; z-index: 1; max-width: 860px; text-align: center; }
  /* Nero lève les bras : au-dessus du titre sur petit écran, debout sur le pied de page à droite sur grand écran. */
  .hp-band-nero { display: block; margin: 0 auto 14px; height: 120px !important; filter: drop-shadow(0 12px 18px rgba(18, 6, 70, 0.4)); }
  @media (min-width: 1000px) {
    .hp-band-nero { position: absolute; right: max(var(--hp-pad), calc((100% - 1180px) / 2 + var(--hp-pad))); bottom: 0; margin: 0; height: clamp(150px, 14vw, 230px) !important; }
    /* Le texte reste à gauche de Nero : la phrase d'appel passe sur deux lignes plutôt que de s'étirer jusque sous lui. */
    .hp-band .hp-lead { max-width: 580px; margin-inline: auto; text-wrap: balance; }
  }
  .hp-band .hp-h2 { color: #fff; }
  .hp-band .hp-lead { color: rgba(255, 255, 255, 0.92); }
  .hp-band .hp-actions { justify-content: center; }
  .hp-cta-light { background: #fff; color: #2c21a8 !important; box-shadow: 0 12px 34px rgba(20, 12, 80, 0.3); }
  .hp-ghost-light { background: transparent; border-color: rgba(255, 255, 255, 0.7); color: #fff !important; }
  .hp-ghost-light:hover { background: rgba(255, 255, 255, 0.14); border-color: #fff; }

  /* Pied de page */
  .hp-footer { padding: clamp(36px, 5vw, 60px) var(--hp-pad) 24px; background: linear-gradient(160deg, #1c1a4f 0%, #262272 100%); color: #c9cdf5; font-size: 16px; }
  .hp-footer a { color: #dfe2ff; text-decoration: none; }
  .hp-footer a:hover { color: #fff; text-decoration: underline; }
  .hp-footer-grid { display: grid; grid-template-columns: 1.6fr 1fr 1fr 1.3fr; gap: 32px; }
  .hp-footer .st-brand-name { color: #fff; }
  .hp-footer .st-brand-name span { color: #b2aefc; }
  .hp-footer-tagline { margin-top: 14px !important; max-width: 320px; }
  .hp-footer-title { margin: 0 0 12px; font-size: 14.5px; font-weight: 700; letter-spacing: 0.8px; text-transform: uppercase; color: #fff; }
  .hp-footer ul { display: grid; gap: 8px; }
  .hp-footer-legal { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px 24px; margin-top: 34px; padding-top: 18px; border-top: 1px solid rgba(255, 255, 255, 0.16); font-size: 15px; }
  .hp-footer-legal p { display: flex; flex-wrap: wrap; gap: 6px 18px; }

  /* ══ Écrans plus étroits ══ */
  @media (max-width: 1100px) {
    .hp-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .hp-sectors { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .hp-market-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 860px) {
    /* Une seule colonne : même largeur pour les quatre cartes, hauteur propre à chacune (pas de grand vide sous les courtes) */
    .hp-groups { grid-template-rows: none; grid-auto-flow: row; }
    .hp-groups, .hp-steps { grid-template-columns: 1fr; }
    .hp-footer-grid { grid-template-columns: 1fr 1fr; }
  }
  @media (max-width: 560px) {
    .hp-cards, .hp-market-grid { grid-template-columns: 1fr; }
    .hp-market { padding: 18px; }
    .hp-card.hp-card-ai, .hp-free { flex-direction: column; align-items: flex-start; }
    .hp-sectors { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .hp-sector { padding: 14px; }
    .hp-group { padding: 20px 18px; }
    .hp-footer-grid { grid-template-columns: 1fr; }
  }

  /* ══ Apparition du premier écran (sans JavaScript) ══ */
  .hp-rise { animation: hpRise 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }
  .hp-slide { animation: hpSlide 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }
  .hp-d2 { animation-delay: 140ms; } .hp-d3 { animation-delay: 220ms; } .hp-d4 { animation-delay: 300ms; }
  @keyframes hpRise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
  @keyframes hpSlide { from { transform: translateY(14px); } to { transform: none; } }
  @media (prefers-reduced-motion: reduce) {
    .hp-rise, .hp-slide, .hp-orbit-item, .hp-testi-track { animation: none !important; }
    /* Sans animation : la bande se parcourt au doigt ou au clavier, une seule fois */
    .hp-testi-viewport { overflow-x: auto; -webkit-mask-image: none; mask-image: none; }
    .hp-testi-list[aria-hidden="true"] { display: none; }
    .hp-cta, .hp-cta-arrow, .hp-ghost, .hp-card, .hp-sector, .hp-market, .hp-orbit-tile, .hp-orbit-tip { transition: none !important; }
    .hp-cta:hover, .hp-card:hover, .hp-sector:hover, .hp-market:hover, .hp-orbit-item:hover .hp-orbit-tile { transform: none; }
  }
`;
