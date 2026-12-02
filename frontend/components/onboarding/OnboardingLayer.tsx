"use client";
// components/onboarding/OnboardingLayer.tsx
// Posé une seule fois dans le layout du tableau de bord (app/dashboard/layout.tsx) :
//  - ouvre la visite guidée à la PREMIÈRE ouverture de l'ERP (et quand on demande à la revoir) : un écran d'accueil,
//    puis la visite de l'interface réelle, élément par élément (WelcomeTour.tsx) ;
//  - sur chaque page de chaque module : un bouton « Guide » (à quoi sert la page, puis le pas à pas du module), qui s'ouvre
//    tout seul à la première visite de la page (PageGuide.tsx) ;
//  - coche l'étape « assistant IA » du guide de démarrage dès la première conversation avec l'assistant.
// Tout est réglé par le serveur (GET /onboarding) : sans réponse, rien ne s'affiche.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { OPEN_TOUR_EVENT, hasAiConversation, updateOnboarding, useAccountModules, useOnboarding } from "@/lib/onboarding";
import { useOnboardingTexts } from "@/lib/onboardingTexts";
import PageGuide from "./PageGuide";
import WelcomeTour from "./WelcomeTour";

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

  // Guide de démarrage présenté en fin de visite : celui du propriétaire, tant qu'il est affiché et qu'il reste à faire.
  const checklist = view.isOwner ? view.checklist : null;
  const checklistSteps = checklist && !checklist.hidden && !checklist.completed ? checklist.total : 0;

  return (
    <>
      <PageGuide hidden={!!tour || view.showWelcome} auto={view.tips.enabled} seen={view.tips.seen} />
      {tour && <WelcomeTour name={view.name} isOwner={view.isOwner} modules={modules} intro={tour.intro} checklistSteps={checklistSteps} onClose={closeTour} />}
    </>
  );
}
