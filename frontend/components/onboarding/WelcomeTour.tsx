"use client";
// components/onboarding/WelcomeTour.tsx
// Visite guidée de la première ouverture. À gauche, le panneau de la marque (violet INOVEXA, lignes d'un registre) montre
// les vraies pièces de l'ERP au nom de la société qui vient de s'inscrire : sa fiche, le menu d'un module avec ses pages
// et la recherche Ctrl K, une facture avec timbre fiscal, un journal de stock, une écriture comptable, une question à
// l'assistant. À droite, le texte et la navigation.
// Seuls les écrans des modules ouverts par la société sont montrés. Clavier : ← →, Échap pour fermer.
import React, { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatAmount, formatMoney, useCompanyProfile } from "@/lib/company-profile";
import { moduleOn } from "@/lib/onboarding";
import { DEMO_MODULES, fillText, useOnboardingTexts, type OnboardingTexts } from "@/lib/onboardingTexts";
import { moduleMenuById, pickLabel, visiblePages } from "@/lib/moduleNav";
import { getStoredUser } from "@/lib/session";
import { CLIENT_MODULES, isModuleEnabled, navLabel } from "@/components/Sidebar";
import { BRAND_FONT, GUIDE_ORDER, HEADING_FONT, OIcon, guideAvailable, type IconName } from "./shared";

type SlideKey = "welcome" | "navigation" | "sales" | "stock" | "finance" | "ai" | "start";

/** Modules montrés sur l'écran « Chaque module a ses pages » : le premier ouvert pour la société (Mon Profil est toujours ouvert). */
const NAV_DEMO: Array<[string, IconName]> = [
  ["documents", "file"], ["stock", "layers"], ["clients", "users"], ["accounting", "coins"], ["finance", "coins"],
  ["hr", "person"], ["ai", "sparkles"], ["profile", "person"],
];

export interface WelcomeTourProps {
  name: string;
  isOwner: boolean;
  modules: Record<string, boolean> | null;
  /** `goToGuides` : la personne a choisi « Voir les guides » sur le dernier écran. */
  onClose: (goToGuides: boolean) => void;
}

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Prénom pour le titre (« Bienvenue, Sami ») ; le nom complet s'il est trop court pour en extraire un prénom. */
function greetingName(name: string): string {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 40);
  const first = clean.split(" ")[0] || "";
  return first.length >= 2 ? first : clean;
}

export default function WelcomeTour({ name, isOwner, modules, onClose }: WelcomeTourProps) {
  const tx = useOnboardingTexts();
  const profile = useCompanyProfile();
  const [company] = useState(() => String(getStoredUser()?.companyName || "").replace(/\s+/g, " ").trim().slice(0, 60));
  const slides = useMemo<SlideKey[]>(() => {
    const list: SlideKey[] = ["welcome", "navigation"];
    if (moduleOn(modules, "invoices")) list.push("sales");
    if (moduleOn(modules, "stock") || moduleOn(modules, "products")) list.push("stock");
    if (moduleOn(modules, "finance") || moduleOn(modules, "hr")) list.push("finance");
    if (moduleOn(modules, "ai")) list.push("ai");
    list.push("start");
    return list;
  }, [modules]);
  const [index, setIndex] = useState(0);
  const slide = slides[Math.min(index, slides.length - 1)];
  const last = index >= slides.length - 1;
  const dialog = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  const close = useCallback((goToGuides = false) => onClose(goToGuides), [onClose]);
  const next = useCallback(() => setIndex((i) => Math.min(i + 1, slides.length - 1)), [slides.length]);
  const previous = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);

  // Ouverture : la page derrière ne défile plus et le focus entre dans la fenêtre ; à la fermeture, il revient où il était.
  useEffect(() => {
    opener.current = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = overflow;
      if (opener.current instanceof HTMLElement) { try { opener.current.focus({ preventScroll: true }); } catch { /* élément retiré */ } }
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(false); return; }
      const target = e.target as HTMLElement | null;
      const typing = !!target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
      if (!typing && e.key === "ArrowRight") { e.preventDefault(); if (!last) next(); return; }
      if (!typing && e.key === "ArrowLeft") { e.preventDefault(); previous(); return; }
      if (e.key === "Tab" && dialog.current) {
        // Le focus reste dans la fenêtre.
        const items = Array.from(dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (!items.length) return;
        const first = items[0];
        const end = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { e.preventDefault(); end.focus(); }
        else if (!e.shiftKey && document.activeElement === end) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, last, next, previous]);

  const s = tx.tour.slides;
  const who = greetingName(name);
  const hrPayroll = profile.features.payroll && moduleOn(modules, "hr");
  const copy: Record<SlideKey, { title: string; text: string; points: string[] }> = {
    welcome: {
      title: who ? fillText(s.welcome.title, { name: who }) : s.welcome.titleNoName,
      text: company ? fillText(s.welcome.text, { company }) : s.welcome.textNoCompany,
      points: s.welcome.points,
    },
    navigation: { title: s.navigation.title, text: s.navigation.text, points: s.navigation.points },
    sales: { title: s.sales.title, text: s.sales.text, points: [...s.sales.points, profile.features.stampDuty ? s.sales.pointTN : s.sales.pointOther] },
    stock: { title: s.stock.title, text: s.stock.text, points: s.stock.points },
    finance: { title: s.finance.title, text: s.finance.text, points: [...(hrPayroll ? [s.finance.pointPayroll] : []), ...s.finance.points] },
    ai: { title: s.ai.title, text: s.ai.text, points: s.ai.points },
    start: isOwner ? { title: s.start.titleOwner, text: s.start.textOwner, points: [] } : { title: s.start.titleMember, text: s.start.textMember, points: [] },
  };
  const current = copy[slide];

  return (
    <div className="ix-tour-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) close(false); }}>
      <style dangerouslySetInnerHTML={{ __html: TOUR_CSS }} />
      <div ref={dialog} className="ix-tour" role="dialog" aria-modal="true" aria-labelledby="ix-tour-title" aria-describedby="ix-tour-text" tabIndex={-1}>
        <div className="ix-tour-stage" aria-hidden="true">
          <div className="ix-tour-brand">
            <img src="/images/logo.png" alt="" width={28} height={28} />
            <span>INOVEXA <em>ERP</em></span>
          </div>
          <div className="ix-tour-art" key={slide}>
            <Visual slide={slide} tx={tx} company={company} isOwner={isOwner} modules={modules} />
          </div>
          <p className="ix-tour-caption">{tx.tour.caption}</p>
        </div>

        <div className="ix-tour-main">
          <div className="ix-tour-head">
            <span>{tx.tour.label}</span>
            <span className="ix-tour-count">{fillText(tx.tour.progress, { n: index + 1, total: slides.length })}</span>
            <button type="button" className="ix-tour-close" onClick={() => close(false)} aria-label={tx.common.close} title={tx.common.close}>
              <OIcon name="close" size={18} />
            </button>
          </div>

          {/* Zone annoncée par les lecteurs d'écran à chaque changement d'écran (elle reste en place, son contenu change). */}
          <div className="ix-tour-copy" aria-live="polite">
            <div className="ix-tour-copy-in" key={slide}>
              <h2 id="ix-tour-title">{current.title}</h2>
              <p id="ix-tour-text">{current.text}</p>
              {current.points.length > 0 && (
                <ul className="ix-tour-points">
                  {current.points.map((point) => (
                    <li key={point}><span className="ix-tour-check"><OIcon name="check" size={12} strokeWidth={3} /></span>{point}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="ix-tour-foot">
            <div className="ix-tour-progress" role="group" aria-label={tx.tour.label}>
              {slides.map((key, i) => (
                <button
                  key={key}
                  type="button"
                  className="ix-tour-seg"
                  data-state={i < index ? "done" : i === index ? "current" : "todo"}
                  aria-current={i === index ? "step" : undefined}
                  aria-label={fillText(tx.tour.progressLabel, { n: i + 1, total: slides.length })}
                  onClick={() => setIndex(i)}
                />
              ))}
            </div>
            <div className="ix-tour-actions">
              {!last && <button type="button" className="ix-tour-skip" onClick={() => close(false)}>{tx.tour.skip}</button>}
              <div className="ix-tour-buttons">
                {last ? (
                  <button type="button" className="ix-btn ix-btn-ghost" onClick={() => close(true)}>{tx.tour.seeGuides}</button>
                ) : index > 0 ? (
                  <button type="button" className="ix-btn ix-btn-ghost" onClick={previous}>{tx.tour.previous}</button>
                ) : null}
                <button type="button" className="ix-btn ix-btn-primary" onClick={() => (last ? close(false) : next())}>
                  {last ? (isOwner ? tx.tour.startOwner : tx.tour.startMember) : tx.tour.next}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ───────────── Pièces de démonstration (papier blanc sur le panneau de la marque) ─────────────

function Visual({ slide, tx, company, isOwner, modules }: { slide: SlideKey; tx: OnboardingTexts; company: string; isOwner: boolean; modules: Record<string, boolean> | null }) {
  const profile = useCompanyProfile();
  const { locale, language, t } = useLanguage();
  const d = tx.tour.demo;
  const year = new Date().getFullYear();
  const day = (offset = 0) => {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
  };
  const rate = profile.defaultVatRate > 0 ? profile.defaultVatRate : 19;
  const qty = 24;
  const unit = 12;
  const ht = qty * unit;
  const vat = Math.round(ht * rate * 10) / 1000;
  const stamp = profile.features.stampDuty ? 1 : 0;
  const total = ht + vat + stamp;
  const n = (value: number) => formatAmount(value);
  const m = (value: number) => formatMoney(value);
  const companyLabel = company || "Inovexa ERP";
  const invoiceNo = `FA-${year}-00001`;

  if (slide === "welcome") {
    const open = DEMO_MODULES.filter((key) => moduleOn(modules, key));
    const shown = open.slice(0, 8);
    const initials = companyLabel.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("") || "IX";
    return (
      <div className="ix-paper">
        <div className="ix-paper-row" style={{ gap: 12 }}>
          <span className="ix-paper-avatar">{initials}</span>
          <div style={{ minWidth: 0 }}>
            <div className="ix-paper-company">{companyLabel}</div>
            <div className="ix-paper-muted">{fillText(d.createdOn, { date: day() })}</div>
          </div>
        </div>
        <div className="ix-paper-rule" />
        <div className="ix-paper-label">{d.modulesOpen}</div>
        <div className="ix-paper-chips">
          {shown.map((key) => <span key={key} className="ix-paper-chip">{d.modules[key]}</span>)}
          {open.length > shown.length && <span className="ix-paper-chip ix-paper-chip-more">{fillText(d.more, { n: open.length - shown.length })}</span>}
        </div>
        <div className="ix-paper-rule" />
        <div className="ix-paper-row ix-paper-muted" style={{ gap: 8 }}>
          <OIcon name="check" size={14} strokeWidth={2.5} style={{ color: "#0f766e" }} />{d.freeAccount}
        </div>
      </div>
    );
  }

  if (slide === "navigation") {
    // Le vrai menu d'un module ouvert par la société (libellés de la barre latérale), et la recherche qui y mène.
    const demo = NAV_DEMO.map(([id, icon]) => ({ entry: CLIENT_MODULES.find((m) => m.id === id), icon, menu: moduleMenuById(id) }))
      .find(({ entry, menu }) => !!entry && !!menu && isModuleEnabled(modules, entry.gate ?? entry.id) && visiblePages(menu, profile.features).length > 1);
    if (!demo?.entry || !demo.menu) return null;
    const pages = visiblePages(demo.menu, profile.features);
    const moduleName = navLabel(demo.entry.label, language, t, getStoredUser()?.sector ?? null);
    const activeIndex = Math.min(1, pages.length - 1);
    const activeLabel = pickLabel(pages[activeIndex].label, language);
    return (
      <>
        <div className="ix-paper">
          <span className="ix-nav-back"><OIcon name="chevronLeft" size={13} strokeWidth={2.5} />{navLabel("nav.allModules", language, t)}</span>
          <div className="ix-paper-row" style={{ gap: 10, margin: "12px 0 8px" }}>
            <span className="ix-nav-icon"><OIcon name={demo.icon} size={15} /></span>
            <div style={{ minWidth: 0 }}>
              <div className="ix-paper-company" style={{ fontSize: 13 }}>{moduleName}</div>
              <div className="ix-paper-muted">{navLabel("nav.pageCount", language, t).replace("{n}", String(pages.length))}</div>
            </div>
          </div>
          <ul className="ix-nav-pages">
            {pages.slice(0, 5).map((page, i) => (
              <Fragment key={page.key}>
                {page.section && <li className="ix-nav-section">{pickLabel(page.section, language)}</li>}
                <li data-active={i === activeIndex ? "true" : undefined}>{pickLabel(page.label, language)}</li>
              </Fragment>
            ))}
          </ul>
        </div>
        <div className="ix-search-demo">
          <div className="ix-search-bar">
            <OIcon name="search" size={14} />
            <span className="ix-search-q">{activeLabel.slice(0, 4).toLowerCase()}<span className="ix-search-caret" /></span>
            <kbd>Ctrl K</kbd>
          </div>
          <div className="ix-search-hit">
            <strong>{activeLabel}</strong>
            <span className="ix-paper-muted">{moduleName}</span>
          </div>
        </div>
      </>
    );
  }

  if (slide === "sales") {
    const chain = [d.chain.quote, d.chain.delivery, d.chain.invoice];
    return (
      <>
        <div className="ix-chain">
          {chain.map((label, i) => (
            <React.Fragment key={label}>
              {i > 0 && <span className="ix-chain-link" />}
              <span className="ix-chain-step" data-current={i === chain.length - 1 ? "true" : undefined}>
                {i < chain.length - 1 && <OIcon name="check" size={11} strokeWidth={3} />}{label}
              </span>
            </React.Fragment>
          ))}
        </div>
        <div className="ix-paper ix-paper-invoice">
          <div className="ix-paper-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ minWidth: 0 }}>
              <div className="ix-paper-company" style={{ fontSize: 13 }}>{companyLabel}</div>
              <div className="ix-paper-muted">{fillText(d.client, { name: d.clientName })}</div>
            </div>
            <div style={{ textAlign: "end", flexShrink: 0 }}>
              <div className="ix-paper-doc">{d.invoiceTitle}</div>
              <div className="ix-num" style={{ fontWeight: 600 }}>{invoiceNo}</div>
              <div className="ix-paper-muted ix-num">{day()}</div>
            </div>
          </div>
          <table>
            <thead>
              <tr><th>{d.designation}</th><th className="ix-num">{d.qty}</th><th className="ix-num">{d.unitPrice}</th><th className="ix-num">{d.amount}</th></tr>
            </thead>
            <tbody>
              <tr><td>{d.line}</td><td className="ix-num">{qty}</td><td className="ix-num">{n(unit)}</td><td className="ix-num">{n(ht)}</td></tr>
            </tbody>
          </table>
          <div className="ix-paper-totals">
            <div><span>{d.subtotal}</span><span className="ix-num">{n(ht)}</span></div>
            <div><span>{fillText(d.vat, { rate })}</span><span className="ix-num">{n(vat)}</span></div>
            {stamp > 0 && <div><span>{d.stamp}</span><span className="ix-num">{n(stamp)}</span></div>}
            <div className="ix-paper-grand"><span>{d.total}</span><span className="ix-num">{m(total)}</span></div>
          </div>
          <span className="ix-paper-stamp">{d.paidStamp}</span>
        </div>
      </>
    );
  }

  if (slide === "stock") {
    return (
      <>
        <div className="ix-paper">
          <div className="ix-paper-row" style={{ justifyContent: "space-between" }}>
            <div style={{ minWidth: 0 }}>
              <div className="ix-paper-company" style={{ fontSize: 13 }}>{d.product}</div>
              <div className="ix-paper-muted">{d.warehouse}</div>
            </div>
            <span className="ix-paper-flag">{d.low}</span>
          </div>
          <table>
            <thead><tr><th>{d.date}</th><th>{d.movement}</th><th className="ix-num">{d.qty}</th></tr></thead>
            <tbody>
              {d.moves.map(([label, ref, delta], i) => (
                <tr key={ref}>
                  <td className="ix-paper-muted" style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{day(3 - i)}</td>
                  <td>{label} <span className="ix-paper-muted">{ref.replace("{y}", String(year))}</span></td>
                  <td className="ix-num" style={{ fontWeight: 600, color: delta.startsWith("+") ? "#0f766e" : "#1e1b4b" }}>{delta}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ix-paper-totals">
            <div className="ix-paper-grand">
              <span>{d.onHand}</span>
              <span className="ix-num"><span style={{ color: "#b91c1c" }}>4</span> <span className="ix-paper-muted" style={{ fontWeight: 500 }}>({fillText(d.threshold, { n: 10 })})</span></span>
            </div>
          </div>
        </div>
        <div className="ix-toast"><OIcon name="bell" size={15} />{d.alert}</div>
      </>
    );
  }

  if (slide === "finance") {
    const rows: Array<[string, string, number | null, number | null]> = [
      ["411", d.accounts.clients, total, null],
      ["701", d.accounts.sales, null, ht],
      ["4367", d.accounts.vat, null, vat],
      ...(stamp > 0 ? [["4368", d.accounts.stamp, null, stamp] as [string, string, null, number]] : []),
    ];
    return (
      <div className="ix-paper">
        <div className="ix-paper-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ minWidth: 0 }}>
            <div className="ix-paper-company" style={{ fontSize: 13 }}>{d.journal}</div>
            <div className="ix-paper-muted">{fillText(d.entryFor, { number: invoiceNo })}</div>
          </div>
          <span className="ix-paper-muted" style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{day()}</span>
        </div>
        <table>
          <thead><tr><th>{d.account}</th><th className="ix-num">{d.debit}</th><th className="ix-num">{d.credit}</th></tr></thead>
          <tbody>
            {rows.map(([code, label, debit, credit]) => (
              <tr key={code}>
                <td><span className="ix-paper-code">{code}</span>{label}</td>
                <td className="ix-num">{debit !== null ? n(debit) : ""}</td>
                <td className="ix-num">{credit !== null ? n(credit) : ""}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>{d.totals}</td>
              <td className="ix-num">{n(total)}</td>
              <td className="ix-num">{n(total)}</td>
            </tr>
          </tfoot>
        </table>
        <div className="ix-paper-row" style={{ justifyContent: "flex-end", gap: 6, marginTop: 8, color: "#0f766e", fontWeight: 600 }}>
          <OIcon name="check" size={13} strokeWidth={3} />{d.balanced}
        </div>
      </div>
    );
  }

  if (slide === "ai") {
    return (
      <div className="ix-paper ix-paper-chat">
        <div className="ix-chat-q">{d.question}</div>
        <div className="ix-paper-row" style={{ gap: 10, alignItems: "flex-start" }}>
          <span className="ix-chat-avatar"><OIcon name="sparkles" size={14} /></span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="ix-paper-label" style={{ marginBottom: 2 }}>{d.assistant}</div>
            <div>{fillText(d.answer, { amount: m(12480), best: m(2150) })}</div>
            <div className="ix-chat-bars">
              {[44, 58, 50, 72, 64, 88].map((h, i) => <span key={i} style={{ height: `${h}%` }} data-last={i === 5 ? "true" : undefined} />)}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Dernier écran : le guide de démarrage du tableau de bord (propriétaire) ou les guides (membre d'équipe).
  if (isOwner) {
    const steps = [
      tx.checklist.steps.company.title,
      ...(moduleOn(modules, "clients") ? [tx.checklist.steps.client.title] : []),
      ...(moduleOn(modules, "products") ? [tx.checklist.steps.product.title] : []),
      ...(moduleOn(modules, "invoices") ? [tx.checklist.steps.document.title] : moduleOn(modules, "pos") || moduleOn(modules, "sales") ? [tx.checklist.steps.sale.title] : []),
      ...(moduleOn(modules, "ai") ? [tx.checklist.steps.ai.title] : []),
    ];
    return (
      <div className="ix-paper">
        <div className="ix-paper-row" style={{ justifyContent: "space-between" }}>
          <div className="ix-paper-company" style={{ fontSize: 13 }}>{d.checklistTitle}</div>
          <span className="ix-paper-muted" style={{ fontVariantNumeric: "tabular-nums" }}>{fillText(d.checklistProgress, { done: 0, total: steps.length })}</span>
        </div>
        <div className="ix-paper-meter"><span style={{ width: "6%" }} /></div>
        <ul className="ix-paper-steps">
          {steps.map((label, i) => (
            <li key={label} data-current={i === 0 ? "true" : undefined}><span className="ix-paper-circle" />{label}</li>
          ))}
        </ul>
      </div>
    );
  }
  const guides = GUIDE_ORDER.filter((k) => guideAvailable(k, modules, false)).slice(0, 4);
  return (
    <div className="ix-paper">
      <div className="ix-paper-company" style={{ fontSize: 13, marginBottom: 10 }}>{tx.guides.title}</div>
      <ul className="ix-paper-steps">
        {guides.map((key) => <li key={key}><OIcon name="book" size={14} style={{ color: "#4f46e5" }} />{tx.guides.items[key].title}</li>)}
      </ul>
    </div>
  );
}

// ───────────── Styles ─────────────

const TOUR_CSS = `
@keyframes ix-tour-in { from { opacity: 0; transform: translateY(10px) scale(.985); } to { opacity: 1; transform: none; } }
@keyframes ix-tour-swap { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.ix-tour-overlay {
  position: fixed; inset: 0; z-index: 2600; display: flex; align-items: center; justify-content: center;
  padding: max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom));
  background: rgba(17, 10, 46, .6); backdrop-filter: blur(4px);
}
.ix-tour {
  position: relative; display: grid; grid-template-columns: minmax(0, 44fr) minmax(0, 56fr); width: min(940px, 100%);
  min-height: 548px; max-height: calc(100dvh - 32px); overflow: hidden; border-radius: 20px;
  background: var(--theme-surface); color: var(--theme-text); box-shadow: 0 32px 90px rgba(10, 4, 40, .5);
  animation: ix-tour-in .18s cubic-bezier(.2, .8, .2, 1);
}
.ix-tour:focus, .ix-tour:focus-visible { outline: none; }
.ix-tour :focus-visible { outline: 2px solid var(--theme-primary, #4f46e5); outline-offset: 2px; }

/* Panneau de la marque : violet INOVEXA, lignes et marge d'un registre */
.ix-tour-stage {
  position: relative; display: flex; flex-direction: column; min-width: 0; padding: 22px 24px 18px; color: #fff;
  background-color: #2E1065;
  background-image:
    linear-gradient(to right, transparent 39px, rgba(244, 114, 182, .3) 39px, rgba(244, 114, 182, .3) 40px, transparent 40px),
    repeating-linear-gradient(to bottom, transparent 0, transparent 31px, rgba(255, 255, 255, .065) 31px, rgba(255, 255, 255, .065) 32px);
}
.ix-tour-brand { display: flex; align-items: center; gap: 10px; font-family: ${BRAND_FONT}; font-weight: 800; font-size: 14px; letter-spacing: .08em; }
.ix-tour-brand img { width: 30px; height: 30px; padding: 3px; border-radius: 8px; background: #fff; object-fit: contain; }
.ix-tour-brand em { font-style: normal; color: #C4B5FD; }
.ix-tour-art { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 20px 0 14px; animation: ix-tour-swap .2s ease; }
.ix-tour-caption { margin: 0; font-size: 12px; text-align: center; color: rgba(255, 255, 255, .62); }

/* Texte et navigation */
.ix-tour-main { display: flex; flex-direction: column; min-width: 0; padding: 22px 26px 22px 34px; overflow-y: auto; }
.ix-tour-head { display: flex; align-items: center; gap: 12px; font-size: 13px; color: var(--theme-text-secondary); }
.ix-tour-count { margin-inline-start: auto; font-variant-numeric: tabular-nums; }
.ix-tour-close {
  width: 36px; height: 36px; margin-inline-end: -8px; border: 0; border-radius: 10px; background: transparent; color: var(--theme-text-secondary);
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
}
.ix-tour-close:hover { background: var(--theme-surface-hover); color: var(--theme-text); }
.ix-tour-copy { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 24px 0 20px; }
.ix-tour-copy-in { animation: ix-tour-swap .18s ease; }
.ix-tour-copy h2 {
  margin: 0 0 12px; font-family: ${HEADING_FONT}; font-weight: 700; font-size: clamp(22px, 2.5vw, 28px); line-height: 1.2;
  letter-spacing: -.01em; color: var(--theme-text); text-wrap: balance;
}
.ix-tour-copy p { margin: 0; max-width: 46ch; font-size: 15px; line-height: 1.65; color: var(--theme-text-secondary); }
.ix-tour-points { list-style: none; margin: 20px 0 0; padding: 0; display: grid; gap: 11px; }
.ix-tour-points li { display: flex; gap: 11px; align-items: flex-start; max-width: 50ch; font-size: 14.5px; line-height: 1.5; color: var(--theme-text); }
.ix-tour-check {
  width: 20px; height: 20px; margin-top: 1px; border-radius: 50%; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  background: rgba(var(--theme-primary-rgb, 79, 70, 229), .12); color: var(--theme-primary-text, var(--theme-primary, #4f46e5));
}
.ix-tour-foot { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.ix-tour-progress { display: flex; gap: 6px; }
.ix-tour-seg { position: relative; flex: 1; height: 16px; padding: 0; border: 0; background: transparent; cursor: pointer; }
.ix-tour-seg::before { content: ""; position: absolute; inset-inline: 0; top: 6px; height: 4px; border-radius: 999px; background: rgba(var(--theme-primary-rgb, 79, 70, 229), .16); transition: background .2s ease; }
.ix-tour-seg[data-state="done"]::before, .ix-tour-seg[data-state="current"]::before { background: var(--theme-primary, #4f46e5); }
.ix-tour-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.ix-tour-buttons { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; min-width: 0; margin-inline-start: auto; }
.ix-tour-skip { padding: 8px 2px; border: 0; background: none; font: inherit; font-size: 13.5px; font-weight: 500; color: var(--theme-text-secondary); cursor: pointer; }
.ix-tour-skip:hover { color: var(--theme-text); text-decoration: underline; text-underline-offset: 3px; }
.ix-btn { min-height: 40px; padding: 9px 18px; border-radius: 10px; font: inherit; font-size: 14px; font-weight: 600; line-height: 1.2; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap; }
.ix-btn-primary { border: 1px solid transparent; background: var(--theme-primary, #4f46e5); color: #fff; }
.ix-btn-primary:hover { filter: brightness(1.07); }
.ix-btn-ghost { border: 1px solid var(--theme-border); background: transparent; color: var(--theme-text); }
.ix-btn-ghost:hover { background: var(--theme-surface-hover); }

/* Papier : les pièces de l'ERP, toujours sur fond blanc (comme une facture imprimée) */
.ix-paper {
  position: relative; width: min(100%, 332px); padding: 16px 18px; border-radius: 12px; background: #fff; color: #1e1b4b;
  font-size: 12px; line-height: 1.45; text-align: start;
  box-shadow: 0 24px 48px -16px rgba(5, 2, 24, .7), 0 2px 6px rgba(5, 2, 24, .3);
}
.ix-paper-row { display: flex; align-items: center; gap: 10px; }
.ix-paper-company { font-family: ${HEADING_FONT}; font-weight: 700; font-size: 15px; line-height: 1.3; color: #1e1b4b; overflow-wrap: anywhere; }
.ix-paper-muted { color: #6b7280; }
.ix-paper-label { font-size: 11px; font-weight: 600; color: #6b7280; margin-bottom: 6px; }
.ix-paper-rule { height: 1px; margin: 12px 0; background: #ececf3; }
.ix-paper-avatar {
  width: 40px; height: 40px; border-radius: 10px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  font-family: ${HEADING_FONT}; font-weight: 700; font-size: 14px; color: #4c1d95; background: #ede9fe;
}
.ix-paper-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.ix-paper-chip { padding: 3px 8px; border-radius: 6px; font-size: 11.5px; font-weight: 600; color: #3730a3; background: #eef2ff; }
.ix-paper-chip-more { color: #6b7280; background: #f3f4f6; }
.ix-paper-doc { font-family: ${HEADING_FONT}; font-weight: 700; font-size: 13px; letter-spacing: .14em; text-transform: uppercase; color: #4c1d95; }
.ix-paper table { width: 100%; min-width: 0; margin-top: 12px; border-collapse: collapse; }
.ix-paper th, .ix-paper td { padding: 5px 0; border: 0; border-bottom: 1px solid #ececf3; font-size: 11.5px; color: #1e1b4b; background: transparent; text-align: start; vertical-align: top; }
.ix-paper th { font-weight: 600; color: #6b7280; }
.ix-paper th + th, .ix-paper td + td { padding-inline-start: 10px; }
.ix-paper tfoot td { border-bottom: 0; padding-top: 7px; font-weight: 700; }
.ix-paper tr:hover { background: transparent; }
.ix-paper .ix-num { text-align: end; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ix-paper td.ix-paper-muted { color: #6b7280; }
.ix-paper-totals { display: grid; gap: 3px; margin-top: 10px; margin-inline-start: auto; width: 62%; }
.ix-paper-totals > div { display: flex; justify-content: space-between; gap: 10px; color: #4b5563; }
.ix-paper-totals > .ix-paper-grand { padding-top: 5px; margin-top: 2px; border-top: 1px solid #1e1b4b; font-weight: 700; color: #1e1b4b; }
.ix-paper-stamp {
  position: absolute; left: 18px; bottom: 22px; padding: 4px 12px; border: 2px solid #0f766e; border-radius: 6px; transform: rotate(-9deg);
  font-family: ${HEADING_FONT}; font-weight: 800; font-size: 14px; letter-spacing: .12em; text-transform: uppercase; color: #0f766e; opacity: .85;
}
.ix-paper-flag { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; color: #b91c1c; background: #fee2e2; white-space: nowrap; }
.ix-paper-code { display: inline-block; min-width: 34px; margin-inline-end: 6px; color: #6b7280; font-variant-numeric: tabular-nums; }
.ix-paper-meter { height: 6px; margin: 10px 0 12px; border-radius: 999px; background: #ececf3; overflow: hidden; }
.ix-paper-meter span { display: block; height: 100%; border-radius: 999px; background: #4f46e5; }
.ix-paper-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 9px; }
.ix-paper-steps li { display: flex; align-items: center; gap: 9px; font-size: 12px; color: #1e1b4b; }
.ix-paper-circle { width: 16px; height: 16px; border-radius: 50%; flex-shrink: 0; border: 1.5px dashed #a5b4fc; }
.ix-paper-steps li[data-current] { font-weight: 600; }
.ix-paper-steps li[data-current] .ix-paper-circle { border: 2px solid #4f46e5; }
.ix-chain { display: flex; align-items: center; width: min(100%, 332px); }
.ix-chain-step {
  display: inline-flex; align-items: center; gap: 4px; padding: 4px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap;
  color: rgba(255, 255, 255, .85); border: 1px solid rgba(255, 255, 255, .25);
}
.ix-chain-step[data-current] { color: #2E1065; background: #fff; border-color: #fff; }
.ix-chain-link { flex: 1; min-width: 8px; height: 1px; background: rgba(255, 255, 255, .3); }
.ix-toast {
  display: flex; align-items: flex-start; gap: 9px; width: min(100%, 332px); padding: 10px 12px; border-radius: 10px;
  font-size: 12px; line-height: 1.45; color: #fff; background: rgba(255, 255, 255, .1); border: 1px solid rgba(255, 255, 255, .18);
}
.ix-toast svg { color: #fcd34d; margin-top: 1px; }
.ix-paper-chat { display: grid; gap: 12px; }
.ix-chat-q { justify-self: end; max-width: 100%; padding: 8px 12px; border-radius: 12px 12px 4px 12px; font-size: 12px; color: #fff; background: #4f46e5; }
.ix-chat-avatar { width: 28px; height: 28px; border-radius: 8px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; color: #4c1d95; background: #ede9fe; }
.ix-chat-bars { display: flex; align-items: flex-end; gap: 5px; height: 38px; margin-top: 10px; }
.ix-chat-bars span { width: 14px; border-radius: 3px; background: #c7d2fe; }
.ix-chat-bars span[data-last] { background: #4f46e5; }
.ix-nav-back {
  display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border: 1px solid #e4e4ee; border-radius: 8px;
  font-size: 11.5px; font-weight: 600; color: #4b5563;
}
.ix-nav-icon { width: 30px; height: 30px; border-radius: 8px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; color: #4f46e5; background: #eef2ff; }
.ix-nav-pages { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
.ix-nav-pages li { padding: 5px 10px; border-radius: 7px; font-size: 12px; color: #1e1b4b; }
.ix-nav-pages li.ix-nav-section { padding: 8px 10px 2px; font-size: 11px; font-weight: 600; color: #9ca3af; }
.ix-nav-pages li[data-active] { font-weight: 600; color: #4338ca; background: #eef2ff; box-shadow: inset 3px 0 0 #4f46e5; }
.ix-search-demo {
  width: min(100%, 332px); overflow: hidden; border-radius: 12px; background: #fff; color: #1e1b4b; font-size: 12px; text-align: start;
  box-shadow: 0 24px 48px -16px rgba(5, 2, 24, .7), 0 2px 6px rgba(5, 2, 24, .3);
}
.ix-search-bar { display: flex; align-items: center; gap: 8px; padding: 9px 12px; color: #6b7280; border-bottom: 1px solid #ececf3; }
.ix-search-q { display: inline-flex; align-items: center; color: #1e1b4b; }
.ix-search-caret { width: 1.5px; height: 14px; margin-inline-start: 1px; background: #4f46e5; }
.ix-search-bar kbd {
  margin-inline-start: auto; padding: 1px 6px; border: 1px solid #e4e4ee; border-radius: 5px; background: #f9fafb;
  font: inherit; font-size: 10.5px; color: #6b7280;
}
.ix-search-hit { display: grid; gap: 1px; padding: 8px 12px; background: #f5f5ff; box-shadow: inset 3px 0 0 #4f46e5; }
.ix-search-hit strong { font-weight: 600; color: #1e1b4b; }

@media (max-width: 820px) {
  /* Fenêtre pleine hauteur : les boutons restent au même endroit d'un écran à l'autre ; le texte défile s'il le faut. */
  .ix-tour { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); height: calc(100dvh - 32px); max-height: 860px; min-height: 0; }
  .ix-tour-stage { padding: 14px 18px 10px; }
  .ix-tour-art { padding: 12px 0 8px; zoom: .9; }
  .ix-tour-main { min-height: 0; padding: 16px 20px 18px; overflow: hidden; }
  .ix-tour-copy { min-height: 0; justify-content: flex-start; padding: 14px 0 16px; overflow-y: auto; }
  .ix-tour-copy h2 { font-size: 21px; }
  .ix-tour-copy p { font-size: 14.5px; }
  .ix-search-hit { display: none; }
}
@media (max-width: 420px) {
  .ix-tour-art { zoom: .84; }
  .ix-tour-buttons .ix-btn { flex: 1 1 auto; }
  .ix-tour-points { margin-top: 16px; gap: 9px; }
  .ix-tour-points li { font-size: 14px; }
  .ix-tour-caption { font-size: 11px; }
  .ix-tour-skip { font-size: 13px; }
  .ix-btn { padding: 9px 14px; }
}
@media (max-width: 820px) {
  /* Texte plus long que l'écran : une ombre discrète en bas indique qu'il reste à lire. */
  .ix-tour-copy {
    background:
      linear-gradient(var(--theme-surface) 30%, rgba(255, 255, 255, 0)) center top,
      linear-gradient(rgba(255, 255, 255, 0), var(--theme-surface) 70%) center bottom,
      radial-gradient(farthest-side at 50% 0, rgba(15, 23, 42, .14), transparent) center top,
      radial-gradient(farthest-side at 50% 100%, rgba(15, 23, 42, .14), transparent) center bottom;
    background-repeat: no-repeat;
    background-size: 100% 36px, 100% 36px, 100% 12px, 100% 12px;
    background-attachment: local, local, scroll, scroll;
  }
}
@media (max-width: 820px) and (max-height: 720px) {
  .ix-tour-stage { padding: 10px 16px 8px; }
  .ix-tour-art { zoom: .76; padding: 8px 0 4px; }
  .ix-tour-caption { display: none; }
  .ix-tour-copy h2 { font-size: 19px; margin-bottom: 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .ix-tour, .ix-tour-art, .ix-tour-copy-in { animation: none; }
  .ix-tour-seg::before { transition: none; }
}
`;
