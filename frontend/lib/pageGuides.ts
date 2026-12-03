// lib/pageGuides.ts
// Guide de chaque page du tableau de bord : son nom, à quoi elle sert, et le guide pas à pas du module qui l'explique.
// Le bouton « Guide » (components/onboarding/PageGuide.tsx) les affiche sur toutes les pages de tous les modules.
//
// Pour ajouter une page : ajoutez une ligne dans PAGE_GUIDES (adresse, guide, nom et texte en français, anglais, espagnol).
// Une page sans ligne tombe sur la page « mère » la plus proche (/dashboard/stock/xyz → /dashboard/stock).
import type { GuideKey } from "@/lib/onboardingTexts";

export type L3 = { fr: string; en: string; es: string };

export interface PageGuide {
  /** Clé de la page pour « première visite » : minuscules, chiffres et tirets, 40 caractères au plus (le serveur la garde). */
  key: string;
  /** Guide pas à pas du module (page « Guides et aide »). */
  guide: GuideKey;
  title: L3;
  text: L3;
}

type Match = string | RegExp;
type Row = [Match, GuideKey, L3, L3];

const l = (fr: string, en: string, es: string): L3 => ({ fr, en, es });

/**
 * Adresse (exacte) ou motif → guide, nom de la page, et à quoi elle sert.
 * Les adresses exactes passent avant les motifs, les motifs avant les pages « mères » (préfixe).
 */
const ROWS: Row[] = [
  // ─── Tableau de bord ───
  ["/dashboard", "navigation", l("Tableau de bord", "Dashboard", "Panel"),
    l("Vos chiffres du mois, vos alertes et le guide de démarrage. La recherche (Ctrl K) mène à n’importe quelle page, client ou facture.",
      "Your figures for the month, your alerts and the getting-started guide. Search (Ctrl K) takes you to any page, customer or invoice.",
      "Sus cifras del mes, sus alertas y la guía de inicio. La búsqueda (Ctrl K) lleva a cualquier página, cliente o factura.")],

  // ─── Clients ───
  ["/dashboard/clients", "clients", l("Clients", "Customers", "Clientes"),
    l("Votre fichier clients : ajoutez-les un par un avec « + Ajouter », ou importez votre fichier Excel ou CSV avec « Importer ».",
      "Your customer file: add them one by one with “+ Add”, or import your Excel or CSV file with “Import”.",
      "Su fichero de clientes: añádalos uno a uno con «+ Añadir», o importe su archivo Excel o CSV con «Importar».")],
  ["/dashboard/clients/overview", "clients", l("Fiche 360°", "360° profile", "Ficha 360°"),
    l("Tout sur un client au même endroit : encours, retards de paiement et historique de ses pièces.",
      "Everything about one customer in one place: outstanding balance, late payments and the history of their documents.",
      "Todo sobre un cliente en un solo lugar: saldo pendiente, retrasos de pago e historial de sus documentos.")],
  ["/dashboard/clients/followups", "clients", l("À relancer", "Follow-ups", "Recordatorios"),
    l("Les clients à relancer, à commencer par ceux dont les factures sont en retard.",
      "The customers to follow up, starting with those whose invoices are overdue.",
      "Los clientes a los que hay que recordar, empezando por los que tienen facturas vencidas.")],
  ["/dashboard/clients/prices", "clients", l("Listes de prix", "Price lists", "Listas de precios"),
    l("Des prix propres à certains clients : une liste s’applique ensuite automatiquement à leurs devis et factures.",
      "Prices specific to some customers: a list then applies automatically to their quotes and invoices.",
      "Precios propios de ciertos clientes: una lista se aplica después automáticamente a sus presupuestos y facturas.")],
  ["/dashboard/crm", "clients", l("Clients", "Customers", "Clientes"),
    l("Votre fichier clients : ajoutez-les un par un, ou importez votre fichier Excel ou CSV.",
      "Your customer file: add them one by one, or import your Excel or CSV file.",
      "Su fichero de clientes: añádalos uno a uno, o importe su archivo Excel o CSV.")],

  // ─── Produits ───
  ["/dashboard/products", "products", l("Produits", "Products", "Productos"),
    l("Votre catalogue : prix HT, TVA, stock initial et seuil d’alerte suffisent pour commencer.",
      "Your catalogue: price excl. tax, VAT, opening stock and alert threshold are enough to get started.",
      "Su catálogo: precio sin impuestos, IVA, stock inicial y umbral de alerta bastan para empezar.")],
  ["/dashboard/products/suggestions", "products", l("Suggestions secteur", "Sector suggestions", "Sugerencias del sector"),
    l("Un catalogue prêt à l’emploi pour votre métier : choisissez les articles à ajouter, vous ajusterez prix et stock ensuite.",
      "A ready-made catalogue for your trade: pick the items to add, then adjust prices and stock.",
      "Un catálogo listo para usar según su oficio: elija los artículos que añadir y ajuste después precios y stock.")],
  ["/dashboard/categories", "products", l("Catégories", "Categories", "Categorías"),
    l("Classez vos articles : créez vos catégories avant vos produits, les rapports de marge se lisent par catégorie.",
      "Sort your items: create your categories before your products, margin reports are read by category.",
      "Clasifique sus artículos: cree sus categorías antes que sus productos, los informes de margen se leen por categoría.")],

  // ─── Ventes, commandes, achats ───
  ["/dashboard/sales", "sales", l("Ventes", "Sales", "Ventas"),
    l("Un registre simple de vos ventes. Pour des devis et factures numérotés avec comptabilité, utilisez Factures & devis ; au comptoir, la Caisse rapide.",
      "A simple record of your sales. For numbered quotes and invoices with accounting, use Invoices & quotes; at the counter, the Quick POS.",
      "Un registro sencillo de sus ventas. Para presupuestos y facturas numerados con contabilidad, use Facturas y presupuestos; en el mostrador, la Caja rápida.")],
  ["/dashboard/orders", "sales", l("Commandes", "Orders", "Pedidos"),
    l("Les commandes de vos clients. Le bouton « Créer… » d’une commande prépare un devis, un bon de livraison ou une facture en brouillon.",
      "Your customers’ orders. The “Create…” button on an order prepares a draft quote, delivery note or invoice.",
      "Los pedidos de sus clientes. El botón «Crear…» de un pedido prepara un presupuesto, un albarán o una factura en borrador.")],
  ["/dashboard/purchases", "purchases", l("Achats", "Purchases", "Compras"),
    l("Un registre simple de vos achats. Pour le circuit complet (commande, réception, facture fournisseur) avec stock et comptabilité, utilisez Factures & devis › Bons de commande.",
      "A simple record of your purchases. For the full cycle (order, receipt, supplier invoice) with stock and accounting, use Invoices & quotes › Purchase orders.",
      "Un registro sencillo de sus compras. Para el circuito completo (pedido, recepción, factura de proveedor) con stock y contabilidad, use Facturas y presupuestos › Órdenes de compra.")],
  ["/dashboard/suppliers", "purchases", l("Fournisseurs", "Suppliers", "Proveedores"),
    l("Vos fournisseurs : coordonnées, matricule fiscal et conditions. Ils servent aux bons de commande, réceptions et factures fournisseurs.",
      "Your suppliers: contact details, tax ID and terms. They are used on purchase orders, goods receipts and supplier invoices.",
      "Sus proveedores: datos de contacto, identificación fiscal y condiciones. Se usan en órdenes de compra, recepciones y facturas de proveedores.")],

  // ─── Factures & devis ───
  ["/dashboard/documents", "sales", l("Factures", "Invoices", "Facturas"),
    l("Vos factures de vente. Un brouillon reste modifiable ; à la validation, la facture reçoit son numéro légal et ne se modifie plus (corrigez-la par un avoir).",
      "Your sales invoices. A draft stays editable; once validated, the invoice gets its legal number and can no longer be changed (correct it with a credit note).",
      "Sus facturas de venta. Un borrador sigue siendo editable; al validarla, la factura recibe su número legal y ya no se modifica (corríjala con una nota de crédito).")],
  ["/dashboard/invoices", "sales", l("Factures", "Invoices", "Facturas"),
    l("Vos factures de vente. Une facture validée reçoit son numéro légal et ne se modifie plus.",
      "Your sales invoices. A validated invoice gets its legal number and can no longer be changed.",
      "Sus facturas de venta. Una factura validada recibe su número legal y ya no se modifica.")],
  ["/dashboard/documents/quotes", "sales", l("Devis", "Quotes", "Presupuestos"),
    l("Vos devis. Une fois acceptés, convertissez-les en bon de livraison ou en facture : les lignes sont reprises.",
      "Your quotes. Once accepted, convert them into a delivery note or an invoice: the lines carry over.",
      "Sus presupuestos. Una vez aceptados, conviértalos en albarán o en factura: las líneas se conservan.")],
  ["/dashboard/documents/delivery-notes", "sales", l("Bons de livraison", "Delivery notes", "Albaranes"),
    l("Les livraisons à vos clients. Le stock sort à la validation du bon de livraison.",
      "Deliveries to your customers. Stock goes out when the delivery note is validated.",
      "Las entregas a sus clientes. El stock sale al validar el albarán.")],
  ["/dashboard/documents/credit-notes", "sales", l("Avoirs", "Credit notes", "Notas de crédito"),
    l("Les avoirs corrigent ou annulent une facture validée : depuis la facture, utilisez « Créer un avoir ».",
      "Credit notes correct or cancel a validated invoice: from the invoice, use “Create a credit note”.",
      "Las notas de crédito corrigen o anulan una factura validada: desde la factura, use «Crear una nota de crédito».")],
  ["/dashboard/documents/supplier-invoices", "purchases", l("Factures fournisseurs", "Supplier invoices", "Facturas de proveedores"),
    l("Les factures reçues de vos fournisseurs. Cliquez sur « Payer » à l’échéance ; celles à payer sous 7 jours apparaissent dans la cloche.",
      "Invoices received from your suppliers. Click “Pay” when due; those due within 7 days show in the bell.",
      "Las facturas recibidas de sus proveedores. Haga clic en «Pagar» al vencimiento; las que vencen en 7 días aparecen en la campana.")],
  ["/dashboard/documents/purchase-orders", "purchases", l("Bons de commande", "Purchase orders", "Órdenes de compra"),
    l("Vos commandes aux fournisseurs. À la livraison, convertissez la commande en bon de réception : le stock entre à la validation.",
      "Your orders to suppliers. On delivery, convert the order into a goods receipt: stock comes in when it is validated.",
      "Sus pedidos a proveedores. En la entrega, convierta el pedido en recepción: el stock entra al validarla.")],
  ["/dashboard/documents/goods-receipts", "purchases", l("Réceptions", "Goods receipts", "Recepciones"),
    l("Les marchandises reçues. Seules les quantités restantes de la commande sont reprises, et le stock entre à la validation.",
      "Goods received. Only the remaining quantities of the order are carried over, and stock comes in when validated.",
      "Las mercancías recibidas. Solo se toman las cantidades pendientes del pedido, y el stock entra al validar.")],
  ["/dashboard/documents/supplier-credit-notes", "purchases", l("Avoirs fournisseurs", "Supplier credit notes", "Notas de crédito de proveedores"),
    l("Les avoirs reçus de vos fournisseurs : ils corrigent une facture fournisseur déjà enregistrée.",
      "Credit notes received from your suppliers: they correct a supplier invoice already recorded.",
      "Las notas de crédito recibidas de sus proveedores: corrigen una factura de proveedor ya registrada.")],
  ["/dashboard/documents/payments", "payments", l("Journal des règlements", "Payment journal", "Diario de pagos"),
    l("Tous les encaissements et paiements, du plus récent au plus ancien. Un règlement peut être partiel : le statut de la facture suit tout seul.",
      "All receipts and payments, most recent first. A payment can be partial: the invoice status follows automatically.",
      "Todos los cobros y pagos, del más reciente al más antiguo. Un pago puede ser parcial: el estado de la factura se actualiza solo.")],
  ["/dashboard/documents/payments/clients", "payments", l("Créances clients", "Customer receivables", "Cuentas por cobrar"),
    l("Ce que vos clients vous doivent, en balance âgée. Elle s’exporte en Excel ; une facture en retard se relance depuis la facture.",
      "What your customers owe you, as an ageing balance. It exports to Excel; an overdue invoice is chased from the invoice itself.",
      "Lo que sus clientes le deben, en balance por antigüedad. Se exporta a Excel; una factura vencida se reclama desde la propia factura.")],
  ["/dashboard/documents/payments/suppliers", "payments", l("Dettes fournisseurs", "Supplier payables", "Cuentas por pagar"),
    l("Ce que vous devez à vos fournisseurs, en balance âgée, avec les échéances à venir.",
      "What you owe your suppliers, as an ageing balance, with upcoming due dates.",
      "Lo que debe a sus proveedores, en balance por antigüedad, con los próximos vencimientos.")],
  ["/dashboard/documents/new", "sales", l("Nouvelle pièce", "New document", "Nuevo documento"),
    l("Choisissez le client (ou le fournisseur) et ajoutez les lignes : totaux et TVA se calculent seuls. Enregistrez en brouillon, puis validez.",
      "Choose the customer (or supplier) and add the lines: totals and VAT are calculated for you. Save as a draft, then validate.",
      "Elija el cliente (o el proveedor) y añada las líneas: los totales y el IVA se calculan solos. Guarde como borrador y luego valide.")],
  [/^\/dashboard\/documents\/[^/]+\/edit$/, "sales", l("Modifier la pièce", "Edit document", "Editar el documento"),
    l("Seul un brouillon se modifie. Une fois la pièce validée, elle reçoit son numéro légal et se fige.",
      "Only a draft can be edited. Once validated, the document gets its legal number and is locked.",
      "Solo un borrador se puede editar. Una vez validado, el documento recibe su número legal y queda bloqueado.")],
  [/^\/dashboard\/documents\/[^/]+$/, "sales", l("Fiche de la pièce", "Document details", "Ficha del documento"),
    l("Les actions de la pièce sont en haut : Valider, Envoyer, PDF, Encaisser, Convertir ou Créer un avoir, selon son état.",
      "The document’s actions are at the top: Validate, Send, PDF, Record payment, Convert or Create a credit note, depending on its status.",
      "Las acciones del documento están arriba: Validar, Enviar, PDF, Cobrar, Convertir o Crear una nota de crédito, según su estado.")],

  // ─── Caisse ───
  ["/dashboard/pos", "pos", l("Caisse rapide", "Quick POS", "Caja rápida"),
    l("Ajoutez les articles au ticket, choisissez le mode de paiement et encaissez : chaque ticket est numéroté et sort du stock. Ouvrez d’abord la caisse dans Sessions de caisse.",
      "Add items to the ticket, choose the payment method and take payment: each ticket is numbered and leaves stock. Open the till first in Cash sessions.",
      "Añada los artículos al ticket, elija la forma de pago y cobre: cada ticket queda numerado y sale del stock. Abra primero la caja en Sesiones de caja.")],
  ["/dashboard/pos/sessions", "pos", l("Sessions de caisse", "Cash sessions", "Sesiones de caja"),
    l("Ouvrez la caisse avec le fond de caisse avant de vendre, clôturez-la en fin de journée : l’écart est calculé et le rapport Z est numéroté.",
      "Open the till with the float before selling, close it at the end of the day: the difference is calculated and the Z report is numbered.",
      "Abra la caja con el fondo antes de vender y ciérrela al final del día: se calcula la diferencia y el informe Z queda numerado.")],

  // ─── Stock ───
  ["/dashboard/stock", "stock", l("Inventaire", "Inventory", "Inventario"),
    l("La vue d’ensemble de votre stock. Il se met à jour tout seul à chaque livraison, réception et vente en caisse.",
      "The overview of your stock. It updates by itself on every delivery, receipt and POS sale.",
      "El resumen de su stock. Se actualiza solo con cada entrega, recepción y venta en caja.")],
  ["/dashboard/stock/manage", "stock", l("Gérer le stock", "Manage stock", "Gestionar el stock"),
    l("Ajustez le stock d’un article. Chaque ajustement est tracé dans Mouvements.",
      "Adjust an item’s stock. Each adjustment is recorded in Movements.",
      "Ajuste el stock de un artículo. Cada ajuste queda registrado en Movimientos.")],
  ["/dashboard/stock/levels", "stock", l("Niveaux par dépôt", "Levels by warehouse", "Niveles por almacén"),
    l("Les quantités de chaque article dans chacun de vos dépôts.",
      "The quantities of each item in each of your warehouses.",
      "Las cantidades de cada artículo en cada uno de sus almacenes.")],
  ["/dashboard/stock/warehouses", "stock", l("Dépôts", "Warehouses", "Almacenes"),
    l("Vos lieux de stockage (magasin, entrepôt, véhicule…). Créez-en plusieurs si vous stockez à plusieurs endroits.",
      "Your storage places (shop, warehouse, vehicle…). Create several if you store in more than one place.",
      "Sus lugares de almacenamiento (tienda, almacén, vehículo…). Cree varios si almacena en más de un sitio.")],
  ["/dashboard/stock/movements", "stock", l("Mouvements", "Movements", "Movimientos"),
    l("Chaque entrée et sortie de stock, tracée avec sa pièce d’origine : livraison, réception, facture, avoir ou vente en caisse.",
      "Every stock in and out, traced to its source document: delivery, receipt, invoice, credit note or POS sale.",
      "Cada entrada y salida de stock, con su documento de origen: entrega, recepción, factura, abono o venta en caja.")],
  ["/dashboard/stock/lots", "stock", l("Lots et péremption", "Lots & expiry", "Lotes y caducidad"),
    l("Les lots et leurs dates de péremption : le lot le plus proche de sa date sort en premier.",
      "Lots and their expiry dates: the lot closest to its date goes out first.",
      "Los lotes y sus fechas de caducidad: el lote más cercano a su fecha sale primero.")],
  ["/dashboard/stock/counts", "stock", l("Inventaires", "Stock counts", "Inventarios"),
    l("Comptez votre stock : les écarts avec le stock théorique sont corrigés à la validation de l’inventaire.",
      "Count your stock: differences with theoretical stock are corrected when the count is validated.",
      "Cuente su stock: las diferencias con el stock teórico se corrigen al validar el inventario.")],
  ["/dashboard/stock/alerts", "stock", l("Alertes de stock", "Stock alerts", "Alertas de stock"),
    l("Les articles sous leur seuil d’alerte. Fixez un seuil par produit : la cloche vous prévient avant la rupture.",
      "Items below their alert threshold. Set a threshold per product: the bell warns you before you run out.",
      "Los artículos por debajo de su umbral de alerta. Fije un umbral por producto: la campana le avisa antes de que se agote.")],
  ["/dashboard/stock/rotation", "stock", l("Rotation", "Turnover", "Rotación"),
    l("La vitesse à laquelle vos articles se vendent : repérez ceux qui dorment et ceux à réapprovisionner.",
      "How fast your items sell: spot the ones that sit idle and the ones to restock.",
      "La velocidad a la que se venden sus artículos: detecte los que no se mueven y los que hay que reponer.")],
  ["/dashboard/stock/valuation", "stock", l("Valorisation", "Valuation", "Valoración"),
    l("La valeur de votre stock, au coût moyen pondéré.",
      "The value of your stock, at weighted average cost.",
      "El valor de su stock, a coste medio ponderado.")],

  // ─── Logistique ───
  ["/dashboard/logistics", "logistics", l("Envois", "Shipments", "Envíos"),
    l("Vos livraisons en cours : ajoutez un envoi avec son client, son transporteur et sa date estimée, puis suivez son état.",
      "Your deliveries in progress: add a shipment with its customer, carrier and estimated date, then follow its status.",
      "Sus entregas en curso: añada un envío con su cliente, transportista y fecha estimada, y siga su estado.")],
  ["/dashboard/logistics/shipments", "logistics", l("Envois", "Shipments", "Envíos"),
    l("Vos livraisons en cours : ajoutez un envoi avec son client, son transporteur et sa date estimée, puis suivez son état.",
      "Your deliveries in progress: add a shipment with its customer, carrier and estimated date, then follow its status.",
      "Sus entregas en curso: añada un envío con su cliente, transportista y fecha estimada, y siga su estado.")],
  ["/dashboard/logistics/carriers", "logistics", l("Transporteurs", "Carriers", "Transportistas"),
    l("Vos livreurs et transporteurs. Déclarez-les ici pour les associer à vos envois.",
      "Your delivery partners and carriers. Declare them here to assign them to your shipments.",
      "Sus repartidores y transportistas. Dé de alta aquí para asignarlos a sus envíos.")],
  ["/dashboard/logistics/analytics", "logistics", l("Analyses de livraison", "Delivery analytics", "Análisis de entregas"),
    l("Taux de livraison, livraisons à l’heure, taux d’annulation et répartition de vos envois par statut.",
      "Delivery rate, on-time deliveries, cancellation rate and breakdown of your shipments by status.",
      "Tasa de entrega, entregas a tiempo, tasa de cancelación y reparto de sus envíos por estado.")],

  // ─── Finance ───
  ["/dashboard/finance", "finance", l("Tableau de bord financier", "Finance dashboard", "Tablero financiero"),
    l("Recettes, dépenses et trésorerie au même endroit. Les autres pages du module détaillent le résultat, le bilan, le budget et les ratios.",
      "Income, expenses and cash in one place. The module’s other pages detail the income statement, balance sheet, budget and ratios.",
      "Ingresos, gastos y tesorería en un solo lugar. Las demás páginas del módulo detallan el resultado, el balance, el presupuesto y los ratios.")],
  ["/dashboard/finance/income", "finance", l("Compte de résultat", "Income statement", "Cuenta de resultados"),
    l("Vos produits, vos charges et le résultat de la période.",
      "Your income, your expenses and the result for the period.",
      "Sus ingresos, sus gastos y el resultado del período.")],
  ["/dashboard/finance/balance", "finance", l("Bilan comptable", "Balance sheet", "Balance general"),
    l("Ce que possède et ce que doit votre société à une date donnée. Faites valider ces états par votre expert-comptable.",
      "What your company owns and owes on a given date. Have these statements checked by your accountant.",
      "Lo que posee y lo que debe su empresa en una fecha dada. Haga validar estos estados por su contable.")],
  ["/dashboard/finance/cashflow", "finance", l("Trésorerie", "Cash flow", "Flujo de caja"),
    l("Les entrées et sorties d’argent : voyez si votre trésorerie tient dans les semaines à venir.",
      "Money in and money out: see whether your cash holds up over the coming weeks.",
      "Las entradas y salidas de dinero: compruebe si su tesorería aguanta en las próximas semanas.")],
  ["/dashboard/finance/expenses", "finance", l("Dépenses", "Expenses", "Gastos"),
    l("Enregistrez loyer, électricité, carburant… Chaque dépense crée son écriture comptable.",
      "Record rent, electricity, fuel… Each expense creates its journal entry.",
      "Registre alquiler, electricidad, combustible… Cada gasto crea su asiento contable.")],
  ["/dashboard/finance/invoices", "finance", l("Factures", "Invoices", "Facturas"),
    l("Vos factures vues sous l’angle financier : ce qui est encaissé, en attente ou en retard.",
      "Your invoices seen from the financial side: what is collected, pending or overdue.",
      "Sus facturas desde el ángulo financiero: lo cobrado, pendiente o vencido.")],
  ["/dashboard/finance/budget", "finance", l("Budget", "Budget", "Presupuesto"),
    l("Fixez vos objectifs de dépenses et comparez-les à la réalité.",
      "Set your spending targets and compare them with actuals.",
      "Fije sus objetivos de gasto y compárelos con lo real.")],
  ["/dashboard/finance/ratios", "finance", l("Ratios & KPIs", "Ratios & KPIs", "Ratios y KPIs"),
    l("Les indicateurs clés de santé de votre activité, calculés à partir de votre comptabilité.",
      "The key indicators of your business’s health, calculated from your accounting.",
      "Los indicadores clave de la salud de su actividad, calculados a partir de su contabilidad.")],

  // ─── Comptabilité ───
  ["/dashboard/accounting", "finance", l("Journal comptable", "Accounting journal", "Diario contable"),
    l("Toutes vos écritures, créées automatiquement par vos factures, règlements, dépenses, paie et clôtures de caisse : rien à ressaisir.",
      "All your entries, created automatically by your invoices, payments, expenses, payroll and till closings: nothing to re-enter.",
      "Todos sus asientos, creados automáticamente por sus facturas, pagos, gastos, nóminas y cierres de caja: nada que volver a introducir.")],
  ["/dashboard/accounting/journal", "finance", l("Journal comptable", "Accounting journal", "Diario contable"),
    l("Toutes vos écritures, créées automatiquement par vos factures, règlements, dépenses, paie et clôtures de caisse : rien à ressaisir.",
      "All your entries, created automatically by your invoices, payments, expenses, payroll and till closings: nothing to re-enter.",
      "Todos sus asientos, creados automáticamente por sus facturas, pagos, gastos, nóminas y cierres de caja: nada que volver a introducir.")],
  ["/dashboard/accounting/balance", "finance", l("Balance comptable", "Trial balance", "Balance de comprobación"),
    l("Le total des débits et des crédits de chaque compte : un contrôle de cohérence de votre comptabilité.",
      "The total debits and credits of each account: a consistency check on your books.",
      "El total de débitos y créditos de cada cuenta: un control de coherencia de su contabilidad.")],
  ["/dashboard/accounting/result", "finance", l("Résultat", "Income statement", "Resultados"),
    l("Produits, charges et résultat de la période, issus de vos écritures.",
      "Income, expenses and result for the period, drawn from your entries.",
      "Ingresos, gastos y resultado del período, a partir de sus asientos.")],
  ["/dashboard/accounting/vat", "finance", l("TVA", "VAT", "IVA"),
    l("La TVA collectée sur vos ventes et déductible sur vos achats, pour préparer votre déclaration. Faites-la valider par votre expert-comptable.",
      "VAT collected on your sales and deductible on your purchases, to prepare your return. Have it checked by your accountant.",
      "El IVA repercutido en sus ventas y deducible en sus compras, para preparar su declaración. Hágalo validar por su contable.")],
  ["/dashboard/accounting/bank", "finance", l("Rapprochement bancaire", "Bank reconciliation", "Conciliación bancaria"),
    l("Importez votre relevé (CSV) avec « Importer un relevé », puis lancez « Rapprochement automatique » pour associer ses lignes à vos écritures.",
      "Import your statement (CSV) with “Importer un relevé”, then run “Rapprochement automatique” to match its lines to your entries.",
      "Importe su extracto (CSV) con «Importer un relevé» y lance «Rapprochement automatique» para asociar sus líneas con sus asientos.")],

  // ─── Ressources humaines ───
  ["/dashboard/hr", "hr", l("Employés", "Employees", "Empleados"),
    l("Vos employés : poste, salaire, situation familiale. Congés et bulletins de paie se gèrent depuis les pages du module.",
      "Your employees: position, salary, family status. Leave and payslips are handled from the module’s pages.",
      "Sus empleados: puesto, salario, situación familiar. Las vacaciones y las nóminas se gestionan desde las páginas del módulo.")],
  ["/dashboard/hr/leaves", "hr", l("Congés", "Leave", "Vacaciones"),
    l("Les demandes de congé : le solde et les chevauchements sont contrôlés avant validation.",
      "Leave requests: the balance and overlaps are checked before approval.",
      "Las solicitudes de vacaciones: el saldo y los solapamientos se controlan antes de validar.")],
  ["/dashboard/hr/payroll", "hr", l("Bulletins de paie", "Payslips", "Nóminas"),
    l("Générez les bulletins du mois (CNSS et IRPP calculés), vérifiez, validez puis payez. Chaque bulletin a son PDF.",
      "Generate the month’s payslips (CNSS and IRPP calculated), check, validate then pay. Each payslip has its PDF.",
      "Genere las nóminas del mes (CNSS e IRPP calculados), compruebe, valide y pague. Cada nómina tiene su PDF.")],
  ["/dashboard/hr/payroll/settings", "hr", l("Paramètres de paie", "Payroll settings", "Ajustes de nómina"),
    l("Les taux et le barème de l’année. Vérifiez-les avec votre expert-comptable avant le premier bulletin, puis cochez « validés ».",
      "The year’s rates and scale. Check them with your accountant before the first payslip, then tick “validated”.",
      "Las tasas y el baremo del año. Compruébelos con su contable antes de la primera nómina y marque «validados».")],

  // ─── Rapports, analytique, objectifs ───
  ["/dashboard/reports", "reports", l("Générer un rapport", "Generate a report", "Generar un informe"),
    l("Générez un rapport et enregistrez-le : vous le retrouverez dans Rapports sauvegardés.",
      "Generate a report and save it: you will find it again in Saved reports.",
      "Genere un informe y guárdelo: lo encontrará de nuevo en Informes guardados.")],
  ["/dashboard/reports/generate", "reports", l("Générer un rapport", "Generate a report", "Generar un informe"),
    l("Générez un rapport et enregistrez-le : vous le retrouverez dans Rapports sauvegardés.",
      "Generate a report and save it: you will find it again in Saved reports.",
      "Genere un informe y guárdelo: lo encontrará de nuevo en Informes guardados.")],
  ["/dashboard/reports/saved", "reports", l("Rapports sauvegardés", "Saved reports", "Informes guardados"),
    l("Les rapports que vous avez enregistrés, à rouvrir quand vous voulez.",
      "The reports you have saved, to reopen whenever you want.",
      "Los informes que ha guardado, para reabrir cuando quiera.")],
  ["/dashboard/reports/business", "reports", l("Rapports de gestion – Ventes", "Management reports – Sales", "Informes de gestión – Ventas"),
    l("Le chiffre d’affaires net de la période. Exportable en Excel.",
      "Net revenue for the period. Exportable to Excel.",
      "La facturación neta del período. Exportable a Excel.")],
  ["/dashboard/reports/business/margins", "reports", l("Rapports de gestion – Marges", "Management reports – Margins", "Informes de gestión – Márgenes"),
    l("Vos marges par produit et par client. Exportable en Excel.",
      "Your margins by product and by customer. Exportable to Excel.",
      "Sus márgenes por producto y por cliente. Exportable a Excel.")],
  ["/dashboard/reports/business/stock", "reports", l("Rapports de gestion – Valorisation du stock", "Management reports – Stock valuation", "Informes de gestión – Valoración del stock"),
    l("La valeur de votre stock. Exportable en Excel.",
      "The value of your stock. Exportable to Excel.",
      "El valor de su stock. Exportable a Excel.")],
  ["/dashboard/analytics", "reports", l("Analytique – Global", "Analytics – Overview", "Analítica – Global"),
    l("Une vue d’ensemble de votre activité. Chaque domaine (ventes, produits, clients, commandes, factures, RH, logistique) a sa page dans la barre latérale.",
      "An overview of your business. Each area (sales, products, customers, orders, invoices, HR, logistics) has its page in the sidebar.",
      "Una visión general de su actividad. Cada ámbito (ventas, productos, clientes, pedidos, facturas, RR. HH., logística) tiene su página en la barra lateral.")],
  ["/dashboard/analytics/sales", "reports", l("Analytique – Ventes", "Analytics – Sales", "Analítica – Ventas"),
    l("Vos ventes en graphiques et en chiffres.", "Your sales in charts and figures.", "Sus ventas en gráficos y cifras.")],
  ["/dashboard/analytics/products", "reports", l("Analytique – Produits", "Analytics – Products", "Analítica – Productos"),
    l("Vos produits en graphiques et en chiffres.", "Your products in charts and figures.", "Sus productos en gráficos y cifras.")],
  ["/dashboard/analytics/clients", "reports", l("Analytique – Clients", "Analytics – Customers", "Analítica – Clientes"),
    l("Vos clients en graphiques et en chiffres.", "Your customers in charts and figures.", "Sus clientes en gráficos y cifras.")],
  ["/dashboard/analytics/orders", "reports", l("Analytique – Commandes", "Analytics – Orders", "Analítica – Pedidos"),
    l("Vos commandes en graphiques et en chiffres.", "Your orders in charts and figures.", "Sus pedidos en gráficos y cifras.")],
  ["/dashboard/analytics/invoices", "reports", l("Analytique – Factures", "Analytics – Invoices", "Analítica – Facturas"),
    l("Vos factures en graphiques et en chiffres.", "Your invoices in charts and figures.", "Sus facturas en gráficos y cifras.")],
  ["/dashboard/analytics/employees", "reports", l("Analytique – Ressources humaines", "Analytics – Human resources", "Analítica – Recursos humanos"),
    l("Votre équipe en graphiques et en chiffres.", "Your team in charts and figures.", "Su equipo en gráficos y cifras.")],
  ["/dashboard/analytics/logistics", "reports", l("Analytique – Livraison", "Analytics – Delivery", "Analítica – Entregas"),
    l("Vos livraisons en graphiques et en chiffres.", "Your deliveries in charts and figures.", "Sus entregas en gráficos y cifras.")],
  ["/dashboard/objectives", "reports", l("Objectifs", "Objectives", "Objetivos"),
    l("Fixez vos objectifs et suivez leur avancement.",
      "Set your objectives and track their progress.",
      "Fije sus objetivos y siga su avance.")],

  // ─── Assistant IA ───
  ["/dashboard/ai", "ai", l("Assistant IA", "AI assistant", "Asistente IA"),
    l("L’assistant répond en langage naturel à partir de vos données. Ses pages Chat, Prévisions, Recommandations et Analyses sont dans la barre latérale.",
      "The assistant answers in plain language from your data. Its Chat, Forecasts, Recommendations and Analytics pages are in the sidebar.",
      "El asistente responde en lenguaje natural a partir de sus datos. Sus páginas Chat, Previsiones, Recomendaciones y Análisis están en la barra lateral.")],
  ["/dashboard/ai/chat", "ai", l("Chat IA", "AI chat", "Chat IA"),
    l("Posez vos questions comme à un collègue : « Quel est mon chiffre d’affaires ce mois-ci ? », « Quels clients dois-je relancer ? ».",
      "Ask questions as you would a colleague: “What is my revenue this month?”, “Which customers should I follow up?”.",
      "Haga sus preguntas como a un compañero: «¿Cuál es mi facturación este mes?», «¿A qué clientes debo reclamar?».")],
  ["/dashboard/ai/forecasts", "ai", l("Prévisions", "Forecasts", "Previsiones"),
    l("Des prévisions établies à partir de votre historique : plus vous enregistrez de pièces, plus elles gagnent en précision.",
      "Forecasts based on your history: the more documents you record, the more accurate they get.",
      "Previsiones basadas en su historial: cuantos más documentos registre, más precisas serán.")],
  ["/dashboard/ai/recommendations", "ai", l("Recommandations", "Recommendations", "Recomendaciones"),
    l("Des actions suggérées à partir de vos données, par exemple des clients à relancer ou des produits à commander.",
      "Suggested actions drawn from your data, such as customers to follow up or products to order.",
      "Acciones sugeridas a partir de sus datos, como clientes a los que reclamar o productos que pedir.")],
  ["/dashboard/ai/analytics", "ai", l("Analyses de l’assistant", "Assistant analytics", "Análisis del asistente"),
    l("Les analyses de l’assistant sur vos ventes, vos achats et votre stock.",
      "The assistant’s analysis of your sales, purchases and stock.",
      "Los análisis del asistente sobre sus ventas, compras y stock.")],

  // ─── Rendez-vous, projets ───
  ["/dashboard/appointments", "appointments", l("Agenda", "Calendar", "Agenda"),
    l("Créneau, client, prestation et ressource (praticien, salle, table…). Une ressource ne peut pas être réservée deux fois sur le même créneau.",
      "Slot, customer, service and resource (practitioner, room, table…). A resource cannot be booked twice for the same slot.",
      "Franja, cliente, servicio y recurso (profesional, sala, mesa…). Un recurso no se puede reservar dos veces en la misma franja.")],
  ["/dashboard/projects", "projects", l("Projets", "Projects", "Proyectos"),
    l("Créez un projet, ajoutez des tâches avec une échéance : l’avancement se calcule tout seul et les tâches en retard remontent.",
      "Create a project and add tasks with a due date: progress is calculated automatically and overdue tasks come up.",
      "Cree un proyecto y añada tareas con fecha límite: el avance se calcula solo y las tareas atrasadas aparecen.")],

  // ─── Compte ───
  ["/dashboard/company", "company", l("Société & fiscalité", "Company & tax", "Empresa y fiscalidad"),
    l("Raison sociale, matricule fiscal, adresse, logo et RIB figurent sur vos devis et factures. Vérifiez aussi le pays, la devise et les taux de TVA.",
      "Company name, tax ID, address, logo and bank details appear on your quotes and invoices. Also check the country, currency and VAT rates.",
      "Razón social, identificación fiscal, dirección, logotipo y datos bancarios figuran en sus presupuestos y facturas. Compruebe también el país, la moneda y los tipos de IVA.")],
  ["/dashboard/modules", "modules", l("Modules et secteur", "Modules & sector", "Módulos y sector"),
    l("Tous les modules sont gratuits : ouvrez ceux qui vous servent, le menu suit aussitôt. Seul le propriétaire du compte les modifie.",
      "All modules are free: open the ones you use and the menu follows at once. Only the account owner can change them.",
      "Todos los módulos son gratuitos: abra los que le sirvan y el menú los sigue enseguida. Solo el propietario de la cuenta los modifica.")],
  ["/dashboard/settings", "navigation", l("Préférences", "Preferences", "Preferencias"),
    l("La langue, le thème et le bouton de l’assistant se règlent ici : le changement s’applique tout de suite.",
      "Language, theme and the assistant button are set here: the change applies immediately.",
      "El idioma, el tema y el botón del asistente se ajustan aquí: el cambio se aplica enseguida.")],
  ["/dashboard/profile", "profile", l("Informations personnelles", "Personal information", "Información personal"),
    l("Vos coordonnées de connexion. La sécurité du compte et son historique ont leurs propres pages.",
      "Your sign-in details. Account security and its history have their own pages.",
      "Sus datos de acceso. La seguridad de la cuenta y su historial tienen sus propias páginas.")],
  ["/dashboard/profile/security", "security", l("Sécurité", "Security", "Seguridad"),
    l("Choisissez un mot de passe long et unique, et activez la double authentification. Changer le mot de passe déconnecte vos autres sessions.",
      "Choose a long, unique password and turn on two-factor authentication. Changing the password signs out your other sessions.",
      "Elija una contraseña larga y única y active la autenticación en dos pasos. Cambiar la contraseña cierra sus otras sesiones.")],
  ["/dashboard/profile/activity", "security", l("Activité du compte", "Account activity", "Actividad de la cuenta"),
    l("L’historique des connexions et des actions de votre compte : repérez ce que vous ne reconnaissez pas.",
      "The history of sign-ins and actions on your account: spot anything you do not recognise.",
      "El historial de accesos y acciones de su cuenta: detecte lo que no reconozca.")],
];

const clean = (path: string | null | undefined) => (path || "").split(/[?#]/)[0].replace(/\/+$/, "") || "/";

/** Mots collés à leur ponctuation en français : espace insécable avant « : ; ? ! » et autour des guillemets. */
const frenchSpacing = (text: string) => text.replace(/ ([:;?!»])/g, " $1").replace(/« /g, "« ");

/** Pages sans guide : la page des guides elle-même. */
const NO_GUIDE = ["/dashboard/guides"];

/**
 * Le guide de la page ouverte : adresse exacte, puis motif, puis page « mère » la plus proche (la plus longue adresse
 * qui contient celle-ci). Aucune correspondance : null (page des guides, adresses hors du tableau de bord).
 */
export function pageGuideForPath(pathname: string | null | undefined): PageGuide | null {
  const path = clean(pathname);
  if (!path.startsWith("/dashboard") || NO_GUIDE.includes(path)) return null;
  const exact = ROWS.find((row) => typeof row[0] === "string" && row[0] === path);
  const hit = exact ?? ROWS.find((row) => row[0] instanceof RegExp && row[0].test(path)) ?? parentRow(path);
  if (!hit) return null;
  return { key: keyOf(hit[0]), guide: hit[1], title: hit[2], text: hit[3] };
}

/** « p- » + l'adresse sans /dashboard : /dashboard/stock/levels → p-stock-levels (la fiche d'une pièce : une seule clé pour toutes). */
export function keyOf(match: Match): string {
  const raw = (match instanceof RegExp ? match.source : match).toLowerCase().replace(/^\/?dashboard\/?/, "");
  const slug = raw.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36).replace(/-+$/, "");
  return "p-" + (slug || "home");
}

/** Toutes les clés de page (pour les vérifications : uniques, au format du serveur). */
export const PAGE_GUIDE_KEYS: string[] = ROWS.map((row) => keyOf(row[0]));

function parentRow(path: string): Row | null {
  let best: Row | null = null;
  for (const row of ROWS) {
    const key = row[0];
    if (typeof key !== "string" || key === "/dashboard") continue;
    if (path.startsWith(key + "/") && (!best || key.length > (best[0] as string).length)) best = row;
  }
  return best;
}

/** Texte d'une page dans la langue de l'interface (français par défaut, avec ses espaces insécables). */
export function pick(label: L3, language?: string | null): string {
  const lang = (language || "fr").slice(0, 2);
  if (lang === "en") return label.en;
  if (lang === "es") return label.es;
  return frenchSpacing(label.fr);
}
