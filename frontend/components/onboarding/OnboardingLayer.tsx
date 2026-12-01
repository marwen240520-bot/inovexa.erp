"use client";
// components/onboarding/OnboardingLayer.tsx
// Posé une seule fois dans le layout du tableau de bord (app/dashboard/layout.tsx) :
//  - ouvre la visite guidée à la PREMIÈRE ouverture de l'ERP (et quand on demande à la revoir) : un écran d'accueil,
//    puis la visite de l'interface réelle, élément par élément (WelcomeTour.tsx) ;
//  - affiche, à la première visite d'une page, une astuce courte avec un lien vers son guide pas à pas ;
//  - coche l'étape « assistant IA » du guide de démarrage dès la première conversation avec l'assistant.
// Tout est réglé par le serveur (GET /onboarding) : sans réponse, rien ne s'affiche.
import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { OPEN_TOUR_EVENT, hasAiConversation, updateOnboarding, useAccountModules, useOnboarding } from "@/lib/onboarding";
import { useOnboardingTexts } from "@/lib/onboardingTexts";
import WelcomeTour from "./WelcomeTour";
import { OIcon, TIP_GUIDE, guideHref, tipForPath } from "./shared";

/** Intervalle de vérification de la première conversation avec l'assistant (tant que l'étape reste à faire). */
const AI_CHECK_MS = 5000;

export default function OnboardingLayer() {
  const view = useOnboarding();
  const modules = useAccountModules();
  const tx = useOnboardingTexts();
  const pathname = usePathname();
  // Visite ouverte : `intro` à la première ouverture (elle commence par l'écran d'accueil), sinon elle est revue.
  const [tour, setTour] = useState<{ intro: boolean } | null>(null);
  const autoOpened = useRef(false);

  // Première ouverture : la visite s'ouvre une fois, d'elle-même.
  useEffect(() => {
    if (view?.enabled && view.showWelcome && !autoOpened.current) {
      autoOpened.current = true;
      setTour({ intro: true });
    }
  }, [view?.enabled, view?.showWelcome]);

  // « Revoir la visite guidée » (guide de démarrage, page Guides et aide) : elle reprend à la première étape.
  useEffect(() => {
    const open = () => setTour((current) => current ?? { intro: false });
    window.addEventListener(OPEN_TOUR_EVENT, open);
    return () => window.removeEventListener(OPEN_TOUR_EVENT, open);
  }, []);

  const closeTour = useCallback(() => {
    setTour(null);
    if (view?.showWelcome) void updateOnboarding({ welcomeSeen: true });
  }, [view?.showWelcome]);

  // Étape « assistant IA » : les conversations sont gardées par le navigateur, on regarde s'il y en a une.
  const aiPending = !!view?.checklist?.steps.some((s) => s.key === "ai" && !s.done);
  useEffect(() => {
    if (!aiPending) return;
    let sent = false;
    const look = () => {
      if (sent || !hasAiConversation()) return;
      sent = true;
      void updateOnboarding({ aiUsed: true });
    };
    look();
    const id = window.setInterval(look, AI_CHECK_MS);
    window.addEventListener("focus", look);
    return () => { window.clearInterval(id); window.removeEventListener("focus", look); };
  }, [aiPending, pathname]);

  if (!view?.enabled) return null;

  const tip = tipForPath(pathname);
  const showTip = !!tip && view.tips.enabled && !view.tips.seen.includes(tip) && !tour && !view.showWelcome;
  // Guide de démarrage présenté en fin de visite : celui du propriétaire, tant qu'il est affiché et qu'il reste à faire.
  const checklist = view.isOwner ? view.checklist : null;
  const checklistSteps = checklist && !checklist.hidden && !checklist.completed ? checklist.total : 0;

  return (
    <>
      {showTip && tip && (
        <aside className="ix-tip" aria-label={tx.tips.label}>
          <style dangerouslySetInnerHTML={{ __html: TIP_CSS }} />
          <span className="ix-tip-icon" aria-hidden="true"><OIcon name="bulb" size={18} /></span>
          <div className="ix-tip-body">
            <p className="ix-tip-label">{tx.tips.label}</p>
            <p className="ix-tip-text">{tx.tips.pages[tip]}</p>
            <div className="ix-tip-actions">
              <Link href={guideHref(TIP_GUIDE[tip])} className="ix-tip-link">{tx.common.seeGuide}</Link>
              <button type="button" className="ix-tip-link ix-tip-quiet" onClick={() => void updateOnboarding({ tipsOff: true })}>{tx.tips.turnOff}</button>
            </div>
          </div>
          <button type="button" className="ix-tip-close" onClick={() => void updateOnboarding({ tipSeen: tip })} aria-label={tx.tips.close} title={tx.tips.close}>
            <OIcon name="close" size={16} />
          </button>
        </aside>
      )}
      {tour && <WelcomeTour name={view.name} isOwner={view.isOwner} modules={modules} intro={tour.intro} checklistSteps={checklistSteps} onClose={closeTour} />}
    </>
  );
}

const TIP_CSS = `
@keyframes ix-tip-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
.ix-tip {
  position: relative; z-index: 1; display: flex; align-items: flex-start; gap: 12px; margin: 12px clamp(14px, 3vw, 28px) 0;
  padding: 12px 8px 12px 14px; border: 1px solid var(--theme-border); border-inline-start: 3px solid var(--theme-primary, #4f46e5);
  border-radius: 12px; background: var(--theme-surface); color: var(--theme-text); animation: ix-tip-in .15s ease;
}
.ix-tip :focus-visible { outline: 2px solid var(--theme-primary, #4f46e5); outline-offset: 2px; }
.ix-tip-icon { display: inline-flex; margin-top: 1px; color: var(--theme-primary-text, var(--theme-primary, #4f46e5)); }
.ix-tip-body { flex: 1; min-width: 0; }
.ix-tip-label { margin: 0 0 2px; font-size: 12.5px; font-weight: 600; color: var(--theme-primary-text, var(--theme-primary, #4f46e5)); }
.ix-tip-text { margin: 0; max-width: 90ch; font-size: 13.5px; line-height: 1.55; color: var(--theme-text); }
.ix-tip-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 18px; margin-top: 6px; }
.ix-tip-link {
  padding: 2px 0; border: 0; background: none; font: inherit; font-size: 13px; font-weight: 600; line-height: 1.4; cursor: pointer; text-decoration: none;
  color: var(--theme-primary-text, var(--theme-primary, #4f46e5));
}
.ix-tip-link:hover { text-decoration: underline; text-underline-offset: 3px; }
.ix-tip-quiet { font-weight: 500; color: var(--theme-text-secondary); }
.ix-tip-close {
  width: 32px; height: 32px; margin-top: -4px; padding: 0; border: 0; border-radius: 8px; flex-shrink: 0; background: transparent;
  color: var(--theme-text-secondary); display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
}
.ix-tip-close:hover { background: var(--theme-surface-hover); color: var(--theme-text); }
@media (prefers-reduced-motion: reduce) { .ix-tip { animation: none; } }
`;
