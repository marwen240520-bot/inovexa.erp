"use client";
// components/onboarding/GettingStarted.tsx
// Guide de démarrage du tableau de bord (propriétaire du compte). La liste est 100 % dynamique : le serveur choisit six tâches au
// plus d'après les modules ERP ouverts (et, sans module ERP ouvert, d'après les modules du métier) ; elles se cochent TOUTES SEULES
// d'après les données de la société. La prochaine tâche est ouverte : son explication, le bouton qui mène à la bonne page, son guide
// pas à pas (sauf pour un module du métier) et « Passer cette étape ». Une tâche que cet écran ne connaît pas est ignorée.
// Le guide se réduit (mémorisé par le navigateur) ou se masque ; il se réaffiche depuis « Guides et aide ».
// Nero (la mascotte, lib/nero.ts) l'accompagne : il salue, et fête la fin de la configuration.
import React, { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { loadOnboarding, openWelcomeTour, updateOnboarding, useAccountModules, useOnboarding, type TaskKey } from "@/lib/onboarding";
import { checklistSubtitle, taskTexts } from "@/lib/onboardingTasks";
import { fillText, useOnboardingTexts } from "@/lib/onboardingTexts";
import { useLanguage } from "@/contexts/LanguageContext";
import { getStoredUser } from "@/lib/session";
import { NeroBadge } from "@/components/ui/Nero";
import { HEADING_FONT, OIcon, guideHref, stepTarget, withPageGuide, type IconName } from "./shared";

// ───────────── Guide réduit : mémorisé par le navigateur, pour chaque compte ─────────────

const COLLAPSE_EVENT = "inovexa:onboarding-collapsed";

function collapseKey(): string {
  const user = getStoredUser();
  return `inovexa.onboarding.collapsed:${user?.id ?? user?.email ?? "account"}`;
}

function readCollapsed(): boolean {
  try { return localStorage.getItem(collapseKey()) === "1"; } catch { return false; }
}

function writeCollapsed(collapsed: boolean) {
  try {
    if (collapsed) localStorage.setItem(collapseKey(), "1");
    else localStorage.removeItem(collapseKey());
  } catch { /* stockage indisponible : le guide reste tel quel */ }
  try { window.dispatchEvent(new Event(COLLAPSE_EVENT)); } catch { /* ignoré */ }
}

function subscribeCollapsed(listener: () => void) {
  window.addEventListener(COLLAPSE_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(COLLAPSE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

// ───────────── Guide de démarrage ─────────────

export default function GettingStarted({ isMobile = false }: { isMobile?: boolean }) {
  const view = useOnboarding();
  const modules = useAccountModules();
  const tx = useOnboardingTexts();
  const { language } = useLanguage();
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  // Tâche ouverte : `undefined` = la prochaine à faire ; `null` = toutes fermées par la personne.
  const [openKey, setOpenKey] = useState<TaskKey | null | undefined>(undefined);
  const uid = useId();

  // À chaque retour sur le tableau de bord, les tâches sont relues (un client vient peut-être d'être ajouté, un module d'être ouvert).
  useEffect(() => { void loadOnboarding(true); }, []);

  const checklist = view?.enabled ? view.checklist : null;
  if (!checklist || checklist.hidden || !checklist.total) return null;

  // Seules les tâches que cet écran sait afficher (textes + page) : un serveur plus récent peut en connaître d'autres.
  const rows = checklist.steps.flatMap((step) => {
    const texts = taskTexts(step, tx.checklist, language);
    const target = stepTarget(step.key, modules);
    return texts && target ? [{ step, texts, target }] : [];
  });
  if (!rows.length) return null;

  const total = rows.length;
  const done = rows.filter((r) => r.step.done).length;
  const completed = done === total;
  const pending = rows.filter((r) => !r.step.done).map((r) => r.step.key);
  const nextKey = pending[0] ?? null;
  const expanded = openKey === null ? null : openKey && pending.includes(openKey) ? openKey : nextKey;
  const pct = Math.round((done / total) * 100);
  const progressText = fillText(tx.checklist.progress, { done, total });
  const hide = () => void updateOnboarding({ checklistHidden: true });
  const listId = `${uid}-steps`;

  return (
    <section className="ix-gs" data-tour="checklist" data-source={checklist.source ?? "legacy"} aria-labelledby={`${uid}-title`} style={{ marginBottom: isMobile ? 16 : 24 }}>
      <style dangerouslySetInnerHTML={{ __html: GS_CSS }} />

      <header className="ix-gs-head">
        <div className="ix-gs-intro">
          <NeroBadge pose={completed ? "success" : "wave"} size={50} className="ix-gs-nero" />
          <div className="ix-gs-words">
            <h2 id={`${uid}-title`}>{completed ? tx.checklist.allDoneTitle : tx.checklist.title}</h2>
            <p>{completed ? tx.checklist.allDoneText : checklistSubtitle(tx.checklist, checklist.source)}</p>
          </div>
        </div>

        <div className="ix-gs-tools">
          {!completed && (
            <div className="ix-gs-meter">
              <span className="ix-gs-meter-text">{progressText}</span>
              <div className="ix-gs-bar" role="progressbar" aria-label={tx.checklist.title} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-valuetext={progressText}>
                <span style={{ width: `${Math.max(pct, 3)}%` }} />
              </div>
            </div>
          )}
          {completed ? (
            <button type="button" className="ix-gs-btn ix-gs-btn-primary" onClick={hide}>{tx.checklist.allDoneHide}</button>
          ) : (
            <button
              type="button"
              className="ix-gs-icon"
              onClick={() => writeCollapsed(!collapsed)}
              aria-expanded={!collapsed}
              aria-controls={collapsed ? undefined : listId}
              aria-label={collapsed ? tx.checklist.expand : tx.checklist.collapse}
              title={collapsed ? tx.checklist.expand : tx.checklist.collapse}
            >
              <OIcon name={collapsed ? "chevronDown" : "chevronUp"} size={18} />
            </button>
          )}
          <GuideMenu label={tx.checklist.menu} items={[
            { icon: "play", label: tx.checklist.replay, run: openWelcomeTour },
            { icon: "book", label: tx.checklist.allGuides, href: "/dashboard/guides" },
            { icon: "eyeOff", label: tx.checklist.hide, run: hide },
          ]} />
        </div>
      </header>

      {!completed && !collapsed && (
        <ol id={listId} className="ix-gs-list">
          {rows.map(({ step, texts, target }) => {
            const isOpen = step.key === expanded;
            const panelId = `${uid}-${step.key}`;

            if (step.done) {
              return (
                <li key={step.key} className="ix-gs-row" data-task={step.key} data-state={step.manual ? "skipped" : "done"}>
                  <div className="ix-gs-line">
                    <span className="ix-gs-status" aria-hidden="true"><OIcon name={step.manual ? "minus" : "check"} size={13} strokeWidth={3} /></span>
                    <span className="ix-gs-title">{texts.title}</span>
                    <span className="ix-gs-end">
                      {step.manual ? (
                        <>
                          <span className="ix-gs-state">{tx.checklist.skipped}</span>
                          <button type="button" className="ix-gs-link" onClick={() => void updateOnboarding({ uncheck: step.key })}>{tx.checklist.resume}</button>
                        </>
                      ) : (
                        <span className="ix-gs-state ix-gs-state-done">{tx.checklist.done}</span>
                      )}
                    </span>
                  </div>
                </li>
              );
            }

            return (
              <li key={step.key} className="ix-gs-row" data-task={step.key} data-state={isOpen ? "open" : "todo"}>
                <h3 className="ix-gs-h3">
                  <button
                    type="button"
                    className="ix-gs-line ix-gs-toggle"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenKey(isOpen ? null : step.key)}
                  >
                    <span className="ix-gs-status" aria-hidden="true" />
                    <span className="ix-gs-title">{texts.title}</span>
                    <span className="ix-gs-end ix-gs-chevron" aria-hidden="true"><OIcon name={isOpen ? "chevronUp" : "chevronDown"} size={16} /></span>
                  </button>
                </h3>
                {isOpen && (
                  <div id={panelId} className="ix-gs-panel">
                    <p>{texts.text}</p>
                    <div className="ix-gs-actions">
                      <Link href={withPageGuide(target.href)} className="ix-gs-btn ix-gs-btn-primary">{texts.action}</Link>
                      {target.guide && <Link href={guideHref(target.guide)} className="ix-gs-link">{tx.checklist.seeGuide}</Link>}
                      <button type="button" className="ix-gs-link ix-gs-link-quiet" onClick={() => void updateOnboarding({ check: step.key })}>{tx.checklist.skip}</button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

// ───────────── Menu « ⋯ » du guide ─────────────

interface MenuItem { icon: IconName; label: string; run?: () => void; href?: string }

function GuideMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const uid = useId();

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !trigger.current?.contains(t)) close(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, close]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = buttons.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === "ArrowDown") { e.preventDefault(); buttons[(i + 1) % buttons.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); buttons[(i - 1 + buttons.length) % buttons.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); buttons[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); buttons[buttons.length - 1]?.focus(); }
    else if (e.key === "Tab") close(false);
  };

  return (
    <div className="ix-gs-menu-wrap">
      <button
        ref={trigger}
        type="button"
        className="ix-gs-icon"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${uid}-menu` : undefined}
        aria-label={label}
        title={label}
        onClick={() => setOpen((v) => !v)}
      >
        <OIcon name="more" size={18} />
      </button>
      {open && (
        <div ref={menu} id={`${uid}-menu`} className="ix-gs-menu" role="menu" aria-label={label} onKeyDown={onKeyDown}>
          {items.map((item) => item.href ? (
            <Link key={item.label} href={item.href} role="menuitem" tabIndex={-1} onClick={() => close(false)}>
              <OIcon name={item.icon} size={16} />{item.label}
            </Link>
          ) : (
            <button key={item.label} type="button" role="menuitem" tabIndex={-1} onClick={() => { close(false); item.run?.(); }}>
              <OIcon name={item.icon} size={16} />{item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ───────────── Styles ─────────────

const GS_CSS = `
.ix-gs { position: relative; background: var(--theme-surface); color: var(--theme-text); border: 1px solid var(--theme-border); border-radius: 16px; }
.ix-gs :focus-visible { outline: 2px solid var(--theme-primary, #4f46e5); outline-offset: 2px; }
.ix-gs-head { display: flex; align-items: flex-start; gap: 16px 24px; padding: 18px 16px 18px 22px; }
.ix-gs-intro { flex: 1; min-width: 0; display: flex; align-items: center; gap: 14px; }
.ix-gs-nero { margin-block: -4px; }
.ix-gs-words { min-width: 0; flex: 1; }
.ix-gs-intro h2 { margin: 0; font-family: ${HEADING_FONT}; font-size: 17px; font-weight: 600; line-height: 1.3; color: var(--theme-text); }
.ix-gs-intro p { margin: 4px 0 0; max-width: 84ch; font-size: 13.5px; line-height: 1.5; color: var(--theme-text-secondary); }
.ix-gs-tools { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
.ix-gs-meter { display: grid; gap: 6px; width: 168px; margin-inline-end: 10px; }
.ix-gs-meter-text { font-size: 12.5px; font-weight: 500; color: var(--theme-text-secondary); font-variant-numeric: tabular-nums; text-align: end; }
.ix-gs-bar { height: 6px; border-radius: 999px; background: rgba(var(--theme-primary-rgb, 79, 70, 229), .14); overflow: hidden; }
.ix-gs-bar span { display: block; height: 100%; border-radius: 999px; background: var(--theme-primary, #4f46e5); transition: width .3s ease; }
.ix-gs-icon {
  width: 36px; height: 36px; padding: 0; border: 0; border-radius: 10px; background: transparent; color: var(--theme-text-secondary);
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
}
.ix-gs-icon:hover, .ix-gs-icon[aria-expanded="true"][aria-haspopup] { background: var(--theme-surface-hover); color: var(--theme-text); }

.ix-gs-list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--theme-border); }
.ix-gs-row + .ix-gs-row { border-top: 1px solid var(--theme-border); }
.ix-gs-h3 { margin: 0; font: inherit; }
.ix-gs-line { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 52px; padding: 12px 22px; text-align: start; }
.ix-gs-toggle { border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.ix-gs-toggle:hover { background: var(--theme-surface-hover); }
.ix-gs-row:last-child .ix-gs-toggle { border-radius: 0 0 15px 15px; }
.ix-gs-row[data-state="open"] .ix-gs-toggle { border-radius: 0; }
.ix-gs-toggle:hover .ix-gs-chevron { color: var(--theme-text); }
.ix-gs-status {
  width: 22px; height: 22px; border-radius: 50%; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  border: 2px solid var(--theme-border); border-color: color-mix(in srgb, var(--theme-text-secondary) 45%, transparent);
}
.ix-gs-row[data-state="open"] .ix-gs-status { border-color: var(--theme-primary, #4f46e5); box-shadow: inset 0 0 0 4px var(--theme-surface), inset 0 0 0 11px rgba(var(--theme-primary-rgb, 79, 70, 229), .9); }
.ix-gs-row[data-state="done"] .ix-gs-status { border: 0; color: #fff; background: var(--theme-success, #10b981); }
.ix-gs-row[data-state="skipped"] .ix-gs-status { border: 0; color: var(--theme-text-secondary); background: var(--theme-surface-hover); }
.ix-gs-title { flex: 1; min-width: 0; font-size: 14.5px; font-weight: 600; line-height: 1.4; color: var(--theme-text); }
.ix-gs-row[data-state="done"] .ix-gs-title, .ix-gs-row[data-state="skipped"] .ix-gs-title { font-weight: 500; color: var(--theme-text-secondary); }
.ix-gs-end { display: inline-flex; align-items: center; gap: 14px; flex-shrink: 0; margin-inline-start: auto; }
.ix-gs-chevron { color: var(--theme-text-secondary); }
.ix-gs-state { font-size: 13px; font-weight: 500; color: var(--theme-text-secondary); }
.ix-gs-state-done { color: var(--theme-success, #059669); font-weight: 600; }
.ix-gs-panel { padding: 0 22px 18px 58px; }
.ix-gs-panel p { margin: 0; max-width: 64ch; font-size: 13.5px; line-height: 1.55; color: var(--theme-text-secondary); }
.ix-gs-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; margin-top: 14px; }
.ix-gs-btn {
  display: inline-flex; align-items: center; justify-content: center; min-height: 38px; padding: 8px 16px; border-radius: 10px; font: inherit;
  font-size: 14px; font-weight: 600; line-height: 1.2; white-space: nowrap; text-decoration: none; cursor: pointer;
}
.ix-gs-btn-primary { border: 1px solid transparent; background: var(--theme-primary, #4f46e5); color: #fff; }
.ix-gs-btn-primary:hover { filter: brightness(1.07); color: #fff; }
.ix-gs-link {
  padding: 4px 0; border: 0; background: none; font: inherit; font-size: 13.5px; font-weight: 600; line-height: 1.3; cursor: pointer; text-decoration: none;
  color: var(--theme-primary-text, var(--theme-primary, #4f46e5));
}
.ix-gs-link:hover { text-decoration: underline; text-underline-offset: 3px; }
.ix-gs-link-quiet { font-weight: 500; color: var(--theme-text-secondary); }

.ix-gs-menu-wrap { position: relative; }
.ix-gs-menu {
  position: absolute; z-index: 40; top: calc(100% + 6px); inset-inline-end: 0; min-width: 236px; padding: 6px; border-radius: 12px;
  background: var(--theme-surface); border: 1px solid var(--theme-border); box-shadow: 0 14px 36px rgba(15, 23, 42, .16);
}
.ix-gs-menu [role="menuitem"] {
  display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 10px; border: 0; border-radius: 8px; background: transparent;
  font: inherit; font-size: 14px; color: var(--theme-text); text-align: start; text-decoration: none; cursor: pointer; white-space: nowrap;
}
.ix-gs-menu [role="menuitem"] svg { color: var(--theme-text-secondary); }
.ix-gs-menu [role="menuitem"]:hover, .ix-gs-menu [role="menuitem"]:focus-visible { background: var(--theme-surface-hover); outline: none; }

@media (max-width: 640px) {
  .ix-gs { border-radius: 14px; }
  .ix-gs-head { flex-wrap: wrap; gap: 10px 4px; padding: 14px 8px 14px 16px; }
  .ix-gs-intro { flex: 1 1 calc(100% - 90px); }
  .ix-gs-tools { display: contents; }
  .ix-gs-tools > .ix-gs-icon, .ix-gs-tools > .ix-gs-menu-wrap, .ix-gs-tools > .ix-gs-btn { order: 1; }
  .ix-gs-intro { order: 0; }
  .ix-gs-meter { order: 2; width: auto; flex: 1 1 100%; margin: 2px 8px 0 0; }
  .ix-gs-meter-text { text-align: start; }
  .ix-gs-tools > .ix-gs-btn { order: 2; }
  .ix-gs-line { padding: 12px 16px; gap: 12px; }
  .ix-gs-row[data-state="skipped"] .ix-gs-line { flex-wrap: wrap; row-gap: 2px; }
  .ix-gs-row[data-state="skipped"] .ix-gs-end { flex-basis: 100%; margin-inline-start: 0; padding-inline-start: 34px; }
  .ix-gs-panel { padding: 0 16px 16px 50px; }
}
@media (prefers-reduced-motion: reduce) {
  .ix-gs-bar span { transition: none; }
}
`;
