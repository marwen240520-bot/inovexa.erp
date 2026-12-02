"use client";
// components/onboarding/TourDemos.tsx
// Pièces d'exemple de la visite guidée, au nom de la société du client : sa fiche (écran d'accueil), une facture issue
// d'un devis, le journal de stock d'un produit, l'écriture comptable d'une vente et une question à l'assistant IA.
// Chaque pièce est sur « papier » blanc, comme une pièce imprimée, quel que soit le thème de l'interface ; elle se pose
// sur le violet INOVEXA (écran d'accueil, bandeau des cartes de la visite). Montants dans la devise de la société, TVA à
// son taux, timbre fiscal seulement là où il existe.
import React, { Fragment } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatAmount, formatMoney, useCompanyProfile } from "@/lib/company-profile";
import { moduleOn } from "@/lib/onboarding";
import { DEMO_MODULES, fillText, useOnboardingTexts } from "@/lib/onboardingTexts";
import { getStoredUser } from "@/lib/session";
import { HEADING_FONT, OIcon } from "./shared";

export type DemoKey = "sales" | "stock" | "finance" | "assistant";

/** Nom de la société connectée (profil gardé par le navigateur), prêt à afficher. */
export function storedCompanyName(): string {
  return String(getStoredUser()?.companyName || "").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** La vente d'exemple : 24 bouteilles à 12, TVA au taux de la société, timbre fiscal en Tunisie. */
function useSampleSale() {
  const profile = useCompanyProfile();
  // Taux par défaut de la société ; si elle n'en a pas encore réglé : son taux le plus élevé, sinon un taux courant.
  const rate = profile.defaultVatRate > 0 ? profile.defaultVatRate : Math.max(0, ...profile.vatRates) || (profile.countryCode === "TN" ? 19 : 20);
  const qty = 24;
  const ht = qty * 12;
  const vat = Math.round(ht * rate * 10) / 1000;
  const stamp = profile.features.stampDuty ? 1 : 0;
  const year = new Date().getFullYear();
  return { rate, qty, ht, vat, stamp, total: ht + vat + stamp, year, invoiceNo: `FA-${year}-00001` };
}

// ───────────── Fiche de la société (écran d'accueil) ─────────────

export function CompanySheet({ company, modules, dark = false }: { company: string; modules: Record<string, boolean> | null; dark?: boolean }) {
  const tx = useOnboardingTexts();
  const { locale } = useLanguage();
  const d = tx.tour.demo;
  const label = company || "Inovexa ERP";
  const initials = label.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase() || "").join("") || "IX";
  const today = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());
  const open = DEMO_MODULES.filter((key) => moduleOn(modules, key));
  const visible = open.slice(0, 8);
  if (dark) {
    return (
      <div className="ix-cs">
        <div className="ix-cs-head">
          <span className="ix-cs-avatar">{initials}</span>
          <div style={{ minWidth: 0 }}>
            <div className="ix-cs-name">{label}</div>
            <div className="ix-cs-muted">{fillText(d.createdOn, { date: today })}</div>
          </div>
        </div>
        <div className="ix-cs-rule" />
        <div className="ix-cs-label">{d.modulesOpen}</div>
        <div className="ix-cs-chips">
          {visible.map((key) => <span key={key} className="ix-cs-chip">{d.modules[key]}</span>)}
          {open.length > visible.length && <span className="ix-cs-chip ix-cs-chip-more">{fillText(d.more, { n: open.length - visible.length })}</span>}
        </div>
        <div className="ix-cs-rule" />
        <div className="ix-cs-foot"><OIcon name="check" size={14} strokeWidth={2.5} />{d.freeAccount}</div>
      </div>
    );
  }
  return (
    <div className="ix-sheets">
      <div className="ix-paper ix-paper-lg">
        <div className="ix-paper-row" style={{ gap: 12 }}>
          <span className="ix-paper-avatar">{initials}</span>
          <div style={{ minWidth: 0 }}>
            <div className="ix-paper-name" style={{ fontSize: 15 }}>{label}</div>
            <div className="ix-paper-muted">{fillText(d.createdOn, { date: today })}</div>
          </div>
        </div>
        <div className="ix-paper-rule" />
        <div className="ix-paper-label">{d.modulesOpen}</div>
        <div className="ix-paper-chips">
          {visible.map((key) => <span key={key} className="ix-paper-chip">{d.modules[key]}</span>)}
          {open.length > visible.length && <span className="ix-paper-chip ix-paper-chip-more">{fillText(d.more, { n: open.length - visible.length })}</span>}
        </div>
        <div className="ix-paper-rule" />
        <div className="ix-paper-row ix-paper-muted" style={{ gap: 8 }}>
          <OIcon name="check" size={14} strokeWidth={2.5} style={{ color: "#0f766e" }} />{d.freeAccount}
        </div>
      </div>
    </div>
  );
}

// ───────────── Pièces d'exemple (bandeau des cartes de la visite) ─────────────

export function TourDemo({ kind }: { kind: DemoKey }) {
  const tx = useOnboardingTexts();
  const sale = useSampleSale();
  const d = tx.tour.demo;
  const company = storedCompanyName() || "Inovexa ERP";
  const n = (value: number) => formatAmount(value);

  if (kind === "sales") {
    const chain = [d.chain.quote, d.chain.delivery, d.chain.invoice];
    return (
      <>
        <div className="ix-chain">
          {chain.map((label, i) => (
            <Fragment key={label}>
              {i > 0 && <span className="ix-chain-link" />}
              <span className="ix-chain-step" data-current={i === chain.length - 1 ? "true" : undefined}>
                {i < chain.length - 1 && <OIcon name="check" size={11} strokeWidth={3} />}{label}
              </span>
            </Fragment>
          ))}
        </div>
        <div className="ix-paper">
          <div className="ix-paper-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ minWidth: 0 }}>
              <div className="ix-paper-name">{company}</div>
              <div className="ix-paper-muted">{fillText(d.client, { name: d.clientName })}</div>
            </div>
            <div style={{ textAlign: "end", flexShrink: 0 }}>
              <div className="ix-paper-doc">{d.invoiceTitle}</div>
              <div className="ix-num" style={{ fontWeight: 600 }}>{sale.invoiceNo}</div>
            </div>
          </div>
          <div className="ix-paper-rule" />
          <div className="ix-paper-lines">
            <div><span>{sale.qty} × {d.line}</span><span className="ix-num">{n(sale.ht)}</span></div>
            <div className="ix-paper-muted"><span>{fillText(d.vat, { rate: sale.rate })}</span><span className="ix-num">{n(sale.vat)}</span></div>
            {sale.stamp > 0 && <div className="ix-paper-muted"><span>{d.stamp}</span><span className="ix-num">{n(sale.stamp)}</span></div>}
          </div>
          <div className="ix-paper-sum">
            <span className="ix-paper-stamp">{d.paidStamp}</span>
            <span className="ix-paper-sum-label">{d.total}</span>
            <span className="ix-num">{formatMoney(sale.total)}</span>
          </div>
        </div>
      </>
    );
  }

  if (kind === "stock") {
    return (
      <div className="ix-paper">
        <div className="ix-paper-row" style={{ justifyContent: "space-between" }}>
          <div style={{ minWidth: 0 }}>
            <div className="ix-paper-name">{d.product}</div>
            <div className="ix-paper-muted">{d.warehouse}</div>
          </div>
          <span className="ix-paper-flag">{d.low}</span>
        </div>
        <div className="ix-paper-rule" />
        <div className="ix-paper-lines">
          {d.moves.map(([label, ref, delta]) => (
            <div key={ref}>
              <span>{label} <span className="ix-paper-muted">{ref.replace("{y}", String(sale.year))}</span></span>
              <span className="ix-num" style={{ fontWeight: 600, color: delta.startsWith("+") ? "#0f766e" : "#1e1b4b" }}>{delta}</span>
            </div>
          ))}
        </div>
        <div className="ix-paper-sum">
          <span>{d.onHand}</span>
          <span className="ix-num ix-paper-sum-end">
            <span className="ix-paper-count">4</span> <span className="ix-paper-muted" style={{ fontWeight: 500 }}>({fillText(d.threshold, { n: 10 })})</span>
          </span>
        </div>
      </div>
    );
  }

  if (kind === "finance") {
    const rows: Array<[string, string, number | null, number | null]> = [
      ["411", d.accounts.clients, sale.total, null],
      ["701", d.accounts.sales, null, sale.ht],
      ["4367", d.accounts.vat, null, sale.vat],
    ];
    if (sale.stamp > 0) rows.push(["4368", d.accounts.stamp, null, sale.stamp]);
    return (
      <div className="ix-paper">
        <div className="ix-paper-name">{d.journal}</div>
        <div className="ix-paper-muted">{fillText(d.entryFor, { number: sale.invoiceNo })}</div>
        <div className="ix-paper-grid">
          <span className="ix-paper-th">{d.account}</span><span className="ix-paper-th ix-num">{d.debit}</span><span className="ix-paper-th ix-num">{d.credit}</span>
          {rows.map(([code, label, debit, credit]) => (
            <Fragment key={code}>
              <span><span className="ix-paper-code">{code}</span>{label}</span>
              <span className="ix-num">{debit !== null ? n(debit) : ""}</span>
              <span className="ix-num">{credit !== null ? n(credit) : ""}</span>
            </Fragment>
          ))}
          <span className="ix-paper-tf">{d.totals}</span><span className="ix-paper-tf ix-num">{n(sale.total)}</span><span className="ix-paper-tf ix-num">{n(sale.total)}</span>
        </div>
        <div className="ix-paper-ok"><OIcon name="check" size={13} strokeWidth={3} />{d.balanced}</div>
      </div>
    );
  }

  return (
    <div className="ix-paper ix-paper-chat">
      <div className="ix-chat-q">{d.question}</div>
      <div className="ix-paper-row" style={{ gap: 10, alignItems: "flex-start" }}>
        <span className="ix-chat-avatar"><OIcon name="sparkles" size={14} /></span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="ix-paper-label" style={{ marginBottom: 2 }}>{d.assistant}</div>
          <div>{fillText(d.answer, { amount: formatMoney(12480), best: formatMoney(2150) })}</div>
          <div className="ix-chat-bars">
            {[44, 58, 50, 72, 64, 88].map((height, i) => <span key={i} style={{ height: `${height}%` }} data-last={i === 5 ? "true" : undefined} />)}
          </div>
        </div>
      </div>
    </div>
  );
}

// ───────────── Styles ─────────────

/** Nuit INOVEXA : le fond de l'écran de connexion (components/auth/authStyles.ts), celui pour lequel le logo est dessiné. */
export const BRAND_NIGHT = "#0A0614";
/** Fond du volet gauche de l'écran d'accueil : un violet uni (le logo y reste lisible, sans fond blanc autour). */
export const BRAND_STAGE = "#1E0B4B";
/** Fond du bandeau des cartes : la nuit de la marque, un halo violet derrière la pièce (les bords restent unis). */
export const BRAND_BACKGROUND = `
  background-color: ${BRAND_NIGHT};
  background-image: radial-gradient(ellipse 68% 85% at 50% 0%, rgba(124, 58, 237, .6), transparent 70%);
`;

export const DEMO_CSS = `
@keyframes ix-demo-stamp { from { opacity: 0; transform: rotate(-7deg) scale(1.5); } to { opacity: .88; transform: rotate(-7deg) scale(1); } }
@keyframes ix-demo-rise { from { transform: scaleY(.15); } to { transform: scaleY(1); } }
@keyframes ix-demo-in { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }

.ix-paper {
  position: relative; width: 100%; padding: 14px 16px; border-radius: 10px; background: #fff; color: #1e1b4b;
  font-size: 12px; line-height: 1.45; text-align: start;
  box-shadow: 0 18px 36px -14px rgba(5, 2, 24, .7), 0 2px 6px rgba(5, 2, 24, .28);
}
.ix-paper-lg { padding: 16px 18px; border-radius: 12px; }
.ix-paper-row { display: flex; align-items: center; gap: 10px; }
.ix-paper-name { font-family: ${HEADING_FONT}; font-weight: 700; font-size: 13px; line-height: 1.3; color: #1e1b4b; overflow-wrap: anywhere; }
.ix-paper-muted { color: #6b7280; }
.ix-paper-label { font-size: 11px; font-weight: 600; color: #6b7280; margin-bottom: 6px; }
.ix-paper-rule { height: 1px; margin: 10px 0; background: #ececf3; }
.ix-paper .ix-num { text-align: end; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ix-paper-doc { font-family: ${HEADING_FONT}; font-weight: 700; font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: #4c1d95; }
.ix-paper-lines { display: grid; gap: 4px; }
.ix-paper-lines > div { display: flex; justify-content: space-between; gap: 12px; }
.ix-paper-sum {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 9px; padding-top: 8px;
  border-top: 1px solid #1e1b4b; font-weight: 700; color: #1e1b4b;
}
.ix-paper-sum-label { margin-inline-start: auto; }
.ix-paper-sum-end { margin-inline-start: auto; }
.ix-paper-stamp {
  padding: 1px 9px; border: 2px solid #0f766e; border-radius: 5px; transform: rotate(-7deg); opacity: .88;
  font-family: ${HEADING_FONT}; font-weight: 800; font-size: 11.5px; letter-spacing: .12em; text-transform: uppercase; color: #0f766e;
}
.ix-paper-flag { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; color: #b91c1c; background: #fee2e2; white-space: nowrap; }
.ix-paper-count { color: #b91c1c; }
.ix-paper-grid { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; column-gap: 14px; margin-top: 10px; font-size: 11.5px; }
.ix-paper-grid > span { padding: 4px 0; border-bottom: 1px solid #ececf3; }
.ix-paper-th { font-weight: 600; color: #6b7280; }
.ix-paper-tf { border-bottom: 0 !important; padding-top: 6px !important; font-weight: 700; }
.ix-paper-code { display: inline-block; min-width: 32px; margin-inline-end: 6px; color: #6b7280; font-variant-numeric: tabular-nums; }
.ix-paper-ok { display: flex; align-items: center; justify-content: flex-end; gap: 6px; margin-top: 6px; font-weight: 600; color: #0f766e; }

.ix-paper-avatar {
  width: 40px; height: 40px; border-radius: 10px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  font-family: ${HEADING_FONT}; font-weight: 700; font-size: 14px; color: #4c1d95; background: #ede9fe;
}
.ix-paper-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.ix-paper-chip { padding: 3px 8px; border-radius: 6px; font-size: 11.5px; font-weight: 600; color: #3730a3; background: #eef2ff; }
.ix-paper-chip-more { color: #6b7280; background: #f3f4f6; }
.ix-cs { width: 100%; max-width: 330px; color: #fff; }
.ix-cs-head { display: flex; align-items: center; gap: 12px; }
.ix-cs-avatar {
  width: 42px; height: 42px; border-radius: 11px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  font-family: ${HEADING_FONT}; font-weight: 700; font-size: 15px; background: rgba(255,255,255,.12); color: #fff; border: 1px solid rgba(255,255,255,.18);
}
.ix-cs-name { font-family: ${HEADING_FONT}; font-weight: 600; font-size: 16px; line-height: 1.25; color: #fff; overflow-wrap: anywhere; }
.ix-cs-muted { margin-top: 2px; font-size: 12.5px; color: rgba(255,255,255,.66); }
.ix-cs-rule { height: 1px; margin: 16px 0; background: rgba(255,255,255,.14); }
.ix-cs-label { margin-bottom: 10px; font-size: 12.5px; color: rgba(255,255,255,.66); }
.ix-cs-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.ix-cs-chip { padding: 4px 11px; border-radius: 999px; font-size: 12.5px; color: #ede9fe; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.16); }
.ix-cs-chip-more { color: rgba(255,255,255,.66); background: transparent; }
.ix-cs-foot { display: flex; align-items: center; gap: 8px; font-size: 13px; color: rgba(255,255,255,.86); }
.ix-cs-foot svg { color: #5eead4; flex-shrink: 0; }
.ix-sheets { position: relative; width: min(100%, 320px); }

.ix-chain { display: flex; align-items: center; width: 100%; }
.ix-chain-step {
  display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap;
  color: rgba(255, 255, 255, .86); border: 1px solid rgba(255, 255, 255, .26);
}
.ix-chain-step[data-current] { color: #2E1065; background: #fff; border-color: #fff; }
.ix-chain-link { flex: 1; min-width: 8px; height: 1px; background: rgba(255, 255, 255, .3); }

.ix-paper-chat { display: grid; gap: 10px; }
.ix-chat-q { justify-self: end; max-width: 100%; padding: 7px 11px; border-radius: 12px 12px 4px 12px; font-size: 12px; color: #fff; background: #4f46e5; }
.ix-chat-avatar { width: 28px; height: 28px; border-radius: 8px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; color: #4c1d95; background: #ede9fe; }
.ix-chat-bars { display: flex; align-items: flex-end; gap: 5px; height: 34px; margin-top: 8px; }
.ix-chat-bars span { width: 14px; border-radius: 3px; background: #c7d2fe; transform-origin: 50% 100%; }
.ix-chat-bars span[data-last] { background: #4f46e5; }

/* À l'arrivée d'une carte : le cachet se pose, l'écriture s'équilibre, le graphique monte. */
[data-ready="true"] .ix-paper-stamp { animation: ix-demo-stamp .28s cubic-bezier(.2, .9, .3, 1.2) .3s both; }
[data-ready="true"] .ix-paper-ok { animation: ix-demo-in .24s ease .34s both; }
[data-ready="true"] .ix-chat-bars span { animation: ix-demo-rise .4s cubic-bezier(.2, .8, .2, 1) .22s both; }
@media (prefers-reduced-motion: reduce) {
  [data-ready="true"] .ix-paper-stamp, [data-ready="true"] .ix-paper-ok, [data-ready="true"] .ix-chat-bars span { animation: none; }
}
`;
