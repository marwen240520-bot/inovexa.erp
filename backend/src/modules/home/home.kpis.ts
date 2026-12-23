/**
 * Indicateurs de la page d'accueil (tableau de bord unique) : UN indicateur au moins pour CHAQUE page de CHAQUE module.
 *
 * Chaque indicateur :
 *  - appartient à une entrée du menu (`entry` : identifiant de la barre latérale) et à un module ouvert/fermé du compte
 *    (`module` : clé de users.modules) — il n'est calculé et envoyé que si le module est ouvert pour la société ;
 *  - exige les droits de lecture de la page qu'il résume (`perm`, tous exigés) — un membre d'équipe ne reçoit jamais le
 *    chiffre d'un module qu'il n'a pas le droit de lire ;
 *  - pointe vers SA page (`href`) : cliquer sur l'indicateur ouvre la page qu'il résume ;
 *  - se calcule en UNE expression d'agrégat SQL sur une source (table) filtrée sur la société ($1) ; les indicateurs d'une
 *    même source partagent UNE seule requête (voir HomeService.overview).
 *
 * Aucune valeur n'est lue dans le navigateur : le serveur agrège, la société seule est lue ($1), la base ajoute la
 * protection RLS par-dessus.
 */
import { KpiTone, L, Localized } from '../sector-modules/sector-modules.types';

export type HomeKpiFormat = 'number' | 'money' | 'percent';

export interface HomeKpiDef {
  /** Identifiant stable (colonne de la requête, clé côté écran). Lettres minuscules, chiffres et « _ » seulement. */
  id: string;
  /** Entrée du menu principal (CLIENT_MODULES de la barre latérale) dont l'indicateur résume une page. */
  entry: string;
  /** Module de l'ERP (users.modules) qui doit être ouvert. */
  module: string;
  /** Source de données (SOURCES). */
  source: SourceKey;
  /** Droit(s) de lecture exigé(s) — tous. `[]` : ouvert à tout membre connecté (historique de l'assistant). */
  perm: string[];
  label: Localized;
  format: HomeKpiFormat;
  /** Couleur de base. */
  tone: KpiTone;
  /** Une valeur nulle n'a rien d'inquiétant : l'indicateur passe au vert (« rien à signaler »). */
  alert?: boolean;
  /** Une valeur négative est rouge (résultat, flux). */
  signed?: boolean;
  /** Adresse de la page résumée (celle de MODULE_MENUS, ou de l'entrée du menu). */
  href: string;
  /** Expression d'agrégat SQL (colonnes de la source, société = $1). */
  expr: string;
  /** Même expression pour le mois précédent : l'écran affiche l'évolution. */
  prev?: string;
  /** Page réservée à une fonction locale de la société (paie : Tunisie) : l'écran masque l'indicateur sans elle. */
  feature?: 'payroll';
}

export type SourceKey =
  | 'products' | 'categories' | 'sales' | 'purchases' | 'orders' | 'clients' | 'suppliers' | 'price_lists' | 'documents' | 'payments'
  | 'warehouses' | 'stock_movements' | 'stock_lots' | 'stock_counts' | 'employees' | 'leave_requests' | 'payslips' | 'expenses'
  | 'bank_accounts' | 'budgets' | 'journal_entries' | 'journal_lines' | 'bank_statement_lines' | 'shipments' | 'transporteurs'
  | 'appointments' | 'projects' | 'project_tasks' | 'objectives' | 'saved_reports' | 'ia_chats' | 'cash_sessions' | 'sales_margin'
  | 'none';

/** Table (ou jointure) et filtre d'une source. `actor` : la source est personnelle (voir ia_chats) et reçoit aussi `$2` (la personne) et `$3` (propriétaire ?). */
export interface SourceDef { from: string; where: string; actor?: true }

/**
 * Sources : table (ou jointure) et filtre de société. `$1` est TOUJOURS la société (users.id du propriétaire).
 * `none` : indicateur calculé à partir de plusieurs tables par sous-requêtes — chacune filtre elle-même sur `$1`.
 */
export const SOURCES: Record<SourceKey, SourceDef> = {
  products: { from: '"products"', where: '"userId" = $1' },
  categories: { from: '"categories"', where: '"userId" = $1' },
  sales: { from: '"sales"', where: '"userId" = $1' },
  purchases: { from: '"purchases"', where: '"userId" = $1' },
  orders: { from: '"orders"', where: '"userId" = $1' },
  clients: { from: '"clients"', where: '"userId" = $1' },
  suppliers: { from: '"suppliers"', where: '"userId" = $1' },
  price_lists: { from: '"price_lists"', where: '"userId" = $1' },
  documents: { from: '"documents"', where: '"userId" = $1' },
  payments: { from: '"payments"', where: '"userId" = $1' },
  warehouses: { from: '"warehouses"', where: '"userId" = $1' },
  stock_movements: { from: '"stock_movements"', where: '"userId" = $1' },
  stock_lots: { from: '"stock_lots"', where: '"userId" = $1' },
  stock_counts: { from: '"stock_counts"', where: '"userId" = $1' },
  employees: { from: '"employees"', where: '"userId" = $1' },
  leave_requests: { from: '"leave_requests"', where: '"userId" = $1' },
  payslips: { from: '"payslips"', where: '"userId" = $1' },
  expenses: { from: '"expenses"', where: '"userId" = $1' },
  bank_accounts: { from: '"bank_accounts"', where: '"userId" = $1' },
  budgets: { from: '"budgets"', where: '"userId" = $1' },
  journal_entries: { from: '"journal_entries"', where: '"userId" = $1' },
  journal_lines: {
    from: '"journal_lines" jl JOIN "journal_entries" je ON je."id" = jl."entryId" AND je."userId" = jl."userId" JOIN "accounts" a ON a."userId" = jl."userId" AND a."code" = jl."accountCode"',
    where: 'jl."userId" = $1',
  },
  bank_statement_lines: { from: '"bank_statement_lines"', where: '"userId" = $1' },
  // Livraisons et transporteurs : la société est la colonne « clientId » (voir CORE_META du secteur).
  shipments: { from: '"shipments"', where: '"clientId" = $1' },
  transporteurs: { from: '"transporteurs"', where: '"clientId" = $1' },
  appointments: { from: '"appointments"', where: '"userId" = $1' },
  projects: { from: '"projects"', where: '"userId" = $1' },
  project_tasks: { from: '"project_tasks"', where: '"userId" = $1' },
  objectives: { from: '"objectives"', where: '"userId" = $1' },
  saved_reports: { from: '"saved_reports"', where: '"userId" = $1' },
  // La conversation avec l'assistant est PERSONNELLE : chacun ne compte que ses questions (le propriétaire, aussi les anciennes, sans auteur).
  ia_chats: { from: '"ia_chats"', where: '"userId" = $1 AND ("actorId" = $2 OR ("actorId" IS NULL AND $3::boolean))', actor: true },
  cash_sessions: { from: '"cash_sessions"', where: '"userId" = $1' },
  sales_margin: { from: '"sales" s LEFT JOIN "products" p ON p."id" = s."productId" AND p."userId" = s."userId"', where: 's."userId" = $1' },
  none: { from: '', where: '' },
};

// ─── Petits constructeurs d'expressions ─────────────────────────────────────

const M0 = `date_trunc('month', CURRENT_DATE)`;
const M1 = `(date_trunc('month', CURRENT_DATE) + interval '1 month')`;
const P0 = `(date_trunc('month', CURRENT_DATE) - interval '1 month')`;
const Y0 = `date_trunc('year', CURRENT_DATE)`;
/** Dans le mois courant / dans le mois précédent. */
const cur = (c: string) => `${c} >= ${M0} AND ${c} < ${M1}`;
const prv = (c: string) => `${c} >= ${P0} AND ${c} < ${M0}`;
const sum = (col: string, where?: string) => `COALESCE(SUM(${col})${where ? ` FILTER (WHERE ${where})` : ''}, 0)`;
const cnt = (where?: string) => `COUNT(*)${where ? ` FILTER (WHERE ${where})` : ''}`;
/** Pièce validée (numérotée, immuable) et non annulée. */
export const VALID = `"lockedAt" IS NOT NULL AND "status" <> 'cancelled'`;
const UNPAID = `"paymentStatus" IN ('unpaid','partial')`;
/** Pièce validée, non annulée et pas encore soldée : créances, dettes, relances. */
const OPEN_DOC = `${VALID} AND ${UNPAID}`;
/** Vente, achat ou commande non annulée — même règle que l'assistant et les rapports (status IS DISTINCT FROM 'cancelled'). */
export const LIVE = `"status" IS DISTINCT FROM 'cancelled'`;
export const LIVE_S = `s."status" IS DISTINCT FROM 'cancelled'`;
export const LOW = `"isStockable" = true AND "minStock" > 0 AND "quantity" <= "minStock"`;
const OF = (table: string, where: string, agg = 'COALESCE(SUM("total"), 0)') => `(SELECT ${agg} FROM "${table}" WHERE "userId" = $1 AND ${where})`;
/** Résultat d'une période : ventes − achats − dépenses (même définition pour le mois courant, le précédent et l'année). */
const result = (salesWhere: string, purchasesWhere: string, expensesWhere: string) =>
  `${OF('sales', `${LIVE} AND ${salesWhere}`)} - ${OF('purchases', `${LIVE} AND ${purchasesWhere}`)} - ${OF('expenses', expensesWhere, 'COALESCE(SUM("amount"), 0)')}`;

const P = (...perm: string[]) => perm;

export const HOME_KPIS: HomeKpiDef[] = [
  // ── Produits ───────────────────────────────────────────────────────────────
  {
    id: 'products', entry: 'products', module: 'products', source: 'products', perm: P('products:view'), format: 'number', tone: 'info', href: '/dashboard/products',
    label: L('Produits et services', 'Products and services', 'Productos y servicios'), expr: cnt(),
  },
  {
    id: 'reorder_suggestions', entry: 'suggestions', module: 'products', source: 'products', perm: P('products:view'), format: 'number', tone: 'warn', alert: true, href: '/dashboard/products/suggestions',
    label: L('Produits à réapprovisionner', 'Products to restock', 'Productos a reponer'), expr: cnt(LOW),
  },
  {
    id: 'categories', entry: 'categories', module: 'categories', source: 'categories', perm: P('products:view'), format: 'number', tone: 'info', href: '/dashboard/categories',
    label: L('Catégories', 'Categories', 'Categorías'), expr: cnt(),
  },

  // ── Stock : une page = un indicateur ─────────────────────────────────────
  {
    id: 'stock_items', entry: 'stock', module: 'stock', source: 'products', perm: P('stock:view'), format: 'number', tone: 'info', href: '/dashboard/stock',
    label: L('Unités en stock', 'Units in stock', 'Unidades en stock'), expr: sum('"quantity"', '"isStockable" = true'),
  },
  {
    id: 'stock_out', entry: 'stock', module: 'stock', source: 'products', perm: P('stock:view'), format: 'number', tone: 'bad', alert: true, href: '/dashboard/stock/levels',
    label: L('Produits en rupture', 'Out-of-stock products', 'Productos agotados'), expr: cnt('"isStockable" = true AND "quantity" <= 0'),
  },
  {
    id: 'warehouses', entry: 'stock', module: 'stock', source: 'warehouses', perm: P('stock:view'), format: 'number', tone: 'info', href: '/dashboard/stock/warehouses',
    label: L('Dépôts actifs', 'Active warehouses', 'Almacenes activos'), expr: cnt('"isActive" = true'),
  },
  {
    id: 'stock_movements_30d', entry: 'stock', module: 'stock', source: 'stock_movements', perm: P('stock:view'), format: 'number', tone: 'info', href: '/dashboard/stock/movements',
    label: L('Mouvements de stock (30 jours)', 'Stock movements (30 days)', 'Movimientos de stock (30 días)'), expr: cnt('"createdAt" >= CURRENT_DATE - 30'),
  },
  {
    id: 'lots_expiring', entry: 'stock', module: 'stock', source: 'stock_lots', perm: P('stock:view'), format: 'number', tone: 'bad', alert: true, href: '/dashboard/stock/lots',
    label: L('Lots qui périment sous 30 jours', 'Lots expiring within 30 days', 'Lotes que caducan en 30 días'),
    expr: cnt('"quantity" > 0 AND "expiryDate" IS NOT NULL AND "expiryDate" <= CURRENT_DATE + 30'),
  },
  {
    id: 'stock_counts_open', entry: 'stock', module: 'stock', source: 'stock_counts', perm: P('stock:view'), format: 'number', tone: 'info', href: '/dashboard/stock/counts',
    label: L('Inventaires en cours', 'Stock counts in progress', 'Inventarios en curso'), expr: cnt(`"status" = 'counting'`),
  },
  {
    id: 'stock_alerts', entry: 'stock', module: 'stock', source: 'products', perm: P('stock:view'), format: 'number', tone: 'warn', alert: true, href: '/dashboard/stock/alerts',
    label: L('Produits sous le seuil d’alerte', 'Products below alert level', 'Productos bajo el umbral'), expr: cnt(LOW),
  },
  {
    id: 'stock_out_30d', entry: 'stock', module: 'stock', source: 'stock_movements', perm: P('stock:view'), format: 'number', tone: 'info', href: '/dashboard/stock/rotation',
    label: L('Unités sorties du stock (30 jours)', 'Units issued from stock (30 days)', 'Unidades salidas del stock (30 días)'),
    expr: sum('ABS("quantity")', `"type" = 'out' AND "createdAt" >= CURRENT_DATE - 30`),
  },
  {
    id: 'stock_value', entry: 'stock', module: 'stock', source: 'products', perm: P('stock:view'), format: 'money', tone: 'info', href: '/dashboard/stock/valuation',
    label: L('Valeur du stock (coût moyen)', 'Stock value (average cost)', 'Valor del stock (coste medio)'), expr: sum('"quantity" * "avgCost"', '"isStockable" = true AND "quantity" > 0'),
  },

  // ── Ventes, achats, caisse, commandes ─────────────────────────────────────
  {
    id: 'revenue_month', entry: 'sales', module: 'sales', source: 'sales', perm: P('sales:view'), format: 'money', tone: 'good', href: '/dashboard/sales',
    label: L('Chiffre d’affaires du mois', 'Revenue this month', 'Ingresos del mes'),
    expr: sum('"total"', `${LIVE} AND ${cur('"createdAt"')}`), prev: sum('"total"', `${LIVE} AND ${prv('"createdAt"')}`),
  },
  {
    id: 'sales_month', entry: 'sales', module: 'sales', source: 'sales', perm: P('sales:view'), format: 'number', tone: 'info', href: '/dashboard/sales',
    label: L('Ventes du mois', 'Sales this month', 'Ventas del mes'), expr: cnt(`${LIVE} AND ${cur('"createdAt"')}`), prev: cnt(`${LIVE} AND ${prv('"createdAt"')}`),
  },
  {
    id: 'purchases_month', entry: 'purchases', module: 'purchases', source: 'purchases', perm: P('purchases:view'), format: 'money', tone: 'info', href: '/dashboard/purchases',
    label: L('Achats du mois', 'Purchases this month', 'Compras del mes'),
    expr: sum('"total"', `${LIVE} AND ${cur('"createdAt"')}`), prev: sum('"total"', `${LIVE} AND ${prv('"createdAt"')}`),
  },
  {
    id: 'pos_today', entry: 'pos', module: 'pos', source: 'sales', perm: P('pos:view'), format: 'money', tone: 'good', href: '/dashboard/pos',
    label: L('Encaissé en caisse aujourd’hui', 'Taken at the till today', 'Cobrado en caja hoy'), expr: sum('"total"', `${LIVE} AND "posSessionId" IS NOT NULL AND "createdAt" >= CURRENT_DATE`),
  },
  {
    id: 'pos_sessions_open', entry: 'pos-sessions', module: 'pos', source: 'cash_sessions', perm: P('pos:view'), format: 'number', tone: 'info', href: '/dashboard/pos/sessions',
    label: L('Sessions de caisse ouvertes', 'Open cash sessions', 'Sesiones de caja abiertas'), expr: cnt(`"status" = 'open'`),
  },
  {
    id: 'orders_pending', entry: 'orders', module: 'orders', source: 'orders', perm: P('orders:view'), format: 'number', tone: 'warn', alert: true, href: '/dashboard/orders',
    label: L('Commandes en attente', 'Pending orders', 'Pedidos pendientes'), expr: cnt(`"status" = 'pending'`),
  },
  {
    id: 'orders_month', entry: 'orders', module: 'orders', source: 'orders', perm: P('orders:view'), format: 'money', tone: 'info', href: '/dashboard/orders',
    label: L('Commandes du mois (montant)', 'Orders this month (amount)', 'Pedidos del mes (importe)'),
    expr: sum('"total"', `${LIVE} AND ${cur('"createdAt"')}`), prev: sum('"total"', `${LIVE} AND ${prv('"createdAt"')}`),
  },

  // ── Clients, fournisseurs ───────────────────────────────────────────────
  {
    id: 'clients', entry: 'clients', module: 'clients', source: 'clients', perm: P('clients:view'), format: 'number', tone: 'info', href: '/dashboard/clients',
    label: L('Clients', 'Customers', 'Clientes'), expr: cnt(),
  },
  {
    id: 'clients_new_month', entry: 'clients', module: 'clients', source: 'clients', perm: P('clients:view'), format: 'number', tone: 'good', href: '/dashboard/clients/overview',
    label: L('Nouveaux clients du mois', 'New customers this month', 'Clientes nuevos del mes'), expr: cnt(cur('"createdAt"')), prev: cnt(prv('"createdAt"')),
  },
  {
    id: 'clients_followups', entry: 'clients', module: 'clients', source: 'documents', perm: P('clients:view', 'documents:view'), format: 'number', tone: 'warn', alert: true, href: '/dashboard/clients/followups',
    label: L('Clients à relancer', 'Customers to chase', 'Clientes a reclamar'),
    expr: `COUNT(DISTINCT "partyId") FILTER (WHERE "type" = 'invoice' AND "partyType" = 'client' AND ${OPEN_DOC} AND "dueDate" < CURRENT_DATE)`,
  },
  {
    id: 'price_lists', entry: 'clients', module: 'clients', source: 'price_lists', perm: P('clients:view'), format: 'number', tone: 'info', href: '/dashboard/clients/prices',
    label: L('Listes de prix actives', 'Active price lists', 'Listas de precios activas'), expr: cnt('"active" = true'),
  },
  {
    id: 'suppliers', entry: 'suppliers', module: 'suppliers', source: 'suppliers', perm: P('suppliers:view'), format: 'number', tone: 'info', href: '/dashboard/suppliers',
    label: L('Fournisseurs', 'Suppliers', 'Proveedores'), expr: cnt(),
  },

  // ── Factures et devis : une page = un indicateur ──────────────────────────
  {
    id: 'invoiced_month', entry: 'documents', module: 'invoices', source: 'documents', perm: P('documents:view'), format: 'money', tone: 'good', href: '/dashboard/documents',
    label: L('Facturé ce mois (TTC)', 'Invoiced this month (incl. tax)', 'Facturado este mes (con impuestos)'),
    expr: sum('"totalTTC"', `"type" = 'invoice' AND ${VALID} AND ${cur('"issueDate"')}`), prev: sum('"totalTTC"', `"type" = 'invoice' AND ${VALID} AND ${prv('"issueDate"')}`),
  },
  {
    id: 'quotes_open', entry: 'documents', module: 'invoices', source: 'documents', perm: P('documents:view'), format: 'number', tone: 'info', href: '/dashboard/documents/quotes',
    label: L('Devis en attente', 'Quotes awaiting an answer', 'Presupuestos pendientes'), expr: cnt(`"type" = 'quote' AND "status" IN ('draft','sent')`),
  },
  {
    id: 'delivery_notes_open', entry: 'documents', module: 'invoices', source: 'documents', perm: P('documents:view'), format: 'number', tone: 'info', href: '/dashboard/documents/delivery-notes',
    label: L('Bons de livraison à facturer', 'Delivery notes to invoice', 'Albaranes por facturar'), expr: cnt(`"type" = 'delivery_note' AND "status" IN ('draft','validated','delivered')`),
  },
  {
    id: 'credit_notes_month', entry: 'documents', module: 'invoices', source: 'documents', perm: P('documents:view'), format: 'money', tone: 'info', href: '/dashboard/documents/credit-notes',
    label: L('Avoirs émis ce mois', 'Credit notes issued this month', 'Notas de crédito del mes'), expr: sum('"totalTTC"', `"type" = 'credit_note' AND ${VALID} AND ${cur('"issueDate"')}`),
  },
  {
    id: 'supplier_invoices_open', entry: 'documents', module: 'invoices', source: 'documents', perm: P('documents:view'), format: 'number', tone: 'warn', alert: true, href: '/dashboard/documents/supplier-invoices',
    label: L('Factures fournisseurs à payer', 'Supplier invoices to pay', 'Facturas de proveedores por pagar'), expr: cnt(`"type" = 'supplier_invoice' AND ${OPEN_DOC}`),
  },
  {
    id: 'purchase_orders_open', entry: 'documents', module: 'invoices', source: 'documents', perm: P('documents:view'), format: 'number', tone: 'info', href: '/dashboard/documents/purchase-orders',
    label: L('Bons de commande en cours', 'Open purchase orders', 'Órdenes de compra abiertas'), expr: cnt(`"type" = 'purchase_order' AND "status" IN ('draft','sent','confirmed','partially_received')`),
  },
  {
    id: 'goods_receipts_month', entry: 'documents', module: 'invoices', source: 'documents', perm: P('documents:view'), format: 'number', tone: 'info', href: '/dashboard/documents/goods-receipts',
    label: L('Réceptions du mois', 'Goods receipts this month', 'Recepciones del mes'),
    expr: cnt(`"type" = 'goods_receipt' AND "status" <> 'cancelled' AND ${cur('"issueDate"')}`), prev: cnt(`"type" = 'goods_receipt' AND "status" <> 'cancelled' AND ${prv('"issueDate"')}`),
  },
  {
    id: 'supplier_credit_notes_month', entry: 'documents', module: 'invoices', source: 'documents', perm: P('documents:view'), format: 'money', tone: 'info', href: '/dashboard/documents/supplier-credit-notes',
    label: L('Avoirs fournisseurs du mois', 'Supplier credit notes this month', 'Notas de crédito de proveedores del mes'),
    expr: sum('"totalTTC"', `"type" = 'supplier_credit_note' AND ${VALID} AND ${cur('"issueDate"')}`),
  },
  {
    id: 'payments_month', entry: 'documents', module: 'invoices', source: 'payments', perm: P('documents:view'), format: 'money', tone: 'info', href: '/dashboard/documents/payments',
    label: L('Règlements du mois', 'Payments this month', 'Pagos del mes'), expr: sum('"amount"', `"voidedAt" IS NULL AND ${cur('"date"')}`), prev: sum('"amount"', `"voidedAt" IS NULL AND ${prv('"date"')}`),
  },
  {
    id: 'receivables', entry: 'documents', module: 'invoices', source: 'documents', perm: P('documents:view'), format: 'money', tone: 'warn', alert: true, href: '/dashboard/documents/payments/clients',
    label: L('Créances clients', 'Customer receivables', 'Cuentas por cobrar'),
    expr: sum('"balanceDue"', `"partyType" = 'client' AND "type" = 'invoice' AND ${OPEN_DOC}`),
  },
  {
    id: 'payables', entry: 'documents', module: 'invoices', source: 'documents', perm: P('documents:view'), format: 'money', tone: 'warn', alert: true, href: '/dashboard/documents/payments/suppliers',
    label: L('Dettes fournisseurs', 'Supplier payables', 'Cuentas por pagar'), expr: sum('"balanceDue"', `"type" = 'supplier_invoice' AND ${OPEN_DOC}`),
  },

  // ── Ressources humaines ─────────────────────────────────────────────────
  {
    id: 'employees', entry: 'hr', module: 'hr', source: 'employees', perm: P('hr:view'), format: 'number', tone: 'info', href: '/dashboard/hr',
    label: L('Employés actifs', 'Active employees', 'Empleados activos'), expr: cnt(`"status" = 'active'`),
  },
  {
    id: 'payroll_month', entry: 'hr', module: 'hr', source: 'payslips', perm: P('payroll:view'), format: 'money', tone: 'info', href: '/dashboard/hr/payroll', feature: 'payroll',
    label: L('Coût employeur du mois (paie)', 'Employer cost this month (payroll)', 'Coste empresa del mes (nómina)'),
    expr: sum('"employerCost"', '"year" = EXTRACT(YEAR FROM CURRENT_DATE) AND "month" = EXTRACT(MONTH FROM CURRENT_DATE)'),
  },
  {
    id: 'leaves_pending', entry: 'hr', module: 'hr', source: 'leave_requests', perm: P('hr:view'), format: 'number', tone: 'warn', alert: true, href: '/dashboard/hr/leaves',
    label: L('Congés à valider', 'Leave requests to approve', 'Vacaciones por validar'), expr: cnt(`"status" = 'pending'`),
  },
  {
    id: 'payroll_missing', entry: 'hr', module: 'hr', source: 'employees', perm: P('payroll:view'), format: 'number', tone: 'warn', alert: true, href: '/dashboard/hr/payroll/settings', feature: 'payroll',
    label: L('Salaires à renseigner', 'Salaries to fill in', 'Salarios por completar'), expr: cnt(`"status" = 'active' AND COALESCE("salary", 0) <= 0`),
  },

  // ── Finance : une page = un indicateur ────────────────────────────────────
  {
    id: 'cash_balance', entry: 'finance', module: 'finance', source: 'bank_accounts', perm: P('finance:view'), format: 'money', tone: 'good', signed: true, href: '/dashboard/finance',
    label: L('Trésorerie (comptes bancaires)', 'Cash (bank accounts)', 'Tesorería (cuentas bancarias)'), expr: `COALESCE(SUM("balance"), 0)`,
  },
  {
    id: 'result_month', entry: 'finance', module: 'finance', source: 'none', perm: P('finance:view'), format: 'money', tone: 'good', signed: true, href: '/dashboard/finance/income',
    label: L('Résultat du mois (ventes − achats − dépenses)', 'Result this month (sales − purchases − expenses)', 'Resultado del mes (ventas − compras − gastos)'),
    expr: result(cur('"createdAt"'), cur('"createdAt"'), cur('"date"')), prev: result(prv('"createdAt"'), prv('"createdAt"'), prv('"date"')),
  },
  {
    id: 'equity_estimate', entry: 'finance', module: 'finance', source: 'none', perm: P('finance:view'), format: 'money', tone: 'info', signed: true, href: '/dashboard/finance/balance',
    label: L('Situation nette estimée', 'Estimated net position', 'Situación neta estimada'),
    expr: `${OF('bank_accounts', 'TRUE', 'COALESCE(SUM("balance"), 0)')}`
      + ` + ${OF('documents', `"partyType" = 'client' AND "type" = 'invoice' AND ${OPEN_DOC}`, 'COALESCE(SUM("balanceDue"), 0)')}`
      + ` + ${OF('products', '"isStockable" = true AND "quantity" > 0', 'COALESCE(SUM("quantity" * "avgCost"), 0)')}`
      + ` - ${OF('documents', `"type" = 'supplier_invoice' AND ${OPEN_DOC}`, 'COALESCE(SUM("balanceDue"), 0)')}`,
  },
  {
    id: 'cashflow_month', entry: 'finance', module: 'finance', source: 'none', perm: P('finance:view'), format: 'money', tone: 'good', signed: true, href: '/dashboard/finance/cashflow',
    label: L('Flux de trésorerie du mois (règlements − dépenses)', 'Cash flow this month (payments − expenses)', 'Flujo de caja del mes (pagos − gastos)'),
    expr: `${OF('payments', `"voidedAt" IS NULL AND "partyType" = 'client' AND ${cur('"date"')}`, 'COALESCE(SUM("amount"), 0)')}`
      + ` - ${OF('payments', `"voidedAt" IS NULL AND "partyType" = 'supplier' AND ${cur('"date"')}`, 'COALESCE(SUM("amount"), 0)')}`
      + ` - ${OF('expenses', cur('"date"'), 'COALESCE(SUM("amount"), 0)')}`,
    prev: `${OF('payments', `"voidedAt" IS NULL AND "partyType" = 'client' AND ${prv('"date"')}`, 'COALESCE(SUM("amount"), 0)')}`
      + ` - ${OF('payments', `"voidedAt" IS NULL AND "partyType" = 'supplier' AND ${prv('"date"')}`, 'COALESCE(SUM("amount"), 0)')}`
      + ` - ${OF('expenses', prv('"date"'), 'COALESCE(SUM("amount"), 0)')}`,
  },
  {
    id: 'expenses_month', entry: 'finance', module: 'finance', source: 'expenses', perm: P('finance:view'), format: 'money', tone: 'warn', href: '/dashboard/finance/expenses',
    label: L('Dépenses du mois', 'Expenses this month', 'Gastos del mes'), expr: sum('"amount"', cur('"date"')), prev: sum('"amount"', prv('"date"')),
  },
  {
    id: 'invoices_unpaid', entry: 'finance', module: 'finance', source: 'documents', perm: P('finance:view', 'documents:view'), format: 'number', tone: 'warn', alert: true, href: '/dashboard/finance/invoices',
    label: L('Factures impayées', 'Unpaid invoices', 'Facturas impagadas'), expr: cnt(`"type" = 'invoice' AND ${OPEN_DOC}`),
  },
  {
    id: 'budget_year', entry: 'finance', module: 'finance', source: 'budgets', perm: P('finance:view'), format: 'money', tone: 'info', href: '/dashboard/finance/budget',
    label: L('Budget de l’année', 'Budget for the year', 'Presupuesto del año'), expr: sum('"amount"', '"year" = EXTRACT(YEAR FROM CURRENT_DATE)'),
  },
  {
    id: 'margin_rate_year', entry: 'finance', module: 'finance', source: 'none', perm: P('finance:view'), format: 'percent', tone: 'good', signed: true, href: '/dashboard/finance/ratios',
    label: L('Marge de l’année (avant impôt)', 'Margin this year (before tax)', 'Margen del año (antes de impuestos)'),
    expr: `(SELECT CASE WHEN r.rev = 0 THEN NULL ELSE ROUND((r.rev - r.pur - r.exp) / r.rev * 100, 1) END FROM (SELECT `
      + `${OF('sales', `${LIVE} AND "createdAt" >= ${Y0}`)} AS rev, ${OF('purchases', `${LIVE} AND "createdAt" >= ${Y0}`)} AS pur, `
      + `${OF('expenses', `"date" >= ${Y0}`, 'COALESCE(SUM("amount"), 0)')} AS exp) r)`,
  },

  // ── Comptabilité : une page = un indicateur ───────────────────────────────
  {
    id: 'journal_entries_month', entry: 'accounting', module: 'finance', source: 'journal_entries', perm: P('accounting:view'), format: 'number', tone: 'info', href: '/dashboard/accounting/journal',
    label: L('Écritures du mois', 'Journal entries this month', 'Asientos del mes'), expr: cnt(cur('"date"')), prev: cnt(prv('"date"')),
  },
  {
    id: 'ledger_gap', entry: 'accounting', module: 'finance', source: 'journal_entries', perm: P('accounting:view'), format: 'money', tone: 'bad', alert: true, href: '/dashboard/accounting/balance',
    label: L('Écart débit / crédit (doit être nul)', 'Debit / credit gap (must be zero)', 'Diferencia débito / crédito (debe ser nula)'),
    expr: `ABS(ROUND(COALESCE(SUM("totalDebit"), 0) - COALESCE(SUM("totalCredit"), 0), 2))`,
  },
  {
    id: 'accounting_result_year', entry: 'accounting', module: 'finance', source: 'journal_lines', perm: P('accounting:view'), format: 'money', tone: 'good', signed: true, href: '/dashboard/accounting/result',
    label: L('Résultat comptable de l’année', 'Accounting result this year', 'Resultado contable del año'),
    expr: `COALESCE(SUM(jl."credit" - jl."debit") FILTER (WHERE a."type" IN ('income','expense') AND je."date" >= ${Y0}), 0)`,
  },
  {
    id: 'vat_month', entry: 'accounting', module: 'finance', source: 'documents', perm: P('accounting:view'), format: 'money', tone: 'warn', signed: false, href: '/dashboard/accounting/vat',
    label: L('TVA nette du mois (collectée − déductible)', 'Net VAT this month (collected − deductible)', 'IVA neto del mes (repercutido − deducible)'),
    expr: `COALESCE(SUM(CASE WHEN "type" IN ('invoice','supplier_credit_note') THEN "totalVat" WHEN "type" IN ('supplier_invoice','credit_note') THEN -"totalVat" ELSE 0 END) FILTER (WHERE ${VALID} AND ${cur('"issueDate"')}), 0)`,
  },
  {
    id: 'bank_unmatched', entry: 'accounting', module: 'finance', source: 'bank_statement_lines', perm: P('accounting:view'), format: 'number', tone: 'warn', alert: true, href: '/dashboard/accounting/bank',
    label: L('Lignes bancaires à rapprocher', 'Bank lines to reconcile', 'Líneas bancarias por conciliar'), expr: cnt(`"status" = 'unmatched'`),
  },

  // ── Logistique ────────────────────────────────────────────────────────────
  {
    id: 'shipments_active', entry: 'logistics', module: 'logistics', source: 'shipments', perm: P('logistics:view'), format: 'number', tone: 'info', href: '/dashboard/logistics/shipments',
    label: L('Livraisons en cours', 'Deliveries in progress', 'Entregas en curso'), expr: cnt(`"status" NOT IN ('delivered','cancelled','returned')`),
  },
  {
    id: 'carriers', entry: 'logistics', module: 'logistics', source: 'transporteurs', perm: P('logistics:view'), format: 'number', tone: 'info', href: '/dashboard/logistics/carriers',
    label: L('Transporteurs actifs', 'Active carriers', 'Transportistas activos'), expr: cnt('"isActive" = true'),
  },
  {
    id: 'shipments_delivered_30d', entry: 'logistics', module: 'logistics', source: 'shipments', perm: P('logistics:view'), format: 'number', tone: 'good', href: '/dashboard/logistics/analytics',
    label: L('Livraisons terminées (30 jours)', 'Deliveries completed (30 days)', 'Entregas completadas (30 días)'), expr: cnt(`"status" = 'delivered' AND "updatedAt" >= CURRENT_DATE - 30`),
  },

  // ── Rendez-vous, projets, objectifs ───────────────────────────────────────
  {
    id: 'appointments_today', entry: 'appointments', module: 'appointments', source: 'appointments', perm: P('appointments:view'), format: 'number', tone: 'info', href: '/dashboard/appointments',
    label: L('Rendez-vous aujourd’hui', 'Appointments today', 'Citas de hoy'), expr: cnt(`"startAt" >= CURRENT_DATE AND "startAt" < CURRENT_DATE + 1 AND "status" <> 'cancelled'`),
  },
  {
    id: 'appointments_week', entry: 'appointments', module: 'appointments', source: 'appointments', perm: P('appointments:view'), format: 'number', tone: 'info', href: '/dashboard/appointments',
    label: L('Rendez-vous sur 7 jours', 'Appointments over 7 days', 'Citas en 7 días'), expr: cnt(`"startAt" >= CURRENT_DATE AND "startAt" < CURRENT_DATE + 7 AND "status" <> 'cancelled'`),
  },
  {
    id: 'projects_active', entry: 'projects', module: 'projects', source: 'projects', perm: P('projects:view'), format: 'number', tone: 'info', href: '/dashboard/projects',
    label: L('Projets actifs', 'Active projects', 'Proyectos activos'), expr: cnt(`"status" = 'active'`),
  },
  {
    id: 'tasks_open', entry: 'projects', module: 'projects', source: 'project_tasks', perm: P('projects:view'), format: 'number', tone: 'warn', href: '/dashboard/projects',
    label: L('Tâches ouvertes', 'Open tasks', 'Tareas abiertas'), expr: cnt(`"status" <> 'done'`),
  },
  {
    id: 'objectives_active', entry: 'objectives', module: 'objectives', source: 'objectives', perm: P('projects:view'), format: 'number', tone: 'info', href: '/dashboard/objectives',
    label: L('Objectifs en cours', 'Objectives in progress', 'Objetivos en curso'), expr: cnt('"startDate" <= CURRENT_DATE AND "endDate" >= CURRENT_DATE'),
  },
  {
    id: 'objectives_progress', entry: 'objectives', module: 'objectives', source: 'objectives', perm: P('projects:view'), format: 'percent', tone: 'good', href: '/dashboard/objectives',
    label: L('Avancement moyen des objectifs', 'Average objective progress', 'Avance medio de los objetivos'),
    expr: `ROUND(AVG(LEAST(1, GREATEST(0, "currentValue" / NULLIF("targetValue", 0)))) FILTER (WHERE "startDate" <= CURRENT_DATE AND "endDate" >= CURRENT_DATE) * 100, 0)`,
  },

  // ── Rapports ──────────────────────────────────────────────────────────────
  {
    id: 'reports_month', entry: 'reports', module: 'reports', source: 'saved_reports', perm: P('reports:view'), format: 'number', tone: 'info', href: '/dashboard/reports/generate',
    label: L('Rapports générés ce mois', 'Reports generated this month', 'Informes generados este mes'), expr: cnt(cur('"createdAt"')), prev: cnt(prv('"createdAt"')),
  },
  {
    id: 'reports_saved', entry: 'reports', module: 'reports', source: 'saved_reports', perm: P('reports:view'), format: 'number', tone: 'info', href: '/dashboard/reports/saved',
    label: L('Rapports sauvegardés', 'Saved reports', 'Informes guardados'), expr: cnt(),
  },
  {
    id: 'br_sales_30d', entry: 'business-reports', module: 'reports', source: 'sales', perm: P('reports:view'), format: 'money', tone: 'good', href: '/dashboard/reports/business',
    label: L('Ventes des 30 derniers jours', 'Sales over the last 30 days', 'Ventas de los últimos 30 días'), expr: sum('"total"', `${LIVE} AND "createdAt" >= CURRENT_DATE - 30`),
  },
  {
    id: 'br_margin_month', entry: 'business-reports', module: 'reports', source: 'sales_margin', perm: P('reports:view'), format: 'money', tone: 'good', signed: true, href: '/dashboard/reports/business/margins',
    label: L('Marge brute du mois', 'Gross margin this month', 'Margen bruto del mes'),
    expr: `COALESCE(SUM(s."total" - s."quantity" * COALESCE(p."avgCost", 0)) FILTER (WHERE ${LIVE_S} AND ${cur('s."createdAt"')}), 0)`,
    prev: `COALESCE(SUM(s."total" - s."quantity" * COALESCE(p."avgCost", 0)) FILTER (WHERE ${LIVE_S} AND ${prv('s."createdAt"')}), 0)`,
  },
  {
    id: 'br_stock_sale_value', entry: 'business-reports', module: 'reports', source: 'products', perm: P('reports:view'), format: 'money', tone: 'info', href: '/dashboard/reports/business/stock',
    label: L('Valeur de vente du stock', 'Stock value at selling price', 'Valor de venta del stock'), expr: sum('"quantity" * "price"', '"isStockable" = true AND "quantity" > 0'),
  },

  // ── Analytique : une page = un indicateur ─────────────────────────────────
  {
    id: 'revenue_growth', entry: 'analytics', module: 'analytics', source: 'sales', perm: P('reports:view'), format: 'percent', tone: 'good', signed: true, href: '/dashboard/analytics',
    label: L('Croissance du chiffre d’affaires (vs mois précédent)', 'Revenue growth (vs previous month)', 'Crecimiento de ingresos (vs mes anterior)'),
    expr: `ROUND((${sum('"total"', `${LIVE} AND ${cur('"createdAt"')}`)} - SUM("total") FILTER (WHERE ${LIVE} AND ${prv('"createdAt"')})) / NULLIF(SUM("total") FILTER (WHERE ${LIVE} AND ${prv('"createdAt"')}), 0) * 100, 1)`,
  },
  {
    id: 'avg_basket_30d', entry: 'analytics', module: 'analytics', source: 'sales', perm: P('reports:view'), format: 'money', tone: 'info', href: '/dashboard/analytics/sales',
    label: L('Panier moyen (30 jours)', 'Average basket (30 days)', 'Ticket medio (30 días)'), expr: `COALESCE(AVG("total") FILTER (WHERE ${LIVE} AND "createdAt" >= CURRENT_DATE - 30), 0)`,
  },
  {
    id: 'products_sold_30d', entry: 'analytics', module: 'analytics', source: 'sales', perm: P('reports:view'), format: 'number', tone: 'info', href: '/dashboard/analytics/products',
    label: L('Produits vendus (30 jours)', 'Products sold (30 days)', 'Productos vendidos (30 días)'), expr: `COUNT(DISTINCT "productId") FILTER (WHERE ${LIVE} AND "createdAt" >= CURRENT_DATE - 30)`,
  },
  {
    id: 'active_clients_30d', entry: 'analytics', module: 'analytics', source: 'sales', perm: P('reports:view'), format: 'number', tone: 'info', href: '/dashboard/analytics/clients',
    label: L('Clients actifs (30 jours)', 'Active customers (30 days)', 'Clientes activos (30 días)'), expr: `COUNT(DISTINCT NULLIF(BTRIM("clientName"), '')) FILTER (WHERE ${LIVE} AND "createdAt" >= CURRENT_DATE - 30)`,
  },
  {
    id: 'orders_30d', entry: 'analytics', module: 'analytics', source: 'orders', perm: P('reports:view'), format: 'number', tone: 'info', href: '/dashboard/analytics/orders',
    label: L('Commandes (30 jours)', 'Orders (30 days)', 'Pedidos (30 días)'), expr: cnt(`${LIVE} AND "createdAt" >= CURRENT_DATE - 30`),
  },
  {
    id: 'paid_rate_12m', entry: 'analytics', module: 'analytics', source: 'documents', perm: P('reports:view'), format: 'percent', tone: 'good', href: '/dashboard/analytics/invoices',
    label: L('Taux d’encaissement des factures (12 mois)', 'Invoice collection rate (12 months)', 'Tasa de cobro de facturas (12 meses)'),
    expr: `ROUND(100.0 * COUNT(*) FILTER (WHERE "type" = 'invoice' AND ${VALID} AND "issueDate" >= CURRENT_DATE - 365 AND "paymentStatus" = 'paid')`
      + ` / NULLIF(COUNT(*) FILTER (WHERE "type" = 'invoice' AND ${VALID} AND "issueDate" >= CURRENT_DATE - 365), 0), 0)`,
  },
  {
    id: 'departments', entry: 'analytics', module: 'analytics', source: 'employees', perm: P('reports:view', 'hr:view'), format: 'number', tone: 'info', href: '/dashboard/analytics/employees',
    label: L('Départements', 'Departments', 'Departamentos'), expr: `COUNT(DISTINCT NULLIF(BTRIM("department"), '')) FILTER (WHERE "status" = 'active')`,
  },
  {
    id: 'delivery_rate_30d', entry: 'analytics', module: 'analytics', source: 'shipments', perm: P('reports:view', 'logistics:view'), format: 'percent', tone: 'good', href: '/dashboard/analytics/logistics',
    label: L('Taux de livraison (30 jours)', 'Delivery rate (30 days)', 'Tasa de entrega (30 días)'),
    expr: `ROUND(100.0 * COUNT(*) FILTER (WHERE "status" = 'delivered' AND "createdAt" >= CURRENT_DATE - 30)`
      + ` / NULLIF(COUNT(*) FILTER (WHERE "status" <> 'cancelled' AND "createdAt" >= CURRENT_DATE - 30), 0), 0)`,
  },

  // ── Assistant IA : une page = un indicateur ────────────────────────────────
  {
    id: 'ai_questions_total', entry: 'ai', module: 'ai', source: 'ia_chats', perm: P(), format: 'number', tone: 'info', href: '/dashboard/ai',
    label: L('Questions posées à l’assistant', 'Questions asked to the assistant', 'Preguntas al asistente'), expr: cnt(`"role" = 'user'`),
  },
  {
    id: 'ai_questions_30d', entry: 'ai', module: 'ai', source: 'ia_chats', perm: P(), format: 'number', tone: 'info', href: '/dashboard/ai/chat',
    label: L('Questions à l’assistant (30 jours)', 'Assistant questions (30 days)', 'Preguntas al asistente (30 días)'), expr: cnt(`"role" = 'user' AND "createdAt" >= CURRENT_DATE - 30`),
  },
  {
    id: 'ai_revenue_avg_3m', entry: 'ai', module: 'ai', source: 'sales', perm: P('reports:view'), format: 'money', tone: 'info', href: '/dashboard/ai/forecasts',
    label: L('CA mensuel moyen (3 derniers mois)', 'Average monthly revenue (last 3 months)', 'Ingresos mensuales medios (3 últimos meses)'),
    expr: `COALESCE(SUM("total") FILTER (WHERE ${LIVE} AND "createdAt" >= ${M0} - interval '3 months' AND "createdAt" < ${M0}), 0) / 3`,
  },
  {
    id: 'ai_actions', entry: 'ai', module: 'ai', source: 'none', perm: P('reports:view', 'stock:view', 'documents:view'), format: 'number', tone: 'warn', alert: true, href: '/dashboard/ai/recommendations',
    label: L('Actions recommandées (stock + relances)', 'Recommended actions (stock + reminders)', 'Acciones recomendadas (stock + recordatorios)'),
    expr: `${OF('products', LOW, 'COUNT(*)')} + ${OF('documents', `"type" = 'invoice' AND ${OPEN_DOC} AND "dueDate" < CURRENT_DATE`, 'COUNT(*)')}`,
  },
  {
    id: 'ai_dormant_products', entry: 'ai', module: 'ai', source: 'none', perm: P('reports:view', 'products:view'), format: 'number', tone: 'warn', alert: true, href: '/dashboard/ai/analytics',
    label: L('Produits sans vente (90 jours)', 'Products with no sale (90 days)', 'Productos sin ventas (90 días)'),
    expr: `(SELECT COUNT(*) FROM "products" p WHERE p."userId" = $1 AND p."isStockable" = true AND p."quantity" > 0 AND NOT EXISTS (`
      + `SELECT 1 FROM "sales" s WHERE s."userId" = p."userId" AND s."productId" = p."id" AND ${LIVE_S} AND s."createdAt" >= CURRENT_DATE - 90))`,
  },
];

/** Couleur d'un indicateur d'après sa valeur : « rien à signaler » passe au vert, un résultat négatif au rouge. */
export function toneOf(def: Pick<HomeKpiDef, 'tone' | 'alert' | 'signed'>, value: number | null): KpiTone {
  if (value === null) return 'info';
  if (def.signed && value < 0) return 'bad';
  if (def.alert) return value > 0 ? def.tone : 'good';
  return def.tone;
}
