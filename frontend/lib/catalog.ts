// lib/catalog.ts
// Catalogue public d'Inovexa ERP : modules et secteurs d'activité, en français, anglais et espagnol. Utilisé par la page
// d'accueil, la page Produits et l'écran d'inscription.
//
// Inovexa ERP est GRATUIT et 100 % en ligne : il n'y a ni formules, ni prix, ni moyens de paiement, ni essai à durée
// limitée. Tous les modules sont gratuits ; le secteur choisi à l'inscription ouvre ceux qui servent à son métier.
//
// ⚠️  Ce fichier est le pendant, côté site, de backend/src/modules/saas/saas-defaults.ts (contenu de départ de la
//     plateforme) : codes des secteurs et modules par secteur. Les deux se modifient ensemble (un test le vérifie).
// Pas de "use client" : lisible par les composants serveur comme par le navigateur.

export type CatalogLang = "fr" | "en" | "es";
/** Langues de l'interface et du site (le nombre affiché sur la page Produits en est déduit). */
export const CATALOG_LANGS: CatalogLang[] = ["fr", "en", "es"];
export type Localized = Record<CatalogLang, string>;

export const pick = (text: Localized, lang: string): string => text[(lang as CatalogLang)] ?? text.fr;

// ───────────────────────────── Modules ─────────────────────────────

export type CatalogModule =
  | "dashboard" | "products" | "categories" | "stock" | "sales" | "purchases" | "pos" | "orders" | "clients" | "suppliers"
  | "invoices" | "hr" | "finance" | "logistics" | "appointments" | "projects" | "ai" | "reports" | "analytics" | "objectives";

export const MODULE_INFO: Record<CatalogModule, { label: Localized; desc: Localized }> = {
  dashboard: {
    label: { fr: "Tableau de bord", en: "Dashboard", es: "Panel de control" },
    desc: {
      fr: "Chiffre d’affaires, ventes, stock et alertes en temps réel.",
      en: "Revenue, sales, stock and alerts in real time.",
      es: "Facturación, ventas, stock y alertas en tiempo real.",
    },
  },
  sales: {
    label: { fr: "Ventes", en: "Sales", es: "Ventas" },
    desc: {
      fr: "Suivi des ventes par client, par produit et par période.",
      en: "Sales tracked by customer, product and period.",
      es: "Seguimiento de ventas por cliente, producto y periodo.",
    },
  },
  orders: {
    label: { fr: "Commandes", en: "Orders", es: "Pedidos" },
    desc: {
      fr: "Commandes clients transformées en devis, bon de livraison ou facture.",
      en: "Customer orders turned into a quote, delivery note or invoice.",
      es: "Pedidos de clientes convertidos en presupuesto, albarán o factura.",
    },
  },
  invoices: {
    label: { fr: "Factures et devis", en: "Invoices and quotes", es: "Facturas y presupuestos" },
    desc: {
      fr: "Devis → bon de livraison → facture → avoir, règlements, PDF ; fichier TEIF pour El Fatoora (Tunisie).",
      en: "Quote → delivery note → invoice → credit note, payments, PDF; TEIF file for El Fatoora (Tunisia).",
      es: "Presupuesto → albarán → factura → abono, cobros, PDF; archivo TEIF para El Fatoora (Túnez).",
    },
  },
  clients: {
    label: { fr: "Clients et CRM", en: "Customers and CRM", es: "Clientes y CRM" },
    desc: {
      fr: "Fiche 360°, listes de prix, encours et relances.",
      en: "360° record, price lists, outstanding balances and reminders.",
      es: "Ficha 360°, listas de precios, saldos pendientes y recordatorios.",
    },
  },
  pos: {
    label: { fr: "Caisse", en: "Point of sale", es: "Caja" },
    desc: {
      fr: "Vente au comptoir, sessions de caisse, tickets numérotés et rapport Z.",
      en: "Counter sales, cash sessions, numbered receipts and Z report.",
      es: "Venta en mostrador, sesiones de caja, tiques numerados e informe Z.",
    },
  },
  purchases: {
    label: { fr: "Achats", en: "Purchases", es: "Compras" },
    desc: {
      fr: "Achats et réceptions qui mettent à jour le stock et le coût d’achat.",
      en: "Purchases and receipts that update stock and purchase cost.",
      es: "Compras y recepciones que actualizan el stock y el coste.",
    },
  },
  suppliers: {
    label: { fr: "Fournisseurs", en: "Suppliers", es: "Proveedores" },
    desc: {
      fr: "Conditions, échéances et historique des achats.",
      en: "Terms, due dates and purchase history.",
      es: "Condiciones, vencimientos e historial de compras.",
    },
  },
  products: {
    label: { fr: "Produits et services", en: "Products and services", es: "Productos y servicios" },
    desc: {
      fr: "Catalogue, prix, TVA par article, photos, import Excel ou CSV.",
      en: "Catalogue, prices, VAT per item, photos, Excel or CSV import.",
      es: "Catálogo, precios, IVA por artículo, fotos, importación Excel o CSV.",
    },
  },
  categories: {
    label: { fr: "Catégories", en: "Categories", es: "Categorías" },
    desc: {
      fr: "Familles de produits pour lire ventes et marges par catégorie.",
      en: "Product families to read sales and margins by category.",
      es: "Familias de productos para ver ventas y márgenes por categoría.",
    },
  },
  stock: {
    label: { fr: "Stock multi-dépôts", en: "Multi-warehouse stock", es: "Stock multialmacén" },
    desc: {
      fr: "Mouvements tracés, coût moyen pondéré, lots et péremption, seuils d’alerte, inventaires.",
      en: "Tracked movements, weighted average cost, batches and expiry, alert levels, stock counts.",
      es: "Movimientos trazados, coste medio ponderado, lotes y caducidad, umbrales de alerta, inventarios.",
    },
  },
  logistics: {
    label: { fr: "Livraison", en: "Delivery", es: "Entregas" },
    desc: {
      fr: "Expéditions, transporteurs avec leur propre espace, suivi et taux de livraison.",
      en: "Shipments, carriers with their own portal, tracking and delivery rate.",
      es: "Envíos, transportistas con su propio espacio, seguimiento y tasa de entrega.",
    },
  },
  appointments: {
    label: { fr: "Rendez-vous et réservations", en: "Appointments and bookings", es: "Citas y reservas" },
    desc: {
      fr: "Agenda par praticien, salle, table ou pont d’atelier : un créneau ne se réserve qu’une fois.",
      en: "Calendar per practitioner, room, table or workshop bay: a slot can only be booked once.",
      es: "Agenda por profesional, sala, mesa o puesto de taller: cada franja se reserva una sola vez.",
    },
  },
  projects: {
    label: { fr: "Projets et chantiers", en: "Projects and job sites", es: "Proyectos y obras" },
    desc: {
      fr: "Budget, coût réel, tâches, échéances et avancement de chaque chantier ou mission.",
      en: "Budget, actual cost, tasks, deadlines and progress of each job site or assignment.",
      es: "Presupuesto, coste real, tareas, plazos y avance de cada obra o misión.",
    },
  },
  finance: {
    label: { fr: "Finance et comptabilité", en: "Finance and accounting", es: "Finanzas y contabilidad" },
    desc: {
      fr: "Dépenses, journaux, grand livre, balance, déclaration de TVA, rapprochement bancaire.",
      en: "Expenses, journals, general ledger, trial balance, VAT return, bank reconciliation.",
      es: "Gastos, diarios, libro mayor, balance, declaración de IVA, conciliación bancaria.",
    },
  },
  hr: {
    label: { fr: "Ressources humaines", en: "Human resources", es: "Recursos humanos" },
    desc: {
      fr: "Employés et congés. La paie s’active selon le pays de la société (aujourd’hui la Tunisie, avec CNSS et IRPP).",
      en: "Employees and leave. Payroll switches on according to the company’s country (today Tunisia, with CNSS and IRPP).",
      es: "Empleados y permisos. La nómina se activa según el país de la empresa (hoy Túnez, con CNSS e IRPP).",
    },
  },
  reports: {
    label: { fr: "Rapports", en: "Reports", es: "Informes" },
    desc: {
      fr: "Ventes, marges, balance âgée, valorisation du stock, exports Excel et PDF.",
      en: "Sales, margins, aged balance, stock valuation, Excel and PDF exports.",
      es: "Ventas, márgenes, saldos por antigüedad, valoración de stock, exportación a Excel y PDF.",
    },
  },
  analytics: {
    label: { fr: "Analyses", en: "Analytics", es: "Analítica" },
    desc: {
      fr: "Tendances, comparaisons et indicateurs par période.",
      en: "Trends, comparisons and indicators by period.",
      es: "Tendencias, comparaciones e indicadores por periodo.",
    },
  },
  objectives: {
    label: { fr: "Objectifs", en: "Objectives", es: "Objetivos" },
    desc: {
      fr: "Objectifs chiffrés et suivi de leur avancement.",
      en: "Numeric targets and progress tracking.",
      es: "Objetivos cuantificados y seguimiento de su avance.",
    },
  },
  ai: {
    label: { fr: "Assistant IA", en: "AI assistant", es: "Asistente IA" },
    desc: {
      fr: "Posez vos questions en langage courant : il répond à partir de vos données.",
      en: "Ask in plain language: it answers from your own data.",
      es: "Pregunte en lenguaje natural: responde a partir de sus propios datos.",
    },
  },
};

export const ALL_MODULES = Object.keys(MODULE_INFO) as CatalogModule[];

/** Regroupement des modules (même logique que la barre latérale de l'ERP). */
export const MODULE_GROUPS: Array<{ id: string; label: Localized; modules: CatalogModule[] }> = [
  {
    id: "commercial",
    label: { fr: "Vente et relation client", en: "Sales and customers", es: "Ventas y clientes" },
    modules: ["sales", "orders", "invoices", "clients", "pos", "appointments"],
  },
  {
    id: "supply",
    label: { fr: "Achats, stock et livraison", en: "Purchasing, stock and delivery", es: "Compras, stock y entregas" },
    modules: ["purchases", "suppliers", "products", "categories", "stock", "logistics"],
  },
  {
    id: "finance",
    label: { fr: "Finance, équipes et projets", en: "Finance, people and projects", es: "Finanzas, equipos y proyectos" },
    modules: ["finance", "hr", "projects"],
  },
  {
    id: "insights",
    label: { fr: "Pilotage et intelligence", en: "Steering and intelligence", es: "Dirección e inteligencia" },
    modules: ["dashboard", "reports", "analytics", "objectives", "ai"],
  },
];

// ───────────────────────────── Secteurs ─────────────────────────────

/** Modules utiles à toute société, quel que soit son secteur (comme BASE dans saas-defaults.ts) + le tableau de bord. */
const BASE: CatalogModule[] = ["dashboard", "products", "categories", "clients", "invoices", "finance", "reports", "analytics", "ai"];

export interface CatalogSector {
  code: string;
  name: Localized;
  desc: Localized;
  modules: CatalogModule[];
}

export const SECTORS: CatalogSector[] = [
  {
    code: "commerce",
    name: { fr: "Commerce et détail", en: "Commerce and retail", es: "Comercio minorista" },
    desc: {
      fr: "Boutiques, magasins et points de vente : caisse, stock et réassort.",
      en: "Shops and points of sale: checkout, stock and replenishment.",
      es: "Tiendas y puntos de venta: caja, stock y reposición.",
    },
    modules: [...BASE, "stock", "sales", "pos", "purchases", "orders", "suppliers", "hr", "objectives"],
  },
  {
    code: "wholesale",
    name: { fr: "Gros et distribution", en: "Wholesale and distribution", es: "Mayoristas y distribución" },
    desc: {
      fr: "Grossistes et distributeurs : volumes, dépôts, tarifs revendeurs, tournées.",
      en: "Wholesalers and distributors: volumes, warehouses, reseller prices, delivery rounds.",
      es: "Mayoristas y distribuidores: volúmenes, almacenes, tarifas de revendedor, rutas.",
    },
    modules: [...BASE, "stock", "sales", "purchases", "orders", "suppliers", "logistics", "hr", "objectives"],
  },
  {
    code: "healthcare",
    name: { fr: "Santé et pharmacies", en: "Healthcare and pharmacies", es: "Salud y farmacias" },
    desc: {
      fr: "Pharmacies, parapharmacies, cabinets et fournisseurs médicaux : lots et dates de péremption.",
      en: "Pharmacies, practices and medical suppliers: batches and expiry dates.",
      es: "Farmacias, consultas y proveedores médicos: lotes y fechas de caducidad.",
    },
    modules: [...BASE, "stock", "sales", "pos", "purchases", "suppliers", "hr", "appointments", "objectives"],
  },
  {
    code: "construction",
    name: { fr: "Construction et BTP", en: "Construction", es: "Construcción" },
    desc: {
      fr: "Entreprises de bâtiment et négoce de matériaux : devis, matériaux, main-d’œuvre.",
      en: "Builders and building-material traders: quotes, materials, labour.",
      es: "Constructoras y venta de materiales: presupuestos, materiales, mano de obra.",
    },
    modules: [...BASE, "stock", "sales", "purchases", "orders", "suppliers", "logistics", "hr", "projects", "objectives"],
  },
  {
    code: "education",
    name: { fr: "Éducation et formation", en: "Education and training", es: "Educación y formación" },
    desc: {
      fr: "Écoles privées et centres de formation : inscriptions, mensualités, formateurs.",
      en: "Private schools and training centres: enrolments, monthly fees, trainers.",
      es: "Colegios privados y centros de formación: matrículas, mensualidades, formadores.",
    },
    modules: [...BASE, "sales", "hr", "appointments", "objectives"],
  },
  {
    code: "restaurant",
    name: { fr: "Restaurants et cafés", en: "Restaurants and cafés", es: "Restaurantes y cafeterías" },
    desc: {
      fr: "Restaurants, cafés, pâtisseries et restauration rapide : carte, ingrédients, caisse.",
      en: "Restaurants, cafés, pastry shops and fast food: menu, ingredients, checkout.",
      es: "Restaurantes, cafeterías, pastelerías y comida rápida: carta, ingredientes, caja.",
    },
    modules: [...BASE, "stock", "sales", "pos", "purchases", "suppliers", "hr", "appointments", "objectives"],
  },
  {
    code: "logistics",
    name: { fr: "Logistique et transport", en: "Logistics and transport", es: "Logística y transporte" },
    desc: {
      fr: "Transporteurs, messageries et entrepôts : expéditions, tournées, tarifs.",
      en: "Carriers, couriers and warehouses: shipments, rounds, rates.",
      es: "Transportistas, mensajería y almacenes: envíos, rutas, tarifas.",
    },
    modules: [...BASE, "logistics", "stock", "sales", "orders", "purchases", "suppliers", "hr", "objectives"],
  },
  {
    code: "manufacturing",
    name: { fr: "Industrie et fabrication", en: "Manufacturing and industry", es: "Industria y fabricación" },
    desc: {
      fr: "Ateliers et usines : matières premières, produits finis, achats et expéditions.",
      en: "Workshops and factories: raw materials, finished goods, purchasing and shipments.",
      es: "Talleres y fábricas: materias primas, productos terminados, compras y envíos.",
    },
    modules: [...BASE, "stock", "sales", "purchases", "orders", "suppliers", "logistics", "hr", "objectives"],
  },
  {
    code: "services",
    name: { fr: "Services professionnels", en: "Professional services", es: "Servicios profesionales" },
    desc: {
      fr: "Cabinets, agences et indépendants : honoraires, contrats, relances.",
      en: "Firms, agencies and freelancers: fees, contracts, reminders.",
      es: "Despachos, agencias y autónomos: honorarios, contratos, recordatorios.",
    },
    modules: [...BASE, "sales", "hr", "appointments", "projects", "objectives"],
  },
  {
    code: "agrifood",
    name: { fr: "Agriculture et agroalimentaire", en: "Agriculture and agri-food", es: "Agricultura y agroalimentación" },
    desc: {
      fr: "Exploitations, huileries, conditionnement et transformation : récoltes, lots, stock et export.",
      en: "Farms, oil mills, packing and processing: harvests, batches, stock and export.",
      es: "Explotaciones, almazaras, envasado y transformación: cosechas, lotes, stock y exportación.",
    },
    modules: [...BASE, "stock", "sales", "purchases", "orders", "suppliers", "logistics", "hr", "objectives"],
  },
  {
    code: "automotive",
    name: { fr: "Automobile et pièces détachées", en: "Automotive and spare parts", es: "Automoción y recambios" },
    desc: {
      fr: "Magasins de pièces, garages et ateliers : références, stock, devis de réparation, main-d’œuvre.",
      en: "Parts shops, garages and workshops: part numbers, stock, repair quotes, labour.",
      es: "Tiendas de recambios y talleres: referencias, stock, presupuestos de reparación, mano de obra.",
    },
    modules: [...BASE, "stock", "sales", "pos", "purchases", "orders", "suppliers", "hr", "appointments", "objectives"],
  },
  {
    code: "ecommerce",
    name: { fr: "Vente en ligne", en: "Online sales", es: "Venta en línea" },
    desc: {
      fr: "Boutiques en ligne et vente sur les réseaux sociaux : commandes, stock, colis et retours.",
      en: "Online shops and social selling: orders, stock, parcels and returns.",
      es: "Tiendas en línea y venta en redes sociales: pedidos, stock, paquetes y devoluciones.",
    },
    modules: [...BASE, "stock", "sales", "orders", "purchases", "suppliers", "logistics", "objectives"],
  },
  {
    code: "textile",
    name: { fr: "Textile et habillement", en: "Textile and clothing", es: "Textil y confección" },
    desc: {
      fr: "Ateliers de confection, façonniers et marques : tissus, fournitures, commandes et livraisons.",
      en: "Garment workshops, subcontractors and brands: fabrics, trims, orders and deliveries.",
      es: "Talleres de confección, maquila y marcas: tejidos, fornituras, pedidos y entregas.",
    },
    modules: [...BASE, "stock", "sales", "purchases", "orders", "suppliers", "logistics", "hr", "objectives"],
  },
  {
    code: "beauty",
    name: { fr: "Beauté et bien-être", en: "Beauty and wellness", es: "Belleza y bienestar" },
    desc: {
      fr: "Salons de coiffure, instituts, spas et parfumeries : prestations, produits et caisse.",
      en: "Hair salons, beauty institutes, spas and perfumeries: services, products and checkout.",
      es: "Peluquerías, centros de estética, spas y perfumerías: servicios, productos y caja.",
    },
    modules: [...BASE, "stock", "sales", "pos", "purchases", "suppliers", "hr", "appointments", "objectives"],
  },
  {
    code: "hospitality",
    name: { fr: "Hôtellerie et tourisme", en: "Hospitality and tourism", es: "Hotelería y turismo" },
    desc: {
      fr: "Hôtels, maisons d’hôtes, agences et voyagistes : réservations, chambres, prestations et caisse.",
      en: "Hotels, guest houses, agencies and tour operators: bookings, rooms, services and checkout.",
      es: "Hoteles, casas de huéspedes, agencias y operadores: reservas, habitaciones, servicios y caja.",
    },
    modules: [...BASE, "stock", "sales", "pos", "purchases", "suppliers", "hr", "appointments", "objectives"],
  },
  {
    code: "realestate",
    name: { fr: "Immobilier", en: "Real estate", es: "Inmobiliaria" },
    desc: {
      fr: "Agences, promoteurs et gestionnaires de biens : biens, prospects, baux, loyers et mandats.",
      en: "Agencies, developers and property managers: properties, leads, leases, rents and mandates.",
      es: "Agencias, promotores y administradores: inmuebles, clientes potenciales, contratos, alquileres y mandatos.",
    },
    modules: [...BASE, "sales", "hr", "appointments", "projects", "objectives"],
  },
  {
    code: "energy",
    name: { fr: "Énergie et environnement", en: "Energy and environment", es: "Energía y medio ambiente" },
    desc: {
      fr: "Installateurs solaires, bureaux d’études, maintenance et gestion des déchets : chantiers, interventions et contrats.",
      en: "Solar installers, engineering offices, maintenance and waste management: sites, interventions and contracts.",
      es: "Instaladores solares, oficinas técnicas, mantenimiento y residuos: obras, intervenciones y contratos.",
    },
    modules: [...BASE, "stock", "sales", "purchases", "orders", "suppliers", "logistics", "hr", "projects", "objectives"],
  },
  {
    code: "nonprofit",
    name: { fr: "Associations et ONG", en: "Non-profits and NGOs", es: "Asociaciones y ONG" },
    desc: {
      fr: "Associations et organisations : subventions, dons, activités, adhérents et rapports aux bailleurs.",
      en: "Associations and organisations: grants, donations, activities, members and donor reports.",
      es: "Asociaciones y organizaciones: subvenciones, donaciones, actividades, socios e informes a donantes.",
    },
    modules: [...BASE, "hr", "appointments", "projects", "objectives"],
  },
  {
    code: "other",
    name: { fr: "Autre activité", en: "Other businesses", es: "Otra actividad" },
    desc: {
      fr: "Tous les modules sont proposés : gardez ceux qui vous servent.",
      en: "Every module is offered: keep the ones you need.",
      es: "Se ofrecen todos los módulos: conserve los que necesite.",
    },
    modules: [...BASE, "stock", "sales", "pos", "purchases", "orders", "suppliers", "logistics", "hr", "appointments", "projects", "objectives"],
  },
];

// ───────────────────────────── ERP gratuit ─────────────────────────────

/** Inovexa ERP est gratuit et 100 % en ligne : aucune formule, aucun paiement, aucun essai à durée limitée. */
export const FREE_ERP = true;

/** « ERP gratuit · 100 % en ligne », dans chaque langue (site public, écrans d'accès, barre latérale de l'ERP). */
export const FREE_TAGLINE: Localized = {
  fr: "ERP gratuit · 100 % en ligne",
  en: "Free ERP · 100% online",
  es: "ERP gratuito · 100 % en línea",
};

/** Ce que comprend l'ERP gratuit (page d'accueil, page Produits, écran d'inscription). */
export const FREE_INCLUDED: Localized[] = [
  { fr: "Tous les modules, sans exception", en: "Every module, no exceptions", es: "Todos los módulos, sin excepción" },
  { fr: "Utilisateurs illimités", en: "Unlimited users", es: "Usuarios ilimitados" },
  { fr: "Aucune carte bancaire, aucun abonnement", en: "No bank card, no subscription", es: "Sin tarjeta bancaria ni suscripción" },
  { fr: "100 % en ligne : rien à installer", en: "100% online: nothing to install", es: "100 % en línea: nada que instalar" },
  { fr: "Assistant IA et mises à jour inclus", en: "AI assistant and updates included", es: "Asistente IA y actualizaciones incluidos" },
  { fr: "Vos données restent à vous", en: "Your data stays yours", es: "Sus datos siguen siendo suyos" },
];
