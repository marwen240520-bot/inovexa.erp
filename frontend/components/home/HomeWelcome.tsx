"use client";
// components/home/HomeWelcome.tsx
// Message d'invitation de la page d'accueil. Aux visiteurs sans session, Nero dit « commencez gratuitement » (tous les
// modules, sans carte bancaire ni abonnement : c'est l'offre du site) et propose de créer un compte ou de se connecter.
//  - fenêtre au centre de l'écran, page floutée derrière ; elle apparaît quelques secondes après l'affichage de la page
//    (le visiteur voit d'abord le premier écran) ;
//  - vraie fenêtre modale : le clavier reste dedans (Tab), la page derrière ne défile pas (et ne bouge pas : la barre
//    de défilement du navigateur reste en place) ;
//  - elle se ferme avec ✕, Échap ou un clic sur le fond flouté, et ne revient pas tant que l'onglet reste ouvert
//    (ni après un clic sur « Créer mon compte » ou « Se connecter ») ;
//  - elle n'est écrite nulle part dans le HTML du serveur : la page vue par les moteurs de recherche ne change pas.
// Les textes viennent de homeTexts.ts (welcome) ; le bouton « Se connecter » reprend loginCta.
import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { NeroBadge } from "@/components/ui/Nero";
import type { HomeText } from "./homeTexts";

/** Clé de sessionStorage : posée quand le visiteur ferme le message ou choisit l'une des deux pages. */
const CLOSED_KEY = "inovexa:home-welcome-closed";
/** Délai avant l'apparition, en ms, à partir du moment où la page est visible (écran de chargement retiré). */
const SHOW_AFTER_MS = 4000;
/** Durée de l'animation de sortie, en ms (la même que .hw-overlay.is-leaving). */
const LEAVE_MS = 200;
/** Éléments qui prennent le focus dans la fenêtre. */
const FOCUSABLE = "a[href], button:not([disabled])";
/** Touches qui feraient défiler la page derrière la fenêtre. */
const SCROLL_KEYS = new Set([" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"]);

type Phase = "waiting" | "shown" | "leaving" | "closed";

interface HomeWelcomeProps {
  text: HomeText["welcome"];
  /** « Se connecter » */
  loginLabel: string;
}

/** Le visiteur a-t-il déjà fermé le message pendant cette session ? (Faux côté serveur : le rendu y est vide de toute façon.) */
function wasClosed(): boolean {
  if (typeof window === "undefined") return false;
  try { return sessionStorage.getItem(CLOSED_KEY) !== null; } catch { return false; /* stockage indisponible : on affiche le message */ }
}

/** Retient que le message ne doit plus revenir dans cet onglet. */
function markClosed(): void {
  try { sessionStorage.setItem(CLOSED_KEY, "1"); } catch { /* ignoré */ }
}

export default function HomeWelcome({ text, loginLabel }: HomeWelcomeProps): React.ReactElement | null {
  // « waiting » et « closed » ne rendent rien : le serveur et le premier rendu du navigateur produisent le même HTML (vide).
  const [phase, setPhase] = useState<Phase>(() => (wasClosed() ? "closed" : "waiting"));
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();

  // Apparition différée.
  useEffect(() => {
    if (phase !== "waiting") return undefined;
    const timer = window.setTimeout(() => setPhase("shown"), SHOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // Sortie : fondu, puis la fenêtre est retirée de la page.
  useEffect(() => {
    if (phase !== "leaving") return undefined;
    const timer = window.setTimeout(() => setPhase("closed"), LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const close = useCallback(() => {
    markClosed();
    setPhase((current) => (current === "shown" ? "leaving" : current));
  }, []);

  // Fenêtre ouverte : le focus y entre et n'en sort pas, Échap la ferme, la page derrière ne défile pas.
  // Le défilement est bloqué par les événements (molette, doigt, touches) et non avec « overflow: hidden » sur <html> :
  // la barre de défilement disparaîtrait, et la page, floutée derrière, sauterait de la largeur de la barre.
  useEffect(() => {
    if (phase !== "shown") return undefined;
    const dialog = dialogRef.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      // Espace sur un bouton le déclenche : on le laisse faire. Les autres touches de défilement n'agissent pas sur la page.
      if (SCROLL_KEYS.has(e.key)) { if (!(e.key === " " && e.target instanceof HTMLButtonElement)) e.preventDefault(); return; }
      if (e.key !== "Tab" || !dialog) return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) { e.preventDefault(); return; }
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === firstItem || active === dialog || !dialog.contains(active))) { e.preventDefault(); lastItem.focus(); }
      else if (!e.shiftKey && (active === lastItem || !dialog.contains(active))) { e.preventDefault(); firstItem.focus(); }
    };
    document.addEventListener("keydown", onKey);

    // Molette et doigt : bloqués partout, sauf dans la fenêtre si elle-même défile (écran très bas). Le zoom (Ctrl + molette,
    // pincement à deux doigts) reste possible.
    const blockScroll = (e: Event) => {
      if ((e instanceof WheelEvent && e.ctrlKey) || (typeof TouchEvent !== "undefined" && e instanceof TouchEvent && e.touches.length > 1)) return;
      const inside = dialog !== null && e.target instanceof Node && dialog.contains(e.target);
      if (inside && dialog.scrollHeight > dialog.clientHeight + 1) return;
      e.preventDefault();
    };
    document.addEventListener("wheel", blockScroll, { passive: false });
    document.addEventListener("touchmove", blockScroll, { passive: false });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("wheel", blockScroll);
      document.removeEventListener("touchmove", blockScroll);
      if (opener && opener !== document.body && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [phase, close]);

  if (phase === "waiting" || phase === "closed") return null;

  return (
    <>
      <style>{STYLES}</style>
      {/* Fond flouté : un appui dessus (et non un glissement parti de la fenêtre) ferme le message. */}
      <div
        className={"hw-overlay" + (phase === "leaving" ? " is-leaving" : "")}
        onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}
      >
        <div ref={dialogRef} className="hw-card" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descId} tabIndex={-1}>
          <button type="button" className="hw-close" onClick={close} aria-label={text.close}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>

          <div className="hw-head">
            {/* Deux tailles de Nero : grand au centre de la fenêtre, petit quand l'écran est très bas (téléphone en paysage). */}
            <NeroBadge pose="wave" size={76} className="hw-nero hw-nero-lg" />
            <NeroBadge pose="wave" size={46} className="hw-nero hw-nero-sm" lazy />
            <p id={titleId} className="hw-title">{text.title}</p>
          </div>
          {/* Accroche sur sa ligne, puis ce qui est inclus ; le point final de l'accroche sépare les deux à la lecture vocale. */}
          <p id={descId} className="hw-offer">
            <strong className="hw-offer-lead">{text.offerLead}</strong>{" "}
            <span className="hw-offer-detail">{text.offerDetail}</span>
          </p>

          <div className="hw-body">
            <div className="hw-new">
              <p className="hw-q">{text.newQuestion}</p>
              <Link href="/auth/register" className="hw-btn hw-btn-primary" onClick={markClosed}>
                {text.start}
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>
            </div>

            <div className="hw-has">
              <p className="hw-q">{text.hasQuestion}</p>
              <Link href="/auth/login" className="hw-btn hw-btn-ghost" onClick={markClosed}>{loginLabel}</Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// Les variables --hp-* viennent de .home-page (HomePage.tsx), qui contient ce composant.
// z-index 1500 : au-dessus de l'en-tête (50) et de son menu de langue (201), sous l'écran de chargement (2000).
const STYLES = `
  .hw-overlay {
    position: fixed; inset: 0; z-index: 1500; display: grid; place-items: center; padding: 16px;
    background: rgba(30, 14, 76, 0.34); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
    animation: hw-fade 0.3s ease both;
  }
  .hw-overlay.is-leaving { animation: hw-fade-out 0.2s ease-in both; }
  /* Navigateur sans flou d'arrière-plan : un fond plus sombre garde la fenêtre bien lisible. */
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) { .hw-overlay { background: rgba(30, 14, 76, 0.62); } }
  @keyframes hw-fade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes hw-fade-out { from { opacity: 1; } to { opacity: 0; } }
  @keyframes hw-pop { from { opacity: 0; transform: translateY(16px) scale(0.97); } to { opacity: 1; transform: none; } }

  .hw-card {
    position: relative; width: min(420px, 100%); max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px); overflow-y: auto;
    --hw-radius: 28px; overscroll-behavior: contain; padding: 28px 28px 24px; border-radius: var(--hw-radius); background: #fff; color: var(--hp-text); text-align: center;
    box-shadow: 0 44px 110px rgba(20, 8, 60, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.55);
    animation: hw-pop 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) 0.05s both;
  }
  /* La fenêtre prend le focus par programme : pas de contour autour d'elle. Les règles « *:focus-visible » (globals.css) et
     « .home-page :focus-visible » (HomePage.tsx : contour violet et rayon de 10 px) sont battues par un sélecteur plus précis. */
  .home-page .hw-card:focus, .home-page .hw-card:focus-visible { outline: none; border-radius: var(--hw-radius); }

  .hw-close {
    position: absolute; top: 12px; inset-inline-end: 12px; display: grid; place-items: center; width: 34px; height: 34px;
    border: 0; border-radius: 50%; background: transparent; color: var(--hp-muted); cursor: pointer; transition: background 0.15s, color 0.15s;
  }
  .hw-close:hover { background: rgba(91, 63, 224, 0.1); color: var(--hp-text); }
  /* Au clavier : contour violet autour des deux boutons et du ✕, qui gardent leur forme (pilule, rond). */
  .home-page .hw-card .hw-btn:focus-visible { outline: 2px solid #7c5cff; outline-offset: 3px; border-radius: 999px; }
  .home-page .hw-card .hw-close:focus-visible { outline: 2px solid #7c5cff; outline-offset: 2px; border-radius: 50%; }

  .hw-head { display: flex; flex-direction: column; align-items: center; gap: 12px; }
  .hw-nero { margin-inline: auto; }
  /* NeroBadge fixe « display: block » en style en ligne : !important pour passer devant. */
  .hw-nero-sm { display: none !important; }
  .hw-title { margin: 0; font-size: 23px; font-weight: 700; line-height: 1.25; }
  /* « .hw-card » devant : « .home-page p { margin: 0 } » (HomePage.tsx) a la même force que « .hw-offer » seul et passerait devant. */
  .hw-card .hw-offer { margin: 12px 0 0; }
  .hw-card .hw-offer-lead { display: block; font-size: 18px; font-weight: 700; line-height: 1.3; color: var(--hp-accent); }
  .hw-card .hw-offer-detail { display: block; margin-top: 4px; font-size: 14.5px; line-height: 1.55; color: var(--hp-muted); text-wrap: balance; }

  .hw-body { display: grid; gap: 14px; margin-top: 22px; padding-top: 20px; border-top: 1px solid var(--hp-line); }
  .hw-new { display: grid; gap: 8px; }
  .hw-q { margin: 0; font-size: 13.5px; font-weight: 700; color: var(--hp-accent); }
  .hw-has { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 14px; padding-top: 14px; border-top: 1px dashed var(--hp-line); }

  .hw-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 50px; padding: 0 20px;
    border-radius: 999px; font-size: 16px; font-weight: 700; line-height: 1.2; text-align: center; text-decoration: none;
    transition: transform 0.2s, box-shadow 0.2s, background 0.2s, border-color 0.2s;
  }
  .hw-btn-primary { border: 0; background: var(--hp-accent-deep); color: #fff !important; box-shadow: 0 10px 26px rgba(76, 29, 149, 0.3); }
  .hw-btn-primary:hover { transform: translateY(-1px); box-shadow: 0 14px 30px rgba(76, 29, 149, 0.38); }
  .hw-btn-ghost { width: auto; min-height: 42px; padding: 0 22px; border: 1px solid rgba(46, 16, 101, 0.28); background: #fff; color: var(--hp-text) !important; font-size: 14.5px; font-weight: 600; }
  .hw-btn-ghost:hover { border-color: rgba(46, 16, 101, 0.5); background: var(--hp-bg); }

  /* Téléphone */
  @media (max-width: 480px) {
    .hw-overlay { padding: 12px; }
    .hw-card { --hw-radius: 24px; padding: 24px 18px 18px; }
    .hw-title { font-size: 21px; }
    .hw-card .hw-offer-lead { font-size: 17px; }
    .hw-card .hw-offer-detail { font-size: 14px; }
    .hw-body { margin-top: 18px; padding-top: 18px; }
  }
  /* Écran très bas (téléphone en paysage) : petit Nero à côté du titre, l'accroche et ce qui est inclus sur un même paragraphe,
     les deux boutons sur une rangée. */
  @media (max-height: 560px) {
    .hw-overlay { padding: 10px; }
    .hw-card { --hw-radius: 22px; width: min(460px, 100%); max-height: calc(100vh - 20px); max-height: calc(100dvh - 20px); padding: 14px 18px; text-align: start; }
    .hw-head { flex-direction: row; gap: 12px; padding-inline-end: 34px; }
    .hw-nero-lg { display: none !important; }
    .hw-nero-sm { display: block !important; margin-inline: 0; }
    .hw-q { display: none; }
    .hw-card .hw-offer { margin-top: 8px; }
    .hw-card .hw-offer-lead, .hw-card .hw-offer-detail { display: inline; margin: 0; font-size: 13.5px; line-height: 1.45; }
    .hw-title { font-size: 18px; }
    .hw-body { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 10px; margin-top: 10px; padding-top: 10px; }
    .hw-has { display: block; padding-top: 0; border-top: 0; }
    .hw-btn, .hw-btn-ghost { width: 100%; min-height: 40px; padding: 0 10px; font-size: 14.5px; white-space: nowrap; }
  }

  @media (prefers-reduced-motion: reduce) {
    .hw-overlay, .hw-overlay.is-leaving, .hw-card { animation: none; }
    .hw-btn, .hw-close { transition: none; }
  }
`;
