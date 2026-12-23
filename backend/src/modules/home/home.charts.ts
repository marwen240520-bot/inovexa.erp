/**
 * Graphiques de la page d'accueil (tableau de bord unique) : UN graphique au moins pour CHAQUE module ouvert (chaque entrée du menu),
 * en plus des indicateurs de `home.kpis.ts` — barres, anneau, segments, classement ou avancement, comme l'ancien tableau de bord
 * (ventes par mois, résultat par mois, répartition des produits) mais pour tous les modules.
 *
 * Chaque graphique :
 *  - appartient à une entrée du menu (`entry`) et à un module ouvert/fermé du compte (`module`) : il n'est calculé et envoyé que si
 *    le module est ouvert pour la société ;
 *  - exige les droits de lecture de la page qu'il résume (`perm`, tous exigés) : un membre d'équipe ne reçoit jamais le graphique d'un
 *    module qu'il n'a pas le droit de lire ;
 *  - se calcule en UNE requête SQL d'agrégat filtrée sur la société (`$1`, toujours `users.id` du propriétaire, jamais une valeur de
 *    l'URL) : le serveur agrège, le navigateur ne reçoit que quelques points ; la base ajoute la protection RLS par-dessus ;
 *  - reprend les règles des indicateurs du même module (ventes, achats et commandes non annulés ; pièces validées non annulées…).
 *
 * Forme des lignes lues, selon le genre :
 *  - `bars`     : une ligne par tranche de temps (même vide) : `key` (AAAA-MM-JJ, début de la tranche), `v1` (puis `v2`) ;
 *  - `donut`, `segments`, `hbars` : `key` (code, nom ou NULL pour « Autres »), `value` ;
 *  - `progress` : `key`, `label`, `value` (0 à 100), `current`, `target`, `unit`.
 */
import { L, Localized } from '../sector-modules/sector-modules.types';
import { LIVE, LIVE_S, LOW, VALID } from './home.kpis';

export type HomeChartKind = 'bars' | 'hbars' | 'donut' | 'segments' | 'progress';
export type HomeChartFormat = 'number' | 'money' | 'percent';
/** Couleur sémantique d'une série ou d'une part : l'écran la traduit en teinte ; sans ton, il en prend une dans sa palette de catégories. */
/** `alt` : une couleur de plus (bleu-vert) quand un graphique a plus de cinq états distincts à colorer. `muted` (gris) : « Autres », et les états qui ne comptent pas (annulé, non suivi) ; jamais une catégorie « non renseigné », qui prend une couleur de la palette. */
export type ChartTone = 'good' | 'warn' | 'bad' | 'info' | 'accent' | 'alt' | 'muted';

/** Libellé (et ton) d'une clé connue : statut, mode de paiement… Les autres clés sont des noms propres (produit, fournisseur) affichés tels quels. */
export interface ChartKeyMeta { label: Localized; tone?: ChartTone }

export interface HomeChartDef {
  /** Identifiant stable (clé côté écran). Lettres minuscules, chiffres et « _ » seulement. */
  id: string;
  /** Entrée du menu principal dont le graphique résume une page : le graphique s'affiche dans le bloc de ce module. */
  entry: string;
  /** Module de l'ERP (users.modules) qui doit être ouvert. */
  module: string;
  /** Droit(s) de lecture exigé(s) — tous. `[]` : ouvert à tout membre connecté (historique de l'assistant). */
  perm: string[];
  kind: HomeChartKind;
  format: HomeChartFormat;
  title: Localized;
  /** Période et précision : « 6 derniers mois », « TTC »… */
  hint: Localized;
  /** Page qui contient les données du graphique. */
  href: string;
  /** `bars` : durée d'une tranche de l'axe. */
  unit?: 'month' | 'day';
  /** `bars` : une série par colonne de valeur (`v1`, `v2`), dans l'ordre. */
  series?: ChartKeyMeta[];
  /** `bars` : les valeurs négatives sont possibles (résultat, marge) : barres sous la ligne zéro, en rouge. */
  signed?: boolean;
  /** Clés connues, dans l'ordre d'affichage voulu. */
  keys?: Record<string, ChartKeyMeta>;
  /** Clés toujours listées, même à 0 (« En rupture 0 » est une bonne nouvelle). */
  fill?: string[];
  /** `segments`, `donut`, `hbars` : ranger dans l'ordre de `keys` plutôt que par valeur décroissante. */
  order?: 'keys';
  /** Source personnelle (assistant) : la requête reçoit aussi `$2` (la personne) et `$3` (propriétaire ?). */
  actor?: true;
  /** Requête d'agrégat (société = $1). */
  sql: string;
}

/** Libellés des parts sans clé connue. */
export const OTHERS: Localized = L('Autres', 'Other', 'Otros');
export const UNSET: Localized = L('Non renseigné', 'Not set', 'Sin indicar');

// ─── Petits constructeurs de requêtes ───────────────────────────────────────

const NOW_M = `date_trunc('month', CURRENT_DATE)::timestamp`;
const TODAY = `CURRENT_DATE::timestamp`;

/** Tranches de temps d'un graphique en barres : la suite des débuts de tranche et la fenêtre `[from, to[` qui les couvre. */
interface Buckets { unit: 'month' | 'day'; gen: string; from: string; to: string }
/** `n` mois, du plus ancien au mois courant. */
const months = (n: number): Buckets => ({
  unit: 'month', from: `${NOW_M} - interval '${n - 1} months'`, to: `${NOW_M} + interval '1 month'`,
  gen: `generate_series(${NOW_M} - interval '${n - 1} months', ${NOW_M}, interval '1 month')`,
});
/** `n` jours finissant aujourd'hui. */
const daysBack = (n: number): Buckets => ({
  unit: 'day', from: `${TODAY} - interval '${n - 1} days'`, to: `${TODAY} + interval '1 day'`,
  gen: `generate_series(${TODAY} - interval '${n - 1} days', ${TODAY}, interval '1 day')`,
});
/** `n` jours commençant aujourd'hui. */
const daysAhead = (n: number): Buckets => ({
  unit: 'day', from: TODAY, to: `${TODAY} + interval '${n} days'`,
  gen: `generate_series(${TODAY}, ${TODAY} + interval '${n - 1} days', interval '1 day')`,
});
/** Condition « la colonne est dans la fenêtre des tranches » (bornes en clair, pour que l'index de la date serve). */
const win = (col: string, b: Buckets) => `${col} >= ${b.from} AND ${col} < ${b.to}`;
/** Début de la fenêtre des `n` derniers mois (mois courant compris). */
const sinceMonths = (n: number) => `date_trunc('month', CURRENT_DATE) - interval '${n - 1} months'`;

/**
 * Série par tranche de temps : une ligne par tranche (même sans donnée, à 0), une colonne par agrégat.
 * La table est lue UNE fois (fenêtre `at >= début AND at < fin`, donc l'index de la date reste utilisable), regroupée par tranche, puis
 * rattachée à la suite complète des tranches.
 */
function bucketed(b: Buckets, src: { from: string; where: string; at: string; aggs: string[] }): string {
  const select = src.aggs.map((a, i) => `${a} AS v${i + 1}`).join(', ');
  const cols = src.aggs.map((_, i) => `COALESCE(m.v${i + 1}, 0)::float8 AS v${i + 1}`).join(', ');
  return `SELECT to_char(b.d, 'YYYY-MM-DD') AS key, ${cols} FROM ${b.gen} AS b(d) LEFT JOIN (`
    + `SELECT date_trunc('${b.unit}', ${src.at})::timestamp AS d, ${select} FROM ${src.from} `
    + `WHERE ${src.where} AND ${win(src.at, b)} GROUP BY 1) m ON m.d = b.d ORDER BY b.d`;
}

/**
 * Répartition en `n` plus grandes parts + une part « Autres » (clé NULL) qui regroupe le reste : un anneau reste lisible, quel que soit
 * le nombre de produits, de catégories ou de services.
 */
function topN(n: number, src: { from: string; where: string; name: string; value: string }): string {
  return `WITH g AS (SELECT ${src.name} AS name, ${src.value} AS v FROM ${src.from} WHERE ${src.where} GROUP BY 1), `
    + `r AS (SELECT name, v, ROW_NUMBER() OVER (ORDER BY v DESC, name) AS rn FROM g WHERE v > 0) `
    + `SELECT CASE WHEN rn <= ${n} THEN name END AS key, SUM(v)::float8 AS value FROM r `
    + `GROUP BY CASE WHEN rn <= ${n} THEN name END, CASE WHEN rn <= ${n} THEN rn END ORDER BY MIN(rn)`;
}

/** Valeur d'un champ texte facultatif : vide → '' (la part « Non renseigné »). */
const text = (col: string) => `COALESCE(NULLIF(BTRIM(${col}), ''), '')`;

const P = (...perm: string[]) => perm;

// ─── Catalogue ──────────────────────────────────────────────────────────────

export const HOME_CHARTS: HomeChartDef[] = [
  // ── Commercial ─────────────────────────────────────────────────────────────
  {
    id: 'sales_revenue_6m', entry: 'sales', module: 'sales', perm: P('sales:view'), kind: 'bars', format: 'money', unit: 'month', href: '/dashboard/sales',
    title: L('Chiffre d’affaires par mois', 'Revenue by month', 'Ingresos por mes'), hint: L('6 derniers mois', 'Last 6 months', 'Últimos 6 meses'),
    series: [{ label: L('Chiffre d’affaires', 'Revenue', 'Ingresos'), tone: 'good' }],
    sql: bucketed(months(6), { from: '"sales"', where: `"userId" = $1 AND ${LIVE}`, at: '"createdAt"', aggs: ['SUM("total")'] }),
  },
  {
    id: 'sales_methods', entry: 'sales', module: 'sales', perm: P('sales:view'), kind: 'donut', format: 'money', href: '/dashboard/sales',
    title: L('Ventes par mode de paiement', 'Sales by payment method', 'Ventas por forma de pago'), hint: L('6 derniers mois', 'Last 6 months', 'Últimos 6 meses'),
    keys: {
      cash: { label: L('Espèces', 'Cash', 'Efectivo') },
      card: { label: L('Carte', 'Card', 'Tarjeta') },
      transfer: { label: L('Virement', 'Transfer', 'Transferencia') },
      check: { label: L('Chèque', 'Cheque', 'Cheque') },
      draft: { label: L('Traite', 'Bill of exchange', 'Letra de cambio') },
      mobile: { label: L('Mobile', 'Mobile', 'Móvil') },
      other: { label: L('Autre', 'Other', 'Otro') },
      '': { label: L('Non précisé', 'Not specified', 'Sin especificar') },
    },
    sql: topN(5, { from: '"sales"', where: `"userId" = $1 AND ${LIVE} AND "createdAt" >= ${sinceMonths(6)}`, name: text('"paymentMethod"'), value: 'SUM("total")' }),
  },
  {
    id: 'orders_status', entry: 'orders', module: 'orders', perm: P('orders:view'), kind: 'segments', format: 'number', href: '/dashboard/orders',
    title: L('Commandes par statut', 'Orders by status', 'Pedidos por estado'), hint: L('12 derniers mois', 'Last 12 months', 'Últimos 12 meses'), order: 'keys',
    keys: {
      pending: { label: L('En attente', 'Pending', 'Pendientes'), tone: 'warn' },
      confirmed: { label: L('Confirmées', 'Confirmed', 'Confirmados'), tone: 'info' },
      processing: { label: L('En préparation', 'Processing', 'En preparación'), tone: 'accent' },
      shipped: { label: L('Expédiées', 'Shipped', 'Enviados'), tone: 'alt' },
      delivered: { label: L('Livrées', 'Delivered', 'Entregados'), tone: 'good' },
      cancelled: { label: L('Annulées', 'Cancelled', 'Cancelados'), tone: 'muted' },
    },
    sql: `SELECT COALESCE("status", 'pending') AS key, COUNT(*)::float8 AS value FROM "orders" WHERE "userId" = $1 AND "createdAt" >= CURRENT_DATE - 365 GROUP BY 1`,
  },
  {
    id: 'documents_payment', entry: 'documents', module: 'invoices', perm: P('documents:view'), kind: 'segments', format: 'money', href: '/dashboard/documents',
    title: L('Factures clients par état de paiement', 'Customer invoices by payment status', 'Facturas de clientes por estado de pago'),
    hint: L('12 derniers mois · TTC', 'Last 12 months · incl. tax', 'Últimos 12 meses · con impuestos'), order: 'keys', fill: ['paid', 'partial', 'unpaid'],
    keys: {
      paid: { label: L('Payées', 'Paid', 'Pagadas'), tone: 'good' },
      partial: { label: L('Partiellement payées', 'Partly paid', 'Pagadas en parte'), tone: 'warn' },
      unpaid: { label: L('Impayées', 'Unpaid', 'Impagadas'), tone: 'bad' },
      none: { label: L('Sans suivi', 'Not tracked', 'Sin seguimiento'), tone: 'muted' },
    },
    sql: `SELECT COALESCE("paymentStatus", 'none') AS key, COALESCE(SUM("totalTTC"), 0)::float8 AS value FROM "documents" `
      + `WHERE "userId" = $1 AND "type" = 'invoice' AND ${VALID} AND "issueDate" >= CURRENT_DATE - 365 GROUP BY 1`,
  },
  {
    id: 'clients_new_6m', entry: 'clients', module: 'clients', perm: P('clients:view'), kind: 'bars', format: 'number', unit: 'month', href: '/dashboard/clients/overview',
    title: L('Nouveaux clients par mois', 'New customers by month', 'Clientes nuevos por mes'), hint: L('6 derniers mois', 'Last 6 months', 'Últimos 6 meses'),
    series: [{ label: L('Nouveaux clients', 'New customers', 'Clientes nuevos'), tone: 'info' }],
    sql: bucketed(months(6), { from: '"clients"', where: '"userId" = $1', at: '"createdAt"', aggs: ['COUNT(*)'] }),
  },
  {
    id: 'appointments_7d', entry: 'appointments', module: 'appointments', perm: P('appointments:view'), kind: 'bars', format: 'number', unit: 'day', href: '/dashboard/appointments',
    title: L('Rendez-vous des 7 prochains jours', 'Appointments in the next 7 days', 'Citas de los próximos 7 días'), hint: L('Hors annulés', 'Excluding cancelled', 'Sin canceladas'),
    series: [{ label: L('Rendez-vous', 'Appointments', 'Citas'), tone: 'info' }],
    sql: bucketed(daysAhead(7), { from: '"appointments"', where: `"userId" = $1 AND "status" <> 'cancelled'`, at: '"startAt"', aggs: ['COUNT(*)'] }),
  },
  {
    id: 'pos_7d', entry: 'pos', module: 'pos', perm: P('pos:view'), kind: 'bars', format: 'money', unit: 'day', href: '/dashboard/pos',
    title: L('Encaissements en caisse par jour', 'Till takings per day', 'Cobros en caja por día'), hint: L('7 derniers jours', 'Last 7 days', 'Últimos 7 días'),
    series: [{ label: L('Encaissé', 'Taken', 'Cobrado'), tone: 'good' }],
    sql: bucketed(daysBack(7), { from: '"sales"', where: `"userId" = $1 AND ${LIVE} AND "posSessionId" IS NOT NULL`, at: '"createdAt"', aggs: ['SUM("total")'] }),
  },
  {
    id: 'pos_sessions_outcome', entry: 'pos-sessions', module: 'pos', perm: P('pos:view'), kind: 'segments', format: 'number', href: '/dashboard/pos/sessions',
    title: L('Sessions de caisse', 'Cash sessions', 'Sesiones de caja'), hint: L('90 derniers jours', 'Last 90 days', 'Últimos 90 días'), order: 'keys', fill: ['open', 'balanced', 'variance'],
    keys: {
      open: { label: L('Ouvertes', 'Open', 'Abiertas'), tone: 'info' },
      balanced: { label: L('Clôturées sans écart', 'Closed, no variance', 'Cerradas sin diferencia'), tone: 'good' },
      variance: { label: L('Clôturées avec écart', 'Closed with variance', 'Cerradas con diferencia'), tone: 'warn' },
    },
    sql: `SELECT CASE WHEN "status" = 'open' THEN 'open' WHEN COALESCE("variance", 0) = 0 THEN 'balanced' ELSE 'variance' END AS key, COUNT(*)::float8 AS value `
      + `FROM "cash_sessions" WHERE "userId" = $1 AND ("status" = 'open' OR "openedAt" >= CURRENT_DATE - 90) GROUP BY 1`,
  },

  // ── Approvisionnement ──────────────────────────────────────────────────────
  {
    id: 'purchases_spend_6m', entry: 'purchases', module: 'purchases', perm: P('purchases:view'), kind: 'bars', format: 'money', unit: 'month', href: '/dashboard/purchases',
    title: L('Achats par mois', 'Purchases by month', 'Compras por mes'), hint: L('6 derniers mois', 'Last 6 months', 'Últimos 6 meses'),
    series: [{ label: L('Achats', 'Purchases', 'Compras'), tone: 'warn' }],
    sql: bucketed(months(6), { from: '"purchases"', where: `"userId" = $1 AND ${LIVE}`, at: '"createdAt"', aggs: ['SUM("total")'] }),
  },
  {
    // Comme la page Fournisseurs, le total d'un fournisseur est la somme de ses achats non annulés (rapprochés par le nom).
    id: 'suppliers_top', entry: 'suppliers', module: 'suppliers', perm: P('suppliers:view'), kind: 'hbars', format: 'money', href: '/dashboard/suppliers',
    title: L('Principaux fournisseurs', 'Top suppliers', 'Principales proveedores'), hint: L('Achats des 12 derniers mois', 'Purchases over the last 12 months', 'Compras de los últimos 12 meses'),
    sql: `SELECT MIN(BTRIM("supplierName")) AS key, SUM("total")::float8 AS value FROM "purchases" WHERE "userId" = $1 AND ${LIVE} `
      + `AND "supplierName" IS NOT NULL AND BTRIM("supplierName") <> '' AND "createdAt" >= CURRENT_DATE - 365 GROUP BY LOWER(BTRIM("supplierName")) HAVING SUM("total") > 0 ORDER BY 2 DESC, 1 LIMIT 5`,
  },

  // ── Stock et livraison ─────────────────────────────────────────────────────
  {
    id: 'products_stock_state', entry: 'products', module: 'products', perm: P('products:view'), kind: 'segments', format: 'number', href: '/dashboard/products',
    title: L('État du stock des produits', 'Stock status of products', 'Estado del stock de los productos'), hint: L('Tous les produits', 'All products', 'Todos los productos'),
    order: 'keys', fill: ['out', 'low', 'ok'],
    keys: {
      out: { label: L('En rupture', 'Out of stock', 'Agotados'), tone: 'bad' },
      low: { label: L('Stock bas', 'Low stock', 'Stock bajo'), tone: 'warn' },
      ok: { label: L('Stock suffisant', 'Well stocked', 'Stock suficiente'), tone: 'good' },
      untracked: { label: L('Non suivis en stock', 'Not stock-tracked', 'Sin control de stock'), tone: 'muted' },
    },
    sql: `SELECT CASE WHEN "isStockable" IS NOT TRUE THEN 'untracked' WHEN "quantity" <= 0 THEN 'out' WHEN "minStock" > 0 AND "quantity" <= "minStock" THEN 'low' ELSE 'ok' END AS key, `
      + `COUNT(*)::float8 AS value FROM "products" WHERE "userId" = $1 GROUP BY 1`,
  },
  {
    id: 'suggestions_deficit', entry: 'suggestions', module: 'products', perm: P('products:view'), kind: 'hbars', format: 'number', href: '/dashboard/products/suggestions',
    title: L('Produits les plus en manque', 'Products furthest below their minimum', 'Productos más por debajo del mínimo'),
    hint: L('Unités manquantes pour atteindre le stock minimum', 'Units missing to reach the minimum stock', 'Unidades que faltan para el stock mínimo'),
    sql: `SELECT "name" AS key, ("minStock" - "quantity")::float8 AS value FROM "products" WHERE "userId" = $1 AND ${LOW} ORDER BY 2 DESC, 1 LIMIT 5`,
  },
  {
    id: 'categories_products', entry: 'categories', module: 'categories', perm: P('products:view'), kind: 'donut', format: 'number', href: '/dashboard/categories',
    title: L('Produits par catégorie', 'Products by category', 'Productos por categoría'), hint: L('Les 5 plus grandes', 'The 5 largest', 'Las 5 mayores'),
    keys: { '': { label: L('Sans catégorie', 'No category', 'Sin categoría') } },
    sql: topN(5, {
      from: '"products" p LEFT JOIN "categories" c ON c."id" = p."categoryId" AND c."userId" = p."userId"', where: 'p."userId" = $1',
      name: text('c."name"'), value: 'COUNT(*)',
    }),
  },
  {
    // Même règle que les indicateurs de mouvements : entrées (« in ») et sorties (« out ») ; les sorties sont enregistrées en négatif.
    id: 'stock_flow_6m', entry: 'stock', module: 'stock', perm: P('stock:view'), kind: 'bars', format: 'number', unit: 'month', href: '/dashboard/stock/movements',
    title: L('Entrées et sorties de stock', 'Stock in and out', 'Entradas y salidas de stock'), hint: L('Unités, 6 derniers mois', 'Units, last 6 months', 'Unidades, últimos 6 meses'),
    series: [{ label: L('Entrées', 'In', 'Entradas'), tone: 'good' }, { label: L('Sorties', 'Out', 'Salidas'), tone: 'warn' }],
    sql: bucketed(months(6), {
      from: '"stock_movements"', where: '"userId" = $1', at: '"createdAt"',
      aggs: [`SUM(ABS("quantity")) FILTER (WHERE "type" = 'in')`, `SUM(ABS("quantity")) FILTER (WHERE "type" = 'out')`],
    }),
  },
  {
    id: 'logistics_status', entry: 'logistics', module: 'logistics', perm: P('logistics:view'), kind: 'donut', format: 'number', href: '/dashboard/logistics/shipments',
    title: L('Livraisons par statut', 'Deliveries by status', 'Entregas por estado'), hint: L('12 derniers mois', 'Last 12 months', 'Últimos 12 meses'), order: 'keys',
    keys: {
      pending: { label: L('En attente', 'Pending', 'Pendientes'), tone: 'warn' },
      in_transit: { label: L('En transit', 'In transit', 'En tránsito'), tone: 'info' },
      delivered: { label: L('Livrées', 'Delivered', 'Entregadas'), tone: 'good' },
      failed: { label: L('Échouées', 'Failed', 'Fallidas'), tone: 'bad' },
      returned: { label: L('Retournées', 'Returned', 'Devueltas'), tone: 'accent' },
      cancelled: { label: L('Annulées', 'Cancelled', 'Canceladas'), tone: 'muted' },
    },
    // Les livraisons portent la société dans « clientId » (voir SOURCES.shipments).
    sql: `SELECT COALESCE("status", 'pending') AS key, COUNT(*)::float8 AS value FROM "shipments" WHERE "clientId" = $1 AND "createdAt" >= CURRENT_DATE - 365 GROUP BY 1`,
  },

  // ── Finance et RH ──────────────────────────────────────────────────────────
  {
    // Résultat d'un mois = ventes − achats − dépenses : la définition de l'indicateur « Résultat du mois ».
    id: 'finance_result_6m', entry: 'finance', module: 'finance', perm: P('finance:view'), kind: 'bars', format: 'money', unit: 'month', signed: true, href: '/dashboard/finance',
    title: L('Résultat par mois', 'Result by month', 'Resultado por mes'), hint: L('Ventes − achats − dépenses · 6 mois', 'Sales − purchases − expenses · 6 months', 'Ventas − compras − gastos · 6 meses'),
    series: [{ label: L('Résultat', 'Result', 'Resultado'), tone: 'good' }],
    // Une seule agrégation sur les trois tables (ventes en plus, achats et dépenses en moins) : peu de lignes jointes, plan simple.
    sql: `SELECT to_char(b.d, 'YYYY-MM-DD') AS key, COALESCE(m.v, 0)::float8 AS v1 FROM ${months(6).gen} AS b(d) LEFT JOIN (`
      + `SELECT u.d, SUM(u.v) AS v FROM (`
      + `SELECT date_trunc('month', "createdAt")::timestamp AS d, "total" AS v FROM "sales" WHERE "userId" = $1 AND ${LIVE} AND ${win('"createdAt"', months(6))}`
      + ` UNION ALL SELECT date_trunc('month', "createdAt")::timestamp, -"total" FROM "purchases" WHERE "userId" = $1 AND ${LIVE} AND ${win('"createdAt"', months(6))}`
      + ` UNION ALL SELECT date_trunc('month', "date")::timestamp, -"amount" FROM "expenses" WHERE "userId" = $1 AND ${win('"date"', months(6))}`
      + `) u GROUP BY u.d) m ON m.d = b.d ORDER BY b.d`,
  },
  {
    id: 'finance_expenses', entry: 'finance', module: 'finance', perm: P('finance:view'), kind: 'donut', format: 'money', href: '/dashboard/finance/expenses',
    title: L('Dépenses par catégorie', 'Expenses by category', 'Gastos por categoría'), hint: L('6 derniers mois', 'Last 6 months', 'Últimos 6 meses'),
    keys: { '': { label: L('Sans catégorie', 'No category', 'Sin categoría') } },
    sql: topN(5, { from: '"expenses"', where: `"userId" = $1 AND "date" >= ${sinceMonths(6)}`, name: text('"category"'), value: 'SUM("amount")' }),
  },
  {
    id: 'accounting_entries_6m', entry: 'accounting', module: 'finance', perm: P('accounting:view'), kind: 'bars', format: 'number', unit: 'month', href: '/dashboard/accounting/journal',
    title: L('Écritures comptables par mois', 'Journal entries by month', 'Asientos contables por mes'), hint: L('6 derniers mois', 'Last 6 months', 'Últimos 6 meses'),
    series: [{ label: L('Écritures', 'Entries', 'Asientos'), tone: 'info' }],
    sql: bucketed(months(6), { from: '"journal_entries"', where: '"userId" = $1', at: '"date"', aggs: ['COUNT(*)'] }),
  },
  {
    id: 'hr_departments', entry: 'hr', module: 'hr', perm: P('hr:view'), kind: 'donut', format: 'number', href: '/dashboard/hr',
    title: L('Employés actifs par service', 'Active employees by department', 'Empleados activos por departamento'), hint: L('Les 5 plus grands', 'The 5 largest', 'Los 5 mayores'),
    keys: { '': { label: L('Sans service', 'No department', 'Sin departamento') } },
    sql: topN(5, { from: '"employees"', where: `"userId" = $1 AND "status" = 'active'`, name: text('"department"'), value: 'COUNT(*)' }),
  },

  // ── Pilotage ───────────────────────────────────────────────────────────────
  {
    // États du module Projets (PROJECT_STATUSES) ; les anciennes valeurs (« planning », « in_progress », « completed ») sont rapprochées.
    id: 'projects_status', entry: 'projects', module: 'projects', perm: P('projects:view'), kind: 'segments', format: 'number', href: '/dashboard/projects',
    title: L('Projets par état', 'Projects by status', 'Proyectos por estado'), hint: L('Tous les projets', 'All projects', 'Todos los proyectos'), order: 'keys',
    keys: {
      planned: { label: L('Planifiés', 'Planned', 'Planificados'), tone: 'info' },
      active: { label: L('En cours', 'In progress', 'En curso'), tone: 'good' },
      on_hold: { label: L('En pause', 'On hold', 'En pausa'), tone: 'warn' },
      done: { label: L('Terminés', 'Done', 'Terminados'), tone: 'accent' },
      cancelled: { label: L('Annulés', 'Cancelled', 'Cancelados'), tone: 'muted' },
    },
    sql: `SELECT CASE "status" WHEN 'planning' THEN 'planned' WHEN 'in_progress' THEN 'active' WHEN 'completed' THEN 'done' ELSE COALESCE("status", 'planned') END AS key, `
      + `COUNT(*)::float8 AS value FROM "projects" WHERE "userId" = $1 GROUP BY 1`,
  },
  {
    id: 'objectives_progress', entry: 'objectives', module: 'objectives', perm: P('projects:view'), kind: 'progress', format: 'percent', href: '/dashboard/objectives',
    title: L('Avancement des objectifs en cours', 'Progress of current objectives', 'Avance de los objetivos en curso'), hint: L('Les 5 qui se terminent en premier', 'The 5 ending first', 'Los 5 que terminan antes'),
    sql: `SELECT "id"::text AS key, "title" AS label, ROUND(LEAST(1, GREATEST(0, "currentValue" / NULLIF("targetValue", 0))) * 100, 0)::float8 AS value, `
      + `"currentValue"::float8 AS current, "targetValue"::float8 AS target, COALESCE("unit", '') AS unit FROM "objectives" `
      + `WHERE "userId" = $1 AND "startDate" <= CURRENT_DATE AND "endDate" >= CURRENT_DATE AND "targetValue" > 0 ORDER BY "endDate", "id" LIMIT 5`,
  },
  {
    id: 'reports_month_6m', entry: 'reports', module: 'reports', perm: P('reports:view'), kind: 'bars', format: 'number', unit: 'month', href: '/dashboard/reports/saved',
    title: L('Rapports générés par mois', 'Reports generated by month', 'Informes generados por mes'), hint: L('6 derniers mois', 'Last 6 months', 'Últimos 6 meses'),
    series: [{ label: L('Rapports', 'Reports', 'Informes'), tone: 'accent' }],
    sql: bucketed(months(6), { from: '"saved_reports"', where: '"userId" = $1', at: '"createdAt"', aggs: ['COUNT(*)'] }),
  },
  {
    // Marge brute = ventes − (quantité × coût moyen du produit) : la définition de l'indicateur « Marge brute du mois ».
    id: 'business_margin_6m', entry: 'business-reports', module: 'reports', perm: P('reports:view'), kind: 'bars', format: 'money', unit: 'month', signed: true, href: '/dashboard/reports/business/margins',
    title: L('Marge brute par mois', 'Gross margin by month', 'Margen bruto por mes'), hint: L('6 derniers mois', 'Last 6 months', 'Últimos 6 meses'),
    series: [{ label: L('Marge brute', 'Gross margin', 'Margen bruto'), tone: 'good' }],
    sql: bucketed(months(6), {
      from: '"sales" s LEFT JOIN "products" p ON p."id" = s."productId" AND p."userId" = s."userId"', where: `s."userId" = $1 AND ${LIVE_S}`, at: 's."createdAt"',
      aggs: [`SUM(s."total" - s."quantity" * COALESCE(p."avgCost", 0))`],
    }),
  },
  {
    id: 'analytics_top_products', entry: 'analytics', module: 'analytics', perm: P('reports:view'), kind: 'donut', format: 'money', href: '/dashboard/analytics',
    title: L('Ventes par produit', 'Sales by product', 'Ventas por producto'), hint: L('Top 5 des 6 derniers mois', 'Top 5 over the last 6 months', 'Top 5 de los últimos 6 meses'),
    keys: { '': { label: L('Divers', 'Miscellaneous', 'Varios') } },
    sql: topN(5, { from: '"sales"', where: `"userId" = $1 AND ${LIVE} AND "createdAt" >= ${sinceMonths(6)}`, name: text('"productName"'), value: 'SUM("total")' }),
  },
  {
    // La conversation avec l'assistant est PERSONNELLE : chacun ne compte que ses questions (le propriétaire, aussi les anciennes, sans auteur).
    id: 'ai_questions_7d', entry: 'ai', module: 'ai', perm: P(), kind: 'bars', format: 'number', unit: 'day', actor: true, href: '/dashboard/ai/chat',
    title: L('Vos questions à l’assistant', 'Your questions to the assistant', 'Sus preguntas al asistente'), hint: L('7 derniers jours', 'Last 7 days', 'Últimos 7 días'),
    series: [{ label: L('Questions', 'Questions', 'Preguntas'), tone: 'accent' }],
    sql: bucketed(daysBack(7), {
      from: '"ia_chats"', where: `"userId" = $1 AND ("actorId" = $2 OR ("actorId" IS NULL AND $3::boolean)) AND "role" = 'user'`, at: '"createdAt"', aggs: ['COUNT(*)'],
    }),
  },
];

// ─── Mise en forme des lignes lues ──────────────────────────────────────────

export interface ChartSlice {
  /** Code ou nom ; NULL : la part « Autres ». */
  key: string | null;
  value: number;
  /** Nom propre à afficher tel quel (produit, fournisseur, objectif…). */
  name?: string;
  /** Libellé traduit d'une clé connue. */
  label?: Localized;
  tone?: ChartTone;
  /** `progress` : valeur atteinte, cible et unité. */
  current?: number | null;
  target?: number | null;
  unit?: string;
}

/** Ce que le navigateur reçoit pour un graphique. */
export interface ChartView {
  id: string;
  entry: string;
  module: string;
  kind: HomeChartKind;
  format: HomeChartFormat;
  title: Localized;
  hint: Localized;
  href: string;
  unit?: 'month' | 'day';
  series?: ChartKeyMeta[];
  signed?: true;
  /** `bars` : une valeur par série et par tranche. */
  points?: Array<{ key: string; values: number[] }>;
  /** `donut`, `segments`, `hbars`, `progress`. */
  slices?: ChartSlice[];
  /** Somme des parts (`donut`, `segments`, `hbars`). */
  total?: number;
  /** Aucune donnée à tracer : l'écran affiche « Pas encore de données ». */
  empty: boolean;
  /** La lecture a échoué : l'écran dit que le graphique est indisponible, sans toucher au reste de la page. */
  unavailable?: true;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Lignes de la base (ou `null` si la lecture a échoué) → graphique prêt à afficher. Sans accès à la base : testable seul. */
export function shapeChart(def: HomeChartDef, rows: Array<Record<string, unknown>> | null): ChartView {
  const head = { id: def.id, entry: def.entry, module: def.module, kind: def.kind, format: def.format, title: def.title, hint: def.hint, href: def.href };

  if (def.kind === 'bars') {
    const series = def.series ?? [];
    const points = (rows ?? []).map((r) => ({ key: String(r.key), values: series.map((_, i) => num(r[`v${i + 1}`]) ?? 0) }));
    return {
      ...head, unit: def.unit, series, ...(def.signed ? { signed: true as const } : {}), points,
      empty: points.every((p) => p.values.every((v) => v === 0)), ...(rows === null ? { unavailable: true as const } : {}),
    };
  }

  const known = Object.keys(def.keys ?? {});
  let slices: ChartSlice[] = (rows ?? []).map((r): ChartSlice => {
    const key = r.key === null || r.key === undefined ? null : String(r.key);
    const value = num(r.value) ?? 0;
    if (def.kind === 'progress') {
      const unit = String(r.unit ?? '');
      return { key: key ?? '', value, name: String(r.label ?? ''), current: num(r.current), target: num(r.target), ...(unit ? { unit } : {}) };
    }
    if (key === null) return { key: null, value, label: OTHERS, tone: 'muted' };
    const meta = def.keys?.[key];
    if (meta) return { key, value, label: meta.label, ...(meta.tone ? { tone: meta.tone } : {}) };
    return key === '' ? { key, value, label: UNSET } : { key, value, name: key };
  });

  const filled = new Set(def.fill ?? []);
  // Une part à 0 disparaît (sauf les clés listées d'office) ; un objectif à 0 % reste, c'est justement ce qu'on veut voir.
  if (def.kind !== 'progress') slices = slices.filter((s) => s.value > 0 || (s.key !== null && filled.has(s.key)));
  for (const key of filled) {
    const meta = def.keys?.[key];
    if (meta && !slices.some((s) => s.key === key)) slices.push({ key, value: 0, label: meta.label, ...(meta.tone ? { tone: meta.tone } : {}) });
  }
  if (def.order === 'keys') {
    // Rang de la clé dans le catalogue ; clés inconnues ensuite, puis « Autres ».
    const rank = (s: ChartSlice) => (s.key === null ? known.length + 1 : known.indexOf(s.key) >= 0 ? known.indexOf(s.key) : known.length);
    slices = slices.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map(({ s }) => s);
  }

  const total = slices.reduce((sum, s) => sum + s.value, 0);
  return {
    ...head, slices, ...(def.kind === 'progress' ? {} : { total }),
    empty: def.kind === 'progress' ? slices.length === 0 : total <= 0, ...(rows === null ? { unavailable: true as const } : {}),
  };
}
