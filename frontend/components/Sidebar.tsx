"use client";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { Fragment, useState, useEffect, useRef, CSSProperties } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useDeviceHint } from "@/contexts/DeviceContext";
import { MODULES_CHANGED_EVENT, SESSION_CLEARED_EVENT, clearSession, isPlatformAdmin } from "@/lib/session";
import { moduleLabel } from "@/lib/sectorLabels";
import { SECTORS } from "@/lib/catalog";
import { prefetchRouteData } from "@/lib/routeData";
import { useCompanyProfile } from "@/lib/company-profile";
import { activePageKey, findModuleMenu, moduleMenuById, pickLabel, visiblePages, type ModulePage } from "@/lib/moduleNav";
import { getToken } from "@/lib/token";

// ─── SVG Icon Library ─────────────────────────────────────────────────────────
const Icon = ({ d, children }: { d?: string; children?: React.ReactNode }) => (
  <svg
    width="16" height="16" viewBox="0 0 24 24"
    fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"
    style={{ flexShrink: 0 }}
  >
    {d ? <path d={d} /> : children}
  </svg>
);

const EXTRA_LABELS: Record<string, Record<string, string>> = {
  "common.pos": { fr: "Caisse rapide", en: "Quick checkout", es: "Caja rápida" },
  "common.objectives": { fr: "Objectifs", en: "Goals", es: "Objetivos" },
  "common.appointments": { fr: "Rendez-vous", en: "Appointments", es: "Citas" },
  "common.projects": { fr: "Projets", en: "Projects", es: "Proyectos" },
  "common.more": { fr: "Plus", en: "More", es: "Más" },
  "common.menu": { fr: "Menu", en: "Menu", es: "Menú" },
  "nav.documents": { fr: "Factures & devis", en: "Invoices & quotes", es: "Facturas y presupuestos" },
  "nav.accounting": { fr: "Comptabilité", en: "Accounting", es: "Contabilidad" },
  "nav.businessReports": { fr: "Rapports de gestion", en: "Management reports", es: "Informes de gestión" },
  "nav.posSessions": { fr: "Sessions de caisse", en: "Cash sessions", es: "Sesiones de caja" },
  "nav.modules": { fr: "Modules et secteur", en: "Modules and sector", es: "Módulos y sector" },
  "nav.guides": { fr: "Guides et aide", en: "Guides & help", es: "Guías y ayuda" },
  "nav.suggestions": { fr: "Suggestions secteur", en: "Sector suggestions", es: "Sugerencias del sector" },
  // Menu d'un module à plusieurs pages (voir lib/moduleNav.ts)
  "nav.allModules": { fr: "Tous les modules", en: "All modules", es: "Todos los módulos" },
  "nav.pages": { fr: "Pages", en: "Pages", es: "Páginas" },
  "nav.pageCount": { fr: "{n} pages", en: "{n} pages", es: "{n} páginas" },
  // Espace de l'administrateur de la plateforme
  "admin.overview": { fr: "Tableau de bord", en: "Overview", es: "Panel" },
  "admin.accounts": { fr: "Comptes clients", en: "Customer accounts", es: "Cuentas de clientes" },
  "admin.sectors": { fr: "Secteurs et suggestions", en: "Sectors and suggestions", es: "Sectores y sugerencias" },
  "admin.platformSettings": { fr: "Réglages de la plateforme", en: "Platform settings", es: "Ajustes de la plataforma" },
  "admin.audit": { fr: "Journal d’activité", en: "Activity log", es: "Registro de actividad" },
  "admin.legacyClients": { fr: "Création et démonstration", en: "Creation and demo data", es: "Creación y demostración" },
  // Titres des sections de la barre latérale
  "nav.sector": { fr: "Mon métier", en: "My sector", es: "Mi sector" },
  "nav.groups.sector": { fr: "Votre métier", en: "Your sector", es: "Su sector" },
  "nav.groups.commercial": { fr: "Commercial", en: "Sales & CRM", es: "Comercial" },
  "nav.groups.procurement": { fr: "Approvisionnement", en: "Procurement", es: "Aprovisionamiento" },
  "nav.groups.inventory": { fr: "Stock & livraison", en: "Inventory & delivery", es: "Inventario y entregas" },
  "nav.groups.finance": { fr: "Finance & RH", en: "Finance & HR", es: "Finanzas y RR. HH." },
  "nav.groups.insights": { fr: "Pilotage", en: "Insights", es: "Análisis" },
  "nav.groups.account": { fr: "Compte", en: "Account", es: "Cuenta" },
};

export const ICONS: Record<string, React.ReactElement> = {
  dashboard: (
    <Icon>
      <rect x="3" y="3" width="7" height="7" rx="1.5"/>
      <rect x="14" y="3" width="7" height="7" rx="1.5"/>
      <rect x="3" y="14" width="7" height="7" rx="1.5"/>
      <rect x="14" y="14" width="7" height="7" rx="1.5"/>
    </Icon>
  ),
  products: (
    <Icon>
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
      <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
      <line x1="12" y1="22.08" x2="12" y2="12"/>
    </Icon>
  ),
  categories: (
    <Icon>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
      <line x1="9" y1="9" x2="15" y2="9"/><line x1="9" y1="13" x2="12" y2="13"/>
    </Icon>
  ),
  stock: (
    <Icon>
      <line x1="18" y1="20" x2="18" y2="10"/>
      <line x1="12" y1="20" x2="12" y2="4"/>
      <line x1="6" y1="20" x2="6" y2="14"/>
      <line x1="2" y1="20" x2="22" y2="20"/>
    </Icon>
  ),
  pos: (
    <Icon>
      <rect x="4" y="2" width="16" height="20" rx="2"/>
      <rect x="8" y="6" width="8" height="4" rx="1"/>
      <line x1="8" y1="14" x2="8.01" y2="14"/><line x1="12" y1="14" x2="12.01" y2="14"/><line x1="16" y1="14" x2="16.01" y2="14"/>
      <line x1="8" y1="18" x2="8.01" y2="18"/><line x1="12" y1="18" x2="16" y2="18"/>
    </Icon>
  ),
  objectives: (
    <Icon>
      <circle cx="12" cy="12" r="10"/>
      <circle cx="12" cy="12" r="6"/>
      <circle cx="12" cy="12" r="2"/>
    </Icon>
  ),
  sales: (
    <Icon>
      <line x1="12" y1="1" x2="12" y2="23"/>
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
    </Icon>
  ),
  purchases: (
    <Icon>
      <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
      <line x1="3" y1="6" x2="21" y2="6"/>
      <path d="M16 10a4 4 0 0 1-8 0"/>
    </Icon>
  ),
  orders: (
    <Icon>
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/>
      <rect x="9" y="3" width="6" height="4" rx="1"/>
      <line x1="9" y1="12" x2="15" y2="12"/>
      <line x1="9" y1="16" x2="13" y2="16"/>
    </Icon>
  ),
  clients: (
    <Icon>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
      <circle cx="9" cy="7" r="4"/>
      <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
      <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </Icon>
  ),
  suppliers: (
    <Icon>
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
      <polyline points="9 22 9 12 15 12 15 22"/>
    </Icon>
  ),
  invoices: (
    <Icon>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="16" y1="13" x2="8" y2="13"/>
      <line x1="16" y1="17" x2="8" y2="17"/>
      <line x1="10" y1="9" x2="8" y2="9"/>
    </Icon>
  ),
  hr: (
    <Icon>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
      <circle cx="12" cy="7" r="4"/>
      <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </Icon>
  ),
  finance: (
    <Icon>
      <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/>
      <line x1="1" y1="10" x2="23" y2="10"/>
    </Icon>
  ),
  logistics: (
    <Icon>
      <rect x="1" y="3" width="15" height="13" rx="1"/>
      <path d="M16 8h4l3 5v3h-7V8z"/>
      <circle cx="5.5" cy="18.5" r="2.5"/>
      <circle cx="18.5" cy="18.5" r="2.5"/>
    </Icon>
  ),
  appointments: (
    <Icon>
      <rect x="3" y="4.5" width="18" height="17" rx="2"/>
      <line x1="16" y1="2.5" x2="16" y2="6.5"/><line x1="8" y1="2.5" x2="8" y2="6.5"/>
      <line x1="3" y1="10" x2="21" y2="10"/>
      <polyline points="9 15.5 11.2 17.7 15.2 13.5"/>
    </Icon>
  ),
  projects: (
    <Icon>
      <rect x="3" y="4" width="5" height="16" rx="1.2"/>
      <rect x="9.5" y="4" width="5" height="10.5" rx="1.2"/>
      <rect x="16" y="4" width="5" height="13.5" rx="1.2"/>
    </Icon>
  ),
  ai: (
    <Icon>
      <path d="M12 2a2 2 0 0 1 2 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 0 1 7 7h1a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1H2a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h1a7 7 0 0 1 7-7h1V5.73c-.6-.34-1-.99-1-1.73a2 2 0 0 1 2-2z"/>
      <circle cx="9" cy="14" r="1" fill="currentColor" stroke="none"/>
      <circle cx="15" cy="14" r="1" fill="currentColor" stroke="none"/>
    </Icon>
  ),
  reports: (
    <Icon>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="8" y1="13" x2="16" y2="13"/>
      <line x1="8" y1="17" x2="12" y2="17"/>
    </Icon>
  ),
  analytics: (
    <Icon>
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
    </Icon>
  ),
  profile: (
    <Icon>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
      <circle cx="12" cy="7" r="4"/>
    </Icon>
  ),
  settings: (
    <Icon>
      <circle cx="12" cy="12" r="3"/>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
    </Icon>
  ),
  guides: (
    <Icon>
      <circle cx="12" cy="12" r="10"/>
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
      <line x1="12" y1="17" x2="12.01" y2="17"/>
    </Icon>
  ),
  adminClients: (
    <Icon>
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
    </Icon>
  ),
  adminModules: (
    <Icon>
      <rect x="3" y="3" width="7" height="7" rx="1"/>
      <rect x="14" y="3" width="7" height="7" rx="1"/>
      <rect x="3" y="14" width="7" height="7" rx="1"/>
      <path d="M17.5 14v7M14 17.5h7"/>
    </Icon>
  ),
  shipments: (
    <Icon>
      <rect x="9" y="11" width="14" height="10" rx="1"/>
      <path d="M5 17H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v3"/>
      <circle cx="12" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
    </Icon>
  ),
  menu: (
    <Icon d="M3 12h18M3 6h18M3 18h18"/>
  ),
  close: (
    <Icon d="M18 6L6 18M6 6l12 12"/>
  ),
  logout: (
    <Icon>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
      <polyline points="16 17 21 12 16 7"/>
      <line x1="21" y1="12" x2="9" y2="12"/>
    </Icon>
  ),
  chevron: (
    <svg
      width="14" height="14" viewBox="0 0 24 24"
      fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      style={{ flexShrink: 0 }}
    >
      <polyline points="6 9 12 15 18 9"/>
    </svg>
  ),
  chevronRight: (
    <svg
      width="14" height="14" viewBox="0 0 24 24"
      fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      style={{ flexShrink: 0 }}
    >
      <polyline points="9 18 15 12 9 6"/>
    </svg>
  ),
  back: (
    <Icon d="M19 12H5M12 19l-7-7 7-7"/>
  ),
  list: (
    <Icon d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>
  ),
};

// Icônes des pages d'un module (clé `icon` dans lib/moduleNav.ts).
const PAGE_ICONS: Record<string, React.ReactElement> = {
  overview: ICONS.dashboard,
  levels: ICONS.stock,
  warehouse: ICONS.suppliers,
  users: ICONS.clients,
  user: ICONS.profile,
  package: ICONS.products,
  truck: ICONS.logistics,
  delivery: ICONS.logistics,
  order: ICONS.orders,
  invoice: ICONS.invoices,
  sales: ICONS.sales,
  target: ICONS.objectives,
  activity: ICONS.analytics,
  sliders: (
    <Icon d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>
  ),
  quote: (
    <Icon>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <path d="M9 17l1-3 5-5 2 2-5 5z"/>
    </Icon>
  ),
  fileText: (
    <Icon>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
    </Icon>
  ),
  creditNote: (
    <Icon>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="9" y1="15" x2="15" y2="15"/>
    </Icon>
  ),
  receipt: (
    <Icon>
      <path d="M22 12h-6l-2 3h-4l-2-3H2"/>
      <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>
    </Icon>
  ),
  journal: (
    <Icon>
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
    </Icon>
  ),
  receivables: (
    <Icon>
      <circle cx="12" cy="12" r="10"/>
      <polyline points="8 12 12 16 16 12"/><line x1="12" y1="8" x2="12" y2="16"/>
    </Icon>
  ),
  payables: (
    <Icon>
      <circle cx="12" cy="12" r="10"/>
      <polyline points="16 12 12 8 8 12"/><line x1="12" y1="16" x2="12" y2="8"/>
    </Icon>
  ),
  profileCard: (
    <Icon>
      <rect x="2" y="5" width="20" height="14" rx="2"/>
      <circle cx="8" cy="11" r="2"/>
      <path d="M5 16c.6-1.4 1.7-2 3-2s2.4.6 3 2"/>
      <line x1="14" y1="10" x2="19" y2="10"/><line x1="14" y1="14" x2="18" y2="14"/>
    </Icon>
  ),
  bell: (
    <Icon>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
      <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
    </Icon>
  ),
  tag: (
    <Icon>
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
      <line x1="7" y1="7" x2="7.01" y2="7"/>
    </Icon>
  ),
  movements: (
    <Icon d="M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3"/>
  ),
  calendar: (
    <Icon>
      <rect x="3" y="4.5" width="18" height="17" rx="2"/>
      <line x1="16" y1="2.5" x2="16" y2="6.5"/><line x1="8" y1="2.5" x2="8" y2="6.5"/>
      <line x1="3" y1="10" x2="21" y2="10"/>
    </Icon>
  ),
  count: (
    <Icon>
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/>
      <rect x="9" y="3" width="6" height="4" rx="1"/>
      <polyline points="9 14 11 16 15 12"/>
    </Icon>
  ),
  alert: (
    <Icon>
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
      <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
    </Icon>
  ),
  rotation: (
    <Icon d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
  ),
  pie: (
    <Icon>
      <path d="M21.21 15.89A10 10 0 1 1 8 2.83"/>
      <path d="M22 12A10 10 0 0 0 12 2v10z"/>
    </Icon>
  ),
  chart: (
    <Icon d="M12 20V10M18 20V4M6 20v-4"/>
  ),
  layers: (
    <Icon d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
  ),
  trendingDown: (
    <Icon d="M23 18l-9.5-9.5-5 5L1 6M17 18h6v-6"/>
  ),
  trendingUp: (
    <Icon d="M23 6l-9.5 9.5-5-5L1 18M17 6h6v6"/>
  ),
  percent: (
    <Icon>
      <line x1="19" y1="5" x2="5" y2="19"/>
      <circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>
    </Icon>
  ),
  scale: (
    <Icon d="M12 3v18M7 21h10M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"/>
  ),
  bank: (
    <Icon d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 14v3M12 14v3M16 14v3"/>
  ),
  payslip: (
    <Icon>
      <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1-2-1z"/>
      <line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="12" y2="17"/>
    </Icon>
  ),
  folder: (
    <Icon d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
  ),
  globe: (
    <Icon>
      <circle cx="12" cy="12" r="10"/>
      <line x1="2" y1="12" x2="22" y2="12"/>
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
    </Icon>
  ),
  briefcase: (
    <Icon>
      <rect x="2" y="7" width="20" height="14" rx="2"/>
      <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
    </Icon>
  ),
  chat: (
    <Icon d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
  ),
  bulb: (
    <Icon d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.74V17h8v-2.26A7 7 0 0 0 12 2z"/>
  ),
  shield: (
    <Icon d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  ),
  clock: (
    <Icon>
      <circle cx="12" cy="12" r="10"/>
      <polyline points="12 6 12 12 16 14"/>
    </Icon>
  ),
  building: (
    <Icon d="M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M9 17h1M14 17h1"/>
  ),
};

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  companyName?: string;
  phone?: string;
  modules?: Record<string, boolean>;
  /** Secteur d'activité de la société : il donne leur nom à certains modules (« Réservations », « Chantiers »…). */
  sector?: string | null;
}

interface ThemeColors {
  background: string;
  surface: string;
  primary: string;
  textSecondary: string;
  navText?: string;
  text?: string;
  border: string;
  gradient: string;
  mode?: "light" | "dark";
}

// `gate` : module du compte qui autorise l'entrée (par défaut, son propre id).
// `also` : autres chemins qui allument l'entrée (sous-pages d'un même module).
export interface NavItem {
  id: string;
  gate?: string;
  path: string;
  label: string;
  iconKey: string;
  also?: string[];
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

// ─── Sections de la barre latérale ────────────────────────────────────────────
// Chaque section liste les identifiants des modules (voir `allModules`) dans l'ordre d'affichage.
// Pour déplacer un module, déplacez simplement son identifiant d'une section à l'autre.
// Un module qui n'apparaît dans aucune section s'affiche en haut, hors section (ex. le tableau de bord).
// Une section dont aucun module n'est actif pour le compte n'est pas affichée.
const NAV_GROUPS: Array<{ id: string; label: string; items: string[] }> = [
  { id: "sector",      label: "nav.groups.sector",      items: ["sector"] },
  { id: "commercial",  label: "nav.groups.commercial",  items: ["sales", "orders", "documents", "clients", "appointments", "pos", "pos-sessions"] },
  { id: "procurement", label: "nav.groups.procurement", items: ["purchases", "suppliers"] },
  { id: "inventory",   label: "nav.groups.inventory",   items: ["products", "suggestions", "categories", "stock", "logistics"] },
  { id: "finance",     label: "nav.groups.finance",     items: ["finance", "accounting", "hr"] },
  { id: "insights",    label: "nav.groups.insights",    items: ["projects", "reports", "business-reports", "analytics", "objectives", "ai"] },
  { id: "account",     label: "nav.groups.account",     items: ["profile", "modules", "guides", "settings"] },
];

/** Répartit les entrées visibles : d'abord celles hors section, puis les sections non vides. */
export function buildSections(items: NavItem[]): { top: NavItem[]; groups: NavGroup[] } {
  const byId = new Map(items.map((m) => [m.id, m] as const));
  const placed = new Set<string>();
  const groups: NavGroup[] = [];
  for (const g of NAV_GROUPS) {
    const groupItems: NavItem[] = [];
    for (const id of g.items) {
      const item = byId.get(id);
      if (item && !placed.has(id)) { groupItems.push(item); placed.add(id); }
    }
    if (groupItems.length > 0) groups.push({ id: g.id, label: g.label, items: groupItems });
  }
  return { top: items.filter((m) => !placed.has(m.id)), groups };
}

const FONT_STACK = "var(--font-poppins), -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
const BRAND_FONT = "var(--font-orbitron), var(--font-poppins), 'Arial Black', sans-serif";
/** Taille du logo en haut de la barre latérale, en px (le logo source fait 256×214 : il reste net en haute densité). */
const SIDEBAR_LOGO_W = 41;
const SIDEBAR_LOGO_H = 34;

// Sections ouvertes. Au chargement, TOUTES les sections sont repliées, y compris celle de la page ouverte : elle ne s'ouvre jamais
// d'elle-même (un point à côté de son titre dit où l'on est). Ce que l'utilisateur ouvre ou ferme est conservé pendant la navigation,
// puis l'état initial revient au rechargement.
const DEFAULT_OPEN_GROUPS: Record<string, boolean> = {};
let sidebarOpenGroups: Record<string, boolean> = { ...DEFAULT_OPEN_GROUPS };

let sidebarCachedUser: User | null = null;
let sidebarCachedModules: Record<string, boolean> | null = null;
let modulesRefreshed = false;

// L'accueil sur ordinateur (grille des modules, components/dashboard/ModuleLauncher.tsx) montre les mêmes modules que
// cette barre : il lit le profil et les modules gardés ici et se remet à jour quand ils changent.
const navCacheListeners = new Set<() => void>();
function emitNavCache() { navCacheListeners.forEach((listener) => listener()); }
export function subscribeNavCache(listener: () => void): () => void {
  navCacheListeners.add(listener);
  return () => { navCacheListeners.delete(listener); };
}
export function getCachedUser(): User | null { return sidebarCachedUser; }

if (typeof window !== "undefined") {
  // Connexion ou déconnexion faite ailleurs (page de connexion, profil, paramètres…) : on oublie le compte précédent,
  // sinon le compte suivant voyait les modules de l'autre dans la barre latérale.
  window.addEventListener(SESSION_CLEARED_EVENT, () => {
    sidebarCachedUser = null;
    sidebarCachedModules = null;
    modulesRefreshed = false;
    sidebarOpenGroups = { ...DEFAULT_OPEN_GROUPS };
    emitNavCache();
  });
}

const MODULES_STORAGE_KEY = "sidebar_modules";
function readStoredModules(userId?: string | number): Record<string, boolean> | null {
  try {
    const raw = localStorage.getItem(MODULES_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || String(parsed.userId) !== String(userId) || typeof parsed.modules !== "object") return null;
    return parsed.modules;
  } catch { return null; }
}
function storeModules(userId: string | number, modules: Record<string, boolean>) {
  try { localStorage.setItem(MODULES_STORAGE_KEY, JSON.stringify({ userId, modules })); } catch { /* ignoré */ }
}


// Entrées du menu principal d'un client (leur répartition en sections : NAV_GROUPS).
// Exportées pour la recherche (Ctrl K, components/GlobalSearch.tsx), qui propose aussi d'aller directement à une page.
export const CLIENT_MODULES: NavItem[] = [
  { id: "dashboard",  path: "/dashboard",            label: "common.dashboard",  iconKey: "dashboard" },
  // Bloc « métier » du tableau de bord unique (« Inovexa ERP Industrie »…) et pages des modules métier du secteur : toujours ouverts,
  // comme le tableau de bord. Le tableau de bord du secteur n'existe plus à part : l'entrée mène à son bloc, et reste allumée sur les
  // pages des modules métier (/dashboard/sector/<module>).
  { id: "sector",     gate: "dashboard", path: "/dashboard#metier", label: "nav.sector", iconKey: "objectives", also: ["/dashboard/sector"] },
  { id: "products",   path: "/dashboard/products",   label: "common.products",   iconKey: "products" },
  { id: "suggestions", gate: "products", path: "/dashboard/products/suggestions", label: "nav.suggestions", iconKey: "objectives" },
  { id: "categories", path: "/dashboard/categories", label: "common.categories", iconKey: "categories" },
  { id: "stock",      path: "/dashboard/stock",      label: "common.stock",      iconKey: "stock" },
  { id: "sales",      path: "/dashboard/sales",      label: "common.sales",      iconKey: "sales" },
  { id: "purchases",  path: "/dashboard/purchases",  label: "common.purchases",  iconKey: "purchases" },
  { id: "pos",        path: "/dashboard/pos",        label: "common.pos",        iconKey: "pos" },
  { id: "pos-sessions", gate: "pos", path: "/dashboard/pos/sessions", label: "nav.posSessions", iconKey: "pos" },
  { id: "orders",     path: "/dashboard/orders",     label: "common.orders",     iconKey: "orders" },
  { id: "clients",    path: "/dashboard/clients",    label: "common.clients",    iconKey: "clients", also: ["/dashboard/crm"] },
  { id: "suppliers",  path: "/dashboard/suppliers",  label: "common.suppliers",  iconKey: "suppliers" },
  { id: "documents",  gate: "invoices", path: "/dashboard/documents", label: "nav.documents", iconKey: "invoices" },
  { id: "hr",         path: "/dashboard/hr",         label: "common.hr",         iconKey: "hr" },
  { id: "finance",    path: "/dashboard/finance",    label: "common.finance",    iconKey: "finance" },
  { id: "accounting", gate: "finance", path: "/dashboard/accounting", label: "nav.accounting", iconKey: "finance" },
  { id: "logistics",  path: "/dashboard/logistics",  label: "common.logistics",  iconKey: "logistics" },
  { id: "appointments", path: "/dashboard/appointments", label: "common.appointments", iconKey: "appointments" },
  { id: "projects",   path: "/dashboard/projects",   label: "common.projects",   iconKey: "projects" },
  { id: "ai",         path: "/dashboard/ai",         label: "common.ai",         iconKey: "ai" },
  { id: "reports",    path: "/dashboard/reports",    label: "common.reports",    iconKey: "reports" },
  { id: "business-reports", gate: "reports", path: "/dashboard/reports/business", label: "nav.businessReports", iconKey: "reports" },
  { id: "analytics",  path: "/dashboard/analytics",  label: "common.analytics",  iconKey: "analytics" },
  { id: "objectives", path: "/dashboard/objectives", label: "common.objectives", iconKey: "objectives" },
  { id: "profile",    path: "/dashboard/profile",    label: "common.profile",    iconKey: "profile" },
  { id: "modules",    gate: "profile", path: "/dashboard/modules", label: "nav.modules", iconKey: "adminModules" },
  // Guides pas à pas et visite guidée : toujours ouverts (comme le tableau de bord).
  { id: "guides",     gate: "dashboard", path: "/dashboard/guides", label: "nav.guides", iconKey: "guides" },
  { id: "settings",   path: "/dashboard/settings",   label: "common.settings",   iconKey: "settings", also: ["/dashboard/company"] },
];

const CORE_MODULES = ["dashboard", "profile", "settings"];
/** Le module est-il activé pour le compte ? Modules encore inconnus : tout est affiché. */
export function isModuleEnabled(modules: Record<string, boolean> | null | undefined, id: string): boolean {
  if (CORE_MODULES.includes(id)) return true;
  if (!modules || Object.keys(modules).length === 0) return true;
  if (id === "objectives") return modules.objectives !== false;
  if (id === "pos") return modules.pos !== undefined ? modules.pos === true : (modules.sales === true || modules.purchases === true);
  return modules[id] === true;
}

/** Entrées du menu d'un client réparties en sections, selon les modules de son compte (même règle que la barre latérale). */
export function clientSections(modules: Record<string, boolean> | null | undefined): { top: NavItem[]; groups: NavGroup[] } {
  return buildSections(CLIENT_MODULES.filter((m) => isModuleEnabled(modules, m.gate ?? m.id)));
}

/** Libellé d'une entrée du menu dans la langue de l'interface. */
export function navLabel(key: string, language: string, t: (key: string) => string, sector?: string | null): string {
  // Rendez-vous et Projets portent le nom du métier : « Réservations » au restaurant, « Chantiers » dans le bâtiment…
  const bySector = key === "common.appointments" ? moduleLabel("appointments", sector, language) : key === "common.projects" ? moduleLabel("projects", sector, language) : null;
  if (bySector) return bySector;
  // Entrée « métier » : porte le nom du secteur (« Industrie et fabrication »…).
  if (key === "nav.sector") {
    const own = SECTORS.find((x) => x.code === sector);
    if (own) return own.name[language as "fr" | "en" | "es"] || own.name.fr;
  }
  if (EXTRA_LABELS[key]) return EXTRA_LABELS[key][language] || EXTRA_LABELS[key].fr;
  try {
    const v = t(key);
    return v === key ? key.split(".").pop() ?? key : v;
  } catch {
    return key.split(".").pop() ?? key;
  }
}

export function getCachedModules(): Record<string, boolean> | null {
  return sidebarCachedModules;
}

/**
 * Groupe du tiroir « Plus » (téléphone). Ce composant n'existe que tant que le tiroir est ouvert : il repart donc REPLIÉ à chaque ouverture,
 * sans état à remettre à zéro. Le groupe qui contient la page ouverte reste fermé lui aussi ; un point à côté de son titre le désigne.
 */
function MobileMoreGroup({ id, label, hasActive, buttonStyle, dotStyle, children }: {
  id: string; label: string; hasActive: boolean; buttonStyle: CSSProperties; dotStyle: CSSProperties; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const headerId = `ix-m-group-${id}-title`;
  const bodyId = `ix-m-group-${id}`;
  return (
    <div>
      <button
        type="button"
        id={headerId}
        className="ix-nav-group-btn"
        aria-expanded={open}
        aria-controls={bodyId}
        aria-current={!open && hasActive ? "true" : undefined}
        onClick={() => setOpen((value) => !value)}
        style={buttonStyle}
      >
        <span style={{ flex: 1, minWidth: 0 }}>{label}</span>
        {!open && hasActive ? <span aria-hidden="true" style={dotStyle} /> : null}
        <span aria-hidden="true" style={{ display: "flex", flexShrink: 0, opacity: 0.75, transition: "transform 0.2s ease", transform: open ? "rotate(0deg)" : "rotate(-90deg)" }}>
          {ICONS.chevron}
        </span>
      </button>
      <div id={bodyId} role="group" aria-labelledby={headerId} hidden={!open}>
        {children}
      </div>
    </div>
  );
}

export default function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const { t, language } = useLanguage();
  const { theme, themeId } = useTheme();

  const [user, setUser] = useState<User | null>(sidebarCachedUser);
  const [userModules, setUserModules] = useState<Record<string, boolean> | null>(sidebarCachedModules);
  const [loading, setLoading] = useState(sidebarCachedModules === null);
  const [navigationError, setNavigationError] = useState<string | null>(null);
  const [localTheme, setLocalTheme] = useState<ThemeColors | null>(theme);
  const [mounted, setMounted] = useState(false);
  const isMobileHint = useDeviceHint();
  const [isMobile, setIsMobile] = useState(isMobileHint);
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const prefetched = useRef<Set<string>>(new Set());
  const hoverTimer = useRef<number | null>(null);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => sidebarOpenGroups);
  // « Tous les modules » cliqué dans le menu d'un module : adresse de la page où on l'a cliqué.
  // Le menu principal reste affiché sur cette page ; la page suivante rouvre le menu de son module.
  const [allModulesAt, setAllModulesAt] = useState<string | null>(null);
  // Page cliquée pas encore affichée : le menu l'allume tout de suite (retour immédiat au clic).
  // Valable tant que l'adresse est celle du départ ; abandonnée au bout de 8 s si la page n'arrive pas.
  const [pendingNav, setPendingNav] = useState<{ from: string; to: string } | null>(null);
  // Pages réservées à une fonction locale (paie : Tunisie uniquement).
  const { features } = useCompanyProfile();

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => { setLocalTheme(theme); }, [theme, themeId]);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    if (mobileMoreOpen) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "";
    // Volet ouvert : le bouton flottant de l'assistant IA se cache (il couvrait les dernières entrées du volet).
    if (mobileMoreOpen) document.body.dataset.mobileMenu = "open";
    else delete document.body.dataset.mobileMenu;
    return () => { document.body.style.overflow = ""; delete document.body.dataset.mobileMenu; };
  }, [mobileMoreOpen]);

  // La page cliquée n'est jamais arrivée (réseau coupé…) : le menu revient à la page affichée.
  useEffect(() => {
    if (!pendingNav) return;
    const id = window.setTimeout(() => setPendingNav(null), 8000);
    return () => window.clearTimeout(id);
  }, [pendingNav]);

  const normalizeModules = (data: any): Record<string, boolean> | null => {
    if (!data) return null;
    if (Array.isArray(data)) {
      const m: Record<string, boolean> = {};
      data.forEach((id) => { m[String(id)] = true; });
      return m;
    }
    if (data.modules && typeof data.modules === "object") return data.modules;
    if (typeof data === "object") return data;
    return null;
  };

  useEffect(() => {
    const userData = localStorage.getItem("user");
    const token = getToken();
    if (userData) {
      try {
        const u = JSON.parse(userData);
        setUser(u); sidebarCachedUser = u;
        const known = sidebarCachedModules || normalizeModules(u.modules) || readStoredModules(u.id);
        if (known) { setUserModules(known); sidebarCachedModules = known; setLoading(false); }
        emitNavCache();
        if (u.id && token && !modulesRefreshed) { modulesRefreshed = true; fetchUserModules(u.id, token); }
        else setLoading(false);
      } catch { setLoading(false); }
    } else { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Le client vient de changer son secteur ou ses modules (Compte › Modules et secteur) : le menu suit tout de suite.
  useEffect(() => {
    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<{ modules?: Record<string, boolean>; sector?: string | null }>).detail;
      if (!detail?.modules) return;
      sidebarCachedModules = detail.modules;
      setUserModules(detail.modules);
      if (detail.sector !== undefined && sidebarCachedUser) {
        sidebarCachedUser = { ...sidebarCachedUser, sector: detail.sector };
        setUser(sidebarCachedUser);
      }
      emitNavCache();
    };
    window.addEventListener(MODULES_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(MODULES_CHANGED_EVENT, onChange);
  }, []);

  const fetchUserModules = async (userId: string, token: string) => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/users/${userId}/modules`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const mods = normalizeModules(await res.json());
        if (mods) { setUserModules(mods); sidebarCachedModules = mods; storeModules(userId, mods); emitNavCache(); }
      }
    } catch {}
    setLoading(false);
  };

  const isModuleActive = (id: string) => isModuleEnabled(userModules, id);

  const role = user?.role;

  const allModules = CLIENT_MODULES;

  const clientMenuItems = allModules.filter(m => isModuleActive(m.gate ?? m.id));

  const adminMenuItems: NavItem[] = [
    { id: "adminOverview", path: "/admin",          label: "admin.overview",         iconKey: "dashboard" },
    { id: "adminAccounts", path: "/admin/accounts", label: "admin.accounts",         iconKey: "adminClients" },
    { id: "adminSectors",  path: "/admin/sectors",  label: "admin.sectors",          iconKey: "categories" },
    { id: "adminSettings", path: "/admin/settings", label: "admin.platformSettings", iconKey: "adminModules" },
    { id: "adminAudit",    path: "/admin/audit",    label: "admin.audit",            iconKey: "reports" },
    { id: "profile",       path: "/dashboard/profile",  label: "common.profile",   iconKey: "profile" },
    { id: "settings",      path: "/dashboard/settings", label: "common.settings",  iconKey: "settings" },
  ];

  const transporteurMenuItems: NavItem[] = [
    { id: "shipments", path: "/transporteur/shipments", label: "logistics.shipments", iconKey: "shipments" },
    { id: "profile",   path: "/dashboard/profile",      label: "common.profile",      iconKey: "profile" },
    { id: "settings",  path: "/dashboard/settings",     label: "common.settings",     iconKey: "settings" },
  ];

  let roleMenuItems: NavItem[] = clientMenuItems;
  if (isPlatformAdmin(role)) roleMenuItems = adminMenuItems;
  if (role === "transporteur") roleMenuItems = transporteurMenuItems;

  const sections = buildSections(roleMenuItems);
  // Ordre d'affichage réel (sections comprises) : sert à la barre du bas mobile et au lien actif.
  const menuItems: NavItem[] = [...sections.top, ...sections.groups.flatMap((g) => g.items)];

  // Adresse que le menu considère ouverte : la page cliquée dès le clic, sinon la page affichée.
  const currentPath = pendingNav && pendingNav.from === pathname ? pendingNav.to : pathname;
  const pathMatches = (path: string) =>
    currentPath === path || (path !== "/dashboard" && path !== "/admin" && !!currentPath && currentPath.startsWith(path + "/"));
  // Le lien le plus précis gagne : /dashboard/hr/payroll n'allume pas aussi « Ressources humaines ».
  const isActivePath = (path: string, also?: string[]) =>
    (pathMatches(path) && !menuItems.some((m) => m.path.length > path.length && pathMatches(m.path))) ||
    !!also?.some((p) => pathMatches(p));

  const activeGroupId = sections.groups.find((g) => g.items.some((m) => isActivePath(m.path, m.also)))?.id ?? null;

  // Module ouvert qui a plusieurs pages (les anciens onglets, voir lib/moduleNav.ts) : la barre latérale
  // affiche ses pages au lieu de tous les modules. Le module doit être dans le menu du compte.
  const openModule = (() => {
    const menu = findModuleMenu(currentPath);
    if (!menu) return null;
    const entry = roleMenuItems.find((m) => m.id === menu.id);
    if (!entry) return null;
    const pages = visiblePages(menu, features);
    return pages.length > 1 ? { entry, pages } : null;
  })();
  const showModuleMenu = !!openModule && allModulesAt !== currentPath;
  // Flèche › du menu principal : le module ouvre son propre menu.
  const hasPages = (id: string) => {
    const menu = moduleMenuById(id);
    return !!menu && visiblePages(menu, features).length > 1;
  };

  // Aucune section ne s'ouvre d'elle-même : même celle de la page ouverte reste repliée (un point à côté de son titre la désigne).
  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      sidebarOpenGroups = next;
      return next;
    });
  };

  const prefetch = (path: string) => {
    if (path === pathname) return;
    prefetchRouteData(path);
    if (prefetched.current.has(path)) return;
    prefetched.current.add(path);
    try { router.prefetch(path, { kind: "full" } as unknown as Parameters<typeof router.prefetch>[1]); } catch { /* ignoré */ }
  };

  const hoverPrefetch = (path: string) => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => prefetch(path), 90);
  };
  const cancelHoverPrefetch = () => {
    if (hoverTimer.current) { window.clearTimeout(hoverTimer.current); hoverTimer.current = null; }
  };

  const onNavClick = (e: React.MouseEvent<HTMLAnchorElement>, _path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const token = getToken();
    if (!token) { e.preventDefault(); router.push("/auth/login"); return; }
    // Un module choisi dans le menu principal rouvre toujours son menu, même s'il mène à la page déjà ouverte.
    setAllModulesAt(null);
    // Retour immédiat : la page cliquée s'allume avant même d'être affichée. L'ancre d'une adresse (« /dashboard#metier ») ne change pas
    // de page : sans cela, l'entrée resterait allumée jusqu'à la fin du délai d'attente.
    const target = _path.split("#")[0];
    setPendingNav(target !== pathname ? { from: pathname, to: target } : null);
    if (isMobile) setMobileMoreOpen(false);
  };

  const handleNavigation = async (_path: string, _label: string) => {
    const token = getToken();
    if (!token) { router.push("/auth/login"); return; }
    try {
      router.push(_path);
      if (isMobile) setMobileMoreOpen(false);
      setTimeout(() => setNavigationError(null), 3000);
    } catch (e: any) {
      setNavigationError(`Erreur navigation: ${e.message}`);
    }
  };

  const logout = () => {
    if (confirm(t("common.logoutWarning") || "Confirmer la déconnexion ?")) {
      clearSession();
      router.push("/");
    }
  };

  const getLabel = (key: string) => navLabel(key, language, t, user?.sector);

  const defaultStyles: ThemeColors = {
    background: "#f3f4f6",
    surface: "#ffffff",
    primary: "#4f46e5",
    textSecondary: "#6b7280",
    navText: "#111827",
    text: "#111827",
    border: "#e5e7eb",
    gradient: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
    mode: "light",
  };

  const ct = localTheme || defaultStyles;
  const navText = ct.navText || ct.textSecondary;
  const groupText = ct.textSecondary;
  const brandText = ct.text || navText;
  const isDarkMode = ct.mode === "dark";
  const brandErpColor = isDarkMode ? "#C4B5FD" : "#6D28D9";

  const styles: Record<string, CSSProperties> = {
    mobileBottomNav: {
      position: "fixed",
      bottom: 0, left: 0, right: 0,
      background: `${ct.surface}f7`,
      backdropFilter: "blur(20px)",
      borderTop: `1px solid ${ct.primary}26`,
      borderRadius: "24px 24px 0 0",
      padding: "0px 8px",
      display: "flex",
      justifyContent: "space-around",
      alignItems: "center",
      zIndex: 1000,
      boxShadow: "0 -4px 24px rgba(0,0,0,0.35)",
      fontFamily: FONT_STACK,
    },
    mobileNavBtn: {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "3px",
      background: "transparent",
      border: "none",
      cursor: "pointer",
      // Cinq entrées se partagent la largeur de l'écran : peu de marge sur les côtés, pour que « Réglages de la plateforme » tienne sur deux lignes.
      padding: "6px 2px",
      minWidth: 0,
      borderRadius: "12px",
      flex: 1,
      transition: "all 0.2s ease",
      fontFamily: FONT_STACK,
    },
    mobileNavLabel: {
      fontSize: "11px",
      fontWeight: 400,
      letterSpacing: "0.01em",
      lineHeight: 1.15,
      textAlign: "center",
      overflowWrap: "break-word",
      // Deux lignes au plus : un libellé plus long est coupé à l'écran, son texte complet reste le nom accessible du lien.
      display: "-webkit-box",
      WebkitLineClamp: 2,
      WebkitBoxOrient: "vertical",
      overflow: "hidden",
      fontFamily: FONT_STACK,
    },
    mobileMoreOverlay: {
      position: "fixed",
      top: 0, left: 0, right: 0, bottom: 0,
      background: "rgba(15,23,42,0.5)",
      backdropFilter: "blur(6px)",
      zIndex: 1001,
    },
    mobileMoreDrawer: {
      position: "fixed",
      bottom: 0, left: 0, right: 0,
      background: `linear-gradient(180deg, ${ct.surface} 0%, ${ct.background} 100%)`,
      borderTop: `1px solid ${ct.primary}26`,
      borderRadius: "24px 24px 0 0",
      padding: "20px 16px 20px",
      zIndex: 1002,
      maxHeight: "75vh",
      overflowY: "auto",
      fontFamily: FONT_STACK,
    },
    mobileMoreHeader: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: "8px",
      paddingBottom: "4px",
    },
    mobileMoreTitle: {
      fontSize: "13px",
      fontWeight: 600,
      color: navText,
      letterSpacing: "0.06em",
      textTransform: "uppercase" as const,
      fontFamily: FONT_STACK,
    },
    mobileGroupTitle: {
      padding: "12px 14px 6px",
      fontSize: "11px",
      fontWeight: 600,
      letterSpacing: "0.08em",
      textTransform: "uppercase" as const,
      color: groupText,
      fontFamily: FONT_STACK,
    },
    // Titre d'un groupe du tiroir « Plus » : un bouton qui déplie le groupe (replié à chaque ouverture du tiroir).
    mobileGroupBtn: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      width: "100%",
      minHeight: "44px",
      padding: "10px 14px",
      background: "transparent",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      textAlign: "start" as const,
      fontSize: "12px",
      fontWeight: 600,
      letterSpacing: "0.08em",
      textTransform: "uppercase" as const,
      color: groupText,
      fontFamily: FONT_STACK,
    },
    overlay: {
      position: "fixed",
      top: 0, left: 0, right: 0, bottom: 0,
      background: "rgba(0,0,0,0.5)",
      backdropFilter: "blur(4px)",
      zIndex: 998,
    },
    sidebar: {
  width: "289px",
  background: ct.surface,
  position: "fixed",
  height: "100vh",
  overflowY: "auto",
  overflowX: "hidden",
  scrollbarWidth: "none",
  msOverflowStyle: "none",
  zIndex: 1000,
  top: 0,
  insetInlineStart: 0,
  display: "flex",
  flexDirection: "column",
  transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
  transform: "translateX(0)",
  fontFamily: FONT_STACK,
},

    /* Logo et nom alignés à gauche, à 16 px du bord (comme le séparateur), avec 16 px au-dessus et au-dessous jusqu'au séparateur. */
    header: { padding: "16px", flexShrink: 0 },
    logoWrapper: { display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" },
    logoImage: {
      width: `${SIDEBAR_LOGO_W}px`, height: `${SIDEBAR_LOGO_H}px`,
      display: "block", flexShrink: 0, objectFit: "contain",
      marginRight: "0px",
    },
    brandContainer: { flex: 1, minWidth: 0 },
    logoTitle: {
      fontFamily: BRAND_FONT,
      fontWeight: 900,
      fontSize: "clamp(14px, 2.3vh, 20px)",
      letterSpacing: "2px",
      color: brandText,
      whiteSpace: "nowrap",
      lineHeight: 1.05,
      margin: 0,
      WebkitTextStroke: "0.3px currentColor",
    },
    logoErp: {
      color: brandErpColor,
      fontSize: "0.7em",
      letterSpacing: "4px",
      fontWeight: 900,
      WebkitTextStroke: "0.3px currentColor",
    },
    logoRole: {
      fontSize: "10px",
      fontWeight: 500,
      letterSpacing: "0.04em",
      opacity: 1,
      marginTop: "1px",
      lineHeight: 1,
      display: "flex",
      alignItems: "center",
      gap: "5px",
      fontFamily: FONT_STACK,
    },

    headerDivider: {
      height: "1px",
      margin: "0px 16px 0",
      background: `${ct.primary}26`,
      border: "none",
      flexShrink: 0,
    },

    nav: { padding: "16px 10px 12px", flex: 1 },
    navItem: {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "9px 12px",
      paddingInlineStart: "14px",
      marginBottom: "2px",
      cursor: "pointer",
      textDecoration: "none",
      outlineOffset: "2px",
      borderRadius: "10px",
      transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
      position: "relative",
      overflow: "hidden",
      fontFamily: FONT_STACK,
    },
    navLabel: {
      fontSize: "16px",
      fontWeight: 300,
      letterSpacing: "-0.01em",
      lineHeight: 1.1,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      fontFamily: FONT_STACK,
    },
    groupHeader: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      width: "100%",
      padding: "16px 12px 6px",
      paddingInlineStart: "14px",
      background: "transparent",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      textAlign: "start",
      transition: "color 0.2s ease",
      fontFamily: FONT_STACK,
    },
    groupLabel: {
      flex: 1,
      minWidth: 0,
      fontSize: "11px",
      fontWeight: 600,
      letterSpacing: "0.08em",
      textTransform: "uppercase" as const,
      lineHeight: 1.2,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      fontFamily: FONT_STACK,
    },
    groupDot: {
      width: "6px",
      height: "6px",
      borderRadius: "50%",
      flexShrink: 0,
    },
    groupChevron: {
      display: "flex",
      flexShrink: 0,
      opacity: 0.75,
      transition: "transform 0.2s ease",
    },
    activeIndicator: {
      display: "none",
    },
    // Menu d'un module : « Tous les modules », en-tête du module, titres de section
    allModulesBtn: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      width: "100%",
      minHeight: "42px",
      padding: "0 12px",
      marginBottom: "14px",
      boxSizing: "border-box",
      background: ct.background,
      border: `1px solid ${ct.border}`,
      borderRadius: "10px",
      cursor: "pointer",
      textAlign: "start",
      fontSize: "14px",
      fontWeight: 500,
      transition: "color 0.2s ease, border-color 0.2s ease",
      fontFamily: FONT_STACK,
    },
    moduleHeader: {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "0 6px 12px",
    },
    moduleIcon: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      width: "36px",
      height: "36px",
      borderRadius: "10px",
      flexShrink: 0,
    },
    moduleTitle: {
      fontSize: "17px",
      fontWeight: 600,
      lineHeight: 1.2,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      fontFamily: FONT_STACK,
    },
    moduleCount: {
      fontSize: "12px",
      marginTop: "1px",
      fontFamily: FONT_STACK,
    },
    moduleSection: {
      padding: "14px 12px 6px",
      paddingInlineStart: "14px",
      fontSize: "11px",
      fontWeight: 600,
      letterSpacing: "0.08em",
      textTransform: "uppercase" as const,
      lineHeight: 1.2,
      fontFamily: FONT_STACK,
    },
    divider: { height: 0, margin: "12px 0" },
    logoutBtn: {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "9px 12px",
      paddingInlineStart: "14px",
      background: "rgba(239,68,68,0.08)",
      color: "#f87171",
      border: "1px solid rgba(239,68,68,0.14)",
      borderRadius: "10px",
      cursor: "pointer",
      fontSize: "16px",
      fontWeight: 300,
      transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
      fontFamily: FONT_STACK,
    },
    loadingContainer: {
      width: "282px",
      background: ct.background,
      height: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    },
    spinner: {
      width: "28px", height: "28px",
      border: `2px solid ${ct.border}`,
      borderTopColor: ct.primary,
      borderRadius: "50%",
      display: "none",
    },
    errorToast: {
      position: "fixed",
      top: "16px",
      left: "50%",
      transform: "translateX(-50%)",
      background: "rgba(239,68,68,0.96)",
      color: "white",
      padding: "10px 20px",
      borderRadius: "10px",
      zIndex: 2000,
      fontSize: "13px",
      boxShadow: "0 8px 32px rgba(239,68,68,0.25)",
      backdropFilter: "blur(12px)",
      border: "1px solid var(--theme-border)",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      fontFamily: FONT_STACK,
    },
  };

  const hoverShift = "translateX(4px)";

  const handleMouseEnter = (itemId: string) => setHoveredItem(itemId);
  const handleMouseLeave = () => setHoveredItem(null);

  // Mobile : les 4 premières entrées (dans l'ordre des sections) vont dans la barre du bas,
  // le reste dans le tiroir « Plus », regroupé par section.
  const MOBILE_PRIMARY_COUNT = 4;
  const mobilePrimaryItems = menuItems.slice(0, MOBILE_PRIMARY_COUNT);
  const mobileMoreItems = menuItems.slice(MOBILE_PRIMARY_COUNT);
  const mobilePrimaryIds = new Set(mobilePrimaryItems.map((m) => m.id));
  const mobileMoreTop = sections.top.filter((m) => !mobilePrimaryIds.has(m.id));
  const mobileMoreGroups = sections.groups
    .map((g) => ({ ...g, items: g.items.filter((m) => !mobilePrimaryIds.has(m.id)) }))
    .filter((g) => g.items.length > 0);

  const renderNavItem = (item: NavItem) => {
    const isActive = isActivePath(item.path, item.also);
    const isHovered = hoveredItem === item.path;
    const label = getLabel(item.label);
    const icon = ICONS[item.iconKey] ?? ICONS["dashboard"];

    const getNavItemStyle = (): CSSProperties => {
      if (isActive) {
        return {
          ...styles.navItem,
          background: `linear-gradient(135deg, ${ct.primary}1a 0%, ${ct.primary}0d 100%)`,
          color: ct.primary,
        };
      } else if (isHovered) {
        return {
          ...styles.navItem,
          background: `${ct.primary}0f`,
          color: ct.primary,
          transform: hoverShift,
        };
      }
      return { ...styles.navItem, background: "transparent", color: navText };
    };

    return (
      <Link
        key={item.path}
        href={item.path}
        prefetch={false}
        aria-current={isActive ? "page" : undefined}
        className="ix-nav-link"
        onClick={(e) => onNavClick(e, item.path)}
        onMouseEnter={() => { handleMouseEnter(item.path); hoverPrefetch(item.path); }}
        onFocus={() => prefetch(item.path)}
        onTouchStart={() => prefetch(item.path)}
        onMouseLeave={() => { handleMouseLeave(); cancelHoverPrefetch(); }}
        style={getNavItemStyle()}
      >
        <span style={{ display: "flex", flexShrink: 0 }}>{icon}</span>
        <span style={styles.navLabel}>{label}</span>
        {hasPages(item.id) && (
          <span aria-hidden="true" style={{ display: "flex", flexShrink: 0, marginInlineStart: "auto", opacity: 0.6 }}>{ICONS.chevronRight}</span>
        )}
      </Link>
    );
  };

  // ─── Menu d'un module à plusieurs pages ────────────────────────────────────
  const activeGradient = `linear-gradient(135deg, ${ct.primary}1a 0%, ${ct.primary}0d 100%)`;
  const pageIcon = (key: string) => PAGE_ICONS[key] ?? ICONS.dashboard;

  const renderPageItem = (page: ModulePage, active: boolean) => {
    const isHovered = hoveredItem === page.href;
    const style: CSSProperties = active
      ? { ...styles.navItem, background: activeGradient, color: ct.primary }
      : isHovered
        ? { ...styles.navItem, background: `${ct.primary}0f`, color: ct.primary, transform: hoverShift }
        : { ...styles.navItem, background: "transparent", color: navText };
    return (
      <Link
        href={page.href}
        prefetch={false}
        aria-current={active ? "page" : undefined}
        className="ix-nav-link"
        onClick={(e) => onNavClick(e, page.href)}
        onMouseEnter={() => { handleMouseEnter(page.href); hoverPrefetch(page.href); }}
        onFocus={() => prefetch(page.href)}
        onTouchStart={() => prefetch(page.href)}
        onMouseLeave={() => { handleMouseLeave(); cancelHoverPrefetch(); }}
        style={style}
      >
        <span style={{ display: "flex", flexShrink: 0 }}>{pageIcon(page.icon)}</span>
        <span style={{ ...styles.navLabel, fontWeight: active ? 500 : 300 }}>{pickLabel(page.label, language)}</span>
      </Link>
    );
  };

  const renderMobilePageItem = (page: ModulePage, active: boolean) => (
    <Link
      href={page.href}
      prefetch={false}
      aria-current={active ? "page" : undefined}
      className="ix-nav-link"
      onClick={(e) => onNavClick(e, page.href)}
      onTouchStart={() => prefetch(page.href)}
      onFocus={() => prefetch(page.href)}
      style={{
        textDecoration: "none",
        display: "flex",
        alignItems: "center",
        gap: "12px",
        padding: "12px 14px",
        marginBottom: "4px",
        borderRadius: "12px",
        background: active ? activeGradient : "transparent",
        color: active ? ct.primary : navText,
        cursor: "pointer",
        fontFamily: FONT_STACK,
      }}
    >
      <span style={{ display: "flex", flexShrink: 0 }}>{pageIcon(page.icon)}</span>
      <span style={{ fontSize: "15px", fontWeight: active ? 600 : 400, fontFamily: FONT_STACK }}>{pickLabel(page.label, language)}</span>
    </Link>
  );

  const renderModuleMenu = (mobile: boolean) => {
    if (!openModule) return null;
    const { entry, pages } = openModule;
    const label = getLabel(entry.label);
    const current = activePageKey(pages, currentPath);
    const backHovered = hoveredItem === "nav:all-modules";
    return (
      <div>
        <button
          type="button"
          className="ix-nav-group-btn"
          onClick={() => setAllModulesAt(currentPath)}
          onMouseEnter={() => handleMouseEnter("nav:all-modules")}
          onMouseLeave={handleMouseLeave}
          style={{
            ...styles.allModulesBtn,
            color: backHovered ? ct.primary : groupText,
            borderColor: backHovered ? `${ct.primary}66` : ct.border,
          }}
        >
          <span style={{ display: "flex", flexShrink: 0 }}>{ICONS.back}</span>
          <span>{getLabel("nav.allModules")}</span>
        </button>
        <div style={styles.moduleHeader}>
          <span aria-hidden="true" style={{ ...styles.moduleIcon, background: `${ct.primary}1a`, color: ct.primary }}>
            {ICONS[entry.iconKey] ?? ICONS.dashboard}
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ ...styles.moduleTitle, color: brandText }}>{label}</div>
            <div style={{ ...styles.moduleCount, color: groupText }}>{getLabel("nav.pageCount").replace("{n}", String(pages.length))}</div>
          </div>
        </div>
        <div role="group" aria-label={label}>
          {pages.map((page) => (
            <Fragment key={page.key}>
              {page.section && <div style={{ ...styles.moduleSection, color: groupText }}>{pickLabel(page.section, language)}</div>}
              {mobile ? renderMobilePageItem(page, page.key === current) : renderPageItem(page, page.key === current)}
            </Fragment>
          ))}
        </div>
      </div>
    );
  };

  const renderGroup = (group: NavGroup) => {
    const open = !!openGroups[group.id];
    const containsActive = group.id === activeGroupId;
    const hoverKey = `group:${group.id}`;
    const isHovered = hoveredItem === hoverKey;
    const headerId = `ix-nav-group-${group.id}-title`;
    const bodyId = `ix-nav-group-${group.id}`;
    const label = getLabel(group.label);

    return (
      <div key={group.id}>
        <button
          type="button"
          id={headerId}
          className="ix-nav-group-btn"
          aria-expanded={open}
          aria-controls={bodyId}
          aria-current={!open && containsActive ? "true" : undefined}
          onClick={() => toggleGroup(group.id)}
          onMouseEnter={() => handleMouseEnter(hoverKey)}
          onMouseLeave={handleMouseLeave}
          style={{ ...styles.groupHeader, color: isHovered ? ct.primary : groupText }}
        >
          <span style={styles.groupLabel}>{label}</span>
          {!open && containsActive && (
            <span aria-hidden="true" style={{ ...styles.groupDot, background: ct.primary }} />
          )}
          <span
            aria-hidden="true"
            style={{ ...styles.groupChevron, transform: open ? "rotate(0deg)" : "rotate(-90deg)" }}
          >
            {ICONS.chevron}
          </span>
        </button>
        <div
          id={bodyId}
          role="group"
          aria-labelledby={headerId}
          className="ix-nav-group-body"
          data-open={open ? "true" : "false"}
        >
          <div className="ix-nav-group-clip">
            <div className="ix-nav-group-items">
              {group.items.map((item) => renderNavItem(item))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderMobileMoreItem = (item: NavItem) => {
    const isActive = isActivePath(item.path, item.also);
    const label = getLabel(item.label);
    const icon = ICONS[item.iconKey] ?? ICONS["dashboard"];
    return (
      <Link
        key={item.path}
        href={item.path}
        prefetch={false}
        aria-current={isActive ? "page" : undefined}
        className="ix-nav-link"
        onClick={(e) => onNavClick(e, item.path)}
        onTouchStart={() => prefetch(item.path)}
        onFocus={() => prefetch(item.path)}
        style={{
          textDecoration: "none",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          padding: "12px 14px",
          marginBottom: "4px",
          borderRadius: "12px",
          background: isActive ? `linear-gradient(135deg, ${ct.primary}1a 0%, ${ct.primary}0d 100%)` : "transparent",
          color: isActive ? ct.primary : navText,
          cursor: "pointer",
          position: "relative",
          overflow: "hidden",
          fontFamily: FONT_STACK,
        }}
      >
        <span style={{ display: "flex", flexShrink: 0 }}>{icon}</span>
        <span style={{ fontSize: "15px", fontWeight: isActive ? 600 : 400, fontFamily: FONT_STACK }}>{label}</span>
        {hasPages(item.id) && (
          <span aria-hidden="true" style={{ display: "flex", flexShrink: 0, marginInlineStart: "auto", opacity: 0.6 }}>{ICONS.chevronRight}</span>
        )}
      </Link>
    );
  };

  if (loading || !mounted) {
    if (isMobile) return null;
    return (
      <div style={styles.sidebar} aria-hidden="true">
        <div style={styles.header}>
          <div style={styles.logoWrapper}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logo.png" alt="" width={SIDEBAR_LOGO_W} height={SIDEBAR_LOGO_H} style={styles.logoImage} />
            <div style={styles.brandContainer}>
              <div style={styles.logoTitle} lang="en" dir="ltr">
                INOVEXA <span style={styles.logoErp}>ERP</span>
              </div>
            </div>
          </div>
        </div>
        <div style={styles.headerDivider} aria-hidden="true" />
      </div>
    );
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: `
        .ix-nav-link:focus-visible, .ix-nav-group-btn:focus-visible { outline: 2px solid var(--theme-primary); outline-offset: 2px; }
        .ix-nav-link, .ix-nav-group-btn { -webkit-tap-highlight-color: transparent; }
        .ix-nav-group-body {
          display: grid; grid-template-rows: 1fr; opacity: 1; visibility: visible;
          transition: grid-template-rows 0.24s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease, visibility 0s linear 0s;
        }
        .ix-nav-group-body[data-open="false"] {
          grid-template-rows: 0fr; opacity: 0; visibility: hidden;
          transition: grid-template-rows 0.24s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.16s ease, visibility 0s linear 0.24s;
        }
        .ix-nav-group-clip { min-height: 0; overflow: hidden; margin: 0 -8px; }
        .ix-nav-group-items { padding: 2px 8px; }
        @media (prefers-reduced-motion: reduce) {
          .ix-nav-group-body, .ix-nav-group-body[data-open="false"] { transition: none; }
        }
        /* Volet du menu mobile ouvert : le bouton flottant de l'assistant IA ne le couvre plus. */
        body[data-mobile-menu="open"] .ixa-fab { display: none !important; }
      ` }} />
      {navigationError && (
        <div onClick={() => setNavigationError(null)} style={styles.errorToast}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          {navigationError}
          <span style={{ opacity: 0.6, marginInlineStart: "4px" }}>✕</span>
        </div>
      )}

      {mounted && isMobile && (
        <>
          {mobileMoreOpen && (
            <>
              <div style={styles.mobileMoreOverlay} onClick={() => setMobileMoreOpen(false)} />
              <div style={styles.mobileMoreDrawer}>
                <div style={styles.mobileMoreHeader}>
                  <span style={styles.mobileMoreTitle}>{getLabel(showModuleMenu ? "nav.pages" : "common.menu")}</span>
                  <button
                    type="button"
                    aria-label={getLabel("common.close")}
                    onClick={() => setMobileMoreOpen(false)}
                    style={{ background: "transparent", border: "none", cursor: "pointer", color: navText, padding: "4px" }}
                  >
                    {ICONS.close}
                  </button>
                </div>
                {showModuleMenu ? renderModuleMenu(true) : (
                  <>
                    {mobileMoreTop.map((item) => renderMobileMoreItem(item))}
                    {mobileMoreGroups.map((group) => (
                      <MobileMoreGroup
                        key={group.id}
                        id={group.id}
                        label={getLabel(group.label)}
                        hasActive={group.items.some((item) => isActivePath(item.path, item.also))}
                        buttonStyle={styles.mobileGroupBtn as CSSProperties}
                        dotStyle={{ ...styles.groupDot, background: ct.primary } as CSSProperties}
                      >
                        {group.items.map((item) => renderMobileMoreItem(item))}
                      </MobileMoreGroup>
                    ))}
                  </>
                )}
                <div style={styles.divider} />
                <div
                  onClick={logout}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "rgba(239,68,68,0.08)",
                    color: "#f87171",
                    cursor: "pointer",
                    border: "1px solid rgba(239,68,68,0.14)",
                    fontFamily: FONT_STACK,
                  }}
                >
                  <span style={{ display: "flex", flexShrink: 0 }}>{ICONS.logout}</span>
                  <span style={{ fontSize: "15px" }}>{getLabel("common.logout")}</span>
                </div>
              </div>
            </>
          )}

          <div style={styles.mobileBottomNav}>
            {mobilePrimaryItems.map((item) => {
              const isActive = isActivePath(item.path, item.also);
              const label = getLabel(item.label);
              const icon = ICONS[item.iconKey] ?? ICONS["dashboard"];
              return (
                <Link
                  key={item.path}
                  href={item.path}
                  prefetch={false}
                  aria-current={isActive ? "page" : undefined}
                  className="ix-nav-link"
                  onClick={(e) => onNavClick(e, item.path)}
                  onTouchStart={() => prefetch(item.path)}
                  style={{
                    ...(styles.mobileNavBtn as CSSProperties),
                    textDecoration: "none",
                    color: isActive ? ct.primary : navText,
                  }}
                >
                  <div style={{
                    transform: isActive ? "scale(1.1)" : "scale(1)",
                    transition: "all 0.2s",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    width: "36px", height: "28px", borderRadius: "10px",
                    background: isActive ? `${ct.primary}18` : "transparent",
                  }}>
                    {icon}
                  </div>
                  <span style={{
                    ...(styles.mobileNavLabel as CSSProperties),
                    color: isActive ? ct.primary : navText,
                    fontWeight: isActive ? 600 : 400,
                  }}>
                    {label}
                  </span>
                </Link>
              );
            })}

            {(mobileMoreItems.length > 0 || showModuleMenu) && (
              <button
                type="button"
                aria-expanded={mobileMoreOpen}
                onClick={() => setMobileMoreOpen((p) => !p)}
                style={{
                  ...(styles.mobileNavBtn as CSSProperties),
                  color: mobileMoreOpen || showModuleMenu ? ct.primary : navText,
                }}
              >
                <div style={{
                  display: "flex", alignItems: "center", justifyContent: "center",
                  width: "36px", height: "28px", borderRadius: "10px",
                  background: mobileMoreOpen || showModuleMenu ? `${ct.primary}18` : "transparent",
                  transition: "all 0.2s",
                }}>
                  {mobileMoreOpen ? ICONS.close : showModuleMenu ? ICONS.list : ICONS.menu}
                </div>
                <span style={{
                  ...(styles.mobileNavLabel as CSSProperties),
                  color: mobileMoreOpen || showModuleMenu ? ct.primary : navText,
                  fontWeight: mobileMoreOpen || showModuleMenu ? 600 : 400,
                }}>
                  {/* Dans un module à plusieurs pages, le bouton ouvre les pages du module. */}
                  {getLabel(showModuleMenu ? "nav.pages" : "common.more")}
                </span>
              </button>
            )}

            {mobileMoreItems.length === 0 && !showModuleMenu && (
              <button
                onClick={logout}
                style={{ ...(styles.mobileNavBtn as CSSProperties), color: "#f87171" }}
              >
                <div style={{
                  display: "flex", alignItems: "center", justifyContent: "center",
                  width: "36px", height: "28px", borderRadius: "10px",
                  background: "rgba(239,68,68,0.08)",
                  transition: "all 0.2s",
                }}>
                  {ICONS.logout}
                </div>
                <span style={{ ...(styles.mobileNavLabel as CSSProperties), color: "#f87171" }}>
                  {getLabel("common.logout")}
                </span>
              </button>
            )}
          </div>
        </>
      )}

      {mounted && !isMobile && (
        <div style={styles.sidebar}>
          <div style={styles.header}>
            <div
              style={styles.logoWrapper}
              onClick={() => handleNavigation("/dashboard", "Dashboard")}
            >
              <div style={{ position: "relative", flexShrink: 0 }}>
                <img
                  src="/images/logo.png"
                  alt="Logo"
                  style={styles.logoImage}
                  onError={(e) => { e.currentTarget.style.display = "none"; }}
                />
                {/* Pastille « en ligne » posée sur l'anneau du logo, à 45° en bas à droite (en % du logo : elle suit sa taille). */}
                <div style={{
                  position: "absolute",
                  left: "86.7%",
                  top: "83.2%",
                  transform: "translate(-50%, -50%)",
                  width: "9px",
                  height: "9px",
                  borderRadius: "50%",
                  background: "#22c55e",
                  border: `2px solid ${ct.surface}`,
                }} />
              </div>

              <div style={styles.brandContainer}>
                <div style={{ ...styles.logoTitle, textAlign: "left" }} lang="en">
                  INOVEXA <span style={styles.logoErp}>ERP</span>
                </div>
                {/* Sous le logo : le rôle pour l'administrateur et le transporteur, rien pour les clients. */}
                {(role === "admin" || role === "transporteur") && (
                  <div style={{
                    ...styles.logoRole,
                    color: role === "admin" ? "#d97706" : "#10b981",
                  }}>
                    {role === "admin" && (
                      <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
                      </svg>
                    )}
                    {role === "admin" ? getLabel("admin.title") : getLabel("profile.transporter")}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div style={styles.headerDivider} aria-hidden="true" />

          <nav style={styles.nav} aria-label={showModuleMenu && openModule ? getLabel(openModule.entry.label) : getLabel("common.menu")}>
            {showModuleMenu ? renderModuleMenu(false) : (
              <>
                {sections.top.map((item) => renderNavItem(item))}
                {sections.groups.map((group) => renderGroup(group))}
              </>
            )}
            <div style={styles.divider} />
            <div
              onClick={logout}
              style={styles.logoutBtn}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "rgba(239,68,68,0.15)";
                e.currentTarget.style.transform = hoverShift;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "rgba(239,68,68,0.08)";
                e.currentTarget.style.transform = "translateX(0)";
              }}
            >
              <span style={{ display: "flex", flexShrink: 0 }}>{ICONS.logout}</span>
              <span>{getLabel("common.logout")}</span>
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
