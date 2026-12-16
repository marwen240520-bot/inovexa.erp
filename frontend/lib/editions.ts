// lib/editions.ts
// Les 19 éditions d'Inovexa ERP (une par secteur) : nom commercial, accroche, modules métier et couleurs du logo. Noms,
// accroches et modules viennent de lib/editionModules.ts, GÉNÉRÉ depuis les définitions réelles des secteurs du serveur
// (backend/scripts/docs/edition-modules.ts) : ils ne peuvent pas diverger. Le logo de chaque édition est
// public/images/editions/<code>.svg (pictogramme du secteur sur fond dégradé) ; le logo Inovexa est ajouté par EditionLogo.
import { EDITION_CATALOG, type EditionBadge, type EditionModule } from "@/lib/editionModules";

export type EditionLang = "fr" | "en" | "es";
export interface Edition { name: Record<EditionLang, string>; tagline: Record<EditionLang, string>; from: string; to: string }

/** Couleurs du logo de chaque édition (dégradé). */
const COLORS: Record<string, { from: string; to: string }> = {
  commerce: { from: "#6a54e7", to: "#8e6bff" },
  wholesale: { from: "#0e7490", to: "#22b8cf" },
  ecommerce: { from: "#d6336c", to: "#ff7aa8" },
  automotive: { from: "#c2410c", to: "#fb923c" },
  manufacturing: { from: "#475569", to: "#94a3b8" },
  textile: { from: "#a21caf", to: "#e879f9" },
  agrifood: { from: "#15803d", to: "#4ade80" },
  construction: { from: "#b45309", to: "#fbbf24" },
  energy: { from: "#ca8a04", to: "#fde047" },
  healthcare: { from: "#0f766e", to: "#2dd4bf" },
  beauty: { from: "#be185d", to: "#f9a8d4" },
  restaurant: { from: "#b91c1c", to: "#f87171" },
  hospitality: { from: "#1d4ed8", to: "#60a5fa" },
  education: { from: "#4338ca", to: "#818cf8" },
  services: { from: "#334155", to: "#64748b" },
  realestate: { from: "#047857", to: "#34d399" },
  nonprofit: { from: "#e11d48", to: "#fb7185" },
  logistics: { from: "#0369a1", to: "#38bdf8" },
  other: { from: "#6d28d9", to: "#a78bfa" },
};

export const EDITIONS: Record<string, Edition> = Object.fromEntries(
  Object.entries(EDITION_CATALOG).map(([code, e]) => [code, { name: e.name, tagline: e.tagline, from: COLORS[code]?.from ?? "#6d28d9", to: COLORS[code]?.to ?? "#a78bfa" }]),
);

const pickLang = (value: Record<EditionLang, string>, lang: string) => value[(lang === "en" || lang === "es" ? lang : "fr") as EditionLang];

/** Nom commercial d'une édition (ex. « Inovexa ERP Commerce »). Un secteur ajouté par l'administrateur garde son propre libellé. */
export function editionName(code: string, lang: string, fallback?: string): string {
  const e = EDITIONS[code];
  return e ? pickLang(e.name, lang) : fallback ? `Inovexa ERP ${fallback}` : "Inovexa ERP";
}

export function editionTagline(code: string, lang: string): string {
  const e = EDITIONS[code];
  return e ? pickLang(e.tagline, lang) : "";
}

export interface EditionModuleView { key: string; label: string; badges: EditionBadge[] }

/** Modules métier de l'édition (propres à son secteur), nommés dans la langue demandée. Vide pour un secteur ajouté par l'administrateur. */
export function editionModules(code: string, lang: string): EditionModuleView[] {
  return (EDITION_CATALOG[code]?.modules ?? []).map((m: EditionModule) => ({ key: m.key, label: pickLang(m.label, lang), badges: m.badges }));
}

/** Combien de modules de l'édition génèrent une facture, mouvementent le stock ou se suivent par étapes. */
export function editionHighlights(code: string): { invoice: number; stock: number; workflow: number } {
  const mods = EDITION_CATALOG[code]?.modules ?? [];
  const has = (b: EditionBadge) => mods.filter((m) => m.badges.includes(b)).length;
  return { invoice: has("invoice"), stock: has("stock"), workflow: has("workflow") };
}

/** Ordre d'affichage des éditions : celui du catalogue ; un secteur ajouté par l'administrateur passe après les 19 éditions. */
export function sortEditions<T extends { code: string }>(items: T[]): T[] {
  const order = Object.keys(EDITIONS);
  const rank = (code: string) => { const i = order.indexOf(code); return i === -1 ? order.length : i; };
  return [...items].sort((a, b) => rank(a.code) - rank(b.code));
}

export interface EditionTexts {
  title: string; lead: string; modules: string; choose: string; chosen: string; change: string; search: string; none: string; included: string;
  specific: string; more: string; core: string; notSure: string; pickGeneral: string; invoice: string; stock: string; workflow: string; count: string; back: string;
  unitOne: string; unitMany: string; found: string;
}

/** Textes du choix d'édition, avant le formulaire d'inscription. */
export const EDITION_TEXTS: Record<EditionLang, EditionTexts> = {
  fr: {
    title: "Choisissez votre édition Inovexa", lead: "Chaque édition active d'office les modules de votre métier. Vous pourrez les ajuster plus tard.",
    modules: "modules métier", choose: "Choisir cette édition", chosen: "Votre édition", change: "Changer d'édition", search: "Rechercher un métier ou un module…", none: "Aucune édition ne correspond.", included: "Modules activés",
    specific: "Modules métier", more: "+{n} autres", core: "Toutes les éditions incluent aussi ventes, achats, stock, facturation, comptabilité, RH et rapports.",
    notSure: "Pas sûr de votre métier ?", pickGeneral: "Choisir l'édition Polyvalent", invoice: "facturation intégrée", stock: "mouvements de stock", workflow: "suivi par étapes", count: "{n} modules métier", back: "Retour au choix des éditions",
    unitOne: "module", unitMany: "modules", found: "{n} sur {total} éditions",
  },
  en: {
    title: "Choose your Inovexa edition", lead: "Each edition switches on your trade's modules from day one. You can adjust them later.",
    modules: "trade modules", choose: "Choose this edition", chosen: "Your edition", change: "Change edition", search: "Search a trade or a module…", none: "No edition matches.", included: "Modules switched on",
    specific: "Trade modules", more: "+{n} more", core: "Every edition also includes sales, purchasing, stock, invoicing, accounting, HR and reports.",
    notSure: "Not sure about your trade?", pickGeneral: "Choose the General edition", invoice: "built-in invoicing", stock: "stock movements", workflow: "step-by-step tracking", count: "{n} trade modules", back: "Back to the editions",
    unitOne: "module", unitMany: "modules", found: "{n} of {total} editions",
  },
  es: {
    title: "Elija su edición de Inovexa", lead: "Cada edición activa de entrada los módulos de su oficio. Podrá ajustarlos más tarde.",
    modules: "módulos del sector", choose: "Elegir esta edición", chosen: "Su edición", change: "Cambiar de edición", search: "Buscar un oficio o un módulo…", none: "Ninguna edición coincide.", included: "Módulos activados",
    specific: "Módulos del sector", more: "+{n} más", core: "Todas las ediciones incluyen además ventas, compras, stock, facturación, contabilidad, RR. HH. e informes.",
    notSure: "¿No está seguro de su actividad?", pickGeneral: "Elegir la edición General", invoice: "facturación integrada", stock: "movimientos de stock", workflow: "seguimiento por etapas", count: "{n} módulos del sector", back: "Volver a las ediciones",
    unitOne: "módulo", unitMany: "módulos", found: "{n} de {total} ediciones",
  },
};
