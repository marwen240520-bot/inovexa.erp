"use client";
// components/onboarding/PageGuide.tsx
// Le bouton « Guide » présent sur chaque page de chaque module du tableau de bord (monté par OnboardingLayer).
// Il ouvre un panneau : à quoi sert la page, puis le guide pas à pas du module qui l'explique. Le panneau s'ouvre
// tout seul à la PREMIÈRE visite de chaque page (le serveur retient les pages déjà vues) ; le bouton le rouvre ensuite.
// Nero (la mascotte, lib/nero.ts) présente la page : il se tient à côté du titre, le texte l'entoure.
import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { openWelcomeTour, updateOnboarding } from "@/lib/onboarding";
import { useOnboardingTexts } from "@/lib/onboardingTexts";
import { pageGuideForPath, pick } from "@/lib/pageGuides";
import { NeroBadge } from "@/components/ui/Nero";
import { OIcon, RICH_CSS, Rich, guideHref } from "./shared";

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Place prise par le bouton rond de l'assistant (marge + diamètre + espace), pour que les deux boutons se côtoient. */
const FAB_END = { desktop: 24 + 58 + 12, mobile: 16 + 52 + 10 };
const FREE_END = { desktop: 24, mobile: 16 };

/** Attente avant l'ouverture automatique : la page a le temps de s'afficher. */
const AUTO_OPEN_MS = 700;
/** La flèche « le guide est ici » : montrée une seule fois par navigateur, après la première fermeture du guide. */
const HINT_KEY = "inovexa.pageGuide.hint";
const HINT_MS = 7000;
/** Le tableau de bord a sa visite guidée : son guide ne s'ouvre pas tout seul. */
const NO_AUTO = ["p-home"];

interface PageGuideProps {
  /** Visite guidée ou écran d'accueil à l'écran : le guide reste fermé. */
  hidden: boolean;
  /** Ouverture automatique à la première visite (réglage « Guide des pages »). */
  auto: boolean;
  /** Pages dont le guide a déjà été ouvert. */
  seen: string[];
}

export default function PageGuide({ hidden, auto, seen }: PageGuideProps) {
  const pathname = usePathname();
  const { language } = useLanguage();
  const tx = useOnboardingTexts();
  // Le panneau est ouvert pour UNE page : changer de page le referme sans effet de bord.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [fab, setFab] = useState(false);
  const [hint, setHint] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);

  const guide = pageGuideForPath(pathname);
  const open = openFor !== null && openFor === pathname && !hidden;
  const key = guide?.key ?? null;
  const known = key !== null && seen.includes(key);
  const handled = useRef<string | null>(null);

  // Première visite d'une page : le guide s'ouvre une fois, puis le serveur retient qu'il a été vu.
  useEffect(() => {
    if (!auto || hidden || !key || known || NO_AUTO.includes(key) || handled.current === key) return;
    const id = window.setTimeout(() => {
      if (handled.current === key) return;
      handled.current = key;
      setOpenFor(pathname);
      void updateOnboarding({ tipSeen: key });
    }, AUTO_OPEN_MS);
    return () => window.clearTimeout(id);
  }, [auto, hidden, key, known, pathname]);

  // Arrivée depuis le guide de démarrage (« ?guide=1 ») : le guide de la page sort, même s'il a déjà été vu.
  useEffect(() => {
    if (hidden || !key) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("guide") !== "1") return;
    const id = window.setTimeout(() => {
      handled.current = key;
      setOpenFor(pathname);
      params.delete("guide");
      const rest = params.toString();
      try { window.history.replaceState(window.history.state, "", pathname + (rest ? `?${rest}` : "") + window.location.hash); } catch { /* adresse laissée telle quelle */ }
      if (!known) void updateOnboarding({ tipSeen: key });
    }, 500);
    return () => window.clearTimeout(id);
  }, [hidden, key, known, pathname]);

  // Le bouton de l'assistant se masque dans Paramètres › Préférences : le bouton Guide reprend alors sa place.
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setFab(!!document.querySelector(".ixa-fab")));
    return () => window.cancelAnimationFrame(id);
  }, [pathname, hidden]);

  const shut = useCallback(() => {
    setOpenFor(null);
    button.current?.focus();
    // Première fermeture : une flèche montre où retrouver le guide.
    try {
      if (!localStorage.getItem(HINT_KEY)) { localStorage.setItem(HINT_KEY, "1"); setHint(true); }
    } catch { /* stockage indisponible : pas de flèche */ }
  }, []);

  useEffect(() => {
    if (!hint) return;
    const id = window.setTimeout(() => setHint(false), HINT_MS);
    return () => window.clearTimeout(id);
  }, [hint]);

  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.stopPropagation(); shut(); return; }
      if (event.key !== "Tab" || !panel.current) return;
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !panel.current.contains(active))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (active === last || !panel.current.contains(active))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, shut]);

  if (!guide || hidden) return null;

  const text = tx.guides.items[guide.guide];
  const end = fab ? FAB_END : FREE_END;
  const vars = { "--pg-end": `${end.desktop}px`, "--pg-end-m": `${end.mobile}px` } as React.CSSProperties;
  const title = pick(guide.title, language);

  return (
    <div className="ix-pg-root" style={vars}>
      <style dangerouslySetInnerHTML={{ __html: PAGE_GUIDE_CSS + RICH_CSS }} />
      <button
        ref={button}
        type="button"
        className="ix-pg-btn"
        onClick={() => setOpenFor(pathname)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={tx.pageGuide.buttonLabel}
        title={tx.pageGuide.buttonLabel}
      >
        <OIcon name="book" size={18} />
        <span>{tx.pageGuide.button}</span>
      </button>

      {hint && !open && (
        <div className="ix-pg-hint" role="status" onClick={() => setHint(false)}>{tx.pageGuide.hint}</div>
      )}

      {open && (
        <>
          <div className="ix-pg-scrim" onClick={shut} aria-hidden="true" />
          <div ref={panel} className="ix-pg-panel" role="dialog" aria-modal="true" aria-labelledby="ix-pg-title">
            <div className="ix-pg-top">
              <span className="ix-pg-kicker"><OIcon name="book" size={16} />{tx.pageGuide.panel}</span>
              <button ref={close} type="button" className="ix-pg-close" onClick={shut} aria-label={tx.pageGuide.close} title={tx.pageGuide.close}>
                <OIcon name="close" size={18} />
              </button>
            </div>
            <div className="ix-pg-scroll">
              <NeroBadge pose="idle" size={70} className="ix-pg-nero" />
              <h2 id="ix-pg-title" className="ix-pg-title">{title}</h2>
              <p className="ix-pg-lead">{pick(guide.text, language)}</p>

              <h3 className="ix-pg-sub">{text.title}</h3>
              <ol className="ix-pg-steps" aria-label={tx.pageGuide.steps}>
                {text.steps.map((step, i) => (
                  <li key={i}>
                    <span className="ix-pg-num" aria-hidden="true">{i + 1}</span>
                    <span className="ix-pg-step"><Rich text={step} /></span>
                  </li>
                ))}
              </ol>
              {text.tip && (
                <p className="ix-pg-tip">
                  <OIcon name="bulb" size={17} />
                  <span><Rich text={text.tip} /></span>
                </p>
              )}
            </div>
            <div className="ix-pg-foot">
              <Link href={guideHref(guide.guide)} className="ix-pg-link ix-pg-primary" onClick={() => setOpenFor(null)}>{tx.pageGuide.open}</Link>
              <button type="button" className="ix-pg-link" onClick={() => { setOpenFor(null); openWelcomeTour(); }}>{tx.pageGuide.replay}</button>
              {auto && <button type="button" className="ix-pg-link" onClick={() => { setOpenFor(null); void updateOnboarding({ tipsOff: true }); }}>{tx.pageGuide.stopAuto}</button>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const PAGE_GUIDE_CSS = `
@keyframes ix-pg-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.ix-pg-root :focus-visible { outline: 2px solid var(--theme-primary, #4f46e5); outline-offset: 2px; }
.ix-pg-btn {
  position: fixed; z-index: 1400; inset-inline-end: var(--pg-end); bottom: 31px; height: 44px; padding: 0 18px 0 14px;
  display: inline-flex; align-items: center; gap: 8px; border-radius: 999px; cursor: pointer;
  font: inherit; font-size: 14px; font-weight: 600; line-height: 1;
  border: 1px solid var(--theme-border); background: var(--theme-surface); color: var(--theme-primary-text, var(--theme-primary, #4f46e5));
  box-shadow: 0 6px 22px rgba(17, 10, 46, .18); transition: background .15s ease, transform .15s ease;
}
.ix-pg-btn:hover { background: var(--theme-surface-hover); }
@keyframes ix-pg-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(5px); } }
.ix-pg-hint {
  position: fixed; z-index: 1400; inset-inline-end: var(--pg-end); bottom: 88px; max-width: 270px; padding: 10px 14px; text-wrap: balance; border-radius: 12px; cursor: pointer;
  font-size: 13.5px; font-weight: 500; line-height: 1.4; color: #fff; background: var(--theme-primary, #4f46e5);
  box-shadow: 0 8px 24px rgba(17, 10, 46, .3); animation: ix-pg-bob 1.1s ease-in-out 4;
}
.ix-pg-hint::after {
  content: ""; position: absolute; bottom: -6px; inset-inline-end: 36px; width: 14px; height: 14px; border-radius: 3px;
  background: var(--theme-primary, #4f46e5); transform: rotate(45deg);
}
.ix-pg-btn:active { transform: scale(.97); }
/* Le contenu de la page se floute derrière le guide ; le menu latéral (ordinateur) ou la barre du bas (téléphone) reste net et visible. */
@keyframes ix-pg-fade { from { opacity: 0; } to { opacity: 1; } }
.ix-pg-scrim {
  position: fixed; inset-block: 0; inset-inline-end: 0; inset-inline-start: 289px; z-index: 1599;
  background: rgba(17, 10, 46, .24); -webkit-backdrop-filter: blur(5px); backdrop-filter: blur(5px); animation: ix-pg-fade .2s ease both;
}
.ix-pg-panel {
  position: fixed; z-index: 1600; inset-inline-end: 16px; bottom: 16px; width: min(420px, calc(100vw - 32px));
  max-height: min(680px, calc(100dvh - 32px)); display: flex; flex-direction: column; overflow: hidden;
  border-radius: 18px; background: var(--theme-surface); color: var(--theme-text); border: 1px solid var(--theme-border);
  box-shadow: 0 24px 70px rgba(17, 10, 46, .35); animation: ix-pg-in .18s cubic-bezier(.2, .8, .2, 1);
}
.ix-pg-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 12px 0 20px; }
.ix-pg-kicker { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: var(--theme-primary-text, var(--theme-primary, #4f46e5)); }
.ix-pg-close {
  width: 36px; height: 36px; padding: 0; border: 0; border-radius: 10px; background: transparent; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; color: var(--theme-text-secondary);
}
.ix-pg-close:hover { background: var(--theme-surface-hover); color: var(--theme-text); }
.ix-pg-scroll { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 6px 20px 18px; }
.ix-pg-nero { float: inline-start; margin: 2px 14px 4px 0; }
.ix-pg-title { margin: 4px 0 8px; font-size: 22px; line-height: 1.2; font-weight: 700; letter-spacing: -.01em; }
.ix-pg-lead { margin: 0; font-size: 14.5px; line-height: 1.6; color: var(--theme-text); }
.ix-pg-sub { clear: both; margin: 22px 0 10px; padding-top: 16px; border-top: 1px solid var(--theme-border); font-size: 15px; font-weight: 600; }
.ix-pg-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.ix-pg-steps li { display: flex; align-items: flex-start; gap: 12px; }
.ix-pg-num {
  flex-shrink: 0; width: 24px; height: 24px; margin-top: 1px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  font-size: 12.5px; font-weight: 700; color: var(--theme-primary-text, var(--theme-primary, #4f46e5));
  background: rgba(var(--theme-primary-rgb, 79, 70, 229), .12);
}
.ix-pg-step { min-width: 0; font-size: 14px; line-height: 1.6; color: var(--theme-text-secondary); }
.ix-pg-tip {
  display: flex; align-items: flex-start; gap: 10px; margin: 16px 0 0; padding: 12px 14px; border-radius: 12px;
  font-size: 13.5px; line-height: 1.55; color: var(--theme-text); background: rgba(var(--theme-primary-rgb, 79, 70, 229), .08);
}
.ix-pg-tip svg { margin-top: 2px; color: var(--theme-primary-text, var(--theme-primary, #4f46e5)); }
.ix-pg-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 18px; padding: 12px 20px 16px; border-top: 1px solid var(--theme-border); }
.ix-pg-link {
  padding: 4px 0; border: 0; background: none; font: inherit; font-size: 13.5px; font-weight: 500; cursor: pointer; text-decoration: none;
  color: var(--theme-text-secondary);
}
.ix-pg-link:hover { color: var(--theme-text); text-decoration: underline; text-underline-offset: 3px; }
.ix-pg-primary { font-weight: 600; color: var(--theme-primary-text, var(--theme-primary, #4f46e5)); }
.ix-pg-primary:hover { color: var(--theme-primary-text, var(--theme-primary, #4f46e5)); }
@media (max-width: 767px) {
  .ix-pg-btn { inset-inline-end: var(--pg-end-m); bottom: 92px; }
  .ix-pg-hint { inset-inline-end: var(--pg-end-m); bottom: 149px; }
  .ix-pg-scrim { inset-inline-start: 0; bottom: var(--pg-bar, 66px); background: rgba(17, 10, 46, .3); }
  .ix-pg-panel { inset-inline: 8px; bottom: calc(var(--pg-bar, 66px) + 8px); width: auto; max-height: calc(100dvh - var(--pg-bar, 66px) - 24px); border-radius: 18px; }
  .ix-pg-title { font-size: 20px; }
}
@media (prefers-reduced-motion: reduce) { .ix-pg-panel, .ix-pg-hint, .ix-pg-scrim { animation: none; } .ix-pg-btn { transition: none; } }
@media print { .ix-pg-root { display: none; } }
`;
