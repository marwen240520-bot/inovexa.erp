// components/home/homeTexts.ts
// Textes de la page d'accueil en français, anglais et espagnol.
// Inovexa ERP est GRATUIT et 100 % en ligne : aucun essai à durée limitée, aucune formule, aucun prix.
// {n} est remplacé par un nombre.

import { NERO_NAME } from "@/lib/nero";

export type HomeLang = "fr" | "en" | "es";

export interface HomeText {
  /** H1, sous-titre et garanties du premier écran : texte GÉNÉRAL ; un visiteur d'un des six marchés reçoit celui de son marché (homeMarkets.ts › homeHero). */
  title: string;
  subtitle: string;
  startCta: string;
  loginCta: string;
  dashboardCta: string;
  productsCta: string;
  trust: string[];
  header: { home: string; products: string; sectors: string; blog: string; about: string; contact: string; start: string; login: string; language: string };
  testimonials: { eyebrow: string; title: string; label: string; items: { quote: string; name: string; role: string }[] };
  why: { eyebrow: string; title: string; lead: string; ai: { title: string; badge: string; desc: string }; features: { title: string; desc: string }[] };
  modules: { eyebrow: string; title: string; lead: string; cta: string };
  sectors: { eyebrow: string; title: string; lead: string; count: string; cta: string };
  /** Section « Votre marché » : une carte par marché (les cartes elles-mêmes sont dans homeMarkets.ts › HOME_MARKET_CARDS). */
  markets: { eyebrow: string; title: string; lead: string; open: string; all: string };
  steps: { eyebrow: string; title: string; items: { title: string; desc: string }[] };
  /** Section « ERP gratuit · 100 % en ligne » (la liste de ce qui est inclus vient de lib/catalog.ts › FREE_INCLUDED). */
  free: { eyebrow: string; title: string; lead: string; cta: string };
  final: { title: string; lead: string; primary: string; secondary: string };
  footer: { tagline: string; product: string; company: string; account: string; contact: string; signup: string; rights: string; partOf: string; privacy: string; terms: string; cookies: string };
  orbitLabel: string;
  /**
   * Message d'invitation affiché au centre de l'écran, page floutée derrière, aux visiteurs sans session (components/home/HomeWelcome.tsx) :
   * accroche « commencez gratuitement » (offerLead) suivie de ce qui est inclus (offerDetail), puis inscription ou connexion.
   * offerLead se termine par un point : il est lu à la suite de offerDetail. Dans offerDetail, les espaces insécables (\u00A0) empêchent
   * de couper « carte bancaire » sur deux lignes. Le bouton « Se connecter » reprend loginCta.
   */
  welcome: { title: string; offerLead: string; offerDetail: string; newQuestion: string; start: string; hasQuestion: string; close: string };
}

export const HOME_TEXTS: Record<HomeLang, HomeText> = {
  fr: {
    title: "ERP gratuit en ligne : gérez toute votre entreprise",
    subtitle: "Ventes, stock, achats, factures, comptabilité et caisse dans une seule application, gratuite et sans carte bancaire. Elle s'adapte à votre secteur, à votre devise et à vos taux de TVA.",
    startCta: "Créer mon compte gratuit",
    loginCta: "Se connecter",
    dashboardCta: "Accéder à mon espace",
    productsCta: "Découvrir les modules",
    trust: ["Gratuit, sans carte bancaire", "Rien à installer", "Votre devise, votre TVA, votre pays"],
    header: { home: "Accueil", products: "Produits", sectors: "Secteurs", blog: "Blog", about: "À propos", contact: "Contact", start: "Commencer gratuitement", login: "Se connecter", language: "Choisir la langue" },
    testimonials: {
      eyebrow: "Témoignages",
      title: "Ils utilisent Inovexa ERP au quotidien",
      label: "Témoignages de clients",
      items: [
        { quote: "Inovexa ERP a simplifié notre gestion quotidienne et nous fait gagner un temps précieux.", name: "Ahmed Ben Salem", role: "Commerce (Tunisie)" },
        { quote: "Une solution complète, intuitive et parfaitement adaptée aux besoins de notre entreprise.", name: "Sophie Martin", role: "Services (France)" },
        { quote: "Grâce à Inovexa ERP, nous avons une meilleure maîtrise de nos ventes, achats et stocks.", name: "Youssef Trabelsi", role: "Distribution (Tunisie)" },
        { quote: "Une plateforme moderne qui centralise toutes nos opérations et améliore notre productivité.", name: "Marco Rossi", role: "Industrie (Italie)" },
        { quote: "Un véritable gain de temps et une meilleure organisation au quotidien.", name: "Nour Ben Amor", role: "Restauration (Tunisie)" },
        { quote: "Inovexa ERP nous accompagne efficacement dans le développement de notre activité.", name: "Daniel Weber", role: "BTP (Allemagne)" },
      ],
    },
    why: {
      eyebrow: "Pourquoi Inovexa ERP",
      title: "Un seul outil pour toute l'entreprise",
      lead: "Fini les tableurs et les logiciels séparés : chaque vente met à jour le stock, la facture, la comptabilité et vos indicateurs.",
      ai: { title: "Système intelligent", badge: "IA intégrée", desc: `${NERO_NAME}, l'assistant IA qui répond à vos questions à partir de vos propres données : ventes, stock, clients, impayés.` },
      features: [
        { title: "Gestion centralisée", desc: "Ventes, achats, stock, factures et comptabilité sur une seule plateforme : une saisie, et tout est à jour." },
        { title: "Pilotage en temps réel", desc: "Tableaux de bord, rapports et alertes pour décider avec des chiffres à jour, depuis un ordinateur, une tablette ou un téléphone." },
        { title: "Sécurité et travail en équipe", desc: "Droits par rôle, double authentification et journal d'activité : toute l'équipe travaille ensemble, sans limite d'utilisateurs." },
        { title: "Adapté à votre pays", desc: "Devise, taux de TVA et identifiant fiscal propres à votre société. En Tunisie : timbre fiscal, retenue à la source, paie CNSS et IRPP, fichier TEIF." },
      ],
    },
    modules: {
      eyebrow: "{n} modules",
      title: "Tout ce dont votre entreprise a besoin",
      lead: "Tous les modules sont gratuits : activez ceux qui sont utiles à votre activité, ils partagent les mêmes données.",
      cta: "Découvrir tous les modules",
    },
    sectors: {
      eyebrow: "{n} secteurs d'activité",
      title: "Adapté à votre métier dès l'inscription",
      lead: "Choisissez votre secteur : les bons modules sont activés et un catalogue d'exemples vous aide à démarrer.",
      count: "{n} modules métier",
      cta: "Voir les modules de chaque secteur",
    },
    markets: {
      eyebrow: "Votre marché",
      title: "Un ERP pensé pour votre pays",
      lead: "Devise et décimales, taux de TVA, identifiant fiscal, langue des documents : choisissez votre région pour voir ce que l'ERP gère chez vous.",
      open: "Voir les détails",
      all: "Voir tous les marchés",
    },
    steps: {
      eyebrow: "Démarrage",
      title: "Opérationnel en quelques minutes",
      items: [
        { title: "Créez votre compte", desc: "Avec votre email ou Google. Indiquez votre société et votre secteur." },
        { title: "Choisissez vos modules", desc: "Les modules de votre secteur sont activés d'office. Vous en ajoutez ou en retirez quand vous voulez : tous sont gratuits." },
        { title: "Travaillez en ligne", desc: "Tout fonctionne dans votre navigateur : rien à installer, aucune carte bancaire, aucun abonnement." },
      ],
    },
    free: {
      eyebrow: "Gratuit",
      title: "ERP gratuit · 100 % en ligne",
      lead: "Inovexa ERP est gratuit : tous les modules, sans formule, sans abonnement et sans carte bancaire. Vous créez votre compte et vous travaillez.",
      cta: "Créer mon compte gratuit",
    },
    final: {
      title: "Prêt à démarrer avec Inovexa ERP ?",
      lead: "Créez votre compte en deux minutes : l'ERP est gratuit, 100 % en ligne, sans engagement.",
      primary: "Créer mon compte gratuit",
      secondary: "Découvrir les modules",
    },
    footer: {
      tagline: "ERP gratuit et 100 % en ligne, conçu à Tunis pour les entreprises qui grandissent.",
      product: "Produit", company: "Société", account: "Compte", contact: "Contact", signup: "Créer un compte gratuit",
      rights: "Tous droits réservés.", partOf: "Fait partie de", privacy: "Confidentialité", terms: "Conditions", cookies: "Gérer les cookies",
    },
    orbitLabel: "Secteurs d'activité d'Inovexa ERP",
    welcome: {
      title: `Bonjour, je suis ${NERO_NAME} !`,
      offerLead: "Commencez gratuitement.",
      offerDetail: "Tous les modules, sans\u00A0carte\u00A0bancaire ni\u00A0abonnement.",
      newQuestion: "Nouveau ici ?",
      start: "Créer mon compte",
      hasQuestion: "Déjà un compte ?",
      close: "Fermer le message",
    },
  },
  en: {
    title: "Free online ERP to run your whole business",
    subtitle: "Sales, stock, purchasing, invoices, accounting and point of sale in one application, free and with no bank card. It adapts to your sector, your currency and your VAT rates.",
    startCta: "Create my free account",
    loginCta: "Sign in",
    dashboardCta: "Open my workspace",
    productsCta: "Explore the modules",
    trust: ["Free, no bank card", "Nothing to install", "Your currency, your VAT, your country"],
    header: { home: "Home", products: "Products", sectors: "Industries", blog: "Blog", about: "About", contact: "Contact", start: "Get started free", login: "Sign in", language: "Choose language" },
    testimonials: {
      eyebrow: "Testimonials",
      title: "They use Inovexa ERP every day",
      label: "Customer testimonials",
      items: [
        { quote: "Inovexa ERP has simplified our daily management and saves us precious time.", name: "Ahmed Ben Salem", role: "Retail (Tunisia)" },
        { quote: "A complete, intuitive solution that fits our company's needs perfectly.", name: "Sophie Martin", role: "Services (France)" },
        { quote: "Thanks to Inovexa ERP, we have better control of our sales, purchases and stock.", name: "Youssef Trabelsi", role: "Distribution (Tunisia)" },
        { quote: "A modern platform that centralizes all our operations and boosts our productivity.", name: "Marco Rossi", role: "Manufacturing (Italy)" },
        { quote: "A real time-saver and better organization every day.", name: "Nour Ben Amor", role: "Food service (Tunisia)" },
        { quote: "Inovexa ERP effectively supports us as our business grows.", name: "Daniel Weber", role: "Construction (Germany)" },
      ],
    },
    why: {
      eyebrow: "Why Inovexa ERP",
      title: "One tool for the whole business",
      lead: "No more spreadsheets and separate software: every sale updates stock, the invoice, the accounts and your indicators.",
      ai: { title: "Intelligent system", badge: "Built-in AI", desc: `${NERO_NAME}, the AI assistant that answers your questions from your own data: sales, stock, customers, unpaid invoices.` },
      features: [
        { title: "Centralized management", desc: "Sales, purchasing, stock, invoices and accounting on one platform: enter it once and everything is up to date." },
        { title: "Real-time steering", desc: "Dashboards, reports and alerts to decide with up-to-date figures, from a computer, tablet or phone." },
        { title: "Security and teamwork", desc: "Role-based rights, two-factor authentication and an activity log: the whole team works together, with no user limit." },
        { title: "Adapted to your country", desc: "Currency, VAT rates and tax ID set for your own company. In Tunisia: stamp duty, withholding tax, CNSS and IRPP payroll, TEIF file." },
      ],
    },
    modules: {
      eyebrow: "{n} modules",
      title: "Everything your business needs",
      lead: "Every module is free: switch on the ones your business uses, they all share the same data.",
      cta: "Explore all modules",
    },
    sectors: {
      eyebrow: "{n} business sectors",
      title: "Fitted to your trade from sign-up",
      lead: "Pick your sector: the right modules are switched on and a sample catalogue helps you get started.",
      count: "{n} trade modules",
      cta: "See each sector's modules",
    },
    markets: {
      eyebrow: "Your market",
      title: "An ERP built around your country",
      lead: "Currency and decimals, VAT rates, tax ID, document language: pick your region to see what the ERP handles where you are.",
      open: "See the details",
      all: "See all markets",
    },
    steps: {
      eyebrow: "Getting started",
      title: "Up and running in minutes",
      items: [
        { title: "Create your account", desc: "With your email or Google. Enter your company and your sector." },
        { title: "Choose your modules", desc: "Your sector's modules are switched on for you. Add or remove modules whenever you like: they are all free." },
        { title: "Work online", desc: "Everything runs in your browser: nothing to install, no bank card, no subscription." },
      ],
    },
    free: {
      eyebrow: "Free",
      title: "Free ERP · 100% online",
      lead: "Inovexa ERP is free: every module, with no plan, no subscription and no bank card. You create your account and get to work.",
      cta: "Create my free account",
    },
    final: {
      title: "Ready to get started with Inovexa ERP?",
      lead: "Create your account in two minutes: the ERP is free, 100% online, with no commitment.",
      primary: "Create my free account",
      secondary: "Explore the modules",
    },
    footer: {
      tagline: "Free, 100% online ERP built in Tunis for growing businesses.",
      product: "Product", company: "Company", account: "Account", contact: "Contact", signup: "Create a free account",
      rights: "All rights reserved.", partOf: "Part of", privacy: "Privacy", terms: "Terms", cookies: "Cookie settings",
    },
    orbitLabel: "Inovexa ERP business sectors",
    welcome: {
      title: `Hi, I'm ${NERO_NAME}!`,
      offerLead: "Start for free.",
      offerDetail: "Every module, no\u00A0bank\u00A0card, no\u00A0subscription.",
      newQuestion: "New here?",
      start: "Create my account",
      hasQuestion: "Have an account?",
      close: "Close message",
    },
  },
  es: {
    title: "ERP gratuito en línea para gestionar toda su empresa",
    subtitle: "Ventas, stock, compras, facturas, contabilidad y caja en una sola aplicación, gratuita y sin tarjeta bancaria. Se adapta a su sector, a su moneda y a sus tipos de IVA.",
    startCta: "Crear mi cuenta gratuita",
    loginCta: "Iniciar sesión",
    dashboardCta: "Abrir mi espacio",
    productsCta: "Descubrir los módulos",
    trust: ["Gratis, sin tarjeta bancaria", "Nada que instalar", "Su moneda, su IVA, su país"],
    header: { home: "Inicio", products: "Productos", sectors: "Sectores", blog: "Blog", about: "Nosotros", contact: "Contacto", start: "Empezar gratis", login: "Iniciar sesión", language: "Elegir idioma" },
    testimonials: {
      eyebrow: "Testimonios",
      title: "Lo usan cada día en su empresa",
      label: "Testimonios de clientes",
      items: [
        { quote: "Inovexa ERP ha simplificado nuestra gestión diaria y nos ahorra un tiempo precioso.", name: "Ahmed Ben Salem", role: "Comercio (Túnez)" },
        { quote: "Una solución completa, intuitiva y perfectamente adaptada a las necesidades de nuestra empresa.", name: "Sophie Martin", role: "Servicios (Francia)" },
        { quote: "Gracias a Inovexa ERP, controlamos mejor nuestras ventas, compras y existencias.", name: "Youssef Trabelsi", role: "Distribución (Túnez)" },
        { quote: "Una plataforma moderna que centraliza todas nuestras operaciones y mejora nuestra productividad.", name: "Marco Rossi", role: "Industria (Italia)" },
        { quote: "Un verdadero ahorro de tiempo y una mejor organización en el día a día.", name: "Nour Ben Amor", role: "Restauración (Túnez)" },
        { quote: "Inovexa ERP nos acompaña eficazmente en el crecimiento de nuestra actividad.", name: "Daniel Weber", role: "Construcción (Alemania)" },
      ],
    },
    why: {
      eyebrow: "Por qué Inovexa ERP",
      title: "Una sola herramienta para toda la empresa",
      lead: "Se acabaron las hojas de cálculo y los programas separados: cada venta actualiza el stock, la factura, la contabilidad y sus indicadores.",
      ai: { title: "Sistema inteligente", badge: "IA integrada", desc: `${NERO_NAME}, el asistente de IA que responde a sus preguntas a partir de sus propios datos: ventas, stock, clientes, impagos.` },
      features: [
        { title: "Gestión centralizada", desc: "Ventas, compras, stock, facturas y contabilidad en una sola plataforma: se introduce una vez y todo queda al día." },
        { title: "Dirección en tiempo real", desc: "Paneles, informes y alertas para decidir con cifras al día, desde un ordenador, una tableta o un teléfono." },
        { title: "Seguridad y trabajo en equipo", desc: "Permisos por rol, autenticación en dos pasos y registro de actividad: todo el equipo trabaja junto, sin límite de usuarios." },
        { title: "Adaptado a su país", desc: "Moneda, tipos de IVA e identificación fiscal propios de su empresa. En Túnez: timbre fiscal, retención en la fuente, nóminas CNSS e IRPP, archivo TEIF." },
      ],
    },
    modules: {
      eyebrow: "{n} módulos",
      title: "Todo lo que su empresa necesita",
      lead: "Todos los módulos son gratuitos: active los útiles para su actividad, comparten los mismos datos.",
      cta: "Descubrir todos los módulos",
    },
    sectors: {
      eyebrow: "{n} sectores de actividad",
      title: "Adaptado a su oficio desde el registro",
      lead: "Elija su sector: se activan los módulos adecuados y un catálogo de ejemplos le ayuda a empezar.",
      count: "{n} módulos del sector",
      cta: "Ver los módulos de cada sector",
    },
    markets: {
      eyebrow: "Su mercado",
      title: "Un ERP pensado para su país",
      lead: "Moneda y decimales, tipos de IVA, identificación fiscal, idioma de los documentos: elija su región y vea lo que el ERP gestiona en su país.",
      open: "Ver los detalles",
      all: "Ver todos los mercados",
    },
    steps: {
      eyebrow: "Puesta en marcha",
      title: "Operativo en unos minutos",
      items: [
        { title: "Cree su cuenta", desc: "Con su correo o Google. Indique su empresa y su sector." },
        { title: "Elija sus módulos", desc: "Los módulos de su sector se activan por defecto. Añada o quite módulos cuando quiera: todos son gratuitos." },
        { title: "Trabaje en línea", desc: "Todo funciona en su navegador: nada que instalar, sin tarjeta bancaria, sin suscripción." },
      ],
    },
    free: {
      eyebrow: "Gratis",
      title: "ERP gratuito · 100 % en línea",
      lead: "Inovexa ERP es gratuito: todos los módulos, sin planes, sin suscripción y sin tarjeta bancaria. Crea su cuenta y empieza a trabajar.",
      cta: "Crear mi cuenta gratuita",
    },
    final: {
      title: "¿Listo para empezar con Inovexa ERP?",
      lead: "Cree su cuenta en dos minutos: el ERP es gratuito, 100 % en línea, sin compromiso.",
      primary: "Crear mi cuenta gratuita",
      secondary: "Descubrir los módulos",
    },
    footer: {
      tagline: "ERP gratuito y 100 % en línea, creado en Túnez para las empresas que crecen.",
      product: "Producto", company: "Empresa", account: "Cuenta", contact: "Contacto", signup: "Crear una cuenta gratuita",
      rights: "Todos los derechos reservados.", partOf: "Forma parte de", privacy: "Privacidad", terms: "Condiciones", cookies: "Gestionar cookies",
    },
    orbitLabel: "Sectores de actividad de Inovexa ERP",
    welcome: {
      title: `¡Hola, soy ${NERO_NAME}!`,
      offerLead: "Empiece gratis.",
      offerDetail: "Todos los módulos, sin\u00A0tarjeta\u00A0bancaria ni\u00A0suscripción.",
      newQuestion: "¿Es nuevo aquí?",
      start: "Crear mi cuenta",
      hasQuestion: "¿Ya tiene cuenta?",
      close: "Cerrar el mensaje",
    },
  },
};

/** Remplace {cle} par sa valeur. */
export const fillText = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
