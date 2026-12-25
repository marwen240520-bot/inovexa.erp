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
    title: "Inovexa ERP Tunisie | Logiciel ERP Cloud pour Entreprises",
    description:
      "Gérez vos ventes, stocks, achats, factures et finances avec Inovexa ERP. Une solution de gestion gratuite et en ligne pour votre entreprise en Tunisie.",
    locale: "fr_FR",
  },
  en: {
    title: "Inovexa ERP | Free Cloud ERP Software for Businesses",
    description:
      "Manage sales, stock, purchasing, invoices and finances with Inovexa ERP: free, 100% online business software built in Tunis for companies in any country.",
    locale: "en_US",
  },
  es: {
    title: "Inovexa ERP | Software ERP en la nube para empresas",
    description:
      "Gestione ventas, stock, compras, facturas y finanzas con Inovexa ERP: software de gestión gratuito y 100 % en línea, creado en Túnez para cualquier país.",
    locale: "es_ES",
  },
};
