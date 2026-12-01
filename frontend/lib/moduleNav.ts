// lib/moduleNav.ts
// Pages des modules qui en ont plusieurs (les anciens onglets).
//
// Quand on ouvre un de ces modules, la barre latérale (components/Sidebar.tsx) n'affiche plus tous les modules :
// elle affiche les pages du module, avec « Tous les modules » en haut pour revenir au menu principal.
// La première page de chaque liste est la page d'entrée du module (celle du menu principal) : elle reste telle quelle.
//
// Pour ajouter une page : ajoutez-la ici (adresse, libellé FR/EN/ES, icône) et créez sa page dans app/.
// `id` est l'identifiant de l'entrée du menu principal (Sidebar : allModules).
import type { LocalFeatures } from "@/lib/company-profile";

export type Localized = { fr: string; en: string; es: string };

export interface ModulePage {
  key: string;
  href: string;
  label: Localized;
  /** Icône de la page (clé de PAGE_ICONS dans components/Sidebar.tsx). */
  icon: string;
  /** Autres adresses qui allument cette page (adresse d'entrée du module, ancienne adresse…). */
  also?: string[];
  /** La page n'existe que si la société dispose de cette fonction locale (paie : Tunisie uniquement). */
  feature?: keyof LocalFeatures;
  /** Titre de section affiché au-dessus de cette page dans le menu (Factures & devis : Ventes, Achats, Règlements). */
  section?: Localized;
}

export interface ModuleMenu {
  id: string;
  /** Adresses du module : la page ouverte est dans le module si elle est l'une d'elles ou en dessous. */
  roots: string[];
  /** Adresses sous `roots` qui appartiennent à un autre module (Rapports de gestion sous Rapports). */
  exclude?: string[];
  pages: ModulePage[];
}

// ─── Adresses des pages créées à partir d'onglets internes ───────────────────
// Les écrans s'en servent avec useRouteTab (lib/useRouteTab.ts) : une seule source pour le menu et pour l'écran.

/** Analytique : un panneau par module analysé. */
export const ANALYTICS_PATHS = {
  global: "/dashboard/analytics",
  sales: "/dashboard/analytics/sales",
  products: "/dashboard/analytics/products",
  clients: "/dashboard/analytics/clients",
  orders: "/dashboard/analytics/orders",
  invoices: "/dashboard/analytics/invoices",
  employees: "/dashboard/analytics/employees",
  logistics: "/dashboard/analytics/logistics",
} as const;

/** Rapports de gestion. */
export const BUSINESS_REPORT_PATHS = {
  sales: "/dashboard/reports/business",
  margins: "/dashboard/reports/business/margins",
  stock: "/dashboard/reports/business/stock",
} as const;

/** Règlements et créances. */
export const PAYMENT_PATHS = {
  journal: "/dashboard/documents/payments",
  clients: "/dashboard/documents/payments/clients",
  suppliers: "/dashboard/documents/payments/suppliers",
} as const;

/** Liste des documents commerciaux de chaque type. */
export const DOCUMENT_LIST_PATHS: Record<string, string> = {
  invoice: "/dashboard/documents",
  quote: "/dashboard/documents/quotes",
  delivery_note: "/dashboard/documents/delivery-notes",
  credit_note: "/dashboard/documents/credit-notes",
  supplier_invoice: "/dashboard/documents/supplier-invoices",
  purchase_order: "/dashboard/documents/purchase-orders",
  goods_receipt: "/dashboard/documents/goods-receipts",
  supplier_credit_note: "/dashboard/documents/supplier-credit-notes",
};

/** Adresse de la liste d'un type de document (la liste des factures pour un type inconnu). */
export const documentListPath = (type?: string | null): string => DOCUMENT_LIST_PATHS[type || ""] || DOCUMENT_LIST_PATHS.invoice;

// ─── Les menus ───────────────────────────────────────────────────────────────

const SALES: Localized = { fr: "Ventes", en: "Sales", es: "Ventas" };
const PURCHASES: Localized = { fr: "Achats", en: "Purchases", es: "Compras" };
const SETTLEMENTS: Localized = { fr: "Règlements", en: "Payments", es: "Pagos" };

export const MODULE_MENUS: ModuleMenu[] = [
  {
    id: "documents",
    roots: ["/dashboard/documents", "/dashboard/invoices"],
    pages: [
      { key: "invoice", href: DOCUMENT_LIST_PATHS.invoice, also: ["/dashboard/invoices"], icon: "invoice", section: SALES, label: { fr: "Factures", en: "Invoices", es: "Facturas" } },
      { key: "quote", href: DOCUMENT_LIST_PATHS.quote, icon: "quote", label: { fr: "Devis", en: "Quotes", es: "Presupuestos" } },
      { key: "delivery_note", href: DOCUMENT_LIST_PATHS.delivery_note, icon: "delivery", label: { fr: "Bons de livraison", en: "Delivery notes", es: "Albaranes" } },
      { key: "credit_note", href: DOCUMENT_LIST_PATHS.credit_note, icon: "creditNote", label: { fr: "Avoirs", en: "Credit notes", es: "Notas de crédito" } },
      { key: "supplier_invoice", href: DOCUMENT_LIST_PATHS.supplier_invoice, icon: "invoice", section: PURCHASES, label: { fr: "Factures fournisseurs", en: "Supplier invoices", es: "Facturas de proveedores" } },
      { key: "purchase_order", href: DOCUMENT_LIST_PATHS.purchase_order, icon: "order", label: { fr: "Bons de commande", en: "Purchase orders", es: "Órdenes de compra" } },
      { key: "goods_receipt", href: DOCUMENT_LIST_PATHS.goods_receipt, icon: "receipt", label: { fr: "Réceptions", en: "Goods receipts", es: "Recepciones" } },
      { key: "supplier_credit_note", href: DOCUMENT_LIST_PATHS.supplier_credit_note, icon: "creditNote", label: { fr: "Avoirs fournisseurs", en: "Supplier credit notes", es: "Notas de crédito de proveedores" } },
      { key: "payments", href: PAYMENT_PATHS.journal, icon: "journal", section: SETTLEMENTS, label: { fr: "Journal des règlements", en: "Payment journal", es: "Diario de pagos" } },
      { key: "receivables", href: PAYMENT_PATHS.clients, icon: "receivables", label: { fr: "Créances clients", en: "Customer receivables", es: "Cuentas por cobrar" } },
      { key: "payables", href: PAYMENT_PATHS.suppliers, icon: "payables", label: { fr: "Dettes fournisseurs", en: "Supplier payables", es: "Cuentas por pagar" } },
    ],
  },
  {
    id: "clients",
    roots: ["/dashboard/clients", "/dashboard/crm"],
    pages: [
      { key: "list", href: "/dashboard/clients", icon: "users", label: { fr: "Clients", en: "Customers", es: "Clientes" } },
      { key: "overview", href: "/dashboard/clients/overview", icon: "profileCard", label: { fr: "Fiche 360°", en: "360° profile", es: "Ficha 360°" } },
      { key: "followups", href: "/dashboard/clients/followups", icon: "bell", label: { fr: "À relancer", en: "Follow-ups", es: "Recordatorios" } },
      { key: "prices", href: "/dashboard/clients/prices", icon: "tag", label: { fr: "Listes de prix", en: "Price lists", es: "Listas de precios" } },
    ],
  },
  {
    id: "stock",
    roots: ["/dashboard/stock"],
    pages: [
      { key: "overview", href: "/dashboard/stock", icon: "overview", label: { fr: "Vue d'ensemble", en: "Overview", es: "Resumen" } },
      { key: "levels", href: "/dashboard/stock/levels", icon: "levels", label: { fr: "Niveaux par dépôt", en: "Levels by warehouse", es: "Niveles por almacén" } },
      { key: "warehouses", href: "/dashboard/stock/warehouses", icon: "warehouse", label: { fr: "Dépôts", en: "Warehouses", es: "Almacenes" } },
      { key: "movements", href: "/dashboard/stock/movements", icon: "movements", label: { fr: "Mouvements", en: "Movements", es: "Movimientos" } },
      { key: "lots", href: "/dashboard/stock/lots", icon: "calendar", label: { fr: "Lots et péremption", en: "Lots & expiry", es: "Lotes y caducidad" } },
      { key: "counts", href: "/dashboard/stock/counts", icon: "count", label: { fr: "Inventaires", en: "Stock counts", es: "Inventarios" } },
      { key: "alerts", href: "/dashboard/stock/alerts", icon: "alert", label: { fr: "Alertes", en: "Alerts", es: "Alertas" } },
      { key: "rotation", href: "/dashboard/stock/rotation", icon: "rotation", label: { fr: "Rotation", en: "Turnover", es: "Rotación" } },
      { key: "valuation", href: "/dashboard/stock/valuation", icon: "pie", label: { fr: "Valorisation", en: "Valuation", es: "Valoración" } },
    ],
  },
  {
    id: "logistics",
    roots: ["/dashboard/logistics"],
    pages: [
      { key: "shipments", href: "/dashboard/logistics/shipments", also: ["/dashboard/logistics"], icon: "package", label: { fr: "Envois", en: "Shipments", es: "Envíos" } },
      { key: "carriers", href: "/dashboard/logistics/carriers", icon: "truck", label: { fr: "Transporteurs", en: "Carriers", es: "Transportistas" } },
      { key: "analytics", href: "/dashboard/logistics/analytics", icon: "chart", label: { fr: "Analyses", en: "Analytics", es: "Análisis" } },
    ],
  },
  {
    id: "finance",
    roots: ["/dashboard/finance"],
    pages: [
      { key: "dashboard", href: "/dashboard/finance", icon: "overview", label: { fr: "Tableau de bord", en: "Dashboard", es: "Tablero" } },
      { key: "income", href: "/dashboard/finance/income", icon: "fileText", label: { fr: "Compte de résultat", en: "Income statement", es: "Cuenta de resultados" } },
      { key: "balance", href: "/dashboard/finance/balance", icon: "layers", label: { fr: "Bilan comptable", en: "Balance sheet", es: "Balance general" } },
      { key: "cashflow", href: "/dashboard/finance/cashflow", icon: "activity", label: { fr: "Trésorerie", en: "Cashflow", es: "Flujo caja" } },
      { key: "expenses", href: "/dashboard/finance/expenses", icon: "trendingDown", label: { fr: "Dépenses", en: "Expenses", es: "Gastos" } },
      { key: "invoices", href: "/dashboard/finance/invoices", icon: "invoice", label: { fr: "Factures", en: "Invoices", es: "Facturas" } },
      { key: "budget", href: "/dashboard/finance/budget", icon: "target", label: { fr: "Budget", en: "Budget", es: "Presupuesto" } },
      { key: "ratios", href: "/dashboard/finance/ratios", icon: "percent", label: { fr: "Ratios & KPIs", en: "Ratios & KPIs", es: "Ratios & KPIs" } },
    ],
  },
  {
    id: "accounting",
    roots: ["/dashboard/accounting"],
    pages: [
      { key: "journal", href: "/dashboard/accounting/journal", also: ["/dashboard/accounting"], icon: "journal", label: { fr: "Journal", en: "Journal", es: "Diario" } },
      { key: "balance", href: "/dashboard/accounting/balance", icon: "scale", label: { fr: "Balance", en: "Trial balance", es: "Balance de comprobación" } },
      { key: "result", href: "/dashboard/accounting/result", icon: "fileText", label: { fr: "Résultat", en: "Income statement", es: "Resultados" } },
      { key: "vat", href: "/dashboard/accounting/vat", icon: "percent", label: { fr: "TVA", en: "VAT", es: "IVA" } },
      { key: "bank", href: "/dashboard/accounting/bank", icon: "bank", label: { fr: "Rapprochement bancaire", en: "Bank reconciliation", es: "Conciliación bancaria" } },
    ],
  },
  {
    id: "hr",
    roots: ["/dashboard/hr"],
    pages: [
      { key: "employees", href: "/dashboard/hr", icon: "users", label: { fr: "Employés", en: "Employees", es: "Empleados" } },
      { key: "payroll", href: "/dashboard/hr/payroll", feature: "payroll", icon: "payslip", label: { fr: "Bulletins de paie", en: "Payslips", es: "Nóminas" } },
      { key: "leaves", href: "/dashboard/hr/leaves", icon: "calendar", label: { fr: "Congés", en: "Leave", es: "Vacaciones" } },
      { key: "settings", href: "/dashboard/hr/payroll/settings", feature: "payroll", icon: "sliders", label: { fr: "Paramètres de paie", en: "Payroll settings", es: "Ajustes de nómina" } },
    ],
  },
  {
    id: "reports",
    roots: ["/dashboard/reports"],
    exclude: ["/dashboard/reports/business"],
    pages: [
      { key: "generate", href: "/dashboard/reports/generate", also: ["/dashboard/reports"], icon: "chart", label: { fr: "Générer le rapport", en: "Generate report", es: "Generar informe" } },
      { key: "saved", href: "/dashboard/reports/saved", icon: "folder", label: { fr: "Rapports sauvegardés", en: "Saved reports", es: "Informes guardados" } },
    ],
  },
  {
    id: "business-reports",
    roots: ["/dashboard/reports/business"],
    pages: [
      { key: "sales", href: BUSINESS_REPORT_PATHS.sales, icon: "trendingUp", label: { fr: "Ventes", en: "Sales", es: "Ventas" } },
      { key: "margins", href: BUSINESS_REPORT_PATHS.margins, icon: "percent", label: { fr: "Marges", en: "Margins", es: "Márgenes" } },
      { key: "stock", href: BUSINESS_REPORT_PATHS.stock, icon: "pie", label: { fr: "Valorisation du stock", en: "Stock valuation", es: "Valoración del stock" } },
    ],
  },
  {
    id: "analytics",
    roots: ["/dashboard/analytics"],
    pages: [
      { key: "global", href: ANALYTICS_PATHS.global, icon: "globe", label: { fr: "Global", en: "Global", es: "Global" } },
      { key: "sales", href: ANALYTICS_PATHS.sales, icon: "sales", label: { fr: "Ventes", en: "Sales", es: "Ventas" } },
      { key: "products", href: ANALYTICS_PATHS.products, icon: "package", label: { fr: "Produits", en: "Products", es: "Productos" } },
      { key: "clients", href: ANALYTICS_PATHS.clients, icon: "users", label: { fr: "Clients", en: "Clients", es: "Clientes" } },
      { key: "orders", href: ANALYTICS_PATHS.orders, icon: "order", label: { fr: "Commandes", en: "Orders", es: "Pedidos" } },
      { key: "invoices", href: ANALYTICS_PATHS.invoices, icon: "invoice", label: { fr: "Factures", en: "Invoices", es: "Facturas" } },
      { key: "employees", href: ANALYTICS_PATHS.employees, icon: "briefcase", label: { fr: "Ressources Humaines", en: "Human Resources", es: "Recursos Humanos" } },
      { key: "logistics", href: ANALYTICS_PATHS.logistics, icon: "truck", label: { fr: "Logistique", en: "Logistics", es: "Logística" } },
    ],
  },
  {
    id: "ai",
    roots: ["/dashboard/ai"],
    pages: [
      { key: "dashboard", href: "/dashboard/ai", icon: "overview", label: { fr: "Tableau de bord", en: "Dashboard", es: "Tablero" } },
      { key: "chat", href: "/dashboard/ai/chat", icon: "chat", label: { fr: "Chat IA", en: "AI Chat", es: "Chat IA" } },
      { key: "forecasts", href: "/dashboard/ai/forecasts", icon: "trendingUp", label: { fr: "Prévisions", en: "Forecasts", es: "Previsiones" } },
      { key: "recommendations", href: "/dashboard/ai/recommendations", icon: "bulb", label: { fr: "Recommandations", en: "Recommendations", es: "Recomendaciones" } },
      { key: "analytics", href: "/dashboard/ai/analytics", icon: "chart", label: { fr: "Analyses", en: "Analytics", es: "Análisis" } },
    ],
  },
  {
    id: "profile",
    roots: ["/dashboard/profile"],
    pages: [
      { key: "info", href: "/dashboard/profile", icon: "user", label: { fr: "Informations personnelles", en: "Personal information", es: "Información personal" } },
      { key: "security", href: "/dashboard/profile/security", icon: "shield", label: { fr: "Sécurité", en: "Security", es: "Seguridad" } },
      { key: "activity", href: "/dashboard/profile/activity", icon: "clock", label: { fr: "Activité", en: "Activity", es: "Actividad" } },
    ],
  },
  {
    id: "settings",
    roots: ["/dashboard/settings", "/dashboard/company"],
    pages: [
      { key: "preferences", href: "/dashboard/settings", icon: "sliders", label: { fr: "Préférences", en: "Preferences", es: "Preferencias" } },
      { key: "company", href: "/dashboard/company", icon: "building", label: { fr: "Société & fiscalité", en: "Company & tax", es: "Empresa y fiscalidad" } },
    ],
  },
];

// ─── Recherche ───────────────────────────────────────────────────────────────

const clean = (path: string | null | undefined) => (path || "").split(/[?#]/)[0].replace(/\/+$/, "") || "/";
const under = (path: string, root: string) => path === root || path.startsWith(root + "/");

/** Le menu du module de la page ouverte (le plus précis gagne), ou null hors de ces modules. */
export function findModuleMenu(pathname: string | null | undefined): ModuleMenu | null {
  const path = clean(pathname);
  let best: ModuleMenu | null = null;
  let bestLength = -1;
  for (const menu of MODULE_MENUS) {
    if (menu.exclude?.some((root) => under(path, root))) continue;
    for (const root of menu.roots) {
      if (under(path, root) && root.length > bestLength) { best = menu; bestLength = root.length; }
    }
  }
  return best;
}

/** Le menu d'un module par l'identifiant de son entrée dans le menu principal. */
export const moduleMenuById = (id: string): ModuleMenu | null => MODULE_MENUS.find((m) => m.id === id) ?? null;

/** Pages visibles pour la société : celles qui demandent une fonction locale absente sont retirées. */
export const visiblePages = (menu: ModuleMenu, features?: Partial<LocalFeatures> | null): ModulePage[] =>
  menu.pages.filter((p) => !p.feature || !!features?.[p.feature]);

/** Clé de la page ouverte : adresse exacte de la page ou d'une de ses autres adresses (fiche d'un document : aucune). */
export function activePageKey(pages: ModulePage[], pathname: string | null | undefined): string | null {
  const path = clean(pathname);
  const hit = pages.find((p) => p.href === path || !!p.also?.includes(path));
  return hit ? hit.key : null;
}

/** Libellé dans la langue de l'interface (français par défaut). */
export const pickLabel = (label: Localized, language?: string | null): string => {
  const lang = (language || "fr").slice(0, 2) as keyof Localized;
  return label[lang] || label.fr;
};
