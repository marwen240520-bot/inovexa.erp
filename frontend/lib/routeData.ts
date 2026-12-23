// lib/routeData.ts
// Préchargement des données d'une page AVANT qu'elle soit affichée.
//
// • Au chargement initial (F5, lien direct) : les requêtes partent dès que le JavaScript est lu,
//   sans attendre que React ait fini de construire la page (gain : le temps d'hydratation).
// • Au survol d'un lien de la barre latérale : les listes de la page visée sont demandées pendant
//   que la souris s'approche du clic.
// Les pages n'ont rien à changer : elles font leurs fetch habituels, et lib/apiCache.ts leur
// renvoie la réponse déjà reçue (ou en cours de réception) au lieu de refaire la requête.
// ⚠️ L'URL doit être EXACTEMENT celle utilisée par la page : `${NEXT_PUBLIC_API_URL}/chemin`.
import { getToken } from "@/lib/token";

const ROUTE_ENDPOINTS: Record<string, string[]> = {
  // Tableau de bord unique : le profil, les indicateurs des modules ouverts et leurs graphiques (le serveur agrège ; plus de listes complètes
  // à télécharger). Les graphiques partent avec les indicateurs : la page les lit à part, mais ils arrivent ensemble.
  "/dashboard": ["/users/profile", "/home/overview", "/home/charts"],
  "/dashboard/products": ["/categories", "/products"],
  "/dashboard/categories": ["/categories", "/products"],
  "/dashboard/stock": ["/products", "/sales", "/purchases"],
  // La liste des produits n'est plus préchargée ici : les onglets du stock la demandent quand ils en ont besoin (StockManageApp).
  "/dashboard/stock/levels": ["/stock/warehouses"],
  "/dashboard/sales": ["/sales", "/products", "/clients"],
  "/dashboard/purchases": ["/purchases", "/products", "/suppliers"],
  "/dashboard/orders": ["/orders", "/clients", "/products"],
  "/dashboard/clients": ["/clients"],
  "/dashboard/suppliers": ["/suppliers"],
  "/dashboard/hr": ["/employees", "/departments"],
  "/dashboard/pos": ["/products", "/pos/today"],
  "/dashboard/objectives": ["/objectives"],
  "/dashboard/analytics": ["/sales", "/products", "/clients", "/orders", "/invoices", "/employees", "/logistics/shipments"],
  "/dashboard/finance": ["/sales", "/purchases", "/invoices", "/products", "/clients", "/suppliers", "/employees", "/projects"],
  "/dashboard/projects": ["/projects", "/clients"],
  "/dashboard/appointments": ["/appointments/summary", "/clients"],
  "/dashboard/logistics": ["/logistics/client/shipments", "/transporteurs"],
  "/dashboard/logistics/shipments": ["/logistics/client/shipments", "/transporteurs"],
  "/dashboard/logistics/carriers": ["/logistics/client/shipments", "/transporteurs"],
  "/dashboard/logistics/analytics": ["/logistics/client/shipments", "/transporteurs"],
  "/dashboard/profile": ["/users/profile", "/sales", "/orders", "/clients"],
};

// Pages d'un module à plusieurs pages (les anciens onglets) : elles lisent les mêmes données que la page d'entrée du module.
const ROUTE_ALIASES: Array<[RegExp, string]> = [
  [/^\/dashboard\/finance\/(income|expenses|cashflow|balance|budget|ratios|invoices)$/, "/dashboard/finance"],
  [/^\/dashboard\/profile\/(security|activity)$/, "/dashboard/profile"],
  [/^\/dashboard\/stock\/(warehouses|movements|lots|counts|alerts|rotation|valuation)$/, "/dashboard/stock/levels"],
  [/^\/dashboard\/analytics\/(sales|products|clients|orders|invoices|employees|logistics)$/, "/dashboard/analytics"],
];

function readAuth(): { token: string | null; userId: string | null } {
  try {
    const token = getToken();
    let userId: string | null = null;
    const raw = localStorage.getItem("user");
    if (raw) userId = String(JSON.parse(raw)?.id ?? "") || null;
    return { token, userId };
  } catch {
    return { token: null, userId: null };
  }
}

const cleanPath = (path: string) => path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";

/** Lectures à précharger pour la page `path`. La largeur de l'écran n'y change rien : le tableau de bord est le même partout. */
export function routeEndpoints(path: string): string[] {
  const clean = cleanPath(path);
  const alias = ROUTE_ALIASES.find(([re]) => re.test(clean));
  const key = alias ? alias[1] : clean;
  return [...(ROUTE_ENDPOINTS[key] || [])];
}

/** Lance (sans attendre) les lectures dont la page `path` aura besoin. */
export function prefetchRouteData(path: string, opts: { includeModules?: boolean } = {}) {
  if (typeof window === "undefined") return;
  const base = process.env.NEXT_PUBLIC_API_URL;
  if (!base) return;
  const clean = cleanPath(path);
  const { token, userId } = readAuth();
  if (!token) return;
  const headers = { Authorization: `Bearer ${token}` };
  const list = routeEndpoints(clean);
  // Modules de l'utilisateur (barre latérale), demandés une fois au chargement initial
  if (opts.includeModules && userId && clean.startsWith("/dashboard")) list.push(`/users/${userId}/modules`);
  for (const ep of list) {
    fetch(`${base}${ep}`, { headers }).catch(() => { /* la page refera la requête et gérera l'erreur */ });
  }
}
