// lib/site/sectorPages.ts
// Pages « secteur » (/sectors et /sectors/<code>) : une page par édition d'Inovexa ERP (Commerce, Santé, Restauration…).
// Tout vient du catalogue réel de l'ERP (lib/catalog.ts et lib/editions.ts, eux-mêmes contrôlés contre le serveur par des tests) :
// nom, accroche, description, modules métier, modules de gestion inclus. Les phrases autour (titres, questions fréquentes) ne font que
// reprendre ce que le site affirme déjà (ERP gratuit, 100 % en ligne, sans carte bancaire, modules activés à l'inscription et ajustables).
// Aucun chiffre, client ni témoignage inventé. Pur (sans serveur) : testé par tests/site-sectors.test.ts.
import { FREE_INCLUDED, MODULE_GROUPS, MODULE_INFO, SECTORS, pick } from "@/lib/catalog";
import { EDITION_TEXTS, editionHighlights, editionModules, editionName, editionTagline, sortEditions, type EditionModuleView } from "@/lib/editions";
import type { Lang } from "@/lib/i18n";

/** Codes des éditions, dans l'ordre d'affichage du catalogue. */
export const SECTOR_CODES: string[] = sortEditions(SECTORS).map((sector) => sector.code);

export function isSectorCode(code: string): boolean {
  return SECTOR_CODES.includes(code);
}

interface SectorTexts {
  eyebrow: string;
  hubTitle: string;
  hubLead: string;
  hubSeoTitle: string;
  hubSeoDescription: string;
  modulesTitle: string;
  modulesLead: string;
  coreTitle: string;
  freeTitle: string;
  faqTitle: string;
  relatedTitle: string;
  seeEdition: string;
  allSectors: string;
  ctaTitle: (name: string) => string;
  ctaText: string;
  ctaButton: string;
  titleSuffix: string;
  /** Suffixe de repli quand le nom de l'édition est long : le titre doit tenir en 60 caractères. */
  titleSuffixShort: string;
  descriptionTail: string;
  faq: {
    free: { q: (name: string) => string; a: string };
    modules: { q: (name: string) => string };
    adjust: { q: string };
    install: { q: string; a: string };
  };
}

export const SECTOR_TEXTS: Record<Lang, SectorTexts> = {
  fr: {
    eyebrow: "Édition métier",
    hubTitle: "Un ERP pour chaque secteur d'activité",
    hubLead:
      "Choisissez l'édition d'Inovexa ERP de votre métier : ses modules sont activés dès l'inscription. Toutes les éditions sont gratuites et 100 % en ligne.",
    hubSeoTitle: "Éditions métier : un ERP pour chaque secteur | Inovexa ERP",
    hubSeoDescription:
      "Commerce, santé, restauration, BTP, industrie, textile… choisissez l'édition d'Inovexa ERP de votre secteur. Modules métier inclus, gratuit, 100 % en ligne.",
    modulesTitle: "Les modules propres à votre métier",
    modulesLead: "Activés d'office à l'inscription ; vous pourrez les ajuster plus tard.",
    coreTitle: "Et toute la gestion de l'entreprise",
    freeTitle: "Gratuit, 100 % en ligne",
    faqTitle: "Questions fréquentes",
    relatedTitle: "Autres éditions métier",
    seeEdition: "Voir l'édition",
    allSectors: "Tous les secteurs",
    ctaTitle: (name) => `Créez votre compte ${name}`,
    ctaText: "Gratuit, sans carte bancaire : les modules de votre métier sont activés pour vous.",
    ctaButton: "Créer mon compte gratuit",
    titleSuffix: "ERP gratuit, 100 % en ligne",
    titleSuffixShort: "ERP gratuit",
    descriptionTail: "Gratuit, 100 % en ligne, sans carte bancaire.",
    faq: {
      free: {
        q: (name) => `${name} est-il gratuit ?`,
        a: "Oui. Inovexa ERP est gratuit et 100 % en ligne : tous les modules, des utilisateurs illimités, aucune carte bancaire et aucun abonnement.",
      },
      modules: { q: (name) => `Quels modules métier comprend ${name} ?` },
      adjust: { q: "Peut-on ajuster les modules après l'inscription ?" },
      install: { q: "Faut-il installer un logiciel ?", a: "Non : Inovexa ERP est 100 % en ligne, rien à installer. L'assistant IA et les mises à jour sont inclus." },
    },
  },
  en: {
    eyebrow: "Industry edition",
    hubTitle: "An ERP for every industry",
    hubLead:
      "Choose the Inovexa ERP edition for your trade: its modules are switched on as soon as you sign up. Every edition is free and 100% online.",
    hubSeoTitle: "Industry Editions: an ERP for Every Sector | Inovexa ERP",
    hubSeoDescription:
      "Retail, healthcare, restaurants, construction, manufacturing, textile… pick the Inovexa ERP edition for your sector. Trade modules included, free, 100% online.",
    modulesTitle: "Modules built for your trade",
    modulesLead: "Switched on from day one; you can adjust them later.",
    coreTitle: "Plus everything to run the business",
    freeTitle: "Free, 100% online",
    faqTitle: "Frequently asked questions",
    relatedTitle: "Other industry editions",
    seeEdition: "See the edition",
    allSectors: "All industries",
    ctaTitle: (name) => `Create your ${name} account`,
    ctaText: "Free, no bank card: the modules for your trade are switched on for you.",
    ctaButton: "Create my free account",
    titleSuffix: "Free, 100% online ERP",
    titleSuffixShort: "Free ERP",
    descriptionTail: "Free, 100% online, no bank card.",
    faq: {
      free: {
        q: (name) => `Is ${name} free?`,
        a: "Yes. Inovexa ERP is free and 100% online: every module, unlimited users, no bank card and no subscription.",
      },
      modules: { q: (name) => `Which trade modules does ${name} include?` },
      adjust: { q: "Can I adjust the modules after signing up?" },
      install: { q: "Do I need to install any software?", a: "No: Inovexa ERP is 100% online, nothing to install. The AI assistant and updates are included." },
    },
  },
  es: {
    eyebrow: "Edición sectorial",
    hubTitle: "Un ERP para cada sector de actividad",
    hubLead:
      "Elija la edición de Inovexa ERP de su oficio: sus módulos se activan al registrarse. Todas las ediciones son gratuitas y 100 % en línea.",
    hubSeoTitle: "Ediciones por sector: un ERP para cada negocio | Inovexa",
    hubSeoDescription:
      "Comercio, salud, restauración, construcción, industria… elija la edición de Inovexa ERP de su sector. Módulos sectoriales incluidos, gratis, 100 % en línea.",
    modulesTitle: "Los módulos propios de su oficio",
    modulesLead: "Se activan de entrada; podrá ajustarlos más tarde.",
    coreTitle: "Y toda la gestión de la empresa",
    freeTitle: "Gratuito, 100 % en línea",
    faqTitle: "Preguntas frecuentes",
    relatedTitle: "Otras ediciones sectoriales",
    seeEdition: "Ver la edición",
    allSectors: "Todos los sectores",
    ctaTitle: (name) => `Cree su cuenta ${name}`,
    ctaText: "Gratis y sin tarjeta: los módulos de su oficio se activan por usted.",
    ctaButton: "Crear mi cuenta gratuita",
    titleSuffix: "ERP gratuito, 100 % en línea",
    titleSuffixShort: "ERP gratuito",
    descriptionTail: "Gratuito, 100 % en línea, sin tarjeta.",
    faq: {
      free: {
        q: (name) => `¿${name} es gratuito?`,
        a: "Sí. Inovexa ERP es gratuito y 100 % en línea: todos los módulos, usuarios ilimitados, sin tarjeta y sin suscripción.",
      },
      modules: { q: (name) => `¿Qué módulos sectoriales incluye ${name}?` },
      adjust: { q: "¿Se pueden ajustar los módulos después de registrarse?" },
      install: { q: "¿Hay que instalar algún programa?", a: "No: Inovexa ERP es 100 % en línea, no hay nada que instalar. El asistente de IA y las actualizaciones están incluidos." },
    },
  },
};

export interface CoreGroup {
  id: string;
  label: string;
  modules: { code: string; label: string; desc: string }[];
}

export interface SectorPage {
  code: string;
  name: string;
  tagline: string;
  desc: string;
  modules: EditionModuleView[];
  facts: { invoice: number; stock: number; workflow: number };
  coreGroups: CoreGroup[];
  faq: { q: string; a: string }[];
  seoTitle: string;
  seoDescription: string;
  related: { code: string; name: string; tagline: string }[];
}

/** Titre « nom | suffixe » de 60 caractères au plus : le premier suffixe qui tient, sinon le nom seul (coupé au besoin). */
export function fitTitle(name: string, suffixes: string[], max = 60): string {
  for (const suffix of suffixes) {
    const title = `${name} | ${suffix}`;
    if (title.length <= max) return title;
  }
  return name.length <= max ? name : `${name.slice(0, max - 1).trimEnd()}…`;
}

/** Description de 110 à 160 caractères : « nom : accroche. » puis, si la place le permet, la phrase « gratuit, 100 % en ligne… ». */
export function fitDescription(parts: string[], min = 110, max = 160): string {
  let out = "";
  for (const part of parts) {
    const next = out ? `${out} ${part}` : part;
    if (next.length <= max) out = next;
    else if (out.length < min) {
      // La première phrase est trop longue à elle seule : on coupe à la limite d'un mot.
      const cut = next.slice(0, max - 1).replace(/\s+\S*$/, "");
      out = `${cut}…`;
      break;
    }
  }
  return out;
}

export function sectorPage(code: string, lang: Lang): SectorPage | null {
  const sector = SECTORS.find((item) => item.code === code);
  if (!sector) return null;
  const txt = SECTOR_TEXTS[lang];
  const name = editionName(code, lang, pick(sector.name, lang));
  const tagline = editionTagline(code, lang) || pick(sector.name, lang);
  const modules = editionModules(code, lang);

  const owned = new Set<string>(sector.modules);
  const coreGroups: CoreGroup[] = MODULE_GROUPS.map((group) => ({
    id: group.id,
    label: pick(group.label, lang),
    modules: group.modules
      .filter((moduleCode: string) => owned.has(moduleCode))
      .map((moduleCode: string) => ({ code: moduleCode, label: pick(MODULE_INFO[moduleCode].label, lang), desc: pick(MODULE_INFO[moduleCode].desc, lang) })),
  })).filter((group) => group.modules.length > 0);

  const edition = EDITION_TEXTS[lang];
  const faq = [
    { q: txt.faq.free.q(name), a: txt.faq.free.a },
    ...(modules.length > 0 ? [{ q: txt.faq.modules.q(name), a: `${modules.map((m) => m.label).join(", ")}. ${edition.core}` }] : []),
    { q: txt.faq.adjust.q, a: edition.lead },
    { q: txt.faq.install.q, a: txt.faq.install.a },
  ];

  const index = SECTOR_CODES.indexOf(code);
  const related = [1, 2, 3, 4]
    .map((step) => SECTOR_CODES[(index + step) % SECTOR_CODES.length])
    .filter((other, position, all) => other !== code && all.indexOf(other) === position)
    .map((other) => ({ code: other, name: editionName(other, lang, pick(SECTORS.find((s) => s.code === other)!.name, lang)), tagline: editionTagline(other, lang) }));

  return {
    code,
    name,
    tagline,
    desc: pick(sector.desc, lang),
    modules,
    facts: editionHighlights(code),
    coreGroups,
    faq,
    seoTitle: fitTitle(name, [txt.titleSuffix, txt.titleSuffixShort]),
    seoDescription: fitDescription([`${name} : ${tagline}`, txt.descriptionTail, pick(sector.desc, lang)]),
    related,
  };
}

/** Accroche et libellés des éléments « badge » d'un module d'édition (facture, stock, suivi par étapes). */
export function badgeLabels(lang: Lang) {
  const t = EDITION_TEXTS[lang];
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return { invoice: cap(t.invoice), stock: cap(t.stock), workflow: cap(t.workflow) } as Record<string, string>;
}

/** Texte de la liste « Inclus dans toutes les éditions » (catalogue de l'ERP gratuit). */
export function freeIncluded(lang: Lang): string[] {
  return FREE_INCLUDED.map((item) => pick(item, lang));
}
