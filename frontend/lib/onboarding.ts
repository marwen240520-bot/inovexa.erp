// lib/onboarding.ts
// Accueil des nouveaux clients (première ouverture de l'ERP) : état renvoyé par GET /onboarding — visite guidée à
// afficher, guide de démarrage dont les étapes se cochent d'après les données, astuces de page — gardé en mémoire pour
// tous les écrans, et modifications envoyées au serveur (PATCH /onboarding). Le serveur décide, ici on affiche.
//
// Un serveur qui ne connaît pas encore /onboarding (404), ou une coupure réseau : l'accueil reste simplement caché,
// rien ne casse.
"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "@/components/erp/kit";
import { invalidateApiCache } from "@/lib/apiCache";
import { MODULES_CHANGED_EVENT, SESSION_CLEARED_EVENT, getStoredUser, getToken, isPlatformAdmin } from "@/lib/session";
import type { Localized, StepKey, TaskKey, TaskSource } from "@/lib/onboardingTasks";

export type { StepKey, TaskKey, TaskSource } from "@/lib/onboardingTasks";

/**
 * Une tâche du guide de démarrage. Le serveur choisit les tâches (GET /onboarding?v=2) : étapes d'origine, tâches des autres modules
 * ouverts, ou tâches des modules du métier (« sector:<module> »). Un ancien serveur (sans v=2) renvoie les 7 étapes d'origine, sans
 * `kind`, `module`, `label` ni `one`.
 */
export interface OnboardingStep {
  key: TaskKey;
  done: boolean;
  /** Cochée à la main (« Passer »), sans trace dans les données. */
  manual: boolean;
  /** `setup` : réglages du compte ; `module` : module ERP ouvert ; `sector` : module du métier. */
  kind?: "setup" | "module" | "sector";
  /** Module ERP ouvert à l'origine de la tâche, ou clé du module du métier. */
  module?: string | null;
  /** Module du métier : son nom et un enregistrement, dans les trois langues. */
  label?: Localized;
  one?: Localized;
}

export interface OnboardingChecklist {
  hidden: boolean;
  steps: OnboardingStep[];
  done: number;
  total: number;
  completed: boolean;
  /** D'où viennent les tâches : modules ERP ouverts, modules du métier, ou les deux (absent avec un ancien serveur). */
  source?: TaskSource;
}

export interface OnboardingView {
  enabled: boolean;
  isOwner: boolean;
  name: string;
  showWelcome: boolean;
  checklist: OnboardingChecklist | null;
  tips: { enabled: boolean; seen: string[] };
  legacy: boolean;
}

export interface OnboardingPatch {
  welcomeSeen?: true;
  checklistHidden?: boolean;
  tipSeen?: string;
  tipsOff?: boolean;
  tipsReset?: true;
  check?: TaskKey;
  uncheck?: TaskKey;
  /** Première conversation avec l'assistant IA (l'historique est gardé par le navigateur). */
  aiUsed?: true;
}

/** Ouvre la visite guidée (bouton « Revoir la visite » du guide de démarrage et de la page Guides et aide). */
export const OPEN_TOUR_EVENT = "inovexa:open-tour";
/** La cloche relit ses alertes (les messages de bienvenue viennent d'être déposés). */
export const NOTIFICATIONS_CHANGED_EVENT = "inovexa:notifications-changed";

/**
 * Version du guide de démarrage demandée au serveur : 2 = liste 100 % dynamique (6 tâches au plus, d'après les modules ouverts, sinon
 * ceux du métier). Un serveur qui ne la connaît pas renvoie la liste d'origine, que l'écran sait afficher aussi.
 */
export const CHECKLIST_VERSION = 2;

let view: OnboardingView | null = null;
let pending: Promise<OnboardingView | null> | null = null;
let welcomeAnnounced = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => { try { listener(); } catch { /* un écran fermé ne bloque pas les autres */ } });

if (typeof window !== "undefined") {
  // Connexion d'un autre compte ou déconnexion : on oublie l'accueil du compte précédent.
  window.addEventListener(SESSION_CLEARED_EVENT, () => { view = null; pending = null; welcomeAnnounced = false; emit(); });
}

/** Langue de l'écran : les messages de bienvenue sont écrits dans cette langue. */
function screenLanguage(): string {
  try { return document.documentElement.lang || localStorage.getItem("language") || "fr"; } catch { return "fr"; }
}

/** L'accueil concerne les comptes de l'ERP : ni l'administrateur de la plateforme, ni les transporteurs. */
export function onboardingConcerned(): boolean {
  if (!getToken()) return false;
  const user = getStoredUser();
  return !!user && !isPlatformAdmin(user.role) && user.role !== "transporteur";
}

export function getOnboarding(): OnboardingView | null {
  return view;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const isView = (v: unknown): v is OnboardingView => !!v && typeof v === "object" && typeof (v as OnboardingView).enabled === "boolean";

/** Lit l'accueil sur le serveur (une seule requête à la fois ; `force` : relit même si l'état est déjà connu). */
export function loadOnboarding(force = false): Promise<OnboardingView | null> {
  if (!onboardingConcerned()) return Promise.resolve(null);
  if (view && !force) return Promise.resolve(view);
  if (pending) return pending;
  pending = api<OnboardingView>("/onboarding", { query: { lang: screenLanguage(), v: CHECKLIST_VERSION } })
    .then((v) => {
      if (isView(v)) {
        view = v;
        emit();
        // Première ouverture : le serveur vient de déposer les messages de bienvenue. La cloche a peut-être déjà lu (et
        // gardé en cache) une liste vide : on vide le cache des lectures et on la prévient.
        if (v.enabled && v.isOwner && v.showWelcome && !welcomeAnnounced) {
          welcomeAnnounced = true;
          invalidateApiCache();
          try { window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT)); } catch { /* ignoré */ }
        }
      }
      return view;
    })
    .catch(() => view)
    .finally(() => { pending = null; });
  return pending;
}

/** Ce que l'écran affiche tout de suite, avant la réponse du serveur (qui remplace ensuite cette version). */
function applyLocally(v: OnboardingView, patch: OnboardingPatch): OnboardingView {
  const next: OnboardingView = { ...v, tips: { ...v.tips, seen: [...v.tips.seen] }, checklist: v.checklist ? { ...v.checklist, steps: v.checklist.steps.map((s) => ({ ...s })) } : null };
  if (patch.welcomeSeen) next.showWelcome = false;
  if (patch.tipsReset) next.tips.seen = [];
  if (patch.tipSeen && !next.tips.seen.includes(patch.tipSeen)) next.tips.seen.push(patch.tipSeen);
  if (patch.tipsOff !== undefined) next.tips.enabled = !patch.tipsOff;
  if (next.checklist) {
    if (patch.checklistHidden !== undefined) next.checklist.hidden = patch.checklistHidden;
    for (const s of next.checklist.steps) {
      if (patch.check === s.key && !s.done) { s.done = true; s.manual = true; }
      if (patch.uncheck === s.key && s.manual) { s.done = false; s.manual = false; }
      if (patch.aiUsed && s.key === "ai") { s.done = true; s.manual = false; }
    }
    next.checklist.done = next.checklist.steps.filter((s) => s.done).length;
    next.checklist.completed = next.checklist.done === next.checklist.total;
  }
  return next;
}

/** Enregistre un choix de la personne (visite vue, guide masqué, astuce lue…). L'écran suit tout de suite. */
export async function updateOnboarding(patch: OnboardingPatch): Promise<OnboardingView | null> {
  if (!onboardingConcerned()) return null;
  if (view) { view = applyLocally(view, patch); emit(); }
  try {
    const v = await api<OnboardingView>("/onboarding", { method: "PATCH", body: patch, query: { lang: screenLanguage(), v: CHECKLIST_VERSION } });
    if (isView(v)) { view = v; emit(); }
  } catch { /* le choix sera redemandé à la prochaine ouverture : rien de grave */ }
  return view;
}

/** État de l'accueil pour un écran (chargé à la première utilisation, partagé par tous les écrans). */
export function useOnboarding(): OnboardingView | null {
  const v = useSyncExternalStore(subscribe, getOnboarding, () => null);
  useEffect(() => { void loadOnboarding(); }, []);
  return v;
}

export function openWelcomeTour() {
  try { window.dispatchEvent(new Event(OPEN_TOUR_EVENT)); } catch { /* ignoré */ }
}

// ───────────── Modules ouverts par la société (mêmes règles que la barre latérale) ─────────────

const CORE = ["dashboard", "profile", "settings"];

/** Le module est-il ouvert ? Compte jamais configuré (aucun module enregistré) : tout est ouvert. */
export function moduleOn(modules: Record<string, boolean> | null | undefined, key: string): boolean {
  if (CORE.includes(key)) return true;
  if (!modules || Object.keys(modules).length === 0) return true;
  if (key === "objectives") return modules.objectives !== false;
  if (key === "pos") return modules.pos !== undefined ? modules.pos === true : modules.sales === true || modules.purchases === true;
  return modules[key] === true;
}

/** Modules du compte connecté (profil gardé par le navigateur), suivis quand le client les change. */
export function useAccountModules(): Record<string, boolean> | null {
  const [modules, setModules] = useState<Record<string, boolean> | null>(null);
  useEffect(() => {
    const read = () => setModules(getStoredUser()?.modules ?? null);
    read();
    window.addEventListener(MODULES_CHANGED_EVENT, read);
    window.addEventListener(SESSION_CLEARED_EVENT, read);
    return () => {
      window.removeEventListener(MODULES_CHANGED_EVENT, read);
      window.removeEventListener(SESSION_CLEARED_EVENT, read);
    };
  }, []);
  return modules;
}

const subscribeSession = (listener: () => void) => {
  window.addEventListener(SESSION_CLEARED_EVENT, listener);
  return () => window.removeEventListener(SESSION_CLEARED_EVENT, listener);
};

/** La personne connectée est-elle un membre d'équipe (et non le propriétaire) ? Lu dans le profil gardé par le navigateur. */
export function useIsTeamMember(): boolean {
  return useSyncExternalStore(subscribeSession, () => getStoredUser()?.isTeamMember === true, () => false);
}

/** L'assistant IA garde ses conversations dans le navigateur (AssistantChat) : sert à cocher l'étape « assistant IA ». */
export function hasAiConversation(): boolean {
  try {
    const user = getStoredUser();
    const keys = [user?.id, user?.email].filter((k) => k !== undefined && k !== null).map((k) => `inovexa.ai.chat.v4:${k}`);
    return keys.some((key) => {
      const raw = localStorage.getItem(key);
      if (!raw) return false;
      const list = JSON.parse(raw);
      return Array.isArray(list) && list.some((m: { role?: string }) => m && m.role === "user");
    });
  } catch {
    return false;
  }
}
