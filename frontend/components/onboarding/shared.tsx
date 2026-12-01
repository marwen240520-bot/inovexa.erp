"use client";
// components/onboarding/shared.tsx
// Briques communes de l'accueil des nouveaux clients : icônes, texte des guides (libellés d'écran en gras, boutons en
// pastille), carte des guides (page, module, rubrique), étapes du guide de démarrage et astuces de page.
// Utilisées par la visite guidée, le guide de démarrage, les astuces et la page « Guides et aide ».
import React, { type CSSProperties, type ReactNode } from "react";
import { moduleOn, type StepKey } from "@/lib/onboarding";
import type { GuideKey, TipKey } from "@/lib/onboardingTexts";

/** Titres de l'accueil : la police de la marque (celle du menu) ; le texte courant garde la police de l'interface. */
export const HEADING_FONT = "var(--font-poppins), -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
/** Mot-symbole INOVEXA ERP, comme dans la barre latérale. */
export const BRAND_FONT = "var(--font-orbitron), var(--font-poppins), 'Arial Black', sans-serif";

// ───────────── Icônes (trait, couleur du texte) ─────────────

export type IconName =
  | "check" | "close" | "chevronLeft" | "chevronRight" | "chevronDown" | "chevronUp" | "bulb" | "book" | "play" | "building"
  | "users" | "box" | "file" | "wallet" | "cash" | "calendar" | "cart" | "layers" | "coins" | "person" | "chart" | "sparkles"
  | "shield" | "grid" | "folder" | "bell" | "search" | "mail" | "phone" | "chat" | "more" | "minus" | "eyeOff" | "compass";

const PATHS: Record<IconName, ReactNode> = {
  check: <polyline points="20 6 9 17 4 12" />,
  close: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>,
  chevronLeft: <polyline points="15 18 9 12 15 6" />,
  chevronRight: <polyline points="9 18 15 12 9 6" />,
  chevronDown: <polyline points="6 9 12 15 18 9" />,
  chevronUp: <polyline points="18 15 12 9 6 15" />,
  bulb: <><path d="M9 18h6" /><path d="M10 22h4" /><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" /></>,
  book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></>,
  play: <><circle cx="12" cy="12" r="10" /><polygon points="10 8 16 12 10 16 10 8" /></>,
  building: <><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4" /><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" /></>,
  users: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  box: <><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><polyline points="3.27 6.96 12 12.01 20.73 6.96" /><line x1="12" y1="22.08" x2="12" y2="12" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></>,
  wallet: <><path d="M20 12V8H6a2 2 0 0 1 0-4h12v4" /><path d="M4 6v12a2 2 0 0 0 2 2h14v-4" /><path d="M18 12a2 2 0 0 0 0 4h4v-4z" /></>,
  cash: <><rect x="4" y="2" width="16" height="20" rx="2" /><rect x="8" y="6" width="8" height="4" rx="1" /><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h4" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></>,
  cart: <><circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" /></>,
  layers: <><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" /></>,
  coins: <><circle cx="8" cy="8" r="6" /><path d="M18.09 10.37A6 6 0 1 1 10.34 18" /><path d="M7 6h1v4" /><path d="M16.71 13.88l.7.71-2.82 2.82" /></>,
  person: <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>,
  chart: <><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></>,
  sparkles: <><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
  shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><polyline points="9 12 11 14 15 10" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  folder: <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></>,
  search: <><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  phone: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />,
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  more: <><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>,
  minus: <line x1="5" y1="12" x2="19" y2="12" />,
  compass: <><circle cx="12" cy="12" r="10" /><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" /></>,
  eyeOff: <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><line x1="1" y1="1" x2="23" y2="23" /></>,
};

export function OIcon({ name, size = 18, strokeWidth = 2, style }: { name: IconName; size?: number; strokeWidth?: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ flexShrink: 0, ...style }}>
      {PATHS[name]}
    </svg>
  );
}

/**
 * Texte des guides : **Menu › Onglet** en gras (nom d'un menu, d'une page ou d'un onglet), [[Bouton]] en pastille, comme
 * le bouton à l'écran. Aucun HTML n'est injecté.
 */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[\[[^\]]+\]\])/g).filter(Boolean);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) return <strong key={i} className="ix-ui-name">{part.slice(2, -2)}</strong>;
        if (part.startsWith("[[") && part.endsWith("]]")) return <span key={i} className="ix-ui-button">{part.slice(2, -2)}</span>;
        return <React.Fragment key={i}>{part}</React.Fragment>;
      })}
    </>
  );
}

/** Styles du texte des guides (à poser une fois sur la page qui affiche des étapes). */
export const RICH_CSS = `
.ix-ui-name { font-weight: 600; color: var(--theme-text); }
.ix-ui-button {
  display: inline-block; padding: 0 7px; margin: 0 1px; border-radius: 6px; line-height: 1.55;
  font-size: .9em; font-weight: 600; white-space: nowrap; vertical-align: baseline;
  color: var(--theme-text); background: var(--theme-surface); border: 1px solid var(--theme-border);
  box-shadow: 0 1px 0 var(--theme-border);
}
`;

// ───────────── Guides : page, module, rubrique ─────────────

export type GuideGroup = "start" | "sell" | "buy" | "money" | "insights";

export interface GuideMeta {
  icon: IconName;
  link: string;
  group: GuideGroup;
  minutes: number;
  /** Modules qui rendent ce guide utile (un seul suffit) ; absent = toujours utile. */
  modules?: string[];
  /** Réservé au propriétaire du compte (fiche société, modules). */
  ownerOnly?: boolean;
}

export const GUIDE_ORDER: GuideKey[] = [
  "navigation", "company", "modules", "security",
  "clients", "products", "sales", "payments", "pos", "appointments",
  "purchases", "stock",
  "finance", "hr",
  "reports", "ai", "projects",
];

export const GUIDES: Record<GuideKey, GuideMeta> = {
  navigation: { icon: "compass", link: "/dashboard", group: "start", minutes: 2 },
  company: { icon: "building", link: "/dashboard/company", group: "start", minutes: 3, ownerOnly: true },
  modules: { icon: "grid", link: "/dashboard/modules", group: "start", minutes: 2, ownerOnly: true },
  security: { icon: "shield", link: "/dashboard/profile/security", group: "start", minutes: 2 },
  clients: { icon: "users", link: "/dashboard/clients", group: "sell", minutes: 3, modules: ["clients"] },
  products: { icon: "box", link: "/dashboard/products", group: "sell", minutes: 4, modules: ["products"] },
  sales: { icon: "file", link: "/dashboard/documents/new?type=quote", group: "sell", minutes: 5, modules: ["invoices"] },
  payments: { icon: "wallet", link: "/dashboard/documents/payments", group: "sell", minutes: 3, modules: ["invoices"] },
  pos: { icon: "cash", link: "/dashboard/pos", group: "sell", minutes: 3, modules: ["pos"] },
  appointments: { icon: "calendar", link: "/dashboard/appointments", group: "sell", minutes: 2, modules: ["appointments"] },
  purchases: { icon: "cart", link: "/dashboard/documents/new?type=purchase_order", group: "buy", minutes: 4, modules: ["invoices"] },
  stock: { icon: "layers", link: "/dashboard/stock", group: "buy", minutes: 4, modules: ["stock"] },
  finance: { icon: "coins", link: "/dashboard/finance", group: "money", minutes: 4, modules: ["finance"] },
  hr: { icon: "person", link: "/dashboard/hr", group: "money", minutes: 5, modules: ["hr"] },
  reports: { icon: "chart", link: "/dashboard/reports", group: "insights", minutes: 3, modules: ["reports", "analytics"] },
  ai: { icon: "sparkles", link: "/dashboard/ai/chat", group: "insights", minutes: 2, modules: ["ai"] },
  projects: { icon: "folder", link: "/dashboard/projects", group: "insights", minutes: 2, modules: ["projects"] },
};

export const GUIDE_GROUPS: GuideGroup[] = ["start", "sell", "buy", "money", "insights"];

/** Le guide concerne-t-il ce compte (modules ouverts, rôle) ? */
export function guideAvailable(key: GuideKey, modules: Record<string, boolean> | null | undefined, isOwner: boolean): boolean {
  const meta = GUIDES[key];
  if (meta.ownerOnly && !isOwner) return false;
  return !meta.modules || meta.modules.some((m) => moduleOn(modules, m));
}

/** Adresse d'un guide sur la page « Guides et aide ». */
export const guideHref = (key: GuideKey) => `/dashboard/guides#${key}`;

// ───────────── Étapes du guide de démarrage ─────────────

/** Page où se fait l'étape, et guide qui l'explique. */
export function stepTarget(key: StepKey, modules: Record<string, boolean> | null | undefined): { href: string; guide: GuideKey } {
  switch (key) {
    case "company": return { href: "/dashboard/company", guide: "company" };
    case "client": return { href: "/dashboard/clients", guide: "clients" };
    case "product": return { href: "/dashboard/products", guide: "products" };
    case "document": return { href: "/dashboard/documents/new?type=quote", guide: "sales" };
    case "sale": return moduleOn(modules, "pos") ? { href: "/dashboard/pos", guide: "pos" } : { href: "/dashboard/sales", guide: "sales" };
    case "ai": return { href: "/dashboard/ai/chat", guide: "ai" };
  }
}

// ───────────── Astuces de page ─────────────

/** Page → astuce (le chemin le plus long gagne : /dashboard/accounting/bank avant /dashboard/accounting). */
const TIP_ROUTES: Array<[string, TipKey]> = [
  ["/dashboard/clients", "clients"],
  ["/dashboard/crm", "clients"],
  ["/dashboard/products", "products"],
  ["/dashboard/categories", "categories"],
  ["/dashboard/documents", "documents"],
  ["/dashboard/documents/payments", "payments"],
  ["/dashboard/orders", "orders"],
  ["/dashboard/sales", "sales"],
  ["/dashboard/purchases", "purchases"],
  ["/dashboard/suppliers", "suppliers"],
  ["/dashboard/stock", "stock"],
  ["/dashboard/pos", "pos"],
  ["/dashboard/hr", "hr"],
  ["/dashboard/hr/payroll", "payroll"],
  ["/dashboard/finance", "finance"],
  ["/dashboard/accounting", "accounting"],
  ["/dashboard/accounting/bank", "bank"],
  ["/dashboard/ai", "ai"],
  ["/dashboard/reports", "reports"],
  ["/dashboard/company", "company"],
  ["/dashboard/modules", "modules"],
  ["/dashboard/appointments", "appointments"],
  ["/dashboard/projects", "projects"],
];

export const TIP_GUIDE: Record<TipKey, GuideKey> = {
  clients: "clients", products: "products", categories: "products", documents: "sales", orders: "sales", sales: "sales",
  purchases: "purchases", suppliers: "purchases", stock: "stock", pos: "pos", hr: "hr", finance: "finance", accounting: "finance",
  ai: "ai", reports: "reports", company: "company", modules: "modules", appointments: "appointments", projects: "projects",
  payments: "payments", bank: "finance", payroll: "hr",
};

export function tipForPath(pathname: string | null | undefined): TipKey | null {
  const path = String(pathname || "").replace(/\/+$/, "");
  let best: [string, TipKey] | null = null;
  for (const route of TIP_ROUTES) {
    if ((path === route[0] || path.startsWith(route[0] + "/")) && (!best || route[0].length > best[0].length)) best = route;
  }
  return best ? best[1] : null;
}
