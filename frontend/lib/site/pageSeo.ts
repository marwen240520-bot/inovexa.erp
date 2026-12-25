// lib/site/pageSeo.ts
// Titre et description (balises <title> et meta description, partages Open Graph) des pages publiques, par langue.
// Titre : 60 caractères au plus, la marque à la fin ; description : de 110 à 160 caractères (au-delà, Google la coupe).
// Ces limites sont vérifiées pour chaque page et chaque langue par tests/site-seo.test.ts. L'accueil a les siens (components/home/homeSeo.ts),
// les secteurs et les articles les construisent à partir de leur contenu (lib/site/sectorPages.ts, content/site/posts).
import type { Lang } from "@/lib/i18n";

export type SeoPageName = "products" | "about" | "contact" | "privacy" | "terms" | "blog" | "register";

export interface PageSeoText {
  title: string;
  description: string;
}

export const PAGE_SEO: Record<SeoPageName, Record<Lang, PageSeoText>> = {
  products: {
    fr: {
      title: "Modules ERP | Stock, Ventes, Achats, Comptabilité – Inovexa",
      description:
        "Découvrez les modules d'Inovexa ERP : gestion commerciale, stock, fournisseurs, facturation, comptabilité, caisse, RH et plus. Gratuit, 100 % en ligne.",
    },
    en: {
      title: "ERP Modules | Stock, Sales, Purchasing, Accounting – Inovexa",
      description:
        "Explore Inovexa ERP modules: sales, stock, suppliers, invoicing, accounting, point of sale, HR and more. Free, 100% online, switched on for your sector.",
    },
    es: {
      title: "Módulos ERP | Stock, Ventas, Compras, Contabilidad – Inovexa",
      description:
        "Descubra los módulos de Inovexa ERP: ventas, stock, proveedores, facturación, contabilidad, caja, RR. HH. y más. Gratis, 100 % en línea, según su sector.",
    },
  },
  about: {
    fr: {
      title: "À propos d'Inovexa ERP, conçu à Tunis | MSAI Systems",
      description:
        "Inovexa ERP est un logiciel de gestion 100 % en ligne conçu à Tunis par MSAI Systems pour toutes les entreprises : facturation, stock, comptabilité, caisse.",
    },
    en: {
      title: "About Inovexa ERP, designed in Tunis | MSAI Systems",
      description:
        "Inovexa ERP is 100% online business software designed in Tunis by MSAI Systems for companies in any country: invoicing, stock, accounting and point of sale.",
    },
    es: {
      title: "Quiénes somos: Inovexa ERP, diseñado en Túnez | MSAI",
      description:
        "Inovexa ERP es un software de gestión 100 % en línea, diseñado en Túnez por MSAI Systems para empresas de todo el mundo: facturación, stock, contabilidad, caja.",
    },
  },
  contact: {
    fr: {
      title: "Contact : parlons de votre entreprise | Inovexa ERP",
      description:
        "Une question sur Inovexa ERP ou sur votre compte ? Écrivez-nous : nous répondons sous 24 heures. Le compte se crée en ligne, gratuitement, sans carte bancaire.",
    },
    en: {
      title: "Contact Inovexa ERP: let's talk about your business",
      description:
        "A question about Inovexa ERP or your account? Write to us: we reply within 24 hours. Inovexa ERP is free and 100% online, and you create your account online.",
    },
    es: {
      title: "Contacto: hablemos de su empresa | Inovexa ERP",
      description:
        "¿Una pregunta sobre Inovexa ERP o su cuenta? Escríbanos: respondemos en 24 horas. Inovexa ERP es gratuito y 100 % en línea: la cuenta se crea en línea.",
    },
  },
  privacy: {
    fr: {
      title: "Politique de confidentialité | Inovexa ERP",
      description:
        "Politique de confidentialité d'Inovexa ERP : comment nous collectons, utilisons, conservons et protégeons vos données personnelles sur notre ERP en ligne.",
    },
    en: {
      title: "Privacy Policy and Data Protection | Inovexa ERP",
      description:
        "Inovexa ERP Privacy Policy: how we collect, use, store and protect your personal information across our online ERP platform and this website.",
    },
    es: {
      title: "Política de privacidad y datos | Inovexa ERP",
      description:
        "Política de privacidad de Inovexa ERP: cómo recopilamos, usamos, almacenamos y protegemos tu información personal en nuestra plataforma ERP en línea.",
    },
  },
  terms: {
    fr: {
      title: "Conditions d'utilisation | Inovexa ERP",
      description:
        "Conditions d'utilisation d'Inovexa ERP : l'accord juridique qui régit l'utilisation de notre ERP en ligne, de notre site web et des services associés.",
    },
    en: {
      title: "Terms of Service | Inovexa ERP",
      description:
        "Inovexa ERP Terms of Service: the legal agreement that governs your use of our online ERP platform, our website and the related services.",
    },
    es: {
      title: "Términos de servicio | Inovexa ERP",
      description:
        "Términos de servicio de Inovexa ERP: el acuerdo legal que regula el uso de nuestro ERP en línea, de nuestro sitio web y de los servicios relacionados.",
    },
  },
  blog: {
    fr: {
      title: "Blog ERP : guides, comparatifs et conseils | Inovexa ERP",
      description:
        "Guides ERP pour les entreprises en croissance : choisir un ERP, gérer le stock, comparer les logiciels, ERP cloud et conseils par secteur. Par l'équipe Inovexa.",
    },
    en: {
      title: "ERP Blog: Guides, Comparisons and Advice | Inovexa ERP",
      description:
        "ERP guides for growing businesses: how to choose an ERP, stock management, software comparisons, cloud ERP and advice by industry from the Inovexa team.",
    },
    es: {
      title: "Blog ERP: guías, comparativas y consejos | Inovexa ERP",
      description:
        "Guías ERP para empresas en crecimiento: cómo elegir un ERP, gestión de stock, comparativas de software, ERP en la nube y consejos por sector.",
    },
  },
  register: {
    fr: {
      title: "Créer un compte gratuit | Inovexa ERP",
      description:
        "Créez votre compte Inovexa ERP : gratuit, 100 % en ligne et sans carte bancaire. Choisissez votre secteur, les modules utiles sont activés pour vous.",
    },
    en: {
      title: "Create a Free Account | Inovexa ERP",
      description:
        "Create your Inovexa ERP account: free, 100% online and no bank card needed. Pick your sector and the modules you need are switched on for you.",
    },
    es: {
      title: "Crear una cuenta gratuita | Inovexa ERP",
      description:
        "Crea tu cuenta de Inovexa ERP: gratuita, 100 % en línea y sin tarjeta. Elige tu sector y se activan los módulos que necesitas.",
    },
  },
};
