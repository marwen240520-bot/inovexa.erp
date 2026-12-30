// components/home/homeMarkets.ts
// La page d'accueil parle au marché de la personne : le titre (H1), le sous-titre et les trois garanties du premier écran changent selon le
// pays du visiteur (lib/site/countryMarket.ts), ainsi que le titre et la description de la page. Sans pays connu (poste de développement,
// robots d'exploration, pays qui n'est cité sur aucune page marché), c'est le texte général de homeTexts.ts / homeSeo.ts qui s'affiche.
//
// Règle d'or : rien ici n'est nouveau. Chaque fait (fichier TEIF pour El Fatoora, TVA 0, 7, 13 et 19 %, paie CNSS, devises et décimales,
// identifiants fiscaux, langues de l'interface, utilisateurs illimités…) est tiré des pages marchés (content/site/markets/<code>.json), elles-mêmes
// vérifiées contre le code (docs/SEO-MARCHES.md). Ce qui n'existe pas n'est pas promis : ni arabe, ni ZATCA, ni e-facturation hors Tunisie,
// ni portugais. tests/home-markets.test.ts garde ces limites et vérifie que les faits cités se retrouvent sur la page marché correspondante.
// Le premier écran d'un marché dit « fichier TEIF pour El Fatoora » (ce que fait le produit) et jamais « connecté à El Fatoora ».
//
// Le titre (H1) et le titre de l'onglet disent une promesse en mots courants, sans sigle ni liste de monnaies ou de pays : « intelligent, efficace et
// centralisé » pour la Tunisie, « votre devise et vos taux de TVA » pour l'Afrique du Nord, « gérez toute l'entreprise, en équipe » pour le Golfe, etc.
// Le détail technique (TEIF, El Fatoora, TVA 0/7/13/19 %, paie CNSS, codes de monnaie, identifiants fiscaux) est dans le sous-titre, les garanties et
// les cartes, juste en dessous. Chaque promesse du titre est écrite sur la page du marché (content/site/markets/<code>.json) : équipe sans limite
// d'utilisateurs et comptabilité (Golfe), projets avec budget (Moyen-Orient), rapprochement bancaire (Europe), paiements partiels et relances
// (Amérique du Sud), votre devise et vos taux de TVA (Afrique du Nord) ; « intelligent » renvoie à l'assistant IA intégré, « centralisé » à une seule
// application pour toute l'entreprise. tests/home-markets.test.ts garde la forme (pas de sigle dans un titre, Tunisie en trois adjectifs).
import type { MarketCode } from "@/lib/site/marketCodes";
import { HOME_TEXTS, type HomeLang } from "./homeTexts";

/** Ce que le premier écran change d'un marché à l'autre. */
export interface HomeHero {
  /** H1 de la page. */
  title: string;
  subtitle: string;
  /** Trois garanties courtes, sous les boutons. */
  trust: string[];
}

/** Titre (60 caractères au plus) et description (110 à 160) de la page pour un marché. */
export interface HomeMarketSeo {
  title: string;
  description: string;
}

/** Carte d'un marché dans la section « Votre marché » de la page d'accueil. */
export interface HomeMarketCard {
  /** Pays cités (liste courte). */
  countries: string;
  /** Une phrase : ce que l'ERP gère dans la région. */
  pitch: string;
}

export const HOME_HERO_BY_MARKET: Record<HomeLang, Record<MarketCode, HomeHero>> = {
  fr: {
    tunisia: {
      title: "ERP gratuit pour la Tunisie : intelligent, efficace et centralisé",
      subtitle:
        "Fichier TEIF pour El Fatoora, TVA 0, 7, 13 et 19 %, timbre fiscal, retenue à la source, paie CNSS et caisse : les règles tunisiennes sont intégrées. Gratuit et 100 % en ligne.",
      trust: ["Gratuit, sans carte bancaire", "Dinar à trois décimales, TVA tunisienne", "Fichier TEIF pour El Fatoora"],
    },
    "north-africa": {
      title: "ERP gratuit pour l'Afrique du Nord : votre devise et vos taux de TVA",
      subtitle:
        "Facturez en dirhams, dinars ou livres avec les bonnes décimales, saisissez vos taux de TVA et votre identifiant fiscal (ICE, NIF…), et gérez stock, achats, caisse et livraisons. Gratuit et 100 % en ligne.",
      trust: ["Gratuit, sans carte bancaire", "Votre devise, vos taux de TVA", "Interface en français ou en anglais"],
    },
    gulf: {
      title: "ERP gratuit pour le Golfe : gérez toute l'entreprise, en équipe",
      subtitle:
        "Facturez dans la devise de votre société avec les bonnes décimales (deux ou trois), fixez vos taux de TVA et votre identifiant fiscal, et gérez stock, achats, caisse et comptabilité en équipe. Gratuit et 100 % en ligne.",
      trust: ["Gratuit, sans carte bancaire", "Utilisateurs illimités", "Interface en anglais"],
    },
    "middle-east": {
      title: "ERP gratuit pour le Moyen-Orient : votre devise, vos projets",
      subtitle:
        "Dinars à trois décimales, livre libanaise, livre turque : facturez dans votre devise, saisissez vos taux de TVA, et gérez stock, achats, caisse, comptabilité et projets avec leur budget. Gratuit et 100 % en ligne.",
      trust: ["Gratuit, sans carte bancaire", "Utilisateurs illimités", "Interface en anglais ou en français"],
    },
    europe: {
      title: "ERP gratuit pour l'Europe : de la facture au rapprochement bancaire",
      subtitle:
        "Facturez en euros, livres sterling ou francs suisses, réglez vos taux de TVA et tenez la comptabilité avec rapprochement bancaire et déclaration de TVA. Interface en français, anglais et espagnol. Gratuit et 100 % en ligne.",
      trust: ["Gratuit, sans carte bancaire", "Comptabilité et déclaration de TVA", "Interface en français, anglais, espagnol"],
    },
    "south-america": {
      title: "ERP gratuit pour l'Amérique du Sud : paiements partiels et relances",
      subtitle:
        "Interface en espagnol, votre devise, vos taux de TVA (IVA) et votre identifiant fiscal (RUT, NIT, RUC, CUIT…), avec paiements partiels et relances des factures en retard. Gratuit et 100 % en ligne.",
      trust: ["Gratuit, sans carte bancaire", "Interface en espagnol", "Utilisateurs illimités"],
    },
  },
  en: {
    tunisia: {
      title: "Free ERP for Tunisia: intelligent, efficient and centralized",
      subtitle:
        "TEIF file for El Fatoora, 0, 7, 13 and 19% VAT, stamp duty, withholding tax, CNSS payroll and point of sale: Tunisian rules are built in. Free and 100% online.",
      trust: ["Free, no bank card", "Tunisian dinar to three decimals, Tunisian VAT", "TEIF file for El Fatoora"],
    },
    "north-africa": {
      title: "Free ERP for North Africa: your currency and your VAT rates",
      subtitle:
        "Invoice in dirhams, dinars or pounds with the right decimals, enter your own VAT rates and tax ID (ICE, NIF…), and run stock, purchasing, point of sale and deliveries. Free and 100% online.",
      trust: ["Free, no bank card", "Your currency, your VAT rates", "Interface in French or English"],
    },
    gulf: {
      title: "Free ERP for the Gulf: run your whole business as a team",
      subtitle:
        "Invoice in your company's currency with the right decimals (two or three), set your own VAT rates and tax ID, and run stock, purchasing, point of sale and accounting as a team. Free and 100% online.",
      trust: ["Free, no bank card", "Unlimited users", "Interface in English"],
    },
    "middle-east": {
      title: "Free ERP for the Middle East: your currency, your projects",
      subtitle:
        "Dinars to three decimals, Lebanese pound, Turkish lira: invoice in your currency, enter your own VAT rates, and run stock, purchasing, point of sale, accounting and projects with their budget. Free and 100% online.",
      trust: ["Free, no bank card", "Unlimited users", "Interface in English or French"],
    },
    europe: {
      title: "Free ERP for Europe: from invoice to bank reconciliation",
      subtitle:
        "Invoice in euros, pounds sterling or Swiss francs, set your own VAT rates and keep the books with bank reconciliation and VAT return. Interface in French, English and Spanish. Free and 100% online.",
      trust: ["Free, no bank card", "Accounting and VAT return", "French, English and Spanish interface"],
    },
    "south-america": {
      title: "Free ERP for South America: partial payments and reminders",
      subtitle:
        "Interface in Spanish, your currency, your VAT (IVA) rates and your tax ID (RUT, NIT, RUC, CUIT…), with partial payments and reminders for overdue invoices. Free and 100% online.",
      trust: ["Free, no bank card", "Interface in Spanish", "Unlimited users"],
    },
  },
  es: {
    tunisia: {
      title: "ERP gratuito para Túnez: inteligente, eficaz y centralizado",
      subtitle:
        "Archivo TEIF para El Fatoora, IVA del 0, 7, 13 y 19 %, timbre fiscal, retención en origen, nómina CNSS y caja: las reglas tunecinas están integradas. Gratuito y 100 % en línea.",
      trust: ["Gratis, sin tarjeta bancaria", "Dinar tunecino con tres decimales, IVA tunecino", "Archivo TEIF para El Fatoora"],
    },
    "north-africa": {
      title: "ERP gratuito para el norte de África: su moneda y sus tipos de IVA",
      subtitle:
        "Facture en dirhams, dinares o libras con los decimales correctos, introduzca sus tipos de IVA y su identificación fiscal (ICE, NIF…) y gestione stock, compras, caja y entregas. Gratuito y 100 % en línea.",
      trust: ["Gratis, sin tarjeta bancaria", "Su moneda, sus tipos de IVA", "Interfaz en español, francés o inglés"],
    },
    gulf: {
      title: "ERP gratuito para el Golfo: gestione toda su empresa en equipo",
      subtitle:
        "Facture en la moneda de su empresa con los decimales correctos (dos o tres), fije sus tipos de IVA y su identificación fiscal, y gestione stock, compras, caja y contabilidad en equipo. Gratuito y 100 % en línea.",
      trust: ["Gratis, sin tarjeta bancaria", "Usuarios ilimitados", "Interfaz en inglés, francés o español"],
    },
    "middle-east": {
      title: "ERP gratuito para Oriente Medio: su moneda, sus proyectos",
      subtitle:
        "Dinares con tres decimales, libra libanesa, lira turca: facture en su moneda, introduzca sus tipos de IVA y gestione stock, compras, caja, contabilidad y proyectos con su presupuesto. Gratuito y 100 % en línea.",
      trust: ["Gratis, sin tarjeta bancaria", "Usuarios ilimitados", "Interfaz en inglés, francés o español"],
    },
    europe: {
      title: "ERP gratuito para Europa: de la factura a la conciliación bancaria",
      subtitle:
        "Facture en euros, libras esterlinas o francos suizos, defina sus tipos de IVA y lleve la contabilidad con conciliación bancaria y declaración de IVA. Interfaz en español, francés e inglés. Gratuito y 100 % en línea.",
      trust: ["Gratis, sin tarjeta bancaria", "Contabilidad y declaración de IVA", "Interfaz en español, francés e inglés"],
    },
    "south-america": {
      title: "ERP gratuito para Sudamérica: pagos parciales y recordatorios",
      subtitle:
        "Interfaz en español, su moneda, sus tipos de IVA y su identificación fiscal (RUT, NIT, RUC, CUIT…), con pagos parciales y recordatorios de las facturas vencidas. Gratuito y 100 % en línea.",
      trust: ["Gratis, sin tarjeta bancaria", "Interfaz en español", "Usuarios ilimitados"],
    },
  },
};

export const HOME_SEO_BY_MARKET: Record<HomeLang, Record<MarketCode, HomeMarketSeo>> = {
  fr: {
    tunisia: {
      title: "ERP gratuit Tunisie : intelligent et centralisé | Inovexa",
      description:
        "Inovexa ERP pour la Tunisie : fichier TEIF pour El Fatoora, TVA 0, 7, 13 et 19 %, timbre fiscal, retenue à la source, paie CNSS. Gratuit, 100 % en ligne.",
    },
    "north-africa": {
      title: "ERP gratuit Afrique du Nord : devise et TVA | Inovexa ERP",
      description:
        "Inovexa ERP pour le Maroc, l'Algérie, la Libye et l'Égypte : factures en dirhams, dinars ou livres, vos taux de TVA, stock et caisse. Gratuit et 100 % en ligne.",
    },
    gulf: {
      title: "ERP gratuit Golfe : utilisateurs illimités | Inovexa",
      description:
        "Inovexa ERP pour le Golfe : factures en SAR, AED, QAR, KWD, BHD ou OMR avec les bonnes décimales, vos taux de TVA, stock et caisse. Gratuit, 100 % en ligne.",
    },
    "middle-east": {
      title: "ERP gratuit Moyen-Orient : devise et projets | Inovexa",
      description:
        "Inovexa ERP pour la Jordanie, le Liban, l'Irak et la Turquie : dinars à trois décimales, vos taux de TVA, stock, caisse et projets. Gratuit, 100 % en ligne.",
    },
    europe: {
      title: "ERP gratuit Europe : rapprochement bancaire | Inovexa",
      description:
        "Inovexa ERP pour l'Europe : factures en euros, livres sterling ou francs suisses, taux de TVA libres, comptabilité, rapprochement bancaire. Gratuit, en ligne.",
    },
    "south-america": {
      title: "ERP gratuit en espagnol pour l'Amérique du Sud | Inovexa",
      description:
        "Inovexa ERP en espagnol pour l'Amérique du Sud : votre devise, votre IVA, votre identifiant fiscal (RUT, NIT, RUC, CUIT), stock et factures. Gratuit, en ligne.",
    },
  },
  en: {
    tunisia: {
      title: "Free ERP for Tunisia: intelligent and centralized | Inovexa",
      description:
        "Inovexa ERP for Tunisia: TEIF file for El Fatoora, 0, 7, 13 and 19% VAT, stamp duty, withholding tax and CNSS payroll. Free, 100% online, no bank card.",
    },
    "north-africa": {
      title: "Free ERP for North Africa: currency and VAT | Inovexa",
      description:
        "Inovexa ERP for Morocco, Algeria, Libya and Egypt: invoices in dirhams, dinars or pounds, your own VAT rates, stock and point of sale. Free and 100% online.",
    },
    gulf: {
      title: "Free ERP for the Gulf: no user limit | Inovexa ERP",
      description:
        "Inovexa ERP for the Gulf: invoices in SAR, AED, QAR, KWD, BHD or OMR with the right decimals, your own VAT rates, stock and point of sale. Free, 100% online.",
    },
    "middle-east": {
      title: "Free ERP for the Middle East: currency, projects | Inovexa",
      description:
        "Inovexa ERP for Jordan, Lebanon, Iraq and Türkiye: dinars to three decimals, your own VAT rates, stock, point of sale and projects. Free and 100% online.",
    },
    europe: {
      title: "Free ERP for Europe: bank reconciliation | Inovexa ERP",
      description:
        "Inovexa ERP for Europe: invoices in euros, pounds sterling or Swiss francs, your own VAT rates, accounting and bank reconciliation. Free and 100% online.",
    },
    "south-america": {
      title: "Free ERP in Spanish for South America | Inovexa ERP",
      description:
        "Inovexa ERP in Spanish for South America: your currency, your VAT (IVA), your tax ID (RUT, NIT, RUC, CUIT), stock and invoices. Free and 100% online.",
    },
  },
  es: {
    tunisia: {
      title: "ERP gratuito Túnez: inteligente y centralizado | Inovexa",
      description:
        "Inovexa ERP para Túnez: archivo TEIF para El Fatoora, IVA del 0, 7, 13 y 19 %, timbre fiscal, retención en origen y nómina CNSS. Gratuito y 100 % en línea.",
    },
    "north-africa": {
      title: "ERP gratuito norte de África: moneda e IVA | Inovexa",
      description:
        "Inovexa ERP para Marruecos, Argelia, Libia y Egipto: facturas en dirhams, dinares o libras, sus tipos de IVA, stock y caja. Gratuito y 100 % en línea.",
    },
    gulf: {
      title: "ERP gratuito Golfo: usuarios ilimitados | Inovexa",
      description:
        "Inovexa ERP para el Golfo: facturas en SAR, AED, QAR, KWD, BHD u OMR con los decimales correctos, sus tipos de IVA, stock y caja. Gratuito y 100 % en línea.",
    },
    "middle-east": {
      title: "ERP gratuito Oriente Medio: moneda y proyectos | Inovexa",
      description:
        "Inovexa ERP para Jordania, Líbano, Irak y Turquía: dinares con tres decimales, sus tipos de IVA, stock, caja y proyectos. Gratuito y 100 % en línea.",
    },
    europe: {
      title: "ERP gratuito Europa: conciliación bancaria | Inovexa",
      description:
        "Inovexa ERP para Europa: facturas en euros, libras esterlinas o francos suizos, tipos de IVA libres, contabilidad y conciliación bancaria. Gratuito y en línea.",
    },
    "south-america": {
      title: "ERP gratuito en español para Sudamérica | Inovexa ERP",
      description:
        "Inovexa ERP en español para Sudamérica: su moneda, su IVA, su identificación fiscal (RUT, NIT, RUC, CUIT), stock y facturas. Gratuito y 100 % en línea.",
    },
  },
};

export const HOME_MARKET_CARDS: Record<HomeLang, Record<MarketCode, HomeMarketCard>> = {
  fr: {
    tunisia: {
      countries: "Tunisie",
      pitch: "Fichier TEIF pour El Fatoora, TVA 0, 7, 13 et 19 %, timbre fiscal, retenue à la source et paie CNSS.",
    },
    "north-africa": {
      countries: "Maroc, Algérie, Libye, Égypte",
      pitch: "Dirhams, dinars et livres avec les bonnes décimales, vos taux de TVA et votre identifiant fiscal (ICE, NIF…).",
    },
    gulf: {
      countries: "Arabie saoudite, Émirats, Qatar, Koweït, Bahreïn, Oman",
      pitch: "SAR, AED, QAR, KWD, BHD et OMR avec deux ou trois décimales, vos taux de TVA, utilisateurs illimités.",
    },
    "middle-east": {
      countries: "Jordanie, Liban, Irak, Turquie",
      pitch: "Dinars à trois décimales, livre libanaise et livre turque, vos taux de TVA, projets avec leur budget.",
    },
    europe: {
      countries: "France, Espagne, Italie, Portugal, Allemagne et plus",
      pitch: "Euro, livre sterling ou franc suisse, taux de TVA libres, comptabilité avec rapprochement bancaire.",
    },
    "south-america": {
      countries: "Argentine, Chili, Colombie, Pérou, Uruguay et plus",
      pitch: "Interface en espagnol, votre devise et votre IVA, identifiant fiscal libre (RUT, NIT, RUC, CUIT…).",
    },
  },
  en: {
    tunisia: {
      countries: "Tunisia",
      pitch: "TEIF file for El Fatoora, 0, 7, 13 and 19% VAT, stamp duty, withholding tax and CNSS payroll.",
    },
    "north-africa": {
      countries: "Morocco, Algeria, Libya, Egypt",
      pitch: "Dirhams, dinars and pounds with the right decimals, your own VAT rates and tax ID (ICE, NIF…).",
    },
    gulf: {
      countries: "Saudi Arabia, UAE, Qatar, Kuwait, Bahrain, Oman",
      pitch: "SAR, AED, QAR, KWD, BHD and OMR with two or three decimals, your own VAT rates, unlimited users.",
    },
    "middle-east": {
      countries: "Jordan, Lebanon, Iraq, Türkiye",
      pitch: "Dinars to three decimals, Lebanese pound and Turkish lira, your own VAT rates, projects with their budget.",
    },
    europe: {
      countries: "France, Spain, Italy, Portugal, Germany and more",
      pitch: "Euro, pound sterling or Swiss franc, free VAT rates, accounting with bank reconciliation.",
    },
    "south-america": {
      countries: "Argentina, Chile, Colombia, Peru, Uruguay and more",
      pitch: "Interface in Spanish, your currency and your IVA, free-format tax ID (RUT, NIT, RUC, CUIT…).",
    },
  },
  es: {
    tunisia: {
      countries: "Túnez",
      pitch: "Archivo TEIF para El Fatoora, IVA del 0, 7, 13 y 19 %, timbre fiscal, retención en origen y nómina CNSS.",
    },
    "north-africa": {
      countries: "Marruecos, Argelia, Libia, Egipto",
      pitch: "Dirhams, dinares y libras con los decimales correctos, sus tipos de IVA y su identificación fiscal (ICE, NIF…).",
    },
    gulf: {
      countries: "Arabia Saudí, Emiratos, Catar, Kuwait, Baréin, Omán",
      pitch: "SAR, AED, QAR, KWD, BHD y OMR con dos o tres decimales, sus tipos de IVA, usuarios ilimitados.",
    },
    "middle-east": {
      countries: "Jordania, Líbano, Irak, Turquía",
      pitch: "Dinares con tres decimales, libra libanesa y lira turca, sus tipos de IVA, proyectos con su presupuesto.",
    },
    europe: {
      countries: "Francia, España, Italia, Portugal, Alemania y más",
      pitch: "Euro, libra esterlina o franco suizo, tipos de IVA libres, contabilidad con conciliación bancaria.",
    },
    "south-america": {
      countries: "Argentina, Chile, Colombia, Perú, Uruguay y más",
      pitch: "Interfaz en español, su moneda y su IVA, identificación fiscal de formato libre (RUT, NIT, RUC, CUIT…).",
    },
  },
};

/**
 * Premier écran de la page pour une langue et un marché : celui du marché s'il existe, sinon le texte général (HOME_TEXTS).
 * `market` vient du pays du visiteur ; null = texte général (robots, pays non cité sur une page marché, poste de développement).
 */
export function homeHero(lang: HomeLang, market: MarketCode | null | undefined): HomeHero {
  if (market) return HOME_HERO_BY_MARKET[lang][market];
  const general = HOME_TEXTS[lang];
  return { title: general.title, subtitle: general.subtitle, trust: general.trust };
}
