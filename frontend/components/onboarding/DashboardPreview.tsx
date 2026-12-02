"use client";
// components/onboarding/DashboardPreview.tsx
// Aperçu du tableau de bord pour le volet de la marque de la visite : un ordinateur portable (écran 1280×720) et un
// téléphone (396×786) qui montrent le vrai tableau de bord : menu avec les modules, salutation, recherche, cartes de
// chiffres, périodes et graphiques. Dessiné à la taille réelle puis réduit (transform) à la largeur disponible.
// Les chiffres sont fictifs ; les libellés viennent des traductions de l'application.
import React, { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { HEADING_FONT } from "./shared";

const PROFILE_PHOTO = "/images/profil-demo.jpg";
const LOGO_MARK = "/images/logo-inovexa-mark.svg";
const DESK_W = 1280;
const PHONE_W = 396;

// ───────────── Icônes (traits fins, 24×24) ─────────────

const P: Record<string, React.ReactNode> = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  dollar: <><path d="M12 2v20" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>,
  clipboard: <><rect x="8" y="2" width="8" height="4" rx="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="M9 12h6M9 16h6" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
  calc: <><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M8 6h8M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" /></>,
  bag: <><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" /></>,
  home: <><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></>,
  box: <><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="M3.3 7 12 12l8.7-5M12 22V12" /></>,
  list: <><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M8 7h8M8 12h8M8 17h5" /></>,
  bars: <><path d="M3 3v18h18" /><path d="M8 17V9M13 17V5M18 17v-6" /></>,
  truck: <><path d="M1 4h15v12H1zM16 8h4l3 3v5h-7z" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></>,
  cart: <><circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" /></>,
  trend: <><path d="M23 6l-9.5 9.5-5-5L1 18" /><path d="M17 6h6v6" /></>,
  alert: <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>,
  userCheck: <><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="8.5" cy="7" r="4" /><path d="M17 11l2 2 4-4" /></>,
  search: <><circle cx="11" cy="11" r="8" /><path d="M21 21l-4.3-4.3" /></>,
  mic: <><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></>,
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  down: <path d="M6 9l6 6 6-6" />,
  right: <path d="M9 18l6-6-6-6" />,
  cloud: <path d="M18 10h-1.3A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />,
  cal: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  clock: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
  down2: <><path d="M23 18l-9.5-9.5-5 5L1 6" /><path d="M17 18h6v-6" /></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
};

function Ic({ n, s = 16, w = 1.8 }: { n: keyof typeof P; s?: number; w?: number }) {
  return (
    <svg className="dv-ic" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>
  );
}

// ───────────── Graphiques (dessinés en SVG) ─────────────

const SALES = [49, 45, 55, 57, 58, 65, 64, 71, 53, 69, 24, 0];
const BARS: Array<[number, number]> = [[49, 12], [45, 12], [55, 13], [57, 13], [58, 13], [65, 15], [64, 15], [70, 17], [53, 13], [66, 15], [24, 6], [0, 0]];
const PROFIT = [38, 41, 42, 46, 52, 53, 54, 49, 40, 51, 48, 20];
const MONTHS: Record<string, string[]> = {
  fr: ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Aoû", "Sep", "Oct", "Nov", "Déc"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  es: ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"],
};

function Area({ w, h, values, color, fill, max = 80, dots = true }: { w: number; h: number; values: number[]; color: string; fill: string; max?: number; dots?: boolean }) {
  const step = w / (values.length - 1);
  const pts = values.map((v, i): [number, number] => [i * step, h - (v / max) * h]);
  const line = "M" + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" L");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => <line key={i} x1="0" x2={w} y1={(h / 4) * i} y2={(h / 4) * i} stroke="#E3E5EF" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={fill} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {dots && pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.6" fill="#1F2237" />)}
    </svg>
  );
}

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

// Libellés qui ne sont pas dans les fichiers de traduction (chacun existe dans le tableau de bord réel).
const LABELS: Record<string, { monthSales: string; salesPurchases: string; day: string; week: string; month: string; quarter: string; year: string; updated: string; search: string; documents: string; pos: string; posSessions: string; g: string[] }> = {
  fr: { monthSales: "Ventes du mois", salesPurchases: "Ventes et achats", day: "Jour", week: "Semaine", month: "Mois", quarter: "Trimestre", year: "Année", updated: "Dernière mise à jour", search: "Rechercher dans votre espace…", documents: "Factures & devis", pos: "Caisse rapide", posSessions: "Sessions de caisse", g: ["Commercial", "Approvisionnement", "Stock & livraison", "Finance & RH", "Pilotage", "Compte"] },
  en: { monthSales: "Sales this month", salesPurchases: "Sales and purchases", day: "Day", week: "Week", month: "Month", quarter: "Quarter", year: "Year", updated: "Last updated", search: "Search your workspace…", documents: "Invoices & quotes", pos: "Quick checkout", posSessions: "Cash sessions", g: ["Sales & CRM", "Procurement", "Inventory & delivery", "Finance & HR", "Insights", "Account"] },
  es: { monthSales: "Ventas del mes", salesPurchases: "Ventas y compras", day: "Día", week: "Semana", month: "Mes", quarter: "Trimestre", year: "Año", updated: "Última actualización", search: "Buscar en su espacio…", documents: "Facturas y presupuestos", pos: "Caja rápida", posSessions: "Sesiones de caja", g: ["Comercial", "Aprovisionamiento", "Inventario y entregas", "Finanzas y RR. HH.", "Análisis", "Cuenta"] },
};

export default function DashboardPreview({ name }: { name: string }) {
  const { t, language } = useLanguage();
  const L = LABELS[language] || LABELS.fr;
  const months = MONTHS[language] || MONTHS.fr;
  const [now] = useState(() => new Date());
  const hour = now.getHours();
  const hello = hour < 12 ? t("dashboard.goodMorning") : hour < 18 ? t("dashboard.goodAfternoon") : t("dashboard.goodEvening");
  const who = name || "";
  const date = (() => {
    try { const d = new Intl.DateTimeFormat(language, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now); return d.charAt(0).toUpperCase() + d.slice(1); } catch { return ""; }
  })();
  const stamp = (() => {
    try { return new Intl.DateTimeFormat(language, { dateStyle: "short", timeStyle: "short" }).format(now); } catch { return ""; }
  })();
  const vs = `${t("dashboard.vsPreviousPeriod")}`;
  const [deskBox, deskScale] = useFitScale(DESK_W, 0.32);
  const [phoneBox, phoneScale] = useFitScale(PHONE_W, 0.3);

  const groups: Array<{ label: string; open: boolean; items: Array<[keyof typeof P, string]> }> = [
    { label: L.g[0], open: true, items: [["dollar", t("common.sales")], ["clipboard", t("common.orders")], ["file", L.documents], ["users", t("common.clients")], ["calc", L.pos], ["calc", L.posSessions]] },
    { label: L.g[1], open: true, items: [["bag", t("common.purchases")], ["home", t("common.suppliers")]] },
    { label: L.g[2], open: true, items: [["box", t("common.products")], ["list", t("common.categories")], ["bars", t("common.stock")], ["truck", t("common.logistics")]] },
    { label: L.g[3], open: false, items: [] },
    { label: L.g[4], open: false, items: [] },
    { label: L.g[5], open: false, items: [] },
  ];
  const kpis: Array<{ label: string; icon: keyof typeof P; color: string; value: string; delta?: string }> = [
    { label: t("dashboard.revenue"), icon: "dollar", color: "#0F7B5C", value: "762 854,94 DT", delta: "64,6 %" },
    { label: L.monthSales, icon: "cart", color: "#0F7B5C", value: "23 497,56 DT", delta: "64,6 %" },
    { label: t("dashboard.profit"), icon: "trend", color: "#0F7B5C", value: "582 846,15 DT", delta: "65,1 %" },
    { label: t("dashboard.purchases"), icon: "bag", color: "#0F7B5C", value: "180 008,79 DT", delta: "62,7 %" },
    { label: t("dashboard.products"), icon: "box", color: "#4B5563", value: "249" },
  ];
  const small: Array<[keyof typeof P, string, string]> = [
    ["file", "62", t("dashboard.pendingInvoices")], ["alert", "40", t("dashboard.lowStock")], ["userCheck", "101", t("dashboard.activeEmployees")],
    ["clipboard", "77", t("dashboard.pendingOrders")], ["users", "170", t("dashboard.activeClients")],
  ];
  const periods: Array<[keyof typeof P, string, boolean]> = [["cal", L.day, false], ["cal", L.week, false], ["cal", L.month, true], ["bars", L.quarter, false], ["trend", L.year, false]];
  const yTicks = ["80 000", "70 000", "60 000", "50 000", "40 000", "30 000", "20 000", "10 000", "0"];
  const yShort = ["80k", "60k", "40k", "20k", "0"];

  return (
    <div className="ix-dp" aria-hidden="true">
      {/* ───── Ordinateur portable ───── */}
      <div className="ix-dp-laptop">
        <div className="ix-dp-desk" ref={deskBox}>
          <div className="ix-dp-deskin" style={{ transform: `scale(${deskScale})` }}>
            <aside className="dv-side">
              <div className="dv-brand">
                <img src={LOGO_MARK} alt="" />
                <div><div className="dv-brand-name">INOVEXA<em>ERP</em></div><span>{t("common.profile")}</span></div>
              </div>
              <div className="dv-nav-on"><Ic n="grid" s={15} />{t("common.dashboard")}</div>
              {groups.map((g) => (
                <div key={g.label} className="dv-group">
                  <div className="dv-glabel"><span>{g.label}</span><Ic n={g.open ? "down" : "right"} s={13} w={2} /></div>
                  {g.items.map(([icon, label], i) => <div key={i} className="dv-nav"><Ic n={icon} s={15} />{label}</div>)}
                </div>
              ))}
            </aside>

            <div className="dv-main">
              <div className="dv-top">
                <div>
                  <div className="dv-hello"><Ic n="cloud" s={20} w={1.6} />{hello}, <i>{who}</i> !</div>
                  <div className="dv-date"><span><Ic n="cal" s={9} />{date}</span><span><Ic n="clock" s={9} />{L.updated}: {stamp}</span></div>
                </div>
                <div className="dv-tools">
                  <div className="dv-search"><Ic n="search" s={14} /><span>{L.search}</span><Ic n="mic" s={12} /><kbd>CTRL K</kbd></div>
                  <div className="dv-round"><Ic n="bell" s={16} /><b>99+</b></div>
                  <div className="dv-round"><Ic n="moon" s={16} /></div>
                  <img className="dv-avatar" src={PROFILE_PHOTO} alt="" />
                </div>
              </div>

              <div className="dv-kpis">
                {kpis.map((k) => (
                  <div key={k.label} className="dv-kpi">
                    <small>{k.label}<span style={{ color: k.color }}><Ic n={k.icon} s={15} /></span></small>
                    <strong style={{ color: k.color }}>{k.value}</strong>
                    {k.delta && <em><Ic n="down2" s={8} w={2.4} /> {k.delta} <i>{vs}</i></em>}
                  </div>
                ))}
              </div>
              <div className="dv-small">
                {small.map(([icon, value, label]) => <div key={label}><Ic n={icon} s={17} /><strong>{value}</strong><small>{label}</small></div>)}
              </div>
              <div className="dv-periods">{periods.map(([icon, label, on]) => <span key={label} data-on={on || undefined}><Ic n={icon} s={9} />{label}</span>)}</div>

              <div className="dv-charts">
                <div className="dv-card">
                  <div className="dv-ct"><b><Ic n="trend" s={11} />{t("dashboard.salesEvolution")}</b><em><Ic n="down2" s={7} w={2.6} />64,6 %</em></div>
                  <div className="dv-plot">
                    <div className="dv-y">{yTicks.map((y) => <span key={y}>{y}</span>)}</div>
                    <div className="dv-area"><Area w={400} h={160} values={SALES} color="#4F46E5" fill="rgba(79,70,229,.12)" /></div>
                  </div>
                  <div className="dv-x">{months.map((m) => <span key={m}>{m}</span>)}</div>
                  <div className="dv-legend"><span><i style={{ background: "#4F46E5" }} />{t("dashboard.revenue")}</span></div>
                </div>
                <div className="dv-card">
                  <div className="dv-ct"><b><Ic n="bars" s={11} />{L.salesPurchases}</b>
                    <div className="dv-key"><span><i style={{ background: "#4F46E5" }} />{t("dashboard.revenue")}</span><span><i style={{ background: "#9A5B0E" }} />{t("dashboard.purchases")}</span></div></div>
                  <div className="dv-plot">
                    <div className="dv-y dv-y-short">{yShort.map((y) => <span key={y}>{y}</span>)}</div>
                    <div className="dv-bars">{BARS.map(([a, c], i) => <div key={i}><i style={{ height: `${(a / 80) * 100}%` }} /><i data-b style={{ height: `${(c / 80) * 100}%` }} /></div>)}</div>
                  </div>
                  <div className="dv-x">{months.map((m) => <span key={m}>{m}</span>)}</div>
                </div>
              </div>
              <div className="dv-card dv-wide">
                <div className="dv-ct"><b><Ic n="dollar" s={11} />{t("dashboard.profitEvolution")}</b><em><Ic n="down2" s={7} w={2.6} />65,1 %</em></div>
                <div className="dv-plot"><div className="dv-y"><span>60 000</span><span>50 000</span><span>40 000</span></div><div className="dv-area"><Area w={760} h={120} values={PROFIT} color="#0F7B5C" fill="rgba(15,123,92,.14)" max={60} dots={false} /></div></div>
              </div>
            </div>
          </div>
        </div>
        <div className="ix-dp-base" />
      </div>

      {/* ───── Téléphone ───── */}
      <div className="ix-dp-phone" ref={phoneBox}>
        <div className="ix-dp-phonein" style={{ transform: `scale(${phoneScale})` }}>
          <div className="dm-top">
            <img src={LOGO_MARK} alt="" />
            <div className="dm-brand">INOVEXA<em>ERP</em></div>
            <div className="dm-round"><Ic n="bell" s={18} /><b>4</b></div>
            <div className="dm-round"><Ic n="moon" s={18} /></div>
            <img className="dm-avatar" src={PROFILE_PHOTO} alt="" />
          </div>
          <div className="dm-hello"><Ic n="cloud" s={22} w={1.6} />{hello}, <i>{who}</i> !</div>
          <div className="dm-date"><span><Ic n="cal" s={11} />{date}</span></div>
          <div className="dm-search"><Ic n="search" s={17} /><span /><Ic n="mic" s={15} /></div>
          <div className="dm-kpis">
            {kpis.slice(0, 4).map((k) => (
              <div key={k.label} className="dm-kpi">
                <small>{k.label}<span style={{ color: k.color }}><Ic n={k.icon} s={15} /></span></small>
                <strong style={{ color: k.color }}>{k.value}</strong>
                {k.delta && <em><Ic n="down2" s={9} w={2.4} /> {k.delta}</em>}
              </div>
            ))}
          </div>
          <div className="dm-small">
            {small.slice(0, 4).map(([icon, value, label]) => <div key={label}><Ic n={icon} s={18} /><strong>{value}</strong><small>{label}</small></div>)}
          </div>
          <div className="dm-card">
            <div className="dv-ct"><b><Ic n="trend" s={14} />{t("dashboard.salesEvolution")}</b><em><Ic n="down2" s={9} w={2.6} />64,6 %</em></div>
            <div className="dm-area"><Area w={320} h={110} values={SALES} color="#4F46E5" fill="rgba(79,70,229,.12)" dots={false} /></div>
          </div>
          <div className="dm-nav">
            {([["grid", t("common.dashboard"), true], ["dollar", t("common.sales"), false], ["clipboard", t("common.orders"), false], ["file", L.documents, false], ["menu", "Pages", false]] as Array<[keyof typeof P, string, boolean]>).map(([icon, label, on]) => (
              <span key={label} data-on={on || undefined}><Ic n={icon} s={19} />{label}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ───────────── Styles ─────────────

export const DASHBOARD_PREVIEW_CSS = `
.ix-dp { position: relative; width: 100%; max-width: 480px; aspect-ratio: 1000 / 508; }
.ix-dp-laptop { position: absolute; left: 0; top: 3%; width: 79%; }
.ix-dp-desk {
  position: relative; width: 100%; aspect-ratio: 1280 / 720; overflow: hidden; border-radius: 10px 10px 2px 2px; background: #F3F4F8;
  border: 4px solid #0A0614; border-bottom-width: 5px; box-sizing: border-box;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, .22), 0 18px 40px rgba(0, 0, 0, .4);
}
.ix-dp-desk::after { content: ''; position: absolute; top: 0; left: 50%; width: 5%; height: 1.6%; transform: translateX(-50%); border-radius: 0 0 6px 6px; background: #0A0614; z-index: 2; }
.ix-dp-base { width: 108%; height: 9px; margin: 0 -4%; border-radius: 0 0 12px 12px; background: linear-gradient(#C9CCDB, #8E92A8); box-shadow: 0 6px 14px rgba(0, 0, 0, .35); }
.ix-dp-deskin { position: absolute; top: 0; left: 0; width: 1280px; height: 720px; transform-origin: 0 0; display: grid; grid-template-columns: 241px 1fr; color: #1F2237; font-family: ${HEADING_FONT}, system-ui, sans-serif; }
.ix-dp-phone {
  position: absolute; right: 0; bottom: 0; width: 23%; aspect-ratio: 396 / 786; overflow: hidden; border-radius: 16% / 8%; background: #F3F4F8;
  box-shadow: 0 0 0 3px #0A0614, 0 0 0 4px rgba(255, 255, 255, .3), 0 14px 30px rgba(0, 0, 0, .45);
}
.ix-dp-phone::after { content: ''; position: absolute; top: 1.6%; left: 50%; width: 26%; height: 2%; transform: translateX(-50%); border-radius: 99px; background: #0A0614; z-index: 2; }
.ix-dp-phonein { position: absolute; top: 0; left: 0; width: 396px; height: 786px; transform-origin: 0 0; padding: 26px 16px 0; display: flex; flex-direction: column; gap: 11px; color: #1F2237; font-family: ${HEADING_FONT}, system-ui, sans-serif; }
.dv-ic, .dm-nav svg { flex-shrink: 0; }

/* Menu latéral */
.dv-side { background: #fff; border-inline-end: 1px solid #E7E8F0; padding: 18px 9px 0; display: flex; flex-direction: column; gap: 3px; overflow: hidden; }
.dv-brand { display: flex; align-items: center; gap: 8px; padding: 0 11px 14px; margin-bottom: 11px; border-bottom: 1px solid #ECEDF4; }
.dv-brand img { width: 46px; height: 39px; }
.dv-brand-name { font: 800 23px/1 ${HEADING_FONT}; letter-spacing: .1em; color: #1F2237; white-space: nowrap; }
.dv-brand-name em { margin-inline-start: 6px; font: 700 13px/1 ${HEADING_FONT}; letter-spacing: .24em; font-style: normal; color: #6D5AF0; }
.dv-brand span { font-size: 9.5px; font-weight: 600; color: #5B6CF0; }
.dv-nav-on { display: flex; align-items: center; gap: 9px; height: 30px; padding: 0 12px; margin-bottom: 4px; border-radius: 10px; font-size: 15px; font-weight: 500; color: #4F46E5; background: rgba(79, 70, 229, .09); }
.dv-group { display: grid; gap: 0; }
.dv-glabel { display: flex; align-items: center; justify-content: space-between; height: 31px; padding: 0 12px; font-size: 10px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #3F4357; }
.dv-glabel svg { color: #6B7085; }
.dv-nav { display: flex; align-items: center; gap: 9px; height: 31.5px; padding: 0 12px; font-size: 15px; color: #1F2237; white-space: nowrap; }
.dv-nav svg { color: #3F4357; }

/* Contenu */
.dv-main { padding: 20px 33px 0 21px; display: flex; flex-direction: column; gap: 13px; min-width: 0; overflow: hidden; }
.dv-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; }
.dv-hello { display: flex; align-items: center; gap: 6px; font-size: 18px; font-weight: 700; color: #111827; white-space: nowrap; }
.dv-hello svg { color: #4F46E5; }
.dv-hello i { font-family: "Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive; font-weight: 500; color: #4F46E5; }
.dv-date { display: flex; gap: 12px; margin-top: 4px; font-size: 9px; color: #5B6078; white-space: nowrap; }
.dv-date span { display: inline-flex; align-items: center; gap: 4px; }
.dv-tools { display: flex; align-items: center; gap: 9px; }
.dv-search { width: 419px; height: 31px; display: flex; align-items: center; gap: 9px; padding: 0 11px; border-radius: 12px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; color: #6B7085; font-size: 11px; }
.dv-search span { flex: 1; }
.dv-search kbd { padding: 2px 6px; border-radius: 5px; font: 600 8px/1.2 ui-monospace, monospace; background: #F1F2F7; box-shadow: 0 0 0 1px #E1E3EE; color: #4B5063; }
.dv-round { position: relative; width: 35px; height: 35px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; color: #1F2237; }
.dv-round b { position: absolute; top: -4px; right: -5px; padding: 1px 4px; border-radius: 99px; font: 700 7px/1.3 ${HEADING_FONT}; color: #fff; background: #D1242F; }
.dv-avatar { width: 57px; height: 57px; border-radius: 16px; object-fit: cover; display: block; flex-shrink: 0; box-shadow: 0 0 0 2px #fff, 0 0 0 3px #E7E8F0; }
.dv-kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
.dv-kpi { height: 95px; padding: 0 8px; border-radius: 14px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; text-align: center; }
.dv-kpi small { display: inline-flex; align-items: center; gap: 7px; font-size: 8.5px; font-weight: 500; letter-spacing: .08em; text-transform: uppercase; color: #4B5063; }
.dv-kpi strong { font-size: 22px; font-weight: 700; letter-spacing: -.02em; white-space: nowrap; font-variant-numeric: tabular-nums; }
.dv-kpi em { display: inline-flex; align-items: center; gap: 3px; font-size: 8px; font-style: normal; font-weight: 500; color: #D1242F; }
.dv-kpi em i { font-style: normal; color: #5B6078; }
.dv-small { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
.dv-small > div { height: 78px; border-radius: 14px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
.dv-small svg { color: #4B5063; }
.dv-small strong { font-size: 19px; font-weight: 700; line-height: 1; color: #9A5B0E; }
.dv-small small { font-size: 8.5px; color: #4B5063; }
.dv-periods { align-self: flex-end; display: flex; align-items: center; gap: 2px; padding: 3px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; }
.dv-periods span { display: inline-flex; align-items: center; gap: 4px; padding: 0 12px; height: 19px; border-radius: 99px; font-size: 8.5px; color: #3F4357; }
.dv-periods span[data-on] { color: #fff; background: #4F46E5; }
.dv-charts { display: grid; grid-template-columns: 1fr 1fr; gap: 13px; }
.dv-card { padding: 12px 14px 8px; border-radius: 14px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.dv-wide { flex: 1; }
.dv-ct { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dv-ct b { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; color: #1F2237; }
.dv-ct b svg { color: #4F46E5; }
.dv-ct em { display: inline-flex; align-items: center; gap: 3px; padding: 2px 7px; border-radius: 99px; font-size: 8px; font-style: normal; color: #D1242F; background: #FDECEE; }
.dv-key { display: flex; gap: 12px; font-size: 8px; color: #4B5063; }
.dv-key span, .dv-legend span { display: inline-flex; align-items: center; gap: 4px; }
.dv-key i, .dv-legend i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
.dv-plot { display: flex; gap: 8px; height: 124px; }
.dv-wide .dv-plot { height: 72px; }
.dv-y { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; font-size: 7.5px; line-height: 1; color: #6B7085; min-width: 34px; }
.dv-y-short { min-width: 22px; }
.dv-area { flex: 1; min-width: 0; }
.dv-bars { flex: 1; min-width: 0; display: flex; align-items: flex-end; gap: 9px; border-bottom: 1px solid #E3E5EF; }
.dv-bars > div { flex: 1; height: 100%; display: flex; align-items: flex-end; gap: 2px; }
.dv-bars i { flex: 1; background: #4F46E5; border-radius: 2px 2px 0 0; }
.dv-bars i[data-b] { background: #9A5B0E; }
.dv-x { display: flex; justify-content: space-between; margin-inline-start: 42px; font-size: 7.5px; color: #6B7085; }
.dv-legend { display: flex; justify-content: center; font-size: 8px; color: #4B5063; }

/* Téléphone */
.dm-top { display: flex; align-items: center; gap: 8px; }
.dm-top img:first-child { width: 36px; height: 31px; }
.dm-brand { flex: 1; font: 800 17px/1 ${HEADING_FONT}; letter-spacing: .1em; color: #1F2237; white-space: nowrap; }
.dm-brand em { margin-inline-start: 5px; font: 700 10px/1 ${HEADING_FONT}; letter-spacing: .22em; font-style: normal; color: #6D5AF0; }
.dm-round { position: relative; width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; }
.dm-round b { position: absolute; top: -4px; right: -4px; padding: 1px 5px; border-radius: 99px; font: 700 9px/1.3 ${HEADING_FONT}; color: #fff; background: #B7791F; }
.dm-avatar { width: 40px; height: 40px; border-radius: 12px; object-fit: cover; display: block; box-shadow: 0 0 0 2px #fff, 0 0 0 3px #E7E8F0; }
.dm-hello { display: flex; align-items: center; gap: 7px; margin-top: 4px; font-size: 20px; font-weight: 700; color: #111827; white-space: nowrap; }
.dm-hello svg { color: #4F46E5; }
.dm-hello i { font-family: "Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive; font-weight: 500; color: #4F46E5; }
.dm-date { font-size: 10.5px; color: #5B6078; }
.dm-date span { display: inline-flex; align-items: center; gap: 5px; }
.dm-search { height: 42px; display: flex; align-items: center; gap: 10px; padding: 0 14px; border-radius: 14px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; color: #6B7085; }
.dm-search span { flex: 1; height: 7px; width: 120px; max-width: 150px; border-radius: 99px; background: #D5D8E5; }
.dm-kpis { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.dm-kpi { padding: 11px 8px; border-radius: 13px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; }
.dm-kpi small { display: inline-flex; align-items: center; gap: 5px; font-size: 8.5px; font-weight: 500; letter-spacing: .06em; text-transform: uppercase; color: #4B5063; }
.dm-kpi strong { font-size: 18px; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
.dm-kpi em { display: inline-flex; align-items: center; gap: 3px; font-size: 9px; font-style: normal; color: #D1242F; }
.dm-small { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.dm-small > div { padding: 9px 6px; border-radius: 13px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; display: flex; flex-direction: column; align-items: center; gap: 4px; }
.dm-small svg { color: #4B5063; }
.dm-small strong { font-size: 20px; line-height: 1; color: #9A5B0E; }
.dm-small small { font-size: 9.5px; color: #4B5063; text-align: center; }
.dm-card { padding: 11px 12px 8px; border-radius: 13px; background: #fff; box-shadow: 0 0 0 1px #E7E8F0; display: flex; flex-direction: column; gap: 8px; }
.dm-card .dv-ct b { font-size: 12px; }
.dm-area { height: 70px; }
.dm-nav { position: absolute; left: 0; right: 0; bottom: 0; height: 66px; display: flex; align-items: center; justify-content: space-around; background: #fff; border-top: 1px solid #E7E8F0; border-radius: 22px 22px 0 0; }
.dm-nav span { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 6px 7px; border-radius: 12px; font-size: 8.5px; font-weight: 500; color: #4B5063; }
.dm-nav span[data-on] { color: #4F46E5; background: rgba(79, 70, 229, .1); }
`;
