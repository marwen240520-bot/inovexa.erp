"use client";
import { useAppSettings } from '@/hooks/useAppSettings';
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { useResponsive } from "@/hooks/useResponsive";
import { useTheme } from "@/contexts/ThemeContext";
import ThemeToggle from "@/components/ui/ThemeToggle";
import GlobalSearch from "@/components/GlobalSearch";
import NotificationBell from "@/components/erp/NotificationBell";
import GettingStarted from "@/components/onboarding/GettingStarted";
import SectorGlance from "@/components/erp/SectorGlance";
import ModuleLauncher from "@/components/dashboard/ModuleLauncher";
import HomeViewSwitch, { type HomeView } from "@/components/dashboard/HomeViewSwitch";
import Spinner from "@/components/ui/Spinner";
import type { TooltipItem } from "chart.js";
import { Line, Doughnut } from "@/components/charts/LazyCharts";
import { Caveat } from "next/font/google";
import { USER_KEY, clearSession, getStoredUser, isPlatformAdmin } from "@/lib/session";
import { getToken } from "@/lib/token";

// Seuls ces champs du profil sont gardés dans le navigateur : la réponse complète de /users/profile (dates, état du
// compte, réglages internes) n'a rien à y faire. Les champs posés à la connexion (secteur, droits…) sont conservés,
// et tout le reste d'un ancien enregistrement est écarté.
const PROFILE_FIELDS = ["id", "email", "name", "role", "companyName", "phone", "avatar", "modules"] as const;
const SESSION_FIELDS = ["isTeamMember", "ownerId", "sector", "twoFactorEnabled", "permissions"] as const;
function storeProfile(profile: Record<string, any>) {
  const previous: Record<string, any> = getStoredUser() || {};
  const next: Record<string, any> = {};
  for (const key of SESSION_FIELDS) if (previous[key] !== undefined) next[key] = previous[key];
  for (const key of PROFILE_FIELDS) if (profile[key] !== undefined) next[key] = profile[key];
  try { localStorage.setItem(USER_KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ }
}

// ✅ Police manuscrite — même police que « Votre ERP, partout avec vous. » sur la home
const handwriting = Caveat({
  subsets: ["latin"],
  weight: ["500", "700"],
  display: "swap",
  variable: "--font-caveat",
});

// --- TYPES -------------------------------------------------------------------
type SalesDataPoint = { month: string; sales: number };
type ProfitDataPoint = { month: string; profit: number };
type TopItem = { name: string; amount: number };
type Activity = { type: string; data: any; date: any };

// --- SVG ICONS ---------------------------------------------------------------
const Icons = {
  Sun: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/>
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
      <line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/>
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
    </svg>
  ),
  Cloud: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>
    </svg>
  ),
  Moon: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
    </svg>
  ),
  Calendar: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
    </svg>
  ),
  Clock: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
    </svg>
  ),
  DollarSign: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
    </svg>
  ),
  TrendingUp: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>
    </svg>
  ),
  TrendingDown: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/>
    </svg>
  ),
  Users: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
      <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </svg>
  ),
  Package: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="16.5" y1="9.4" x2="7.5" y2="4.21"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
      <polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>
    </svg>
  ),
  FileText: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
    </svg>
  ),
  AlertTriangle: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
      <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
    </svg>
  ),
  UserCheck: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/>
      <polyline points="17 11 19 13 23 9"/>
    </svg>
  ),
  ClipboardList: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
      <rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>
      <line x1="9" y1="12" x2="15" y2="12"/><line x1="9" y1="16" x2="15" y2="16"/><line x1="9" y1="8" x2="9.01" y2="8"/>
    </svg>
  ),
  ShoppingCart: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
    </svg>
  ),
  PlusCircle: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
    </svg>
  ),
  BarChart2: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
    </svg>
  ),
  User: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
    </svg>
  ),
  Settings: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"/>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
    </svg>
  ),
  LogOut: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
    </svg>
  ),
  Building: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
    </svg>
  ),
  Trophy: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2h-2"/>
      <rect x="8" y="18" width="8" height="4"/>
    </svg>
  ),
  Star: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
    </svg>
  ),
  Target: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>
    </svg>
  ),
  RefreshCw: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
    </svg>
  ),
  Zap: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
    </svg>
  ),
  Lightbulb: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="9" y1="18" x2="15" y2="18"/><line x1="10" y1="22" x2="14" y2="22"/>
      <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/>
    </svg>
  ),
  Activity: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
    </svg>
  ),
  ArrowRight: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
    </svg>
  ),
  Keyboard: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="6" width="20" height="12" rx="2"/><line x1="6" y1="10" x2="6.01" y2="10"/><line x1="10" y1="10" x2="10.01" y2="10"/>
      <line x1="14" y1="10" x2="14.01" y2="10"/><line x1="18" y1="10" x2="18.01" y2="10"/>
      <line x1="8" y1="14" x2="16" y2="14"/>
    </svg>
  ),
  MousePointer: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/><path d="M13 13l6 6"/>
    </svg>
  ),
  Receipt: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1-2-1z"/>
      <line x1="9" y1="9" x2="15" y2="9"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="11" y2="17"/>
    </svg>
  ),
  ShoppingBag: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/>
      <path d="M16 10a4 4 0 0 1-8 0"/>
    </svg>
  ),
  DayIcon: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
      <line x1="8" y1="14" x2="8.01" y2="14"/>
    </svg>
  ),
  WeekIcon: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
      <line x1="8" y1="14" x2="16" y2="14"/>
    </svg>
  ),
  MonthIcon: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
    </svg>
  ),
  QuarterIcon: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
    </svg>
  ),
  YearIcon: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>
    </svg>
  ),
};

const Icon = ({ name, size = "1em", color = "currentColor", style = {} }: { name: keyof typeof Icons; size?: string; color?: string; style?: React.CSSProperties }) => {
  const Comp = Icons[name];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: size, color, lineHeight: 1, ...style }}>
      <Comp />
    </span>
  );
};

// --- BARRES VENTES / ACHATS (SVG léger, sans dépendance) -----------------------
function SalesPurchasesBars({ labels, sales, purchases, salesColor, purchasesColor, textColor, gridColor, height, formatValue }: {
  labels: string[]; sales: number[]; purchases: number[];
  salesColor: string; purchasesColor: string; textColor: string; gridColor: string;
  height: string; formatValue: (v: number) => string;
}) {
  const W = 800, H = 260, left = 46, right = 8, top = 14, bottom = 28;
  const n = labels.length;
  const rawMax = Math.max(1, ...sales, ...purchases);
  const mag = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const yMax = Math.ceil(rawMax / mag) * mag;
  const plotH = H - top - bottom;
  const y = (v: number) => top + plotH - (v / yMax) * plotH;
  const gw = (W - left - right) / Math.max(n, 1);
  const barW = Math.min(26, gw * 0.32);
  const short = (v: number) => v >= 1e6 ? (v / 1e6).toFixed(1) + "M" : v >= 1e3 ? Math.round(v / 1e3) + "k" : String(Math.round(v));
  const skip = n > 12 ? Math.ceil(n / 12) : 1;
  return (
    <div style={{ height, width: "100%" }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "100%" }} role="img" aria-label="Ventes et achats">
        {[0, 1, 2, 3, 4].map(i => {
          const v = (yMax / 4) * i;
          return (
            <g key={i}>
              <line x1={left} y1={y(v)} x2={W - right} y2={y(v)} stroke={gridColor} />
              <text x={left - 8} y={y(v) + 4} fill={textColor} fontSize="11" textAnchor="end">{short(v)}</text>
            </g>
          );
        })}
        {labels.map((label, i) => {
          const cx = left + gw * i + gw / 2;
          const sv = sales[i] || 0; const pv = purchases[i] || 0;
          return (
            <g key={i}>
              <rect x={cx - barW - 1.5} y={y(sv)} width={barW} height={Math.max(0, y(0) - y(sv))} rx={3} fill={salesColor}><title>{label} : {formatValue(sv)}</title></rect>
              <rect x={cx + 1.5} y={y(pv)} width={barW} height={Math.max(0, y(0) - y(pv))} rx={3} fill={purchasesColor}><title>{label} : {formatValue(pv)}</title></rect>
              {i % skip === 0 && <text x={cx} y={H - 8} fill={textColor} fontSize="12" textAnchor="middle">{label}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function DashboardPage() { 
  const router = useRouter();
  const { t, language } = useLanguage();
  const { formatCurrency, formatDateTime } = useAppSettings();
  const { theme } = useTheme();
  const { isMobile, isTablet, isDesktop } = useResponsive();
  const [user, setUser] = useState<any>(null);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [imageTimestamp, setImageTimestamp] = useState<number>(() => {
    if (typeof window === "undefined") return 0;
    return Number(localStorage.getItem("avatarVersion")) || 0;
  });
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState("month");
  const [stats, setStats] = useState({
    totalSales: 0, totalPurchases: 0, totalClients: 0, totalProducts: 0,
    pendingInvoices: 0, lowStock: 0, activeEmployees: 0, pendingOrders: 0,
    salesGrowth: 0, clientGrowth: 0, profitGrowth: 0
  });
  const [recentActivities, setRecentActivities] = useState<Activity[]>([]);
  const [salesData, setSalesData] = useState<SalesDataPoint[]>([]);
  const [profitData, setProfitData] = useState<ProfitDataPoint[]>([]);
  const [topProducts, setTopProducts] = useState<TopItem[]>([]);
  const [topClients, setTopClients] = useState<TopItem[]>([]);
  const [animateCards, setAnimateCards] = useState(false);
  const [hoveredCard, setHoveredCard] = useState<number | null>(null);
  const [hoveredAction, setHoveredAction] = useState<number | null>(null);
  const [hoveredActivity, setHoveredActivity] = useState<number | null>(null);
  const [refreshTime, setRefreshTime] = useState("");
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [rawSales, setRawSales] = useState<any[]>([]);
  const [rawPurchases, setRawPurchases] = useState<any[]>([]);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [imageError, setImageError] = useState(false);
  // Ordinateur : l'accueil montre d'abord les modules, puis le tableau de bord du métier ; la vue générale (ventes, achats, stock…)
  // s'ouvre d'un clic. Mobile et tablette gardent le tableau de bord général, inchangé.
  const [homeView, setHomeView] = useState<HomeView>("home");
  const [booted, setBooted] = useState(false);
  const clientHome = !isPlatformAdmin(user?.role) && user?.role !== "transporteur";
  const desktopHome = isDesktop && clientHome && homeView === "home";

  const getTempTranslation = (key: string): string => {
    const translations: Record<string, Record<string, string>> = {
      "dashboard.profile": { fr: "Mon profil", en: "My profile", es: "Mi perfil" },
      "dashboard.settings": { fr: "Paramètres", en: "Settings", es: "Ajustes" },
      "common.profile": { fr: "Profil", en: "Profile", es: "Perfil" },
      "common.settings": { fr: "Paramètres", en: "Settings", es: "Ajustes" }
    };
    if (translations[key] && translations[key][language]) return translations[key][language];
    const translated = t(key);
    return translated !== key ? translated : key;
  };

  const getResponsiveStyle = () => {
    if (isMobile) {
      return {
        headerTitleSize: "18px", headerEmojiSize: "20px", headerNameSize: "14px",
        dateSize: "9px", kpiValueSize: "20px", kpiLabelSize: "9px", kpiIconSize: "18px",
        chartHeight: "180px", profileImageSize: "40px", profileImageRadius: "12px",
        companyFontSize: "7px", cardPadding: "10px", cardRadius: "12px",
        gridGap: "10px", sectionMargin: "16px", secondaryCardPadding: "8px",
        secondaryCardValueSize: "16px"
      };
    } else if (isTablet) {
      return {
        headerTitleSize: "22px", headerEmojiSize: "24px", headerNameSize: "18px",
        dateSize: "11px", kpiValueSize: "24px", kpiLabelSize: "10px", kpiIconSize: "22px",
        chartHeight: "220px", profileImageSize: "60px", profileImageRadius: "20px",
        companyFontSize: "8px", cardPadding: "14px", cardRadius: "14px",
        gridGap: "14px", sectionMargin: "20px", secondaryCardPadding: "10px",
        secondaryCardValueSize: "20px"
      };
    } else {
      return {
        headerTitleSize: "24px", headerEmojiSize: "28px", headerNameSize: "20px",
        dateSize: "12px", kpiValueSize: "28px", kpiLabelSize: "11px", kpiIconSize: "24px",
        chartHeight: "250px", profileImageSize: "75px", profileImageRadius: "25px",
        companyFontSize: "9px", cardPadding: "16px", cardRadius: "16px",
        gridGap: "16px", sectionMargin: "24px", secondaryCardPadding: "12px",
        secondaryCardValueSize: "22px"
      };
    }
  };

  const responsive = getResponsiveStyle();

  const loadUserFromBackend = async () => {
    const token = getToken();
    if (!token) return null;
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/users/profile`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const userData = await res.json();
        storeProfile(userData);
        return userData;
      }
    } catch(e) { console.error("Erreur chargement utilisateur:", e); }
    return null;
  };

  const refreshUserData = async () => {
    const freshUser = await loadUserFromBackend();
    if (freshUser) {
      setUser(freshUser);
      const fresh = freshUser.avatar || freshUser.profileImage;
      if (fresh) {
        setProfileImage(fresh);
        setImageError(false);
        setImageTimestamp(Number(localStorage.getItem("avatarVersion")) || 0);
      } else { setProfileImage(null); }
    } else {
      const userData = localStorage.getItem("user");
      if (userData) {
        const u = JSON.parse(userData);
        setUser(u);
        const img = u.avatar || u.profileImage; if (img) { setProfileImage(img); setImageError(false); setImageTimestamp(Number(localStorage.getItem("avatarVersion")) || 0); }
      }
    }
  };

  const avatarSrc = (img: string | null) => {
    if (!img) return "";
    const base = process.env.NEXT_PUBLIC_API_URL;
    if (img.startsWith("http")) return `${img}?t=${imageTimestamp}`;
    if (img.includes("/uploads/")) return `${base}${img}?t=${imageTimestamp}`;
    return `${base}/uploads/avatars/${img}?t=${imageTimestamp}`;
  };

  const getLocale = () => {
    switch(language) {
      case 'fr': return 'fr-FR';
      case 'es': return 'es-ES';
      default: return 'en-US';
    }
  };

  const getCurrentDate = () => {
    const now = new Date();
    const locale = getLocale();
    const options: Intl.DateTimeFormatOptions = isMobile ? 
      { weekday: "short", day: "numeric", month: "short" } : 
      { weekday: "long", year: "numeric", month: "long", day: "numeric" };
    let dateStr = now.toLocaleDateString(locale, options);
    if (language === 'fr' && dateStr) dateStr = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
    return dateStr;
  };

  const getWeatherIcon = (): keyof typeof Icons => {
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 12) return "Sun";
    if (hour >= 12 && hour < 18) return "Cloud";
    return "Moon";
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return t("dashboard.goodMorning") || "Bonjour";
    if (hour < 18) return t("dashboard.goodAfternoon") || "Bon après-midi";
    return t("dashboard.goodEvening") || "Bonsoir";
  };

  const getPeriodOptions = (): { value: string; label: string; icon: keyof typeof Icons }[] => [
    { value: "day",     label: language === 'fr' ? "Jour"      : language === 'es' ? "Día"       : "Day",     icon: "DayIcon"     },
    { value: "week",    label: language === 'fr' ? "Semaine"   : language === 'es' ? "Semana"    : "Week",    icon: "WeekIcon"    },
    { value: "month",   label: language === 'fr' ? "Mois"      : language === 'es' ? "Mes"       : "Month",   icon: "MonthIcon"   },
    { value: "quarter", label: language === 'fr' ? "Trimestre" : language === 'es' ? "Trimestre" : "Quarter", icon: "QuarterIcon" },
    { value: "year",    label: language === 'fr' ? "Année"     : language === 'es' ? "Año"       : "Year",    icon: "YearIcon"    }
  ];

  const periodOptions = getPeriodOptions();

  const getPeriodLabels = (period: string) => {
    const now = new Date();
    const currentYear = now.getFullYear();
    if (period === "day") {
      const labels: string[] = [];
      for (let i = 6; i >= 0; i--) {
        const date = new Date(); date.setDate(now.getDate() - i);
        if (isMobile) {
          const initial = date.toLocaleDateString(getLocale(), { weekday: 'short' }).substring(0, 1);
          labels.push(initial + date.getDate());
        } else {
          const day = date.toLocaleDateString(getLocale(), { weekday: 'short' });
          const dayNum = date.getDate();
          labels.push(`${day} ${dayNum}`);
        }
      }
      return labels;
    } else if (period === "week") {
      return ["S1", "S2", "S3", "S4"];
    } else if (period === "month") {
      if (language === 'fr') return ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];
      else if (language === 'es') return ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
      else return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    } else if (period === "quarter") {
      return [`T1`, `T2`, `T3`, `T4`];
    } else {
      const labels: string[] = [];
      for (let i = 4; i >= 0; i--) labels.push(`${currentYear - i}`);
      return labels;
    }
  };

  const aggregateDataByPeriod = (sales: any[], purchases: any[], period: string) => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const salesMap = new Map<any, number>();
    const profitMap = new Map<any, number>();

    if (period === "day") {
      for (let i = 6; i >= 0; i--) {
        const date = new Date(); date.setDate(now.getDate() - i);
        const key = date.toISOString().split('T')[0];
        salesMap.set(key, 0); profitMap.set(key, 0);
      }
      sales.forEach(s => {
        if (s.createdAt) {
          const date = new Date(s.createdAt);
          const daysDiff = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
          if (daysDiff >= 0 && daysDiff <= 6) {
            const key = date.toISOString().split('T')[0];
            salesMap.set(key, (salesMap.get(key) || 0) + (parseFloat(s.total) || 0));
            profitMap.set(key, (profitMap.get(key) || 0) + (parseFloat(s.total) || 0));
          }
        }
      });
      purchases.forEach(p => {
        if (p.createdAt) {
          const date = new Date(p.createdAt);
          const daysDiff = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
          if (daysDiff >= 0 && daysDiff <= 6) {
            const key = date.toISOString().split('T')[0];
            profitMap.set(key, (profitMap.get(key) || 0) - (parseFloat(p.total) || 0));
          }
        }
      });
    } else if (period === "week") {
      for (let i = 3; i >= 0; i--) { const key = `S${4 - i}`; salesMap.set(key, 0); profitMap.set(key, 0); }
      sales.forEach(s => {
        if (s.createdAt) {
          const date = new Date(s.createdAt);
          const daysDiff = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
          if (daysDiff >= 0 && daysDiff <= 27) {
            const weekIndex = Math.floor(daysDiff / 7);
            const key = `S${4 - weekIndex}`;
            salesMap.set(key, (salesMap.get(key) || 0) + (parseFloat(s.total) || 0));
            profitMap.set(key, (profitMap.get(key) || 0) + (parseFloat(s.total) || 0));
          }
        }
      });
      purchases.forEach(p => {
        if (p.createdAt) {
          const date = new Date(p.createdAt);
          const daysDiff = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
          if (daysDiff >= 0 && daysDiff <= 27) {
            const weekIndex = Math.floor(daysDiff / 7);
            const key = `S${4 - weekIndex}`;
            profitMap.set(key, (profitMap.get(key) || 0) - (parseFloat(p.total) || 0));
          }
        }
      });
    } else if (period === "month") {
      for (let i = 0; i < 12; i++) { salesMap.set(i, 0); profitMap.set(i, 0); }
      sales.forEach(s => {
        if (s.createdAt) {
          const date = new Date(s.createdAt);
          if (date.getFullYear() === currentYear) {
            const month = date.getMonth();
            salesMap.set(month, (salesMap.get(month) || 0) + (parseFloat(s.total) || 0));
            profitMap.set(month, (profitMap.get(month) || 0) + (parseFloat(s.total) || 0));
          }
        }
      });
      purchases.forEach(p => {
        if (p.createdAt) {
          const date = new Date(p.createdAt);
          if (date.getFullYear() === currentYear) {
            const month = date.getMonth();
            profitMap.set(month, (profitMap.get(month) || 0) - (parseFloat(p.total) || 0));
          }
        }
      });
    } else if (period === "quarter") {
      for (let i = 0; i < 4; i++) { salesMap.set(i, 0); profitMap.set(i, 0); }
      sales.forEach(s => {
        if (s.createdAt) {
          const date = new Date(s.createdAt);
          if (date.getFullYear() === currentYear) {
            const quarter = Math.floor(date.getMonth() / 3);
            salesMap.set(quarter, (salesMap.get(quarter) || 0) + (parseFloat(s.total) || 0));
            profitMap.set(quarter, (profitMap.get(quarter) || 0) + (parseFloat(s.total) || 0));
          }
        }
      });
      purchases.forEach(p => {
        if (p.createdAt) {
          const date = new Date(p.createdAt);
          if (date.getFullYear() === currentYear) {
            const quarter = Math.floor(date.getMonth() / 3);
            profitMap.set(quarter, (profitMap.get(quarter) || 0) - (parseFloat(p.total) || 0));
          }
        }
      });
    } else {
      for (let i = currentYear - 4; i <= currentYear; i++) { salesMap.set(i, 0); profitMap.set(i, 0); }
      sales.forEach(s => {
        if (s.createdAt) {
          const year = new Date(s.createdAt).getFullYear();
          if (year >= currentYear - 4 && year <= currentYear) {
            salesMap.set(year, (salesMap.get(year) || 0) + (parseFloat(s.total) || 0));
            profitMap.set(year, (profitMap.get(year) || 0) + (parseFloat(s.total) || 0));
          }
        }
      });
      purchases.forEach(p => {
        if (p.createdAt) {
          const year = new Date(p.createdAt).getFullYear();
          if (year >= currentYear - 4 && year <= currentYear) {
            profitMap.set(year, (profitMap.get(year) || 0) - (parseFloat(p.total) || 0));
          }
        }
      });
    }

    const labels = getPeriodLabels(period);
    const salesValues = Array.from(salesMap.values());
    const profitValues = Array.from(profitMap.values());
    return { labels, salesValues, profitValues };
  };

  useEffect(() => {
    const token = getToken();
    if (!token) router.push("/auth/login");
    // Contenu visible dès le premier affichage (sinon le LCP attend la fin des appels API)
    setAnimateCards(true);
    const initPage = async () => {
      const userData = localStorage.getItem("user");
      if (userData) { try { const u = JSON.parse(userData); setUser(u); const ui = u.avatar || u.profileImage; if (ui) { setProfileImage(ui); setImageError(false); setImageTimestamp(Number(localStorage.getItem("avatarVersion")) || 0); } } catch { /* profil local illisible */ } }
      // Ancien cache local : supprimé (le tableau de bord charge désormais comme la page Ventes)
      try { Object.keys(localStorage).filter(k => k.startsWith("dashboardCache:")).forEach(k => localStorage.removeItem(k)); } catch { /* stockage indisponible */ }
      const freshUser = await loadUserFromBackend();
      if (freshUser) { setUser(freshUser); const fi = freshUser.avatar || freshUser.profileImage; if (fi) { setProfileImage(fi); setImageError(false); setImageTimestamp(Number(localStorage.getItem("avatarVersion")) || 0); } }
      setRefreshTime(formatDateTime(new Date()));
    };
    initPage();
    setBooted(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Vue générale (mobile, tablette, ou « Vue générale » sur ordinateur) : lectures des ventes, achats, clients, produits…
  // Sur l'accueil du bureau (modules + tableau de bord du métier), elles ne servent pas : on ne les demande pas.
  useEffect(() => {
    if (desktopHome) return;
    void fetchDashboardData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desktopHome]);

  useEffect(() => {
    window.addEventListener("storage", refreshUserData);
    window.addEventListener("focus", refreshUserData);
    return () => { window.removeEventListener("storage", refreshUserData); window.removeEventListener("focus", refreshUserData); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (rawSales.length > 0 || rawPurchases.length > 0) updateChartsByPeriod();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPeriod, rawSales, rawPurchases]);

  const updateChartsByPeriod = () => {
    const { labels, salesValues, profitValues } = aggregateDataByPeriod(rawSales, rawPurchases, selectedPeriod);
    setSalesData(labels.map((label, i) => ({ month: label, sales: salesValues[i] })));
    setProfitData(labels.map((label, i) => ({ month: label, profit: profitValues[i] })));
  };

  const fetchDashboardData = async () => {
    const token = getToken();
    try {
      const [salesRes, purchasesRes, clientsRes, productsRes, invoicesRes, ordersRes, employeesRes] = await Promise.all([
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/sales`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/purchases`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/clients`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/products`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/invoices`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/orders`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/employees`, { headers: { Authorization: `Bearer ${token}` } })
      ]);

      let sales = await salesRes.json();
      let purchases = await purchasesRes.json();
      let clients = await clientsRes.json();
      let products = await productsRes.json();
      let invoices = await invoicesRes.json();
      let orders = await ordersRes.json();
      let employees = await employeesRes.json();

      sales = Array.isArray(sales) ? sales : [];
      purchases = Array.isArray(purchases) ? purchases : [];
      clients = Array.isArray(clients) ? clients : [];
      products = Array.isArray(products) ? products : [];
      invoices = Array.isArray(invoices) ? invoices : [];
      orders = Array.isArray(orders) ? orders : [];
      employees = Array.isArray(employees) ? employees : [];

      applyDashboardData(sales, purchases, clients, products, invoices, orders, employees);
    } catch(e) { console.error("Erreur:", e); }
    setRefreshTime(formatDateTime(new Date()));
    setLoading(false);
  };

  // Calcule tous les indicateurs à partir des listes reçues du serveur
  const applyDashboardData = (sales: any[], purchases: any[], clients: any[], products: any[], invoices: any[], orders: any[], employees: any[]) => {
    {
      setRawSales(sales); setRawPurchases(purchases);

      const totalSales = sales.reduce((s: number, item: any) => s + (parseFloat(item.total) || 0), 0);
      const totalPurchases = purchases.reduce((s: number, item: any) => s + (parseFloat(item.total) || 0), 0);
      const totalClients = clients.length;
      const totalProducts = products.length;
      const pendingInvoices = invoices.filter((i: any) => i.status !== "paid").length;
      const lowStock = products.filter((p: any) => (p.quantity || 0) < 10 && (p.quantity || 0) > 0).length;
      const activeEmployees = employees.filter((e: any) => e.status === "active").length;
      const pendingOrders = orders.filter((o: any) => o.status === "pending").length;

      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth();
      let lastMonthYear = currentYear; let lastMonth = currentMonth - 1;
      if (lastMonth < 0) { lastMonth = 11; lastMonthYear = currentYear - 1; }

      let currentMonthSales = 0; let lastMonthSalesTotal = 0;
      let currentMonthProfit = 0; let lastMonthProfitTotal = 0;
      let currentMonthNewClients = 0; let lastMonthNewClients = 0;

      sales.forEach((s: any) => {
        if (s.createdAt) {
          const date = new Date(s.createdAt);
          if (date.getMonth() === currentMonth && date.getFullYear() === currentYear) { currentMonthSales += parseFloat(s.total) || 0; }
          if (date.getMonth() === lastMonth && date.getFullYear() === lastMonthYear) { lastMonthSalesTotal += parseFloat(s.total) || 0; }
        }
      });
      purchases.forEach((p: any) => {
        if (p.createdAt) {
          const date = new Date(p.createdAt);
          if (date.getMonth() === currentMonth && date.getFullYear() === currentYear) { currentMonthProfit -= parseFloat(p.total) || 0; }
          if (date.getMonth() === lastMonth && date.getFullYear() === lastMonthYear) { lastMonthProfitTotal -= parseFloat(p.total) || 0; }
        }
      });
      sales.forEach((s: any) => {
        if (s.createdAt) {
          const date = new Date(s.createdAt);
          if (date.getMonth() === currentMonth && date.getFullYear() === currentYear) { currentMonthProfit += parseFloat(s.total) || 0; }
          if (date.getMonth() === lastMonth && date.getFullYear() === lastMonthYear) { lastMonthProfitTotal += parseFloat(s.total) || 0; }
        }
      });
      clients.forEach((c: any) => {
        if (c.createdAt) {
          const date = new Date(c.createdAt);
          if (date.getMonth() === currentMonth && date.getFullYear() === currentYear) { currentMonthNewClients++; }
          if (date.getMonth() === lastMonth && date.getFullYear() === lastMonthYear) { lastMonthNewClients++; }
        }
      });

      const salesGrowth = lastMonthSalesTotal > 0
        ? parseFloat(((currentMonthSales - lastMonthSalesTotal) / lastMonthSalesTotal * 100).toFixed(1))
        : currentMonthSales > 0 ? 100 : 0;
      const profitGrowth = lastMonthProfitTotal > 0
        ? parseFloat(((currentMonthProfit - lastMonthProfitTotal) / lastMonthProfitTotal * 100).toFixed(1))
        : currentMonthProfit > 0 ? 100 : 0;
      const clientGrowth = lastMonthNewClients > 0
        ? parseFloat(((currentMonthNewClients - lastMonthNewClients) / lastMonthNewClients * 100).toFixed(1))
        : currentMonthNewClients > 0 ? 100 : 0;

      setStats({ totalSales, totalPurchases, totalClients, totalProducts, pendingInvoices, lowStock, activeEmployees, pendingOrders, salesGrowth, clientGrowth, profitGrowth });

      const { labels, salesValues, profitValues } = aggregateDataByPeriod(sales, purchases, "month");
      setSalesData(labels.map((label, i) => ({ month: label, sales: salesValues[i] })));
      setProfitData(labels.map((label, i) => ({ month: label, profit: profitValues[i] })));

      const productSales: Record<string, number> = {};
      sales.forEach((s: any) => {
        if (s.productName) productSales[s.productName] = (productSales[s.productName] || 0) + (parseFloat(s.total) || 0);
      });
      setTopProducts(
        Object.entries(productSales)
          .map(([name, amount]) => ({ name, amount: amount as number }))
          .sort((a, b) => b.amount - a.amount)
          .slice(0, 5)
      );

      const clientSales: Record<string, number> = {};
      sales.forEach((s: any) => {
        if (s.clientName) clientSales[s.clientName] = (clientSales[s.clientName] || 0) + (parseFloat(s.total) || 0);
      });
      setTopClients(
        Object.entries(clientSales)
          .map(([name, amount]) => ({ name, amount: amount as number }))
          .sort((a, b) => b.amount - a.amount)
          .slice(0, 5)
      );

      const recent: Activity[] = [];
      orders.slice(0, 5).forEach((o: any) => recent.push({ type: "order", data: o, date: o.createdAt }));
      invoices.slice(0, 5).forEach((i: any) => recent.push({ type: "invoice", data: i, date: i.createdAt }));
      recent.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setRecentActivities(recent.slice(0, 8));
    }
  };

  const profit = stats.totalSales - stats.totalPurchases;

  const getInitials = (name: string) => {
    if (!name) return "?";
    return name.charAt(0).toUpperCase();
  };

  const chartOptions = {
    responsive: true, maintainAspectRatio: true,
    plugins: {
      legend: { labels: { color: theme.textSecondary, font: { size: isMobile ? 7 : isTablet ? 9 : 10 }, usePointStyle: true, pointStyle: "circle" as const, boxWidth: isMobile ? 6 : 8 }, position: "bottom" as const },
      tooltip: {
        backgroundColor: theme.surface, titleColor: theme.text, bodyColor: theme.textSecondary,
        borderColor: theme.primary, borderWidth: 1, bodyFont: { size: isMobile ? 10 : 12 }, titleFont: { size: isMobile ? 11 : 13 },
        callbacks: { label: function(context: TooltipItem<"line">) { return `${context.dataset.label || ''}: ${formatCurrency(context.raw as number)}`; } }
      }
    },
    scales: {
      y: { ticks: { color: theme.textSecondary, font: { size: isMobile ? 7 : isTablet ? 8 : 10 } }, grid: { color: theme.border }, beginAtZero: true },
      x: { ticks: { color: theme.textSecondary, font: { size: isMobile ? 7 : isTablet ? 8 : 10 }, maxRotation: isMobile ? 45 : 0 }, grid: { color: theme.border } }
    },
    interaction: { mode: 'index' as const, intersect: false },
    elements: { line: { tension: 0.4, borderWidth: isMobile ? 1.5 : 2 } }
  };

  const doughnutOptions = {
    responsive: true, maintainAspectRatio: true,
    plugins: {
      legend: { labels: { color: theme.textSecondary, font: { size: isMobile ? 7 : isTablet ? 8 : 9 }, boxWidth: isMobile ? 6 : 8 }, position: "bottom" as const },
      tooltip: {
        backgroundColor: theme.surface, titleColor: theme.text, bodyColor: theme.textSecondary,
        borderColor: theme.primary, borderWidth: 1, bodyFont: { size: isMobile ? 10 : 12 }, titleFont: { size: isMobile ? 11 : 13 },
        callbacks: {
          label: function(context: any) {
            const label = context.label || '';
            const value = context.raw || 0;
            const total = context.dataset.data.reduce((a: number, b: number) => a + b, 0);
            const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
            return `${label}: ${formatCurrency(value)} (${percentage}%)`;
          }
        }
      }
    },
    cutout: isMobile ? '55%' : '60%'
  };

  const salesChartData = {
    labels: salesData.map(d => d.month),
    datasets: [{
      label: t("dashboard.revenue"), data: salesData.map(d => d.sales),
      backgroundColor: `${theme.primary}20`, borderColor: theme.primary, borderWidth: isMobile ? 1.5 : 2,
      fill: true, tension: 0.4, pointBackgroundColor: theme.primary, pointBorderColor: theme.text,
      pointRadius: isMobile ? 1 : 2, pointHoverRadius: isMobile ? 3 : 4
    }]
  };
  const profitChartData = {
    labels: profitData.map(d => d.month),
    datasets: [{
      label: t("dashboard.profit"), data: profitData.map(d => d.profit),
      backgroundColor: `${theme.accent}20`, borderColor: theme.accent, borderWidth: isMobile ? 1.5 : 2,
      fill: true, tension: 0.4, pointBackgroundColor: theme.accent, pointBorderColor: theme.text,
      pointRadius: isMobile ? 1 : 2, pointHoverRadius: isMobile ? 3 : 4
    }]
  };
  const topProductsData = {
    labels: topProducts.map(p => p.name.length > (isMobile ? 8 : 12) ? p.name.substring(0, isMobile ? 6 : 12) + "..." : p.name),
    datasets: [{ data: topProducts.map(p => p.amount), backgroundColor: ["#667eea", "#10b981", "#f59e0b", "#ef4444", "#3b82f6", "#8b5cf6", "#ec489a"], borderWidth: 0, hoverOffset: 10 }]
  };

  const quickActions = [
    { icon: "PlusCircle" as keyof typeof Icons, label: t("dashboard.newSale"), path: "/dashboard/sales", color: "#10b981", bgColor: `${theme.primary}15` },
    { icon: "Package" as keyof typeof Icons, label: t("dashboard.addProduct"), path: "/dashboard/products", color: "#3b82f6", bgColor: `${theme.secondary}15` },
    { icon: "Users" as keyof typeof Icons, label: t("dashboard.newClient"), path: "/dashboard/clients", color: "#667eea", bgColor: `${theme.primary}15` },
    { icon: "BarChart2" as keyof typeof Icons, label: t("dashboard.reports"), path: "/dashboard/reports", color: "#a855f7", bgColor: `${theme.secondary}15` },
    { icon: "User" as keyof typeof Icons, label: getTempTranslation("dashboard.profile"), path: "/dashboard/profile", color: "#f59e0b", bgColor: `${theme.accent}15` },
    { icon: "Settings" as keyof typeof Icons, label: getTempTranslation("dashboard.settings"), path: "/dashboard/settings", color: "#ec489a", bgColor: `${theme.accent}15` }
  ];

  // --- Carte KPI « Ventes » : montant des ventes du mois courant + évolution vs mois précédent ---
  const salesKpi = (() => {
    const now = new Date();
    const cm = now.getMonth(), cy = now.getFullYear();
    const lm = cm === 0 ? 11 : cm - 1, ly = cm === 0 ? cy - 1 : cy;
    let current = 0, previous = 0;
    rawSales.forEach((s: any) => {
      if (!s.createdAt) return;
      const d = new Date(s.createdAt);
      const amount = parseFloat(s.total) || 0;
      if (d.getMonth() === cm && d.getFullYear() === cy) current += amount;
      else if (d.getMonth() === lm && d.getFullYear() === ly) previous += amount;
    });
    const growth = previous > 0
      ? parseFloat((((current - previous) / previous) * 100).toFixed(1))
      : current > 0 ? 100 : 0;
    return { amount: current, growth };
  })();

  // Achats : montant du mois courant vs mois précédent
  const purchasesGrowth = (() => {
    const now = new Date();
    const cm = now.getMonth(), cy = now.getFullYear();
    const lm = cm === 0 ? 11 : cm - 1, ly = cm === 0 ? cy - 1 : cy;
    let current = 0, previous = 0;
    rawPurchases.forEach((p: any) => {
      if (!p.createdAt) return;
      const d = new Date(p.createdAt);
      const amount = parseFloat(p.total) || 0;
      if (d.getMonth() === cm && d.getFullYear() === cy) current += amount;
      else if (d.getMonth() === lm && d.getFullYear() === ly) previous += amount;
    });
    return previous > 0
      ? parseFloat((((current - previous) / previous) * 100).toFixed(1))
      : current > 0 ? 100 : 0;
  })();
  const salesKpiLabel = language === 'fr' ? "Ventes du mois" : language === 'es' ? "Ventas del mes" : "Sales this month";

  const kpiCards = [
    { icon: "DollarSign" as keyof typeof Icons, label: t("dashboard.revenue"), value: formatCurrency(stats.totalSales), color: theme.accent, growth: stats.salesGrowth, link: "/dashboard/sales", trend: stats.salesGrowth >= 0 ? "up" : "down" },
    { icon: "ShoppingCart" as keyof typeof Icons, label: salesKpiLabel, value: formatCurrency(salesKpi.amount), color: theme.accent, growth: salesKpi.growth, link: "/dashboard/sales", trend: salesKpi.growth >= 0 ? "up" : "down" },
    { icon: "TrendingUp" as keyof typeof Icons, label: t("dashboard.profit"), value: formatCurrency(profit), color: profit >= 0 ? theme.accent : "#ef4444", growth: stats.profitGrowth, link: "/dashboard/finance", trend: stats.profitGrowth >= 0 ? "up" : "down" },
    { icon: "ShoppingBag" as keyof typeof Icons, label: t("dashboard.purchases"), value: formatCurrency(stats.totalPurchases), color: theme.accent, growth: purchasesGrowth, link: "/dashboard/purchases", trend: purchasesGrowth >= 0 ? "up" : "down" },
    { icon: "Package" as keyof typeof Icons, label: t("dashboard.products"), value: stats.totalProducts.toLocaleString(), color: theme.textSecondary, growth: 0, link: "/dashboard/products", trend: "stable" }
  ];

  const secondaryCards = [
    { icon: "Receipt" as keyof typeof Icons, label: t("dashboard.pendingInvoices"), link: "/dashboard/documents", value: stats.pendingInvoices, color: stats.pendingInvoices > 0 ? "#f59e0b" : theme.accent },
    { icon: "AlertTriangle" as keyof typeof Icons, label: t("dashboard.lowStock"), link: "/dashboard/stock", value: stats.lowStock, color: stats.lowStock > 0 ? "#f59e0b" : theme.accent },
    { icon: "UserCheck" as keyof typeof Icons, label: t("dashboard.activeEmployees"), link: "/dashboard/hr", value: stats.activeEmployees, color: "var(--dash-warning)" },
    { icon: "ClipboardList" as keyof typeof Icons, label: t("dashboard.pendingOrders"), link: "/dashboard/orders", value: stats.pendingOrders, color: stats.pendingOrders > 0 ? "#f59e0b" : theme.accent },
    { icon: "Users" as keyof typeof Icons, label: t("dashboard.activeClients"), link: "/dashboard/clients", value: stats.totalClients.toLocaleString(), color: theme.textSecondary }
  ];

  const barLabels = salesData.map(d => d.month);
  const barSales = salesData.map(d => d.sales);
  const barPurchases = salesData.map((d, i) => Math.max(0, d.sales - (profitData[i]?.profit ?? 0)));
  const salesPurchasesTitle = language === 'fr' ? "Ventes et achats" : language === 'es' ? "Ventas y compras" : "Sales and purchases";

  const mainContainerStyle = { 
    flex: 1, 
    margin: 0, 
    marginLeft: isMobile ? "0" : "0px",
    padding: isMobile ? "10px" : "16px", 
    paddingBottom: isMobile ? "70px" : "16px",
    width: isMobile ? "100%" : "auto",
    minHeight: "100vh", 
    overflowX: "hidden" as const, 
    background: theme.background 
  };

  const innerContainerStyle = { 
    maxWidth: isMobile ? "100%" : "1400px", 
    margin: "0 auto", 
    width: "100%",
    padding: isMobile ? "0" : "20px",
    // Tableau de bord affiché à 90 % (plus de contenu visible) sur bureau et tablette
    zoom: isMobile ? 1 : 0.9,
  };

  // Bloc profil (photo + menu) : à droite de la barre d'outils sur ordinateur, en haut à droite du header sur mobile
  const profileBlock = (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
                  <div style={{ position: "relative" }}>
                    <div 
                      onClick={() => setShowProfileMenu(!showProfileMenu)} 
                      style={{ cursor: "pointer", transition: "transform 0.3s ease", transform: showProfileMenu ? "scale(1.05)" : "scale(1)", WebkitTapHighlightColor: "transparent" }}
                    >
                      {profileImage && !imageError ? (
                        <img 
                          src={avatarSrc(profileImage)} 
                          alt="Profile" 
                          style={{ width: responsive.profileImageSize, height: responsive.profileImageSize, borderRadius: responsive.profileImageRadius, objectFit: "cover" }}
                          onError={() => { setImageError(true); refreshUserData(); }} 
                          loading="lazy" 
                        />
                      ) : (
                        <div style={{ width: isMobile ? "40px" : responsive.profileImageSize, height: isMobile ? "40px" : responsive.profileImageSize, borderRadius: isMobile ? "12px" : responsive.profileImageRadius, background: theme.gradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: isMobile ? "16px" : "20px", fontWeight: "bold", color: "white" }}>
                          {getInitials(user?.name)}
                        </div>
                      )}
                    </div>

                    {showProfileMenu && (
                      <div className="profile-menu" style={{ position: "absolute", top: isMobile ? "45px" : "60px", right: "0", background: theme.surface, borderRadius: "16px", border: `1px solid ${theme.border}`, minWidth: isMobile ? "160px" : "200px", overflow: "hidden", zIndex: 1000, boxShadow: "0 10px 40px rgba(17,24,39,0.18)" }}>
                        <div style={{ padding: "12px", borderBottom: `1px solid ${theme.border}`, display: "flex", alignItems: "center", gap: "10px" }}>
                          {profileImage && !imageError ? (
                            <img src={avatarSrc(profileImage)} alt="Profile" style={{ width: "35px", height: "35px", borderRadius: "17px", objectFit: "cover" }} onError={() => setImageError(true)} />
                          ) : (
                            <div style={{ width: "35px", height: "35px", borderRadius: "17px", background: theme.gradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "16px", fontWeight: "bold", color: "white" }}>{getInitials(user?.name)}</div>
                          )}
                          <div>
                            <div style={{ color: theme.text, fontWeight: "bold", fontSize: isMobile ? "11px" : "13px" }}>{user?.name}</div>
                            <div style={{ color: theme.textSecondary, fontSize: isMobile ? "8px" : "10px" }}>{user?.email}</div>
                          </div>
                        </div>
                        <div onClick={() => { router.push("/dashboard/profile"); setShowProfileMenu(false); setTimeout(() => refreshUserData(), 500); }} style={{ padding: "10px 16px", color: theme.textSecondary, cursor: "pointer", fontSize: isMobile ? "11px" : "12px", display: "flex", alignItems: "center", gap: "8px", transition: "background 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.background = theme.surfaceHover} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                          <Icon name="User" size="0.9em" /> {getTempTranslation("common.profile")}
                        </div>
                        <div onClick={() => { router.push("/dashboard/settings"); setShowProfileMenu(false); }} style={{ padding: "10px 16px", color: theme.textSecondary, cursor: "pointer", fontSize: isMobile ? "11px" : "12px", display: "flex", alignItems: "center", gap: "8px", transition: "background 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.background = theme.surfaceHover} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                          <Icon name="Settings" size="0.9em" /> {getTempTranslation("common.settings")}
                        </div>
                        <div style={{ height: "1px", background: theme.border }} />
                        <div onClick={() => { clearSession(); router.push("/"); setShowProfileMenu(false); }} style={{ padding: "10px 16px", color: "#f87171", cursor: "pointer", fontSize: isMobile ? "11px" : "12px", display: "flex", alignItems: "center", gap: "8px", transition: "background 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.background = theme.surfaceHover} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                          <Icon name="LogOut" size="0.9em" color="#f87171" /> {t("common.logout")}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
  );

  // Emplacement gris animé affiché pendant le premier chargement (sans cache)
  const skel = (w: string, h: string) => (
    <span className="skel" style={{ display: "inline-block", width: w, height: h, borderRadius: "6px", background: theme.surfaceHover }} />
  );
  const chartPlaceholder = (h: string) => (
    <div className="skel" style={{ height: h, borderRadius: "10px", background: theme.surfaceHover }} />
  );

  // Chargement : spinner plein écran, puis la page complète (même comportement que la page Ventes)
  // Accueil du bureau : il n'attend aucune lecture, seulement le montage de la page (le HTML du serveur reste le même : un spinner).
  if (desktopHome ? !booted : loading) {
    return <Spinner fullScreen />;
  }

  return (
    <div style={{ display: "flex", minHeight: "100vh", width: "100%", background: theme.background, padding: 0, margin: 0 }}>
      <div style={mainContainerStyle}>
        <div style={innerContainerStyle}>
          <style>{`
            @keyframes spin { to { transform: rotate(360deg); } }
            @keyframes fadeInDown { from { opacity: 0; transform: translateY(-20px); } to { opacity: 1; transform: translateY(0); } }
            @keyframes fadeInUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
            @keyframes slideIn { from { opacity: 0; transform: translateX(-15px); } to { opacity: 1; transform: translateX(0); } }
            @keyframes pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.05); } }
            .card-hover { transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); cursor: pointer; position: relative; overflow: hidden; background: ${theme.surface}; border: 1px solid ${theme.border}; border-radius: ${responsive.cardRadius}; }
            .card-hover::after { content: ''; position: absolute; top: 0; left: -100%; width: 100%; height: 100%; background: linear-gradient(90deg, transparent, rgba(255,255,255,0.03), transparent); transition: left 0.5s ease; pointer-events: none; }
            .card-hover:hover::after { left: 100%; }
            .card-hover:active { transform: scale(0.98); }
            @media (hover: hover) {
              .card-hover:hover { transform: translateY(-3px); box-shadow: 0 10px 25px rgba(0,0,0,0.4); border-color: ${theme.primary}; }
            }
            .action-item { transition: all 0.25s ease; cursor: pointer; position: relative; overflow: hidden; border-radius: 10px; }
            .action-item::before { content: ''; position: absolute; top: 0; left: -100%; width: 100%; height: 100%; background: linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent); transition: left 0.4s ease; pointer-events: none; }
            @media (hover: hover) {
              .action-item:hover::before { left: 100%; }
              .action-item:hover { transform: translateX(5px); filter: brightness(1.05); }
            }
            .action-item:active { transform: scale(0.98); }
            .activity-item { transition: all 0.25s ease; cursor: pointer; }
            @media (hover: hover) {
              .activity-item:hover { transform: translateX(5px); background: ${theme.surfaceHover} !important; }
            }
            .activity-item:active { transform: scale(0.98); }
            .trend-up { color: #10b981; }
            .trend-down { color: #ef4444; }
            /* ✅ Nom d'utilisateur en Caveat — CORRECTION : suppression du background-clip
               qui coupait la dernière lettre, ajout de padding et line-height adaptés */
            .greeting-text {
              font-family: var(--font-caveat), "Segoe Script", "Brush Script MT", cursive;
              font-weight: 700;
              font-size: 1.15em;
              letter-spacing: 0.5px;
              color: ${theme.primary};
              display: inline-block;
              padding-right: 2px;
              padding-bottom: 1px;
              line-height: 1.4;
            }
            .profile-menu { animation: fadeInDown 0.15s ease; background: ${theme.surface}; border: 1px solid ${theme.border}; box-shadow: 0 10px 40px rgba(0,0,0,0.3); }
            .period-selector { transition: all 0.2s ease; -webkit-tap-highlight-color: transparent; }
            .period-selector:active { transform: scale(0.95); }
            @media (max-width: 768px) { 
              .card-hover:active { transform: scale(0.98); } 
              .action-item:active { transform: scale(0.98); }
              * { -webkit-tap-highlight-color: transparent; }
            }
            @media (hover: hover) and (max-width: 768px) {
              .card-hover:hover { transform: translateY(-2px); }
              .action-item:hover { transform: translateX(3px); }
            }
            .no-touch-scroll { -webkit-overflow-scrolling: touch; }
            /* Ordinateur / tablette : contenu des cartes KPI de la première ligne centré */
            @media (min-width: 768px) {
              .kpi-main > * { text-align: center; }
              .kpi-main > * > div:first-child { justify-content: center !important; gap: 8px; }
              .kpi-main > * > div:nth-child(3) { justify-content: center !important; }
            }
            /* Jaune « avertissement » identique à Stock bas, en mode clair comme sombre */
            :root { --dash-warning: #f59e0b; }
            html:not([data-theme="dark"]) { --dash-warning: var(--theme-warning, #f59e0b); }
            @keyframes skelPulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
            .skel { animation: skelPulse 1.2s ease-in-out infinite; }
            /* Mobile : toujours 2 cartes par ligne ; si le nombre est impair, la dernière occupe la ligne entière */
            @media (max-width: 767px) {
              .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
              .kpi-grid > *:last-child:nth-child(odd) { grid-column: 1 / -1; text-align: center; }
              /* Carte KPI seule sur sa ligne (ex. Produits) : icône en haut, valeur, puis nom en bas */
              .kpi-main > *:last-child:nth-child(odd) { display: flex; flex-direction: column; align-items: center; }
              .kpi-main > *:last-child:nth-child(odd) > div:first-child { display: contents !important; }
              .kpi-main > *:last-child:nth-child(odd) > div:first-child > span:last-child { order: 0; margin-bottom: 4px; }
              .kpi-main > *:last-child:nth-child(odd) > div:nth-child(2) { order: 1; }
              .kpi-main > *:last-child:nth-child(odd) > div:first-child > span:first-child { order: 2; margin-top: 4px; }
              .kpi-main > *:last-child:nth-child(odd) > div:nth-child(3) { order: 3; justify-content: center !important; }
            }
          `}</style>

          {/* Header — barre de recherche déplacée à droite */}
          <div style={{ marginBottom: responsive.sectionMargin, animation: "fadeInDown 0.15s ease", opacity: animateCards ? 1 : 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
              {/* Partie gauche : salutation + date */}
              <div style={{ flex: isMobile ? "1 1 auto" : "0 1 auto", minWidth: isMobile ? "180px" : "auto" }}>
                <h1 className={handwriting.variable} style={{ color: theme.text, fontSize: responsive.headerTitleSize, display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                  <Icon name={getWeatherIcon()} size={responsive.headerEmojiSize} color={theme.primary} />
                  <span style={{ fontSize: responsive.headerNameSize }}>
                    {getGreeting()}, <span className="greeting-text">{user?.name || "Utilisateur"}</span> !
                  </span>
                </h1>
                <p style={{ color: theme.textSecondary, marginTop: "4px", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", fontSize: responsive.dateSize }}>
                  <Icon name="Calendar" size="0.9em" />
                  {getCurrentDate()}
                  {!isMobile && (
                    <span style={{ marginLeft: "6px", fontSize: responsive.dateSize, color: "#666", display: "flex", alignItems: "center", gap: "3px" }}>
                      <Icon name="Clock" size="0.8em" /> {t("common.lastUpdate") || "Dernière mise à jour"}: {refreshTime}
                    </span>
                  )}
                </p>
              </div>

              {/* Mobile : photo de profil en haut à droite, sur la même ligne que la salutation */}
              {isMobile && <div style={{ order: 2, flexShrink: 0, marginLeft: "auto" }}>{profileBlock}</div>}

              {/* Partie droite : barre de recherche + thème + profil */}
              <div style={{ 
                flex: isMobile ? "1 1 100%" : "1 1 auto", 
                order: isMobile ? 3 : 0, 
                minWidth: 0, 
                display: "flex", 
                alignItems: "center", 
                gap: "10px",
                justifyContent: "flex-end",
                width: isMobile ? "100%" : "auto"
              }}>
                {/* Barre de recherche — maintenant à droite, avant le toggle thème */}
                <div style={{ 
                  flex: 1, 
                  minWidth: 0, 
                  maxWidth: isMobile ? "100%" : "600px",
                  width: isMobile ? "100%" : "600px",
                  // Barre collée au bouton de notification (la recherche fait 560 px max dans 600 px)
                  display: "flex",
                  justifyContent: "flex-end"
                }}>
                  <GlobalSearch isMobile={isMobile} />
                </div>
                
                <NotificationBell isMobile={isMobile} size={isMobile ? 46 : 48} />

                <ThemeToggle size={isMobile ? 46 : 48} />

                {!isMobile && profileBlock}
              </div>
            </div>
          </div>

          {/* Guide de démarrage d'un nouveau compte (propriétaire) : étapes cochées d'après les données, masquable */}
          <GettingStarted isMobile={isMobile} />

          {/* Ordinateur : choix entre l'accueil (modules + tableau de bord du métier) et la vue générale de l'entreprise */}
          {isDesktop && clientHome && <HomeViewSwitch view={homeView} onChange={setHomeView} />}

          {/* Accueil du bureau : un pictogramme par module, puis le tableau de bord du métier en entier */}
          {desktopHome && (
            <>
              <ModuleLauncher />
              <SectorGlance isMobile={false} full />
            </>
          )}

          {/* Vue générale : mobile, tablette et bouton « Vue générale » du bureau (contenu inchangé) */}
          {!desktopHome && (<>
          {/* Aperçu du métier : indicateurs de l'édition du secteur (« Inovexa ERP Industrie »…), détail dans « Mon métier » */}
          <SectorGlance isMobile={isMobile} />

          {/* 5 Cartes KPI */}
          <div className="kpi-grid kpi-main" style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, 1fr)" : `repeat(auto-fit, minmax(${isMobile ? "140px" : "200px"}, 1fr))`, gap: responsive.gridGap, marginBottom: responsive.sectionMargin }}>
            {kpiCards.map((card, idx) => (
              <div key={idx} className="card-hover" style={{ padding: responsive.cardPadding, background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: responsive.cardRadius, animation: `fadeInUp 0.15s ease`, opacity: animateCards ? 1 : 0 }} onMouseEnter={() => setHoveredCard(idx)} onMouseLeave={() => setHoveredCard(null)} onClick={() => router.push(card.link)}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: responsive.kpiLabelSize, color: theme.textSecondary, textTransform: "uppercase", letterSpacing: "0.5px" }}>{card.label}</span>
                  <span style={{ transition: "transform 0.3s ease", transform: hoveredCard === idx ? "scale(1.1) rotate(5deg)" : "scale(1)", display: "inline-flex" }}>
                    <Icon name={card.icon} size={responsive.kpiIconSize} color={card.color} />
                  </span>
                </div>
                <div style={{ fontSize: responsive.kpiValueSize, color: card.color, fontWeight: "bold", wordBreak: "break-word" }}>{loading ? skel("70%", "1em") : card.value}</div>
                {!loading && card.growth !== 0 && (
                  <div style={{ fontSize: isMobile ? "8px" : responsive.kpiLabelSize, color: card.growth >= 0 ? "#10b981" : "#ef4444", marginTop: "6px", display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap" }}>
                    <span className={card.trend === "up" ? "trend-up" : card.trend === "down" ? "trend-down" : ""} style={{ display: "flex", alignItems: "center", gap: "2px" }}>
                      <Icon name={card.growth >= 0 ? "TrendingUp" : "TrendingDown"} size="0.9em" /> {Math.abs(card.growth)}%
                    </span>
                    <span style={{ color: "#666" }}>{t("dashboard.vsPreviousPeriod")}</span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* 5 Cartes secondaires */}
          <div className="kpi-grid" style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, 1fr)" : `repeat(auto-fit, minmax(${isMobile ? "100px" : "140px"}, 1fr))`, gap: isMobile ? "8px" : responsive.gridGap, marginBottom: responsive.sectionMargin }}>
            {secondaryCards.map((card, idx) => (
              <div key={idx} className="card-hover" onClick={() => router.push(card.link)} role="link" title={card.label} style={{ padding: responsive.secondaryCardPadding, textAlign: "center", animation: `fadeInUp 0.15s ease`, opacity: animateCards ? 1 : 0 }}>
                <div style={{ display: "flex", justifyContent: "center", marginBottom: "4px" }}>
                  <Icon name={card.icon} size={responsive.kpiIconSize} color={card.color} />
                </div>
                <div style={{ fontSize: responsive.secondaryCardValueSize, color: card.color, fontWeight: "bold" }}>{loading ? skel("50%", "1em") : card.value}</div>
                <div style={{ fontSize: responsive.kpiLabelSize, color: theme.textSecondary, marginTop: "4px", lineHeight: "1.3" }}>{card.label}</div>
              </div>
            ))}
          </div>

          {/* Sélecteur de période */}
          <div style={{ marginBottom: isMobile ? "12px" : responsive.sectionMargin, display: "flex", justifyContent: "flex-end" }}>
            <div style={{ display: "flex", gap: "4px", background: theme.surface, padding: "4px", borderRadius: "32px", border: `1px solid ${theme.border}`, flexWrap: "wrap", justifyContent: "center", width: isMobile ? "100%" : "auto" }}>
              {periodOptions.map((option) => (
                <button key={option.value} onClick={() => setSelectedPeriod(option.value)} className="period-selector" style={{ padding: isMobile ? "6px 12px" : "6px 16px", borderRadius: "28px", background: selectedPeriod === option.value ? theme.primary : "transparent", color: selectedPeriod === option.value ? "white" : theme.textSecondary, border: "none", cursor: "pointer", fontSize: isMobile ? "10px" : "11px", fontWeight: selectedPeriod === option.value ? "500" : "normal", display: "flex", alignItems: "center", gap: "3px", transition: "all 0.2s", flex: isMobile ? "1" : "auto", justifyContent: "center" }}>
                  <Icon name={option.icon} size={isMobile ? "10px" : "12px"} color={selectedPeriod === option.value ? "white" : theme.textSecondary} />
                  <span>{option.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Graphiques */}
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)", gap: responsive.gridGap, marginBottom: responsive.sectionMargin }}>
            <div onClick={() => router.push("/dashboard/sales")} role="link" style={{ cursor: "pointer", background: theme.surface, borderRadius: responsive.cardRadius, padding: responsive.cardPadding, border: `1px solid ${theme.border}`, transition: "transform 0.3s" }} onMouseEnter={(e) => e.currentTarget.style.transform = "translateY(-3px)"} onMouseLeave={(e) => e.currentTarget.style.transform = "translateY(0)"}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "6px" }}>
                <h3 style={{ color: theme.text, fontSize: isMobile ? "13px" : "14px", display: "flex", alignItems: "center", gap: "6px" }}>
                  <Icon name="TrendingUp" size="1em" color={theme.primary} /> {t("dashboard.salesEvolution")}
                </h3>
                <div style={{ background: theme.surfaceHover, padding: "2px 8px", borderRadius: "16px", fontSize: isMobile ? "9px" : "10px", color: stats.salesGrowth >= 0 ? "#10b981" : "#ef4444", display: "flex", alignItems: "center", gap: "3px" }}>
                  <Icon name={stats.salesGrowth >= 0 ? "TrendingUp" : "TrendingDown"} size="0.8em" /> {Math.abs(stats.salesGrowth)}%
                </div>
              </div>
              {salesData.length > 0 && salesData.some(d => d.sales > 0) ? (
                <div style={{ height: responsive.chartHeight }}><Line data={salesChartData} options={chartOptions} /></div>
              ) : loading ? chartPlaceholder(responsive.chartHeight) : (
                <div style={{ height: responsive.chartHeight, display: "flex", alignItems: "center", justifyContent: "center", color: theme.textSecondary, fontSize: isMobile ? "11px" : "12px" }}>Aucune donnée pour cette période</div>
              )}
            </div>
                        <div onClick={() => router.push("/dashboard/purchases")} role="link" style={{ cursor: "pointer", background: theme.surface, borderRadius: responsive.cardRadius, padding: responsive.cardPadding, border: `1px solid ${theme.border}`, transition: "transform 0.3s" }} onMouseEnter={(e) => e.currentTarget.style.transform = "translateY(-3px)"} onMouseLeave={(e) => e.currentTarget.style.transform = "translateY(0)"}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "6px" }}>
                <h3 style={{ color: theme.text, fontSize: isMobile ? "13px" : "14px", display: "flex", alignItems: "center", gap: "6px" }}>
                  <Icon name="BarChart2" size="1em" color={theme.primary} /> {salesPurchasesTitle}
                </h3>
                <div style={{ display: "flex", gap: "12px", fontSize: isMobile ? "9px" : "10px", color: theme.textSecondary }}>
                  <span style={{ display: "flex", alignItems: "center", gap: "4px" }}><span style={{ width: "10px", height: "10px", borderRadius: "2px", background: theme.primary, display: "inline-block" }} />{t("dashboard.revenue")}</span>
                  <span style={{ display: "flex", alignItems: "center", gap: "4px" }}><span style={{ width: "10px", height: "10px", borderRadius: "2px", background: "#f59e0b", display: "inline-block" }} />{t("dashboard.purchases")}</span>
                </div>
              </div>
              {barSales.length > 0 && barSales.some(v => v > 0) ? (
                <SalesPurchasesBars labels={barLabels} sales={barSales} purchases={barPurchases} salesColor={theme.primary} purchasesColor="#f59e0b" textColor={theme.textSecondary} gridColor={theme.border} height={responsive.chartHeight} formatValue={formatCurrency} />
              ) : loading ? chartPlaceholder(responsive.chartHeight) : (
                <div style={{ height: responsive.chartHeight, display: "flex", alignItems: "center", justifyContent: "center", color: theme.textSecondary, fontSize: isMobile ? "11px" : "12px" }}>Aucune donnée pour cette période</div>
              )}
            </div>
          </div>

          {/* Évolution du bénéfice — pleine largeur */}
          <div style={{ marginBottom: responsive.sectionMargin }}>
            <div onClick={() => router.push("/dashboard/finance")} role="link" style={{ cursor: "pointer", background: theme.surface, borderRadius: responsive.cardRadius, padding: responsive.cardPadding, border: `1px solid ${theme.border}`, transition: "transform 0.3s" }} onMouseEnter={(e) => e.currentTarget.style.transform = "translateY(-3px)"} onMouseLeave={(e) => e.currentTarget.style.transform = "translateY(0)"}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "6px" }}>
                <h3 style={{ color: theme.text, fontSize: isMobile ? "13px" : "14px", display: "flex", alignItems: "center", gap: "6px" }}>
                  <Icon name="DollarSign" size="1em" color={theme.accent} /> {t("dashboard.profitEvolution") || "évolution du bénéfice"}
                </h3>
                <div style={{ background: theme.surfaceHover, padding: "2px 8px", borderRadius: "16px", fontSize: isMobile ? "9px" : "10px", color: stats.profitGrowth >= 0 ? "#10b981" : "#ef4444", display: "flex", alignItems: "center", gap: "3px" }}>
                  <Icon name={stats.profitGrowth >= 0 ? "TrendingUp" : "TrendingDown"} size="0.8em" /> {Math.abs(stats.profitGrowth)}%
                </div>
              </div>
              {profitData.length > 0 && profitData.some(d => d.profit !== 0) ? (
                <div style={{ height: isMobile ? "200px" : "280px" }}><Line data={profitChartData} options={{ ...chartOptions, maintainAspectRatio: false }} /></div>
              ) : loading ? chartPlaceholder(responsive.chartHeight) : (
                <div style={{ height: responsive.chartHeight, display: "flex", alignItems: "center", justifyContent: "center", color: theme.textSecondary, fontSize: isMobile ? "11px" : "12px" }}>Aucune donnée pour cette période</div>
              )}
            </div>
          </div>

          {/* Top produits + Top clients */}
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)", gap: responsive.gridGap, marginBottom: responsive.sectionMargin }}>
            <div onClick={() => router.push("/dashboard/products")} role="link" style={{ cursor: "pointer", background: theme.surface, borderRadius: responsive.cardRadius, padding: responsive.cardPadding, border: `1px solid ${theme.border}`, transition: "transform 0.3s" }} onMouseEnter={(e) => e.currentTarget.style.transform = "translateY(-3px)"} onMouseLeave={(e) => e.currentTarget.style.transform = "translateY(0)"}>
              <h3 style={{ color: theme.text, fontSize: isMobile ? "13px" : "14px", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
                <Icon name="Trophy" size="1em" color="#f59e0b" /> {t("dashboard.topProducts")}
              </h3>
              {topProducts.length > 0 ? (
                <div style={{ height: isMobile ? "200px" : "220px" }}><Doughnut data={topProductsData} options={doughnutOptions} /></div>
              ) : <p style={{ textAlign: "center", padding: "30px", color: theme.textSecondary, fontSize: isMobile ? "11px" : "12px" }}>{t("dashboard.topProductsEmpty")}</p>}
            </div>
            <div onClick={() => router.push("/dashboard/clients")} role="link" style={{ cursor: "pointer", background: theme.surface, borderRadius: responsive.cardRadius, padding: responsive.cardPadding, border: `1px solid ${theme.border}`, transition: "transform 0.3s" }} onMouseEnter={(e) => e.currentTarget.style.transform = "translateY(-3px)"} onMouseLeave={(e) => e.currentTarget.style.transform = "translateY(0)"}>
              <h3 style={{ color: theme.text, fontSize: isMobile ? "13px" : "14px", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
                <Icon name="Star" size="1em" color="#f59e0b" /> {t("dashboard.topClients")}
              </h3>
              {topClients.length > 0 ? (
                <div style={{ maxHeight: isMobile ? "200px" : "220px", overflowY: "auto" }}>
                  {topClients.map((c, idx) => (
                    <div key={idx} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: `1px solid ${theme.border}`, animation: `slideIn 0.3s ease ${idx * 0.05}s`, transition: "transform 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.transform = "translateX(5px)"} onMouseLeave={(e) => e.currentTarget.style.transform = "translateX(0)"}>
                      <span style={{ color: theme.text, fontSize: isMobile ? "11px" : "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                        <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minWidth: isMobile ? "16px" : "18px", height: isMobile ? "16px" : "18px", background: `${theme.primary}20`, borderRadius: "4px", fontSize: isMobile ? "9px" : "10px" }}>{idx + 1}</span>
                        <span style={{ wordBreak: "break-word" }}>{c.name.length > (isMobile ? 15 : 20) ? c.name.substring(0, isMobile ? 12 : 17) + "..." : c.name}</span>
                      </span>
                      <span style={{ color: theme.accent, fontWeight: "bold", fontSize: isMobile ? "11px" : "12px", marginLeft: "8px" }}>{formatCurrency(c.amount)}</span>
                    </div>
                  ))}
                </div>
              ) : <p style={{ textAlign: "center", padding: "30px", color: theme.textSecondary, fontSize: isMobile ? "11px" : "12px" }}>{t("dashboard.topClientsEmpty")}</p>}
            </div>
          </div>

          {/* KPIs stratégiques */}
          <div onClick={() => router.push("/dashboard/reports")} role="link" style={{ cursor: "pointer", background: theme.surface, borderRadius: responsive.cardRadius, padding: responsive.cardPadding, border: `1px solid ${theme.border}`, marginBottom: responsive.sectionMargin, transition: "transform 0.3s" }} onMouseEnter={(e) => e.currentTarget.style.transform = "translateY(-3px)"} onMouseLeave={(e) => e.currentTarget.style.transform = "translateY(0)"}>
            <h3 style={{ color: theme.text, fontSize: isMobile ? "13px" : "14px", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
              <Icon name="BarChart2" size="1em" color={theme.primary} /> {t("dashboard.strategicKpis")}
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)", gap: isMobile ? "12px" : "16px" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                  <span style={{ color: theme.textSecondary, fontSize: isMobile ? "9px" : "11px", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Icon name="RefreshCw" size="0.9em" color="#f59e0b" /> {t("dashboard.inventoryTurnover")}
                  </span>
                  <span style={{ color: "#f59e0b", fontWeight: "bold", fontSize: isMobile ? "9px" : "11px" }}>{stats.totalProducts > 0 ? (stats.totalSales / stats.totalProducts / 100).toFixed(1) : 0}x</span>
                </div>
                <div style={{ background: theme.surfaceHover, borderRadius: "8px", height: "4px", overflow: "hidden" }}>
                  <div style={{ width: `${Math.min((stats.totalSales / (stats.totalProducts * 1000 || 1)) * 100, 100)}%`, background: "linear-gradient(90deg, #f59e0b, #d97706)", height: "4px", borderRadius: "8px", transition: "width 0.5s" }}></div>
                </div>
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                  <span style={{ color: theme.textSecondary, fontSize: isMobile ? "9px" : "11px", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Icon name="Star" size="0.9em" color={theme.primary} /> {t("dashboard.loyaltyRate")}
                  </span>
                  <span style={{ color: theme.primary, fontWeight: "bold", fontSize: isMobile ? "9px" : "11px" }}>{stats.totalClients > 0 ? ((stats.totalClients - (stats.pendingOrders || 0)) / stats.totalClients * 100).toFixed(1) : 0}%</span>
                </div>
                <div style={{ background: theme.surfaceHover, borderRadius: "8px", height: "4px", overflow: "hidden" }}>
                  <div style={{ width: `${Math.min(((stats.totalClients - (stats.pendingOrders || 0)) / (stats.totalClients || 1)) * 100, 100)}%`, background: `linear-gradient(90deg, ${theme.primary}, ${theme.secondary})`, height: "4px", borderRadius: "8px", transition: "width 0.5s" }}></div>
                </div>
              </div>
            </div>
          </div>

          {/* Actions rapides */}
          <div style={{ background: theme.surface, borderRadius: responsive.cardRadius, padding: responsive.cardPadding, border: `1px solid ${theme.border}`, marginBottom: responsive.sectionMargin }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "6px" }}>
              <h3 style={{ color: theme.text, fontSize: isMobile ? "13px" : "14px", display: "flex", alignItems: "center", gap: "6px" }}>
                <Icon name="Zap" size="1em" color="#f59e0b" /> {t("dashboard.quickActions")}
              </h3>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, 1fr)" : `repeat(auto-fill, minmax(${isMobile ? "140px" : "170px"}, 1fr))`, gap: "8px" }}>
              {quickActions.map((action, idx) => (
                <div key={action.label} onClick={() => router.push(action.path)} className="action-item" style={{ background: action.bgColor, padding: isMobile ? "8px" : "10px", display: "flex", alignItems: "center", gap: "8px", borderLeft: `3px solid ${action.color}`, transition: "all 0.25s ease", WebkitTapHighlightColor: "transparent" }} onMouseEnter={() => setHoveredAction(idx)} onMouseLeave={() => setHoveredAction(null)}>
                  <div style={{ width: isMobile ? "28px" : "30px", height: isMobile ? "28px" : "30px", display: "flex", alignItems: "center", justifyContent: "center", background: `${action.color}20`, borderRadius: "8px", transition: "transform 0.2s", transform: hoveredAction === idx ? "scale(1.1)" : "scale(1)" }}>
                    <Icon name={action.icon} size={isMobile ? "16px" : "18px"} color={action.color} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ color: theme.text, fontSize: isMobile ? "11px" : "12px", fontWeight: "500" }}>{action.label}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Activités récentes */}
          <div onClick={() => router.push("/dashboard/documents")} role="link" style={{ cursor: "pointer", background: theme.surface, borderRadius: responsive.cardRadius, padding: responsive.cardPadding, border: `1px solid ${theme.border}` }}>
            <h3 style={{ color: theme.text, fontSize: isMobile ? "13px" : "14px", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
              <Icon name="Activity" size="1em" color={theme.primary} /> {t("dashboard.recentActivities")}
            </h3>
            {recentActivities.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                {recentActivities.slice(0, isMobile ? 5 : 8).map((activity, idx) => {
                  const typeLabel = activity.type === "order"
                    ? (language === 'fr' ? "Commande" : language === 'es' ? "Pedido" : "Order")
                    : (language === 'fr' ? "Facture" : language === 'es' ? "Factura" : "Invoice");
                  const typeIcon: keyof typeof Icons = activity.type === "order" ? "ClipboardList" : "Receipt";
                  const typeColor = activity.type === "order" ? "#f59e0b" : theme.primary;
                  return (
                    <div key={idx} className="activity-item" style={{ display: "flex", alignItems: "center", gap: isMobile ? "8px" : "12px", padding: isMobile ? "8px" : "10px", background: theme.surfaceHover, borderRadius: "10px", borderLeft: `3px solid ${typeColor}`, animation: `slideIn 0.3s ease ${idx * 0.05}s`, transition: "all 0.25s ease", WebkitTapHighlightColor: "transparent" }} onMouseEnter={() => setHoveredActivity(idx)} onMouseLeave={() => setHoveredActivity(null)} onClick={(e) => { e.stopPropagation(); router.push(activity.type === "order" ? "/dashboard/orders" : "/dashboard/documents"); }}>
                      <div style={{ width: isMobile ? "28px" : "30px", height: isMobile ? "28px" : "30px", display: "flex", alignItems: "center", justifyContent: "center", background: `${typeColor}20`, borderRadius: "8px", transition: "transform 0.2s", transform: hoveredActivity === idx ? "scale(1.1)" : "scale(1)" }}>
                        <Icon name={typeIcon} size={isMobile ? "16px" : "18px"} color={typeColor} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ color: theme.text, fontSize: isMobile ? "11px" : "12px", fontWeight: "500" }}>{typeLabel} #{activity.data.id}</div>
                        <div style={{ color: theme.textSecondary, fontSize: isMobile ? "8px" : "10px", marginTop: "2px" }}>{formatDateTime(activity.date)}</div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", transition: "transform 0.2s", transform: hoveredActivity === idx ? "translateX(5px)" : "translateX(0)", color: typeColor }}>
                        <Icon name="ArrowRight" size={isMobile ? "14px" : "16px"} color={typeColor} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : <p style={{ textAlign: "center", padding: "30px", color: theme.textSecondary, fontSize: isMobile ? "11px" : "12px" }}>{t("dashboard.recentActivitiesEmpty")}</p>}
          </div>

          {/* Footer */}
          <div style={{ marginTop: responsive.sectionMargin, textAlign: "center", padding: isMobile ? "12px" : "10px", borderTop: `1px solid ${theme.border}`, fontSize: isMobile ? "8px" : "10px", color: theme.textSecondary, display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", flexWrap: "wrap" }}>
            <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <Icon name="Clock" size="0.9em" /> {t("common.lastUpdate") || "Dernière mise à jour"}: {refreshTime}
            </span>
          </div>
          </>)}
        </div>
      </div>
    </div>
  );
}