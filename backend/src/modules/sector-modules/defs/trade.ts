import { L, S, SectorPack, kpi, memo, mny, modules, nb, sel, st, txt } from '../sector-modules.types';

/** Négoce : commerce de détail, gros et distribution, vente en ligne, automobile et pièces. */

// ───────────────────────────── Commerce et détail ─────────────────────────────
const commerce = modules('commerce');
export const COMMERCE: SectorPack = {
  code: 'commerce',
  edition: L('Inovexa ERP Commerce', 'Inovexa ERP Retail', 'Inovexa ERP Comercio'),
  tagline: L('Caisse, rayons, fidélité et réassort au même endroit.', 'Checkout, shelves, loyalty and replenishment in one place.', 'Caja, estanterías, fidelidad y reposición en un solo lugar.'),
  chart: 'replenishment',
  core: ['revenue_month', 'sales_month', 'stock_alerts', 'receivables'],
  modules: [
    commerce('promotions', 'PRM', L('Promotions et remises', 'Promotions and discounts', 'Promociones y descuentos'), L('promotion', 'promotion', 'promoción'), {
      titleLabel: L('Nom de la promotion', 'Promotion name', 'Nombre de la promoción'),
      date: L('Début', 'Start', 'Inicio'), due: L('Fin', 'End', 'Fin'),
      fields: [
        sel('kind', L('Type', 'Type', 'Tipo'), [['percent', L('Pourcentage', 'Percentage', 'Porcentaje')], ['amount', L('Montant fixe', 'Fixed amount', 'Importe fijo')], ['bogo', L('2 achetés = 1 offert', 'Buy 2 get 1', '2x1')]]),
        nb('value', L('Valeur de la remise', 'Discount value', 'Valor del descuento')),
        txt('scope', L('Produits ou rayon concerné', 'Products or aisle', 'Productos o sección')),
      ],
      statuses: [S.planned, S.active, st('ended', L('Terminée', 'Ended', 'Finalizada'), 'gray', true), S.cancelled],
    }),
    commerce('loyalty', 'FID', L('Fidélité clients', 'Customer loyalty', 'Fidelidad de clientes'), L('carte de fidélité', 'loyalty card', 'tarjeta de fidelidad'), {
      titleLabel: L('Titulaire', 'Cardholder', 'Titular'),
      party: L('Client', 'Customer', 'Cliente'), quantity: L('Points', 'Points', 'Puntos'), amount: L('Total dépensé', 'Total spent', 'Total gastado'),
      due: L('Expiration', 'Expiry', 'Caducidad'),
      fields: [txt('card', L('N° de carte', 'Card no.', 'N.º de tarjeta'), { unique: true }), sel('tier', L('Niveau', 'Tier', 'Nivel'), [['bronze', L('Bronze', 'Bronze', 'Bronce')], ['silver', L('Argent', 'Silver', 'Plata')], ['gold', L('Or', 'Gold', 'Oro')]])],
      statuses: [S.active, st('suspended', L('Suspendue', 'Suspended', 'Suspendida'), 'amber'), S.expired],
    }),
    commerce('returns', 'RET', L('Retours et échanges', 'Returns and exchanges', 'Devoluciones y cambios'), L('retour', 'return', 'devolución'), {
      titleLabel: L('Article retourné', 'Returned item', 'Artículo devuelto'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Montant remboursé', 'Refund amount', 'Importe reembolsado'), quantity: L('Quantité', 'Quantity', 'Cantidad'), date: L('Date du retour', 'Return date', 'Fecha de devolución'),
      fields: [
        sel('reason', L('Motif', 'Reason', 'Motivo'), [['defective', L('Défectueux', 'Defective', 'Defectuoso')], ['wrong', L('Mauvais article', 'Wrong item', 'Artículo equivocado')], ['changed_mind', L('Changement d’avis', 'Changed mind', 'Cambio de opinión')], ['other', L('Autre', 'Other', 'Otro')]]),
        sel('resolution', L('Solution', 'Resolution', 'Solución'), [['refund', L('Remboursement', 'Refund', 'Reembolso')], ['exchange', L('Échange', 'Exchange', 'Cambio')], ['credit', L('Avoir', 'Credit note', 'Abono')]]),
      ],
      statuses: [st('requested', L('Demandé', 'Requested', 'Solicitado'), 'amber'), S.approved, st('refunded', L('Traité', 'Processed', 'Tramitado'), 'green', true), S.rejected],
    }),
    commerce('replenishment', 'REA', L('Réassort', 'Replenishment', 'Reposición'), L('demande de réassort', 'replenishment request', 'solicitud de reposición'), {
      titleLabel: L('Produit à réassortir', 'Product to restock', 'Producto a reponer'),
      party: L('Fournisseur', 'Supplier', 'Proveedor'), quantity: L('Quantité', 'Quantity', 'Cantidad'), amount: L('Valeur estimée', 'Estimated value', 'Valor estimado'), due: L('Date souhaitée', 'Wanted by', 'Fecha deseada'),
      fields: [txt('location', L('Rayon ou magasin', 'Aisle or store', 'Sección o tienda')), sel('priority', L('Priorité', 'Priority', 'Prioridad'), [['normal', L('Normale', 'Normal', 'Normal')], ['urgent', L('Urgente', 'Urgent', 'Urgente')]])],
      statuses: [st('to_order', L('À commander', 'To order', 'Por pedir'), 'amber'), S.ordered, S.received, S.cancelled],
    }),
    commerce('cash_audit', 'CAI', L('Écarts de caisse', 'Cash discrepancies', 'Diferencias de caja'), L('clôture de caisse', 'cash closing', 'cierre de caja'), {
      titleLabel: L('Caisse ou caissier', 'Till or cashier', 'Caja o cajero'),
      amount: L('Écart', 'Discrepancy', 'Diferencia'), date: L('Date', 'Date', 'Fecha'),
      signedAmount: true,
      fields: [mny('expected', L('Montant théorique', 'Expected amount', 'Importe teórico')), mny('counted', L('Montant compté', 'Counted amount', 'Importe contado')), memo('explanation', L('Explication', 'Explanation', 'Explicación'))],
      statuses: [st('to_review', L('À justifier', 'To justify', 'Por justificar'), 'amber'), st('justified', L('Justifié', 'Justified', 'Justificado'), 'green', true)],
    }),
  ],
  kpis: [
    kpi('promo_active', L('Promotions actives', 'Active promotions', 'Promociones activas'), 'promotions', 'count', { status: ['active'] }, { tone: 'info' }),
    kpi('loyalty_members', L('Clients fidélisés', 'Loyalty members', 'Clientes fidelizados'), 'loyalty', 'count', { status: ['active'] }, { tone: 'good' }),
    kpi('returns_open', L('Retours à traiter', 'Returns to process', 'Devoluciones por tramitar'), 'returns', 'count', 'open', { tone: 'warn' }),
    kpi('returns_month', L('Remboursé ce mois', 'Refunded this month', 'Reembolsado este mes'), 'returns', 'amount', 'month', { format: 'money', tone: 'bad', counted: ['refunded'] }),
    kpi('restock_value', L('Réassort en cours', 'Restock in progress', 'Reposición en curso'), 'replenishment', 'amount', 'open', { format: 'money' }),
    kpi('cash_gaps', L('Écarts à justifier', 'Gaps to justify', 'Diferencias por justificar'), 'cash_audit', 'count', 'open', { tone: 'bad' }),
  ],
};

// ───────────────────────────── Gros et distribution ─────────────────────────────
const wholesale = modules('wholesale');
export const WHOLESALE: SectorPack = {
  code: 'wholesale',
  edition: L('Inovexa ERP Gros et Distribution', 'Inovexa ERP Wholesale', 'Inovexa ERP Mayoristas'),
  tagline: L('Tournées, tarifs revendeurs, encours et arrivages.', 'Delivery rounds, reseller prices, credit exposure and arrivals.', 'Rutas, tarifas de revendedor, riesgo de crédito y llegadas.'),
  chart: 'rounds',
  core: ['revenue_month', 'receivables', 'stock_alerts', 'purchases_month'],
  modules: [
    wholesale('rounds', 'TRN', L('Tournées de livraison', 'Delivery rounds', 'Rutas de reparto'), L('tournée', 'round', 'ruta'), {
      titleLabel: L('Tournée', 'Round', 'Ruta'),
      party: L('Chauffeur', 'Driver', 'Conductor'), quantity: L('Colis', 'Parcels', 'Bultos'), amount: L('Valeur transportée', 'Value carried', 'Valor transportado'), date: L('Date', 'Date', 'Fecha'),
      fields: [txt('vehicle', L('Véhicule', 'Vehicle', 'Vehículo')), txt('zone', L('Zone', 'Zone', 'Zona')), nb('stops', L('Nombre d’arrêts', 'Stops', 'Paradas'))],
      statuses: [S.planned, st('loaded', L('Chargée', 'Loaded', 'Cargada'), 'blue'), st('on_route', L('En route', 'On route', 'En ruta'), 'blue'), S.delivered, S.cancelled],
    }),
    wholesale('reseller_prices', 'TAR', L('Tarifs revendeurs', 'Reseller prices', 'Tarifas de revendedor'), L('contrat de prix', 'price agreement', 'acuerdo de precios'), {
      titleLabel: L('Intitulé du contrat', 'Agreement name', 'Nombre del acuerdo'),
      party: L('Revendeur', 'Reseller', 'Revendedor'), date: L('Valable du', 'Valid from', 'Válido desde'), due: L('Valable jusqu’au', 'Valid until', 'Válido hasta'),
      fields: [sel('tier', L('Palier', 'Tier', 'Nivel'), [['A', L('A', 'A', 'A')], ['B', L('B', 'B', 'B')], ['C', L('C', 'C', 'C')]]), nb('discount', L('Remise (%)', 'Discount (%)', 'Descuento (%)'), { min: 0, max: 100 }), nb('min_volume', L('Volume minimum', 'Minimum volume', 'Volumen mínimo'))],
      statuses: [S.draft, S.active, S.expired],
    }),
    wholesale('credit_limits', 'ENC', L('Encours et limites de crédit', 'Credit limits', 'Límites de crédito'), L('limite de crédit', 'credit limit', 'límite de crédito'), {
      titleLabel: L('Dossier', 'File', 'Expediente'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Limite accordée', 'Limit granted', 'Límite concedido'), due: L('À réviser le', 'Review by', 'Revisar el'),
      fields: [mny('outstanding', L('Encours actuel', 'Current exposure', 'Riesgo actual')), sel('risk', L('Risque', 'Risk', 'Riesgo'), [['low', L('Faible', 'Low', 'Bajo')], ['medium', L('Moyen', 'Medium', 'Medio')], ['high', L('Élevé', 'High', 'Alto')]])],
      statuses: [S.approved, st('under_review', L('À réviser', 'Under review', 'En revisión'), 'amber'), st('blocked', L('Bloqué', 'Blocked', 'Bloqueado'), 'red')],
    }),
    wholesale('arrivals', 'ARR', L('Arrivages et import', 'Arrivals and imports', 'Llegadas e importación'), L('arrivage', 'arrival', 'llegada'), {
      titleLabel: L('Marchandise', 'Goods', 'Mercancía'),
      party: L('Fournisseur', 'Supplier', 'Proveedor'), quantity: L('Colis', 'Parcels', 'Bultos'), amount: L('Valeur', 'Value', 'Valor'), due: L('Arrivée prévue', 'Expected arrival', 'Llegada prevista'),
      fields: [nb('units_per_parcel', L('Unités par colis', 'Units per parcel', 'Unidades por bulto'), { min: 1 }), txt('container', L('N° de conteneur', 'Container no.', 'N.º de contenedor')), txt('port', L('Port', 'Port', 'Puerto')), sel('customs', L('Douane', 'Customs', 'Aduana'), [['pending', L('En attente', 'Pending', 'Pendiente')], ['cleared', L('Dédouané', 'Cleared', 'Despachado')]])],
      statuses: [st('expected', L('Attendu', 'Expected', 'Esperado'), 'gray'), st('at_port', L('Au port', 'At port', 'En puerto'), 'blue'), st('customs', L('En douane', 'In customs', 'En aduana'), 'amber'), S.received],
    }),
    wholesale('rebates', 'RFA', L('Remises de fin d’année', 'Year-end rebates', 'Rappels de fin de año'), L('remise de fin d’année', 'year-end rebate', 'rappel de fin de año'), {
      titleLabel: L('Objet', 'Subject', 'Concepto'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Remise', 'Rebate', 'Rappel'), due: L('À régler avant', 'Due by', 'Pagar antes de'),
      fields: [mny('turnover', L('Chiffre d’affaires de l’année', 'Year turnover', 'Facturación del año')), nb('rate', L('Taux (%)', 'Rate (%)', 'Tasa (%)'), { min: 0, max: 100 })],
      statuses: [st('to_compute', L('À calculer', 'To compute', 'Por calcular'), 'gray'), S.approved, S.paid],
    }),
  ],
  kpis: [
    kpi('rounds_open', L('Tournées en cours', 'Rounds in progress', 'Rutas en curso'), 'rounds', 'count', 'open', { tone: 'info' }),
    kpi('rounds_value', L('Valeur en transit', 'Value in transit', 'Valor en tránsito'), 'rounds', 'amount', 'open', { format: 'money' }),
    kpi('credit_blocked', L('Clients bloqués', 'Blocked customers', 'Clientes bloqueados'), 'credit_limits', 'count', { status: ['blocked'] }, { tone: 'bad' }),
    kpi('credit_review', L('Limites à réviser', 'Limits to review', 'Límites por revisar'), 'credit_limits', 'count', { status: ['under_review'] }, { tone: 'warn' }),
    kpi('arrivals_open', L('Arrivages attendus', 'Expected arrivals', 'Llegadas esperadas'), 'arrivals', 'count', 'open'),
    kpi('rebates_due', L('Remises à payer', 'Rebates to pay', 'Rappels por pagar'), 'rebates', 'amount', 'open', { format: 'money', tone: 'warn' }),
  ],
};

// ───────────────────────────── Vente en ligne ─────────────────────────────
const ecommerce = modules('ecommerce');
export const ECOMMERCE: SectorPack = {
  code: 'ecommerce',
  edition: L('Inovexa ERP E-commerce', 'Inovexa ERP E-commerce', 'Inovexa ERP E-commerce'),
  tagline: L('Commandes web et réseaux sociaux, paiement à la livraison, campagnes et retours.', 'Web and social orders, cash on delivery, campaigns and returns.', 'Pedidos web y redes sociales, contra reembolso, campañas y devoluciones.'),
  chart: 'web_orders',
  core: ['revenue_month', 'stock_alerts', 'shipments_active', 'clients'],
  modules: [
    ecommerce('web_orders', 'WEB', L('Commandes en ligne', 'Online orders', 'Pedidos en línea'), L('commande en ligne', 'online order', 'pedido en línea'), {
      titleLabel: L('Articles commandés', 'Items ordered', 'Artículos pedidos'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Total', 'Total', 'Total'), quantity: L('Articles', 'Items', 'Artículos'), date: L('Date de commande', 'Order date', 'Fecha del pedido'),
      fields: [
        sel('channel', L('Canal', 'Channel', 'Canal'), [['site', L('Site web', 'Website', 'Sitio web')], ['facebook', L('Facebook', 'Facebook', 'Facebook')], ['instagram', L('Instagram', 'Instagram', 'Instagram')], ['tiktok', L('TikTok', 'TikTok', 'TikTok')], ['marketplace', L('Marketplace', 'Marketplace', 'Marketplace')]]),
        sel('payment', L('Paiement', 'Payment', 'Pago'), [['cod', L('À la livraison', 'Cash on delivery', 'Contra reembolso')], ['card', L('Carte', 'Card', 'Tarjeta')], ['transfer', L('Virement', 'Transfer', 'Transferencia')]]),
        txt('city', L('Ville', 'City', 'Ciudad')), txt('tracking', L('N° de suivi', 'Tracking no.', 'N.º de seguimiento')),
      ],
      statuses: [st('new', L('Nouvelle', 'New', 'Nuevo'), 'amber'), st('packed', L('Préparée', 'Packed', 'Preparado'), 'blue'), S.shipped, S.delivered, st('returned', L('Retournée', 'Returned', 'Devuelto'), 'red', true, true), S.cancelled],
    }),
    ecommerce('cod_collections', 'COD', L('Encaissements à la livraison', 'Cash-on-delivery collections', 'Cobros contra reembolso'), L('encaissement', 'collection', 'cobro'), {
      titleLabel: L('Bordereau', 'Slip', 'Albarán'),
      party: L('Transporteur', 'Carrier', 'Transportista'), amount: L('Montant à reverser', 'Amount to remit', 'Importe a abonar'), quantity: L('Colis', 'Parcels', 'Bultos'), due: L('Reversement attendu', 'Remittance due', 'Abono previsto'),
      fields: [txt('tracking', L('Réf. d’envoi', 'Shipment ref.', 'Ref. de envío'))],
      statuses: [st('to_collect', L('À encaisser', 'To collect', 'Por cobrar'), 'amber'), st('collected', L('Encaissé', 'Collected', 'Cobrado'), 'blue'), st('remitted', L('Reversé', 'Remitted', 'Abonado'), 'green', true), st('disputed', L('Litige', 'Disputed', 'En disputa'), 'red')],
    }),
    ecommerce('campaigns', 'CMP', L('Campagnes et influenceurs', 'Campaigns and influencers', 'Campañas e influencers'), L('campagne', 'campaign', 'campaña'), {
      titleLabel: L('Campagne', 'Campaign', 'Campaña'),
      party: L('Influenceur ou agence', 'Influencer or agency', 'Influencer o agencia'), amount: L('Budget', 'Budget', 'Presupuesto'), date: L('Début', 'Start', 'Inicio'), due: L('Fin', 'End', 'Fin'),
      fields: [sel('channel', L('Canal', 'Channel', 'Canal'), [['facebook', L('Facebook', 'Facebook', 'Facebook')], ['instagram', L('Instagram', 'Instagram', 'Instagram')], ['tiktok', L('TikTok', 'TikTok', 'TikTok')], ['google', L('Google', 'Google', 'Google')]]), mny('revenue', L('Ventes générées', 'Sales generated', 'Ventas generadas'))],
      statuses: [S.planned, st('live', L('En ligne', 'Live', 'En vivo'), 'blue'), S.ended],
    }),
    ecommerce('returns', 'RTN', L('Retours clients', 'Customer returns', 'Devoluciones'), L('retour', 'return', 'devolución'), {
      titleLabel: L('Article', 'Item', 'Artículo'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Remboursement', 'Refund', 'Reembolso'), date: L('Date', 'Date', 'Fecha'),
      fields: [txt('order_ref', L('Commande d’origine', 'Original order', 'Pedido original')), sel('reason', L('Motif', 'Reason', 'Motivo'), [['size', L('Taille ou modèle', 'Size or model', 'Talla o modelo')], ['defective', L('Défectueux', 'Defective', 'Defectuoso')], ['not_as_described', L('Non conforme', 'Not as described', 'No conforme')], ['other', L('Autre', 'Other', 'Otro')]])],
      statuses: [st('requested', L('Demandé', 'Requested', 'Solicitado'), 'amber'), st('received', L('Reçu', 'Received', 'Recibido'), 'blue'), st('refunded', L('Remboursé', 'Refunded', 'Reembolsado'), 'green', true), S.rejected],
    }),
  ],
  kpis: [
    kpi('orders_new', L('Commandes à préparer', 'Orders to prepare', 'Pedidos por preparar'), 'web_orders', 'count', { status: ['new', 'packed'] }, { tone: 'warn' }),
    kpi('orders_month', L('Commandes du mois', 'Orders this month', 'Pedidos del mes'), 'web_orders', 'count', 'month', { tone: 'info' }),
    kpi('orders_value', L('Chiffre web du mois', 'Web revenue this month', 'Ventas web del mes'), 'web_orders', 'amount', 'month', { format: 'money', tone: 'good' }),
    kpi('cod_pending', L('À récupérer des transporteurs', 'To recover from carriers', 'Por recuperar de transportistas'), 'cod_collections', 'amount', 'open', { format: 'money', tone: 'warn' }),
    kpi('ads_budget', L('Budget campagnes en cours', 'Active campaign budget', 'Presupuesto de campañas activas'), 'campaigns', 'amount', 'open', { format: 'money' }),
    kpi('returns_open', L('Retours à traiter', 'Returns to process', 'Devoluciones por tramitar'), 'returns', 'count', 'open', { tone: 'bad' }),
  ],
};

// ───────────────────────────── Automobile et pièces ─────────────────────────────
const automotive = modules('automotive');
export const AUTOMOTIVE: SectorPack = {
  code: 'automotive',
  edition: L('Inovexa ERP Automobile', 'Inovexa ERP Automotive', 'Inovexa ERP Automoción'),
  tagline: L('Ordres de réparation, parc clients, pièces et garanties.', 'Repair orders, customer vehicles, parts and warranties.', 'Órdenes de reparación, vehículos de clientes, recambios y garantías.'),
  chart: 'repair_orders',
  core: ['revenue_month', 'stock_alerts', 'appointments_today', 'receivables'],
  modules: [
    automotive('repair_orders', 'OR', L('Ordres de réparation', 'Repair orders', 'Órdenes de reparación'), L('ordre de réparation', 'repair order', 'orden de reparación'), {
      titleLabel: L('Intervention', 'Job', 'Intervención'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Montant du devis', 'Quote amount', 'Importe del presupuesto'), date: L('Entrée', 'Check-in', 'Entrada'), due: L('Livraison prévue', 'Promised for', 'Entrega prevista'),
      fields: [txt('plate', L('Immatriculation', 'Plate number', 'Matrícula'), { required: true }), txt('vehicle', L('Véhicule', 'Vehicle', 'Vehículo')), nb('mileage', L('Kilométrage', 'Mileage', 'Kilometraje')), memo('diagnosis', L('Diagnostic', 'Diagnosis', 'Diagnóstico'))],
      statuses: [st('quote', L('Devis', 'Quote', 'Presupuesto'), 'gray'), S.approved, st('in_repair', L('En réparation', 'In repair', 'En reparación'), 'blue'), st('ready', L('Prêt', 'Ready', 'Listo'), 'amber'), S.delivered, S.cancelled],
    }),
    automotive('vehicles', 'VEH', L('Véhicules clients', 'Customer vehicles', 'Vehículos de clientes'), L('véhicule', 'vehicle', 'vehículo'), {
      titleLabel: L('Immatriculation', 'Plate number', 'Matrícula'),
      party: L('Propriétaire', 'Owner', 'Propietario'), quantity: L('Kilométrage', 'Mileage', 'Kilometraje'), due: L('Prochaine révision', 'Next service', 'Próxima revisión'),
      fields: [txt('make', L('Marque', 'Make', 'Marca')), txt('model', L('Modèle', 'Model', 'Modelo')), nb('year', L('Année', 'Year', 'Año')), txt('vin', L('N° de châssis', 'VIN', 'N.º de bastidor'), { unique: true })],
      statuses: [S.active, S.inactive],
    }),
    automotive('parts_requests', 'PCE', L('Demandes de pièces', 'Parts requests', 'Solicitudes de recambios'), L('demande de pièce', 'parts request', 'solicitud de recambio'), {
      titleLabel: L('Pièce', 'Part', 'Recambio'),
      party: L('Fournisseur', 'Supplier', 'Proveedor'), quantity: L('Quantité', 'Quantity', 'Cantidad'), amount: L('Prix d’achat', 'Purchase price', 'Precio de compra'), due: L('Attendue le', 'Expected on', 'Prevista el'),
      fields: [txt('part_ref', L('Référence', 'Part number', 'Referencia')), txt('plate', L('Véhicule concerné', 'Vehicle', 'Vehículo'))],
      statuses: [st('requested', L('Demandée', 'Requested', 'Solicitada'), 'amber'), S.ordered, st('arrived', L('Arrivée', 'Arrived', 'Llegada'), 'blue'), st('mounted', L('Montée', 'Fitted', 'Montada'), 'green', true), S.cancelled],
    }),
    automotive('warranties', 'GAR', L('Garanties et réclamations', 'Warranties and claims', 'Garantías y reclamaciones'), L('réclamation', 'claim', 'reclamación'), {
      titleLabel: L('Objet de la réclamation', 'Claim subject', 'Asunto'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Coût pour l’atelier', 'Cost to the workshop', 'Coste para el taller'), date: L('Date', 'Date', 'Fecha'),
      fields: [txt('repair_ref', L('Ordre de réparation lié', 'Related repair order', 'Orden relacionada')), memo('details', L('Détails', 'Details', 'Detalles'))],
      statuses: [S.open, S.approved, st('rejected', L('Refusée', 'Rejected', 'Rechazada'), 'red', true, true), S.closed],
    }),
  ],
  kpis: [
    kpi('or_open', L('Véhicules à l’atelier', 'Vehicles in the workshop', 'Vehículos en el taller'), 'repair_orders', 'count', { status: ['approved', 'in_repair'] }, { tone: 'info' }),
    kpi('or_ready', L('Prêts à livrer', 'Ready for pick-up', 'Listos para entregar'), 'repair_orders', 'count', { status: ['ready'] }, { tone: 'good' }),
    kpi('or_late', L('Livraisons en retard', 'Late deliveries', 'Entregas retrasadas'), 'repair_orders', 'count', 'overdue', { tone: 'bad' }),
    kpi('or_month', L('Réparations acceptées du mois', 'Accepted repairs this month', 'Reparaciones aceptadas del mes'), 'repair_orders', 'amount', 'month', { format: 'money', tone: 'good', counted: ['approved', 'in_repair', 'ready', 'delivered'] }),
    kpi('parts_wait', L('Pièces en attente', 'Parts on order', 'Recambios pendientes'), 'parts_requests', 'count', 'open', { tone: 'warn' }),
    kpi('claims_open', L('Réclamations ouvertes', 'Open claims', 'Reclamaciones abiertas'), 'warranties', 'count', 'open', { tone: 'bad' }),
  ],
};
