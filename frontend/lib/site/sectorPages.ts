// lib/site/sectorPages.ts
// Pages « secteur » (/sectors et /sectors/<code>) : une page par édition d'Inovexa ERP (Commerce, Santé, Restauration…).
// Tout vient du catalogue réel de l'ERP (lib/catalog.ts et lib/editions.ts, eux-mêmes contrôlés contre le serveur par des tests) :
// nom, accroche, description, modules métier, modules de gestion inclus. Les phrases autour (titres, questions fréquentes) ne font que
// reprendre ce que le site affirme déjà (ERP gratuit, 100 % en ligne, sans carte bancaire, modules activés à l'inscription et ajustables).
// Aucun chiffre, client ni témoignage inventé. Depuis la v16, chaque page reçoit en plus un contenu PROPRE à son secteur (lib/site/sectorStories.ts :
// introduction, trois situations de tous les jours avec leurs modules, trois questions fréquentes du métier, articles liés) : deux pages de secteur
// ne partagent plus que les blocs du catalogue. Pur (sans serveur) : testé par tests/site-sectors.test.ts et tests/site-sector-stories.test.ts.
import { FREE_INCLUDED, MODULE_GROUPS, MODULE_INFO, SECTORS, pick, type CatalogModule } from "@/lib/catalog";
import { EDITION_TEXTS, editionHighlights, editionModules, editionName, editionTagline, sortEditions, type EditionModuleView } from "@/lib/editions";
import type { Lang } from "@/lib/i18n";
import postsIndex from "@/content/site/posts/index.json";
import { localizedPath, postPath } from "@/lib/site/paths";
import { sectorArticleBases, sectorStory } from "@/lib/site/sectorStories";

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
  /** Lien sous la liste des modules de gestion : leur description complète est sur la page Produits (une seule fois, pas sur 19 pages). */
  coreMore: (count: number) => string;
  freeTitle: string;
  faqTitle: string;
  relatedTitle: string;
  seeEdition: string;
  allSectors: string;
  introTitle: (name: string) => string;
  scenariosTitle: string;
  scenariosLead: string;
  modulesInvolved: string;
  articlesTitle: string;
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
    hubSeoTitle: "ERP par secteur : commerce, industrie, hôtellerie | Inovexa",
    hubSeoDescription:
      "Commerce, santé, restauration, BTP, industrie, textile… choisissez l'édition d'Inovexa ERP de votre secteur. Modules métier inclus, gratuit, 100 % en ligne.",
    modulesTitle: "Les modules propres à votre métier",
    modulesLead: "Activés d'office à l'inscription ; vous pourrez les ajuster plus tard.",
    coreTitle: "Et toute la gestion de l'entreprise",
    coreMore: (count) => `Voir le détail des ${count} modules de gestion`,
    freeTitle: "Gratuit, 100 % en ligne",
    faqTitle: "Questions fréquentes",
    relatedTitle: "Autres éditions métier",
    seeEdition: "Voir l'édition",
    allSectors: "Tous les secteurs",
    introTitle: (name) => `${name} : l'ERP de votre métier en pratique`,
    scenariosTitle: "Trois situations de tous les jours",
    scenariosLead: "Ce que fait l'édition, étape par étape, avec les modules concernés.",
    modulesInvolved: "Modules concernés",
    articlesTitle: "Pour aller plus loin",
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
    hubSeoTitle: "ERP by Industry: Retail, Manufacturing, Hotels | Inovexa",
    hubSeoDescription:
      "Retail, healthcare, restaurants, construction, manufacturing, textile… pick the Inovexa ERP edition for your sector. Trade modules included, free, 100% online.",
    modulesTitle: "Modules built for your trade",
    modulesLead: "Switched on from day one; you can adjust them later.",
    coreTitle: "Plus everything to run the business",
    coreMore: (count) => `See the detail of the ${count} management modules`,
    freeTitle: "Free, 100% online",
    faqTitle: "Frequently asked questions",
    relatedTitle: "Other industry editions",
    seeEdition: "See the edition",
    allSectors: "All industries",
    introTitle: (name) => `${name}: the ERP for your trade, in practice`,
    scenariosTitle: "Three everyday situations",
    scenariosLead: "What the edition does, step by step, with the modules involved.",
    modulesInvolved: "Modules involved",
    articlesTitle: "Further reading",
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
    hubSeoTitle: "ERP por sector: comercio, industria, hoteles | Inovexa",
    hubSeoDescription:
      "Comercio, salud, restauración, construcción, industria… elija la edición de Inovexa ERP de su sector. Módulos sectoriales incluidos, gratis, 100 % en línea.",
    modulesTitle: "Los módulos propios de su oficio",
    modulesLead: "Se activan de entrada; podrá ajustarlos más tarde.",
    coreTitle: "Y toda la gestión de la empresa",
    coreMore: (count) => `Ver el detalle de los ${count} módulos de gestión`,
    freeTitle: "Gratuito, 100 % en línea",
    faqTitle: "Preguntas frecuentes",
    relatedTitle: "Otras ediciones sectoriales",
    seeEdition: "Ver la edición",
    allSectors: "Todos los sectores",
    introTitle: (name) => `${name}: el ERP de su oficio, en la práctica`,
    scenariosTitle: "Tres situaciones de cada día",
    scenariosLead: "Lo que hace la edición, paso a paso, con los módulos implicados.",
    modulesInvolved: "Módulos implicados",
    articlesTitle: "Para ir más lejos",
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

/** Un module cité dans une situation : module de l'édition (ancre de la page) ou module de gestion (page Produits). */
export interface StoryModuleLink {
  key: string;
  label: string;
  kind: "edition" | "core";
  href: string;
}

export interface StoryScenarioView {
  title: string;
  text: string;
  modules: StoryModuleLink[];
}

export interface SectorArticle {
  slug: string;
  title: string;
  description: string;
  href: string;
}

export interface SectorPage {
  code: string;
  name: string;
  tagline: string;
  desc: string;
  /** Introduction propre au secteur (2 paragraphes). */
  intro: string[];
  scenarios: StoryScenarioView[];
  articles: SectorArticle[];
  modules: EditionModuleView[];
  facts: { invoice: number; stock: number; workflow: number };
  coreGroups: CoreGroup[];
  /** Nombre de modules de gestion inclus dans l'édition (tous groupes confondus). */
  coreCount: number;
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

/** Ancre d'un module de l'édition sur la page du secteur. */
export function editionModuleAnchor(key: string): string {
  return `module-${key}`;
}

/** Résout les modules cités par une situation (« cle » ou « core:code ») en liens ; les références inconnues sont ignorées (un test les interdit). */
function storyModules(refs: string[], lang: Lang, owned: Set<string>, modules: EditionModuleView[]): StoryModuleLink[] {
  const links: StoryModuleLink[] = [];
  for (const ref of refs) {
    if (ref.startsWith("core:")) {
      const coreCode = ref.slice(5);
      const info = MODULE_INFO[coreCode as CatalogModule];
      if (info && owned.has(coreCode)) links.push({ key: ref, label: pick(info.label, lang), kind: "core", href: `${localizedPath("/products", lang)}#module-${coreCode}` });
    } else {
      const found = modules.find((module) => module.key === ref);
      if (found) links.push({ key: ref, label: found.label, kind: "edition", href: `#${editionModuleAnchor(ref)}` });
    }
  }
  return links;
}

/** Articles du blog liés à un secteur, dans la langue de la page (un article qui n'existe pas dans cette langue n'est pas proposé). */
function sectorArticles(code: string, lang: Lang): SectorArticle[] {
  const heads = postsIndex as unknown as { slug: string; lang: string; base: string; title: string; description: string }[];
  const out: SectorArticle[] = [];
  for (const base of sectorArticleBases(code)) {
    const head = heads.find((post) => post.base === base && post.lang === lang);
    if (head) out.push({ slug: head.slug, title: head.title, description: head.description, href: postPath(head.slug) });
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
  const story = sectorStory(code, lang);
  const faq = [
    // D'abord les questions propres au métier, puis celles que partagent toutes les éditions.
    ...(story?.faq ?? []),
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
    intro: story?.intro ?? [],
    scenarios: (story?.scenarios ?? []).map((scenario) => ({ title: scenario.title, text: scenario.text, modules: storyModules(scenario.modules, lang, owned, modules) })),
    articles: sectorArticles(code, lang),
    modules,
    facts: editionHighlights(code),
    coreGroups,
    coreCount: coreGroups.reduce((total, group) => total + group.modules.length, 0),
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
