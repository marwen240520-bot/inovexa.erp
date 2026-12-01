/**
 * Pages de gestion du module Stock (/dashboard/stock/levels, /warehouses…). Chaque ancien onglet est une page :
 * on y va par la barre latérale, qui affiche les pages du module (voir lib/moduleNav.ts) ; la vue d'ensemble
 * reste sur /dashboard/stock. Ce fichier ne garde que les adresses, lues par StockShell et StockManageApp.
 */

export const STOCK_TABS = ["levels", "warehouses", "movements", "lots", "counts", "alerts", "rotation", "valuation"] as const;
export type StockTab = (typeof STOCK_TABS)[number];

/** Adresse de chaque page de gestion (la vue d'ensemble reste sur /dashboard/stock). */
export const STOCK_TAB_PATHS = {
  levels: "/dashboard/stock/levels",
  warehouses: "/dashboard/stock/warehouses",
  movements: "/dashboard/stock/movements",
  lots: "/dashboard/stock/lots",
  counts: "/dashboard/stock/counts",
  alerts: "/dashboard/stock/alerts",
  rotation: "/dashboard/stock/rotation",
  valuation: "/dashboard/stock/valuation",
} as const;

export const parseStockTab = (raw: string | null): StockTab => (STOCK_TABS.find((t) => t === raw) as StockTab | undefined) || "levels";
