// components/home/homeSeo.ts
// Titre et description de la page d'accueil pour les moteurs de recherche et les aperçus de partage, par langue.
// Le titre reste sous ~60 caractères et la description sous ~160 pour ne pas être coupés dans les résultats.

import type { HomeLang } from "./homeTexts";

export interface HomeSeo {
  title: string;
  description: string;
  /** Code de langue des balises Open Graph (og:locale). */
  locale: string;
}

export const HOME_SEO: Record<HomeLang, HomeSeo> = {
  fr: {
    title: "Inovexa ERP – ERP gratuit 100 % en ligne pour PME",
    description:
      "Ventes, stock, factures, comptabilité, paie et caisse dans une seule application. ERP gratuit, 100 % en ligne, adapté à votre secteur. Sans carte bancaire.",
    locale: "fr_FR",
  },
  en: {
    title: "Inovexa ERP – Free, 100% Online ERP for Growing Businesses",
    description:
      "Sales, inventory, invoicing, accounting, payroll and point of sale in one app. Free, 100% online ERP tailored to your industry. No credit card.",
    locale: "en_US",
  },
  es: {
    title: "Inovexa ERP – ERP gratuito 100 % en línea para empresas",
    description:
      "Ventas, inventario, facturas, contabilidad, nómina y caja en una sola aplicación. ERP gratuito, 100 % en línea, adaptado a tu sector. Sin tarjeta.",
    locale: "es_ES",
  },
};
