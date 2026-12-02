"use client";
// components/onboarding/WelcomeTour.tsx
// Visite guidée. À la première ouverture, un écran d'accueil au nom du client (sa société, ses modules), puis la visite
// se déroule SUR l'interface réelle : l'écran s'assombrit et un projecteur présente tour à tour le menu, les modules
// ouverts (avec une pièce d'exemple au nom de la société), l'aide, la recherche, l'assistant IA, et se termine sur le
// guide de démarrage. « Revoir la visite guidée » reprend directement à la première étape.
// La visite se passe sur le tableau de bord : lancée d'une autre page, elle y conduit d'abord. Un élément absent de
// l'écran (module fermé, bouton masqué) : l'étape s'affiche au centre, sans projecteur (voir Spotlight.tsx).
// Clavier : ← →, Entrée, Échap pour fermer.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCompanyProfile } from "@/lib/company-profile";
import { moduleOn } from "@/lib/onboarding";
import { fillText, useOnboardingTexts, type OnboardingTexts } from "@/lib/onboardingTexts";
import Spotlight, { SPOT_NARROW, type SpotTarget } from "./Spotlight";
import { BRAND_BACKGROUND, BRAND_STAGE, DEMO_CSS, TourDemo, storedCompanyName, type DemoKey } from "./TourDemos";
import { HEADING_FONT, OIcon } from "./shared";

export interface WelcomeTourProps {
  name: string;
  isOwner: boolean;
  modules: Record<string, boolean> | null;
  /** Première ouverture : la visite commence par l'écran d'accueil. */
  intro: boolean;
  /** Nombre d'étapes du guide de démarrage affiché sur le tableau de bord (0 : pas de guide à présenter). */
  checklistSteps: number;
  onClose: () => void;
}

type StepKey = "menu" | "sales" | "stock" | "finance" | "guides" | "search" | "assistant" | "checklist";

interface TourStep {
  key: StepKey;
  title: string;
  text: string;
  /** Pièce d'exemple affichée en haut de la carte. */
  demo?: DemoKey;
  target: SpotTarget;
}

const DASHBOARD = "/dashboard";
/** Logo vectoriel sans fond (emblème et mot-symbole) et emblème seul : nets à toutes les tailles. */
const LOGO = "/images/logo-inovexa.svg";
const LOGO_MARK = "/images/logo-inovexa-mark.svg";
const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

// ───────────── Éléments de l'écran présentés par la visite ─────────────
// Repérés par ce que l'écran affiche déjà (liens du menu, bouton de l'assistant) et par l'attribut data-tour posé sur la
// recherche, la cloche et le guide de démarrage. Un élément introuvable ne bloque rien : l'étape s'affiche au centre.

const one = (selector: string) => document.querySelector<HTMLElement>(selector);

/** Entrée du menu qui mène à cette adresse (barre latérale, ou barre du bas sur mobile). */
function navLink(href: string): HTMLElement | null {
  const links = Array.from(document.querySelectorAll<HTMLElement>(`a.ix-nav-link[href="${href}"]`));
  return links.find((link) => link.getClientRects().length > 0) ?? null;
}

/** Le menu : la liste des modules de la barre latérale, ou la barre du bas sur mobile. */
function menuRoot(): HTMLElement | null {
  const home = navLink(DASHBOARD);
  return home ? home.closest<HTMLElement>("nav") ?? home.parentElement : null;
}

/** Bouton « Plus » de la barre du bas (mobile) : il ouvre le menu complet. */
function moreButton(): HTMLElement | null {
  const bar = menuRoot();
  return bar && bar.tagName !== "NAV" ? bar.querySelector<HTMLElement>("button[aria-expanded]") : null;
}

/** Ouvre la rubrique du menu qui contient cette entrée, si elle est repliée. */
function revealNavLink(href: string) {
  const group = navLink(href)?.closest(".ix-nav-group-body");
  if (!group || group.getAttribute("data-open") !== "false") return;
  const header = document.getElementById(group.getAttribute("aria-labelledby") || "");
  if (header instanceof HTMLElement) header.click();
}

/** Remet la barre latérale en haut (elle défile pour montrer les dernières entrées du menu). */
function scrollMenuToTop() {
  const nav = menuRoot();
  if (nav && nav.tagName === "NAV") nav.parentElement?.scrollTo({ top: 0 });
}

// ───────────── Étapes ─────────────

function buildSteps(
  tx: OnboardingTexts,
  o: { modules: Record<string, boolean> | null; isOwner: boolean; checklistSteps: number; narrow: boolean; stampDuty: boolean },
): TourStep[] {
  const s = tx.tour.steps;
  const steps: TourStep[] = [];
  /** Étape posée sur une entrée du menu. Sur mobile : sur la barre du bas si l'entrée y figure, sinon au centre, sans attendre. */
  const onMenuEntry = (key: StepKey, href: string, texts: { title: string; text: string }, demo?: DemoKey): TourStep => ({
    key, title: texts.title, text: texts.text, demo,
    target: { find: () => [navLink(href)], prepare: () => revealNavLink(href), placement: "right", pad: 3, radius: 12, wait: o.narrow ? 0 : undefined },
  });

  steps.push(o.narrow
    ? { key: "menu", title: s.menuMobile.title, text: s.menuMobile.text, target: { find: () => [menuRoot()], pad: -2, radius: 22 } }
    : { key: "menu", title: s.menu.title, text: s.menu.text, target: { find: () => [menuRoot()], prepare: scrollMenuToTop, placement: "right-start", pad: -4, radius: 14, scroll: false } });

  if (moduleOn(o.modules, "invoices")) {
    steps.push(onMenuEntry("sales", "/dashboard/documents", { title: s.sales.title, text: o.stampDuty ? s.sales.textTN : s.sales.text }, "sales"));
  }
  if (moduleOn(o.modules, "stock")) steps.push(onMenuEntry("stock", "/dashboard/stock", s.stock, "stock"));
  else if (moduleOn(o.modules, "products")) steps.push(onMenuEntry("stock", "/dashboard/products", s.stock, "stock"));
  if (moduleOn(o.modules, "finance")) steps.push(onMenuEntry("finance", "/dashboard/accounting", s.finance, "finance"));

  steps.push(o.narrow
    ? { key: "guides", title: s.guides.title, text: s.guides.textMobile, target: { find: () => [moreButton()], pad: 2, radius: 16 } }
    : onMenuEntry("guides", "/dashboard/guides", s.guides));

  steps.push({
    key: "search", title: s.search.title, text: o.narrow ? s.search.textMobile : s.search.text,
    target: { find: () => [one('[data-tour="search"]'), one('[data-tour="bell"]')], prepare: scrollMenuToTop, placement: "bottom-end", pad: 6, radius: 18 },
  });

  if (moduleOn(o.modules, "ai")) {
    // Le bouton flottant de l'assistant ; s'il est masqué (Paramètres › Préférences), l'entrée « Assistant IA » du menu.
    steps.push({
      key: "assistant", title: s.assistant.title, text: s.assistant.text, demo: "assistant",
      target: {
        find: () => [one("button.ixa-fab") ?? navLink("/dashboard/ai")],
        prepare: () => { if (!one("button.ixa-fab")) revealNavLink("/dashboard/ai"); },
        placement: (cut) => (cut.right < 340 ? "right" : "top-end"),
        pad: 8, radius: 999,
      },
    });
  }

  if (o.isOwner && o.checklistSteps > 0) {
    steps.push({
      key: "checklist", title: s.checklist.title, text: fillText(s.checklist.text, { n: o.checklistSteps }),
      target: { find: () => [one('[data-tour="checklist"]')], placement: "inside-end", pad: 6, radius: 20 },
    });
  }
  return steps;
}

/** Prénom pour le titre (« Bienvenue, Sami ») ; le nom complet s'il est trop court pour en extraire un prénom. */
function greetingName(name: string): string {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 40);
  const first = clean.split(" ")[0] || "";
  return first.length >= 2 ? first : clean;
}

// ───────────── Visite ─────────────

/** Aperçu du vrai tableau de bord, dans le volet de la marque : la fenêtre complète sur ordinateur, l'écran du téléphone sur mobile.
 *  Dessiné à la taille réelle puis réduit ; les chiffres sont fictifs, les libellés viennent des traductions du tableau de bord. */
const PROFILE_PHOTO = "/images/profil-demo.jpg";
const DESK_W = 1000;
const PHONE_W = 396;
const AREA = [46, 42, 52, 55, 56, 62, 60, 66, 50, 62, 30, 4];
const BARS: Array<[number, number]> = [[48, 12], [44, 11], [54, 13], [56, 13], [58, 13], [64, 15], [62, 14], [68, 16], [52, 13], [64, 15], [24, 6], [0, 0]];

/** Échelle = largeur affichée / largeur de dessin. Le rappel du ResizeObserver est asynchrone : pas de setState synchrone dans l'effet. */
function useFitScale(designWidth: number, initial: number): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => { const w = entry.contentRect.width; if (w > 0) setScale(w / designWidth); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [designWidth]);
  return [ref, scale];
}

function areaPath(values: number[], w: number, h: number): { line: string; fill: string } {
  const step = w / (values.length - 1);
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / 80) * h).toFixed(1)}`);
  const line = "M" + pts.join(" L");
  return { line, fill: `${line} L${w},${h} L0,${h} Z` };
}

function MiniArea({ w, h, stroke = 2.5 }: { w: number; h: number; stroke?: number }) {
  const { line, fill } = areaPath(AREA, w, h);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => <line key={i} x1="0" x2={w} y1={(h / 3) * i} y2={(h / 3) * i} stroke="#E7E8F0" strokeWidth="1" />)}
      <path d={fill} fill="rgba(79,70,229,.13)" />
      <path d={line} fill="none" stroke="#4F46E5" strokeWidth={stroke} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function DashboardPreview({ name }: { name: string }) {
  const { t } = useLanguage();
  const [hour] = useState(() => new Date().getHours());
  const hello = hour < 12 ? t("dashboard.goodMorning") : hour < 18 ? t("dashboard.goodAfternoon") : t("dashboard.goodEvening");
  const greeting = name ? `${hello}, ${name} !` : `${hello} !`;
  const [box, scale] = useFitScale(DESK_W, 0.4);
  const [phoneBox, phoneScale] = useFitScale(PHONE_W, 0.3);

  const kpis: Array<[string, string, string]> = [
    [t("dashboard.revenue"), "762 854,94 DT", "-64,6 %"],
    [t("dashboard.profit"), "582 846,15 DT", "-65,1 %"],
    [t("dashboard.purchases"), "180 008,79 DT", "-62,7 %"],
    [t("dashboard.products"), "249", ""],
  ];
  const small: Array<[string, string]> = [
    [t("dashboard.pendingInvoices"), "62"], [t("dashboard.lowStock"), "40"], [t("dashboard.activeEmployees"), "101"],
    [t("dashboard.pendingOrders"), "77"], [t("dashboard.activeClients"), "170"],
  ];
  const months = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

  return (
    <div className="ix-dp" aria-hidden="true">
      <div className="ix-dp-laptop">
       <div className="ix-dp-desk" ref={box}>
        <div className="ix-dp-deskin" style={{ transform: `scale(${scale})` }}>
          <aside className="d-side">
            <div className="d-brand"><img src={LOGO_MARK} alt="" /><b>INOVEXA</b><em>ERP</em></div>
            <div className="d-nav-on"><i /><span style={{ width: 84 }} /></div>
            {[[70, 54, 78, 62], [60, 66], [58, 72, 50]].map((g, gi) => (
              <div key={gi} className="d-group">
                <span className="d-glabel" style={{ width: 70 + gi * 14 }} />
                {g.map((w, i) => <div key={i} className="d-nav"><i /><span style={{ width: w }} /></div>)}
              </div>
            ))}
          </aside>
          <div className="d-main">
            <div className="d-top">
              <div><div className="d-hello">{greeting}</div><span className="d-date" /></div>
              <div className="d-tools"><div className="d-search"><i /><span /></div><i className="d-round" /><i className="d-round" /><img className="d-avatar" src={PROFILE_PHOTO} alt="" /></div>
            </div>
            <div className="d-kpis">
              {kpis.map(([label, value, delta]) => (
                <div key={label} className="d-kpi"><small>{label}</small><strong>{value}</strong>{delta && <em>{delta}</em>}</div>
              ))}
              <div className="d-kpi d-kpi-empty" />
            </div>
            <div className="d-small">
              {small.map(([label, value]) => <div key={label}><strong>{value}</strong><small>{label}</small></div>)}
            </div>
            <div className="d-charts">
              <div className="d-card"><b>{t("dashboard.salesEvolution")}</b><div className="d-plot"><MiniArea w={380} h={120} /></div></div>
              <div className="d-card"><b>{t("dashboard.purchases")}</b>
                <div className="d-bars">{BARS.map(([a, c], i) => <div key={i}><i style={{ height: `${a}%` }} /><i data-b style={{ height: `${c}%` }} /></div>)}</div>
              </div>
            </div>
          </div>
        </div>
       </div>
       <div className="ix-dp-base" />
      </div>

      <div className="ix-dp-phone" ref={phoneBox}>
        <div className="ix-dp-phonein" style={{ transform: `scale(${phoneScale})` }}>
          <div className="m-top"><img src={LOGO_MARK} alt="" /><b>INOVEXA</b><em>ERP</em><i className="d-round" /><img className="d-avatar" src={PROFILE_PHOTO} alt="" /></div>
          <div className="m-hello">{greeting}</div>
          <div className="m-search"><i /><span /></div>
          <div className="m-kpis">
            {kpis.map(([label, value]) => <div key={label} className="d-kpi"><small>{label}</small><strong>{value}</strong></div>)}
          </div>
          <div className="d-card m-chart"><b>{t("dashboard.salesEvolution")}</b><div className="d-plot"><MiniArea w={320} h={120} /></div></div>
          <div className="m-small">{small.slice(0, 2).map(([label, value]) => <div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>
          <div className="m-nav"><i data-on /><i /><i /><i /><i /></div>
        </div>
      </div>
    </div>
  );
}

export default function WelcomeTour({ name, isOwner, modules, intro, checklistSteps, onClose }: WelcomeTourProps) {
  const tx = useOnboardingTexts();
  const profile = useCompanyProfile();
  const router = useRouter();
  const pathname = usePathname();
  const stampDuty = profile.features.stampDuty;
  const build = useCallback(
    () => buildSteps(tx, { modules, isOwner, checklistSteps, narrow: window.innerWidth < SPOT_NARROW, stampDuty }),
    [tx, modules, isOwner, checklistSteps, stampDuty],
  );
  const [company] = useState(storedCompanyName);
  const [phase, setPhase] = useState<"welcome" | "tour">(intro ? "welcome" : "tour");
  // Étapes fixées au départ de la visite : elles ne changent pas en cours de route.
  const [steps, setSteps] = useState<TourStep[]>(build);
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);       // l'écran d'accueil s'efface, la visite commence
  const onDashboard = pathname === DASHBOARD;
  const touring = phase === "tour" && onDashboard;
  const busy = phase === "tour" && !onDashboard;   // en route vers le tableau de bord
  const last = index >= steps.length - 1;
  const step = steps[Math.min(index, steps.length - 1)];

  const dialog = useRef<HTMLDivElement>(null);         // fenêtre affichée : écran d'accueil, puis carte de la visite
  const primary = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);
  const reached = useRef(false);                       // la visite a commencé sur le tableau de bord
  const keepFocus = useRef(false);                     // fin sur le guide de démarrage : le focus y reste
  const leaveTimer = useRef(0);                        // départ de la visite, une fois l'écran d'accueil effacé

  // La visite se passe sur le tableau de bord : on y va si elle est lancée d'une autre page. Une fois commencée,
  // quitter le tableau de bord (bouton Précédent du navigateur) la ferme.
  useEffect(() => {
    if (phase !== "tour") return;
    if (onDashboard) reached.current = true;
    else if (reached.current) onClose();
    else router.push(DASHBOARD);
  }, [phase, onDashboard, router, onClose]);

  // Ouverture : la page ne défile plus. Fermeture : le focus revient où il était et le menu remonte.
  useEffect(() => {
    opener.current = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(leaveTimer.current);
      document.body.style.overflow = overflow;
      scrollMenuToTop();
      if (!keepFocus.current && opener.current instanceof HTMLElement && opener.current.isConnected) {
        try { opener.current.focus({ preventScroll: true }); } catch { /* élément retiré */ }
      }
    };
  }, []);

  // Écran d'accueil : le focus entre dans la fenêtre.
  useEffect(() => {
    if (phase === "welcome") dialog.current?.focus({ preventScroll: true });
  }, [phase]);

  const start = useCallback(() => {
    const begin = () => {
      setSteps(build());
      setIndex(0);
      setPhase("tour");
    };
    // Déjà sur le tableau de bord : l'écran d'accueil s'efface, puis le projecteur s'ouvre sur le menu.
    const reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!onDashboard || reduced) { begin(); return; }
    setLeaving(true);
    leaveTimer.current = window.setTimeout(begin, 150);
  }, [build, onDashboard]);
  const next = useCallback(() => setIndex((i) => Math.min(i + 1, steps.length - 1)), [steps.length]);
  const previous = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);
  const finish = useCallback(() => {
    // Dernière étape sur le guide de démarrage : le focus passe à sa première action, prête à être lancée.
    const onChecklist = steps[steps.length - 1]?.key === "checklist";
    keepFocus.current = onChecklist;
    onClose();
    if (onChecklist) window.setTimeout(() => one('[data-tour="checklist"] .ix-gs-btn-primary')?.focus({ preventScroll: true }), 80);
  }, [steps, onClose]);
  const focusPrimary = useCallback(() => primary.current?.focus({ preventScroll: true }), []);

  // Clavier. Écouté avant la page (phase de capture) : pendant la visite, ses raccourcis (Ctrl K, « / ») ne réagissent pas.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); return; }
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (touring && e.key === "ArrowRight") { e.preventDefault(); if (!last) next(); return; }
      if (touring && e.key === "ArrowLeft") { e.preventDefault(); previous(); return; }
      if (e.key === "Tab" && dialog.current) {
        // Le focus reste dans la fenêtre.
        const items = Array.from(dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (!items.length) { e.preventDefault(); return; }
        const first = items[0];
        const end = items[items.length - 1];
        const active = document.activeElement;
        const inside = !!active && dialog.current.contains(active) && active !== dialog.current;
        if (e.shiftKey && (!inside || active === first)) { e.preventDefault(); end.focus(); }
        else if (!e.shiftKey && (!inside || active === end)) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, last, next, previous, touring]);

  if (typeof document === "undefined") return null;

  const who = greetingName(name);
  const w = tx.tour.welcome;

  return createPortal(
    <div className="ix-tour-root">
      <style dangerouslySetInnerHTML={{ __html: TOUR_CSS + DEMO_CSS }} />

      {(phase === "welcome" || (intro && busy)) && (
        <div className="ix-tour-overlay" data-leaving={leaving ? "true" : undefined}>
          <div ref={dialog} className="ix-tour" role="dialog" aria-modal="true" aria-labelledby="ix-tour-title" aria-describedby="ix-tour-text" tabIndex={-1}>
            <div className="ix-tour-stage" aria-hidden="true">
              <img className="ix-tour-logo" src={LOGO} alt="" width={190} height={161} />
              <div className="ix-tour-art">
                <DashboardPreview name={who} />
              </div>
            </div>

            <div className="ix-tour-main">
              <div className="ix-tour-head">
                <span>{tx.tour.label}</span>
                <button type="button" className="ix-tour-close" onClick={onClose} aria-label={tx.tour.close} title={tx.tour.close}>
                  <OIcon name="close" size={18} />
                </button>
              </div>
              <div className="ix-tour-copy">
                <h2 id="ix-tour-title">{who ? fillText(w.title, { name: who }) : w.titleNoName}</h2>
                <p id="ix-tour-text">{company ? fillText(w.text, { company }) : w.textNoCompany}</p>
                <ul className="ix-tour-points">
                  {(isOwner ? w.points : w.pointsMember).map((point) => (
                    <li key={point}><span className="ix-tour-check"><OIcon name="check" size={12} strokeWidth={3} /></span>{point}</li>
                  ))}
                </ul>
              </div>
              <div className="ix-tour-foot">
                <span className="ix-tour-meta">{fillText(tx.tour.duration, { n: steps.length })}</span>
                <div className="ix-tour-actions">
                  <button type="button" className="ix-tour-skip" onClick={onClose} disabled={busy || leaving}>{tx.tour.skip}</button>
                  <button type="button" className="ix-btn ix-btn-primary" onClick={start} disabled={busy || leaving}>{busy ? tx.tour.starting : tx.tour.start}</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {touring && step && (
        <Spotlight stepKey={step.key} target={step.target} cardRef={dialog} labelledBy="ix-tc-title" describedBy="ix-tc-text" onReady={focusPrimary}>
          <div className="ix-tc-box">
            {step.demo && (
              <div className="ix-tc-band" data-spot-band aria-hidden="true">
                <TourDemo key={step.demo} kind={step.demo} />
                <p className="ix-tc-caption">{tx.tour.caption}</p>
              </div>
            )}
            <div className="ix-tc-body">
              <div className="ix-tc-head">
                <img className="ix-tc-mark" src={LOGO_MARK} alt="" width={26} height={22} />
                <span className="ix-tc-count">{fillText(tx.tour.progress, { n: index + 1, total: steps.length })}</span>
                <span className="ix-tc-segs" aria-hidden="true">
                  {steps.map((item, i) => <span key={item.key} data-on={i <= index ? "true" : undefined} />)}
                </span>
                <button type="button" className="ix-tc-close" onClick={onClose} aria-label={tx.tour.close} title={tx.tour.close}>
                  <OIcon name="close" size={16} />
                </button>
              </div>
              {/* Zone annoncée par les lecteurs d'écran à chaque étape (elle reste en place, son contenu change). */}
              <div aria-live="polite">
                <h2 id="ix-tc-title">{step.title}</h2>
                <p id="ix-tc-text">{step.text}</p>
              </div>
              <div className="ix-tc-actions">
                {index > 0 && <button type="button" className="ix-btn ix-btn-ghost" onClick={previous}>{tx.tour.previous}</button>}
                <button ref={primary} type="button" className="ix-btn ix-btn-primary" onClick={last ? finish : next}>
                  {last ? (step.key === "checklist" ? tx.tour.finishOwner : tx.tour.finish) : tx.tour.next}
                </button>
              </div>
            </div>
          </div>
        </Spotlight>
      )}
    </div>,
    document.body,
  );
}

// ───────────── Styles ─────────────

const TOUR_CSS = `
@keyframes ix-tour-in { from { opacity: 0; transform: translateY(10px) scale(.985); } to { opacity: 1; transform: none; } }
.ix-tour-root :focus-visible { outline: 2px solid var(--theme-primary, #4f46e5); outline-offset: 2px; }
.ix-tour-root .ix-tour:focus-visible, .ix-tour-root .ix-spot-card:focus-visible { outline: none; }
.ix-tour-root .ix-btn {
  min-height: 40px; padding: 9px 18px; border-radius: 10px; font: inherit; font-size: 14px; font-weight: 600; line-height: 1.2; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;
}
.ix-tour-root .ix-btn-primary { border: 1px solid transparent; background: var(--theme-primary, #4f46e5); color: #fff; }
.ix-tour-root .ix-btn-primary:hover { filter: brightness(1.07); }
.ix-tour-root .ix-btn-primary:disabled { cursor: progress; filter: none; }
.ix-tour-root .ix-btn-ghost { border: 1px solid var(--theme-border); background: transparent; color: var(--theme-text); }
.ix-tour-root .ix-btn-ghost:hover { background: var(--theme-surface-hover); }

/* Écran d'accueil */
.ix-tour-overlay {
  position: fixed; inset: 0; z-index: 2600; display: flex; align-items: center; justify-content: center;
  padding: max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom));
  background: rgba(17, 10, 46, .64); backdrop-filter: blur(4px);
}
.ix-tour-overlay[data-leaving] { backdrop-filter: none; transition: backdrop-filter .15s ease; }
.ix-tour-overlay[data-leaving] .ix-tour { opacity: 0; transform: scale(.985); transition: opacity .14s ease, transform .14s ease; }
.ix-tour {
  position: relative; display: grid; grid-template-columns: minmax(0, 49fr) minmax(0, 51fr); width: min(1040px, 100%);
  min-height: 480px; max-height: calc(100dvh - 32px); overflow: hidden; border-radius: 20px; outline: none;
  background: var(--theme-surface); color: var(--theme-text); box-shadow: 0 32px 90px rgba(10, 4, 40, .5);
  animation: ix-tour-in .18s cubic-bezier(.2, .8, .2, 1);
}
/* Volet de la marque : un seul violet uni, le logo en grand (logo vectoriel sans fond : rien de blanc autour). */
.ix-tour-stage {
  min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 28px;
  padding: 32px 26px 34px; color: #fff; background: ${BRAND_STAGE};
}
.ix-tour-logo { width: min(190px, 70%); height: auto; aspect-ratio: 730 / 619; flex-shrink: 0; }
.ix-tour-art { width: 100%; display: flex; justify-content: center; }

.ix-tour-main { display: flex; flex-direction: column; min-width: 0; padding: 22px 26px 24px 36px; overflow-y: auto; }
.ix-tour-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 13px; color: var(--theme-text-secondary); }
.ix-tour-close, .ix-tc-close {
  padding: 0; border: 0; background: transparent; color: var(--theme-text-secondary); flex-shrink: 0;
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
}
.ix-tour-close { width: 36px; height: 36px; margin-inline-end: -8px; border-radius: 10px; }
.ix-tour-close:hover, .ix-tc-close:hover { background: var(--theme-surface-hover); color: var(--theme-text); }
.ix-tour-copy { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 20px 0 22px; }
.ix-tour-copy h2 {
  margin: 0 0 12px; font-family: ${HEADING_FONT}; font-weight: 700; font-size: clamp(24px, 2.7vw, 30px); line-height: 1.2;
  letter-spacing: -.01em; color: var(--theme-text); text-wrap: balance;
}
.ix-tour-copy p { margin: 0; max-width: 46ch; font-size: 15px; line-height: 1.65; color: var(--theme-text-secondary); }
.ix-tour-points { list-style: none; margin: 20px 0 0; padding: 0; display: grid; gap: 11px; }
.ix-tour-points li { display: flex; gap: 11px; align-items: flex-start; max-width: 50ch; font-size: 14.5px; line-height: 1.5; color: var(--theme-text); }
.ix-tour-check {
  width: 20px; height: 20px; margin-top: 1px; border-radius: 50%; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  background: rgba(var(--theme-primary-rgb, 79, 70, 229), .12); color: var(--theme-primary-text, var(--theme-primary, #4f46e5));
}
.ix-tour-foot { display: grid; gap: 12px; padding-top: 16px; border-top: 1px solid var(--theme-border); }
.ix-tour-meta { font-size: 13px; color: var(--theme-text-secondary); }
.ix-tour-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.ix-tour-skip { padding: 8px 2px; border: 0; background: none; font: inherit; font-size: 13.5px; font-weight: 500; color: var(--theme-text-secondary); cursor: pointer; }
.ix-tour-skip:hover:not(:disabled) { color: var(--theme-text); text-decoration: underline; text-underline-offset: 3px; }
.ix-tour-skip:disabled { opacity: .5; cursor: default; }

/* Carte d'une étape (placée par le projecteur) */
.ix-tc-box {
  max-height: inherit; overflow: hidden auto; overscroll-behavior: contain; border-radius: 16px; background: var(--theme-surface); color: var(--theme-text);
  box-shadow: 0 24px 60px rgba(10, 4, 40, .4), 0 2px 8px rgba(10, 4, 40, .2);
}
html[data-mode="dark"] .ix-tc-box { box-shadow: 0 0 0 1px rgba(255, 255, 255, .1), 0 24px 60px rgba(0, 0, 0, .6); }
html[data-mode="dark"] .ix-spot-arrow[data-tone="plain"] { box-shadow: 0 0 0 1px rgba(255, 255, 255, .1); }
html:not([data-mode="dark"]) .ix-spot-arrow { box-shadow: none; }
.ix-tc-band { display: grid; gap: 9px; padding: 14px 14px 9px; ${BRAND_BACKGROUND} }
.ix-tc-caption { margin: 0; font-size: 11px; line-height: 1.4; text-align: center; color: rgba(255, 255, 255, .64); }
.ix-tc-body { padding: 12px 18px 16px; }
.ix-tc-head { display: flex; align-items: center; gap: 10px; min-height: 32px; }
.ix-tc-mark { width: 26px; height: 22px; flex-shrink: 0; }
.ix-tc-count { font-size: 12.5px; font-weight: 500; color: var(--theme-text-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.ix-tc-segs { display: flex; gap: 3px; }
.ix-tc-segs span { width: 12px; height: 3px; border-radius: 99px; background: rgba(var(--theme-primary-rgb, 79, 70, 229), .2); }
.ix-tc-segs span[data-on] { background: var(--theme-primary, #4f46e5); }
.ix-tc-close { width: 32px; height: 32px; margin-inline-start: auto; margin-inline-end: -8px; border-radius: 8px; }
.ix-tc-body h2 {
  margin: 6px 0 6px; font-family: ${HEADING_FONT}; font-weight: 600; font-size: 17.5px; line-height: 1.3; letter-spacing: -.005em;
  color: var(--theme-text); text-wrap: balance;
}
.ix-tc-body p { margin: 0; font-size: 14px; line-height: 1.6; color: var(--theme-text-secondary); }
.ix-tc-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 16px; }

/* Aperçu du tableau de bord : dessiné à 1000 px de large puis réduit (transform) à la largeur du volet. */
.ix-dp { position: relative; width: 100%; max-width: 480px; aspect-ratio: 1000 / 530; }
.ix-dp-laptop { position: absolute; left: 0; top: 4%; width: 79%; }
.ix-dp-desk {
  position: relative; width: 100%; aspect-ratio: 1000 / 600; overflow: hidden; border-radius: 10px 10px 2px 2px; background: #F3F4F8;
  border: 4px solid #0A0614; border-bottom-width: 5px; box-sizing: border-box;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, .22), 0 18px 40px rgba(0, 0, 0, .4);
}
.ix-dp-base { width: 108%; height: 9px; margin: 0 -4%; border-radius: 0 0 12px 12px; background: linear-gradient(#C9CCDB, #8E92A8); box-shadow: 0 6px 14px rgba(0, 0, 0, .35); }
.ix-dp-deskin { position: absolute; inset: 0 auto auto 0; width: 1000px; height: 600px; transform-origin: 0 0; display: grid; grid-template-columns: 178px 1fr; font-family: inherit; color: #1F2237; }
.ix-dp-phone {
  position: absolute; right: 0; bottom: 0; width: 23%; aspect-ratio: 396 / 786; overflow: hidden; border-radius: 16% / 8%; background: #F3F4F8;
  box-shadow: 0 0 0 3px #0A0614, 0 0 0 4px rgba(255, 255, 255, .3), 0 14px 30px rgba(0, 0, 0, .45);
}
.ix-dp-phone::after { content: ''; position: absolute; top: 2.2%; left: 50%; width: 26%; height: 2.2%; transform: translateX(-50%); border-radius: 99px; background: #0A0614; z-index: 2; }
.ix-dp-desk::after { content: ''; position: absolute; top: 0; left: 50%; width: 5%; height: 1.6%; transform: translateX(-50%); border-radius: 0 0 6px 6px; background: #0A0614; z-index: 2; }
.ix-dp-phonein { position: absolute; top: 0; left: 0; width: 396px; height: 786px; transform-origin: 0 0; padding: 20px 18px 0; display: flex; flex-direction: column; gap: 14px; color: #1F2237; }
.d-side { background: #fff; border-inline-end: 1px solid #E7E8F0; padding: 16px 14px; display: flex; flex-direction: column; gap: 10px; }
.d-brand { display: flex; align-items: center; gap: 6px; padding-bottom: 12px; border-bottom: 1px solid #ECEDF4; }
.d-brand img { width: 30px; height: 26px; }
.d-brand b, .m-top b { font: 800 15px/1 ${HEADING_FONT}; letter-spacing: .08em; color: #1F2237; }
.d-brand em, .m-top em { font: 700 11px/1 ${HEADING_FONT}; letter-spacing: .2em; font-style: normal; color: #6D5AF0; }
.d-nav-on { display: flex; align-items: center; gap: 9px; padding: 11px 12px; border-radius: 12px; background: rgba(79, 70, 229, .1); }
.d-nav-on i, .d-nav i { width: 14px; height: 14px; border-radius: 4px; background: #4F46E5; flex-shrink: 0; }
.d-nav-on span { height: 8px; border-radius: 99px; background: #4F46E5; opacity: .8; }
.d-group { display: grid; gap: 9px; margin-top: 8px; }
.d-glabel { height: 6px; border-radius: 99px; background: #C9CCDB; }
.d-nav { display: flex; align-items: center; gap: 9px; padding: 2px 12px; }
.d-nav i { background: #B9BDD0; }
.d-nav span { height: 8px; border-radius: 99px; background: #C9CCDB; }
.d-main { padding: 18px 20px 0; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.d-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.d-hello { font: 700 20px/1.2 ${HEADING_FONT}; color: #111827; white-space: nowrap; }
.d-date { display: block; width: 150px; height: 6px; margin-top: 7px; border-radius: 99px; background: #D5D8E5; }
.d-tools { display: flex; align-items: center; gap: 10px; }
.d-search { width: 210px; height: 34px; display: flex; align-items: center; gap: 8px; padding: 0 12px; border-radius: 12px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; }
.d-search i { width: 12px; height: 12px; border-radius: 50%; border: 2px solid #9AA0B8; }
.d-search span { width: 90px; height: 6px; border-radius: 99px; background: #D5D8E5; }
.d-round { width: 34px; height: 34px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; display: block; }
.d-avatar { width: 40px; height: 40px; border-radius: 12px; object-fit: cover; display: block; flex-shrink: 0; box-shadow: 0 0 0 2px #fff, 0 0 0 3px #E7E8F0; }
.d-kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
.d-kpi { padding: 11px 10px 10px; border-radius: 12px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; text-align: center; display: grid; gap: 5px; align-content: center; min-height: 74px; }
.d-kpi small { font: 500 8.5px/1.2 ${HEADING_FONT}; letter-spacing: .06em; text-transform: uppercase; color: #5B6078; }
.d-kpi strong { font: 700 17px/1.1 ${HEADING_FONT}; color: #0F7B5C; white-space: nowrap; font-variant-numeric: tabular-nums; }
.d-kpi em { font: 500 8.5px/1 ${HEADING_FONT}; font-style: normal; color: #D1242F; }
.d-kpi-empty { display: none; }
.d-small { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
.d-small > div, .m-small > div { padding: 10px 8px; border-radius: 12px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; text-align: center; display: grid; gap: 4px; }
.d-small strong, .m-small strong { font: 700 20px/1 ${HEADING_FONT}; color: #9A5B0E; }
.d-small small, .m-small small { font: 400 9px/1.2 ${HEADING_FONT}; color: #5B6078; }
.d-charts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; flex: 1; min-height: 0; }
.d-card { padding: 12px 14px 10px; border-radius: 12px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
.d-card > b { font: 600 11.5px/1.2 ${HEADING_FONT}; color: #1F2237; }
.d-plot { flex: 1; min-height: 0; }
.d-bars { flex: 1; min-height: 0; display: flex; align-items: flex-end; gap: 6px; }
.d-bars > div { flex: 1; height: 100%; display: flex; align-items: flex-end; gap: 1.5px; }
.d-bars i { flex: 1; background: #4F46E5; border-radius: 2px 2px 0 0; }
.d-bars i[data-b] { background: #9A5B0E; }

@media (min-width: 821px) and (max-height: 660px) {
  .ix-tour-art { display: none; }
}

@media (max-width: 820px) {
  /* Une colonne : la fiche, puis le texte. Les boutons restent en bas de la fenêtre, le texte défile au-dessus. */
  .ix-tour { grid-template-columns: minmax(0, 1fr); min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  .ix-tour-stage { gap: 18px; padding: 22px 18px 26px; }
  .ix-tour-logo { width: 150px; }
  .ix-tour-art { width: min(330px, 100%); }
  .ix-tour-main { padding: 14px 20px 0; overflow: visible; }
  .ix-tour-copy { padding: 10px 0 18px; }
  .ix-tour-copy h2 { font-size: 23px; }
  .ix-tour-copy p { font-size: 14.5px; }
  .ix-tour-points { margin-top: 16px; gap: 9px; }
  .ix-tour-points li { font-size: 14px; }
  .ix-tour-foot { position: sticky; bottom: 0; padding: 14px 0 18px; background: var(--theme-surface); }
}
/* Écran du téléphone (dessiné à 396 px de large puis réduit). */
.m-top { display: flex; align-items: center; gap: 7px; }
.m-top img { width: 34px; height: 29px; }
.m-top b { font-size: 18px; } .m-top em { font-size: 12px; margin-inline-end: auto; }
.m-top .d-round { width: 38px; height: 38px; } .m-top .d-avatar { width: 40px; height: 40px; }
.m-hello { font: 700 26px/1.2 ${HEADING_FONT}; color: #111827; }
.m-search { height: 46px; display: flex; align-items: center; gap: 10px; padding: 0 16px; border-radius: 14px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; }
.m-search i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid #9AA0B8; }
.m-search span { width: 140px; height: 7px; border-radius: 99px; background: #D5D8E5; }
.m-kpis { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.m-kpis .d-kpi { min-height: 96px; padding: 14px 10px; } .m-kpis .d-kpi small { font-size: 10px; } .m-kpis .d-kpi strong { font-size: 22px; }
.m-chart { height: 190px; } .m-chart > b { font-size: 14px; }
.m-small { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.m-small strong { font-size: 26px; } .m-small small { font-size: 11px; }
.m-nav { position: absolute; left: 0; right: 0; bottom: 0; height: 66px; display: flex; align-items: center; justify-content: space-around; background: #fff; border-top: 1px solid #E7E8F0; }
.m-nav i { width: 24px; height: 24px; border-radius: 7px; background: #D5D8E5; }
.m-nav i[data-on] { background: #4F46E5; }

@media (max-width: 820px) and (max-height: 700px) {
  .ix-tour-art { display: none; }
  .ix-tour-stage { padding: 16px; }
  .ix-tour-logo { width: 130px; }
}
@media (max-width: 820px) and (max-height: 520px) {
  .ix-tour-stage { display: none; }
}
/* Téléphone : les boutons occupent la largeur (et passent l'un sous l'autre quand le libellé est long). */
@media (max-width: 420px) {
  .ix-tour-actions .ix-btn, .ix-tc-actions .ix-btn { flex: 1 1 auto; }
}
/* Écran bas (ordinateur portable, téléphone couché) : la carte se passe de la pièce d'exemple. */
@media (max-height: 620px) {
  .ix-tc-band { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .ix-tour { animation: none; }
}
`;
