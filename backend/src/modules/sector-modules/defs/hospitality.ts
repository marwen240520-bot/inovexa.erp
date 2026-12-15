import { L, S, SectorPack, kpi, memo, mny, modules, nb, sel, st, txt } from '../sector-modules.types';

/**
 * Métiers d'accueil et de soins : santé et pharmacies, beauté, restauration, hôtellerie, éducation.
 *
 * Santé : les modules restent ADMINISTRATIFS (tiers-payant, péremptions, chaîne du froid, équipements). Aucun champ ne
 * recueille de donnée médicale sur une personne : l'ERP n'est pas un dossier patient.
 */

// ───────────────────────────── Santé et pharmacies ─────────────────────────────
const healthcare = modules('healthcare');
export const HEALTHCARE: SectorPack = {
  code: 'healthcare',
  edition: L('Inovexa ERP Santé', 'Inovexa ERP Healthcare', 'Inovexa ERP Salud'),
  tagline: L('Tiers-payant, péremptions, chaîne du froid et équipements : la gestion, pas le dossier médical.', 'Insurance claims, expiry dates, cold chain and equipment: administration, not medical records.', 'Seguros, caducidades, cadena de frío y equipos: gestión, no historia clínica.'),
  chart: 'insurance_claims',
  core: ['revenue_month', 'stock_alerts', 'lots_expiring', 'appointments_today'],
  modules: [
    healthcare('insurance_claims', 'TPA', L('Tiers-payant et remboursements', 'Insurance claims', 'Reembolsos de seguros'), L('dossier de remboursement', 'claim', 'expediente de reembolso'), {
      titleLabel: L('Lot de dossiers', 'Claim batch', 'Lote de expedientes'),
      party: L('Caisse ou assureur', 'Insurer', 'Aseguradora'), amount: L('Montant à recevoir', 'Amount to receive', 'Importe a recibir'), quantity: L('Nombre de dossiers', 'Number of claims', 'Número de expedientes'), date: L('Date de dépôt', 'Filing date', 'Fecha de presentación'), due: L('Paiement attendu', 'Payment expected', 'Pago previsto'),
      fields: [sel('payer', L('Organisme', 'Payer', 'Pagador'), [['cnam', L('Assurance maladie publique', 'Public health insurance', 'Seguro público')], ['private', L('Assurance privée', 'Private insurer', 'Seguro privado')], ['mutual', L('Mutuelle', 'Mutual', 'Mutua')]]), txt('period', L('Période', 'Period', 'Periodo'))],
      statuses: [st('to_file', L('À déposer', 'To file', 'Por presentar'), 'amber'), S.submitted, S.paid, S.rejected],
    }),
    healthcare('expiry_watch', 'PER', L('Péremptions et retours fournisseur', 'Expiry and supplier returns', 'Caducidades y devoluciones'), L('lot à surveiller', 'lot to watch', 'lote a vigilar'), {
      titleLabel: L('Produit', 'Product', 'Producto'),
      party: L('Fournisseur', 'Supplier', 'Proveedor'), quantity: L('Quantité', 'Quantity', 'Cantidad'), amount: L('Valeur', 'Value', 'Valor'), due: L('Date de péremption', 'Expiry date', 'Fecha de caducidad'),
      fields: [txt('lot', L('N° de lot', 'Lot no.', 'N.º de lote'))],
      statuses: [st('to_return', L('À retourner', 'To return', 'Por devolver'), 'amber'), st('returned', L('Retourné', 'Returned', 'Devuelto'), 'blue'), st('credited', L('Avoir reçu', 'Credit received', 'Abono recibido'), 'green', true), st('destroyed', L('Détruit', 'Destroyed', 'Destruido'), 'gray', true)],
    }),
    healthcare('cold_chain', 'FRO', L('Chaîne du froid', 'Cold chain', 'Cadena de frío'), L('relevé de température', 'temperature reading', 'lectura de temperatura'), {
      titleLabel: L('Réfrigérateur ou chambre froide', 'Fridge or cold room', 'Frigorífico o cámara'),
      party: L('Relevé par', 'Recorded by', 'Registrado por'), quantity: L('Température (°C)', 'Temperature (°C)', 'Temperatura (°C)'), date: L('Date', 'Date', 'Fecha'),
      signedQuantity: true,
      fields: [nb('min', L('Minimum toléré (°C)', 'Minimum allowed (°C)', 'Mínimo permitido (°C)'), { signed: true }), nb('max', L('Maximum toléré (°C)', 'Maximum allowed (°C)', 'Máximo permitido (°C)'), { signed: true }), memo('action', L('Mesure prise', 'Action taken', 'Medida adoptada'))],
      statuses: [st('ok', L('Conforme', 'In range', 'Conforme'), 'green', true), st('alert', L('Hors plage', 'Out of range', 'Fuera de rango'), 'red')],
    }),
    healthcare('equipment', 'EQP', L('Équipements et étalonnage', 'Equipment and calibration', 'Equipos y calibración'), L('équipement', 'equipment item', 'equipo'), {
      titleLabel: L('Équipement', 'Equipment', 'Equipo'),
      party: L('Prestataire', 'Service provider', 'Proveedor de servicio'), amount: L('Coût de la dernière intervention', 'Last service cost', 'Coste de la última intervención'), due: L('Prochain étalonnage', 'Next calibration', 'Próxima calibración'),
      fields: [txt('serial', L('N° de série', 'Serial no.', 'N.º de serie'), { unique: true }), txt('location', L('Emplacement', 'Location', 'Ubicación'))],
      statuses: [st('in_service', L('En service', 'In service', 'En servicio'), 'green'), st('to_calibrate', L('À étalonner', 'To calibrate', 'Por calibrar'), 'amber'), st('out_of_service', L('Hors service', 'Out of service', 'Fuera de servicio'), 'gray', true)],
    }),
    healthcare('wholesaler_orders', 'REP', L('Commandes répartiteur', 'Wholesaler orders', 'Pedidos a mayorista'), L('commande', 'order', 'pedido'), {
      titleLabel: L('Commande', 'Order', 'Pedido'),
      party: L('Répartiteur ou fournisseur', 'Wholesaler or supplier', 'Mayorista o proveedor'), amount: L('Montant', 'Amount', 'Importe'), quantity: L('Lignes', 'Lines', 'Líneas'), date: L('Envoyée le', 'Sent on', 'Enviado el'), due: L('Livraison attendue', 'Expected delivery', 'Entrega prevista'),
      fields: [sel('urgency', L('Urgence', 'Urgency', 'Urgencia'), [['normal', L('Normale', 'Normal', 'Normal')], ['urgent', L('Urgente', 'Urgent', 'Urgente')]])],
      statuses: [S.draft, S.ordered, S.received, S.cancelled],
    }),
  ],
  kpis: [
    kpi('claims_due', L('Remboursements à recevoir', 'Claims to receive', 'Reembolsos por recibir'), 'insurance_claims', 'amount', { status: ['submitted'] }, { format: 'money', tone: 'good' }),
    kpi('claims_tofile', L('Dossiers à déposer', 'Claims to file', 'Expedientes por presentar'), 'insurance_claims', 'count', { status: ['to_file'] }, { tone: 'warn' }),
    kpi('expiry_open', L('Lots à retourner', 'Lots to return', 'Lotes por devolver'), 'expiry_watch', 'count', 'open', { tone: 'warn' }),
    kpi('expiry_value', L('Valeur à risque', 'Value at risk', 'Valor en riesgo'), 'expiry_watch', 'amount', 'open', { format: 'money', tone: 'bad' }),
    kpi('cold_alerts', L('Alertes de température', 'Temperature alerts', 'Alertas de temperatura'), 'cold_chain', 'count', 'open', { tone: 'bad' }),
    kpi('equip_calib', L('Étalonnages à faire', 'Calibrations due', 'Calibraciones pendientes'), 'equipment', 'count', { status: ['to_calibrate'] }, { tone: 'warn' }),
  ],
};

// ───────────────────────────── Beauté et bien-être ─────────────────────────────
const beauty = modules('beauty');
export const BEAUTY: SectorPack = {
  code: 'beauty',
  edition: L('Inovexa ERP Beauté', 'Inovexa ERP Beauty', 'Inovexa ERP Belleza'),
  tagline: L('Prestations, abonnements, cartes cadeaux et commissions des praticiens.', 'Services, memberships, gift cards and staff commissions.', 'Servicios, abonos, tarjetas regalo y comisiones del personal.'),
  chart: 'memberships',
  core: ['revenue_month', 'appointments_today', 'stock_alerts', 'clients'],
  modules: [
    beauty('service_menu', 'PRE', L('Carte des prestations', 'Service menu', 'Carta de servicios'), L('prestation', 'service', 'servicio'), {
      titleLabel: L('Prestation', 'Service', 'Servicio'),
      amount: L('Prix', 'Price', 'Precio'), quantity: L('Durée (minutes)', 'Duration (minutes)', 'Duración (minutos)'),
      fields: [sel('category', L('Catégorie', 'Category', 'Categoría'), [['hair', L('Coiffure', 'Hair', 'Peluquería')], ['nails', L('Ongles', 'Nails', 'Uñas')], ['skin', L('Soins du visage', 'Facials', 'Faciales')], ['body', L('Soins du corps', 'Body care', 'Corporales')], ['hammam', L('Hammam et spa', 'Hammam and spa', 'Hammam y spa')]])],
      statuses: [S.active, S.inactive],
    }),
    beauty('memberships', 'ABO', L('Abonnements et forfaits', 'Memberships and packages', 'Abonos y paquetes'), L('forfait', 'package', 'paquete'), {
      titleLabel: L('Forfait', 'Package', 'Paquete'),
      party: L('Cliente', 'Customer', 'Clienta'), amount: L('Prix payé', 'Price paid', 'Precio pagado'), quantity: L('Séances restantes', 'Sessions left', 'Sesiones restantes'), date: L('Achat', 'Purchased', 'Compra'), due: L('Valable jusqu’au', 'Valid until', 'Válido hasta'),
      fields: [nb('total_sessions', L('Séances achetées', 'Sessions purchased', 'Sesiones compradas'))],
      statuses: [S.active, st('used', L('Épuisé', 'Used up', 'Agotado'), 'gray', true), S.expired],
    }),
    beauty('gift_cards', 'CAD', L('Cartes cadeaux', 'Gift cards', 'Tarjetas regalo'), L('carte cadeau', 'gift card', 'tarjeta regalo'), {
      titleLabel: L('Code', 'Code', 'Código'),
      party: L('Bénéficiaire', 'Recipient', 'Beneficiario'), amount: L('Valeur', 'Value', 'Valor'), due: L('Expire le', 'Expires on', 'Caduca el'),
      fields: [mny('balance', L('Solde restant', 'Balance left', 'Saldo restante')), txt('buyer', L('Acheteur', 'Buyer', 'Comprador'))],
      statuses: [S.active, st('redeemed', L('Utilisée', 'Redeemed', 'Canjeada'), 'gray', true), S.expired],
    }),
    beauty('commissions', 'COM', L('Commissions des praticiens', 'Staff commissions', 'Comisiones del personal'), L('commission', 'commission', 'comisión'), {
      titleLabel: L('Période', 'Period', 'Periodo'),
      party: L('Praticien', 'Practitioner', 'Profesional'), amount: L('Commission', 'Commission', 'Comisión'), due: L('À payer avant', 'Pay by', 'Pagar antes de'),
      fields: [mny('revenue', L('Chiffre généré', 'Revenue generated', 'Facturación generada')), nb('rate', L('Taux (%)', 'Rate (%)', 'Tasa (%)'), { min: 0, max: 100 })],
      statuses: [st('to_pay', L('À payer', 'To pay', 'Por pagar'), 'amber'), S.paid],
    }),
  ],
  kpis: [
    kpi('members_active', L('Forfaits actifs', 'Active packages', 'Paquetes activos'), 'memberships', 'count', { status: ['active'] }, { tone: 'good' }),
    kpi('members_value', L('Valeur des forfaits en cours', 'Value of open packages', 'Valor de paquetes abiertos'), 'memberships', 'amount', 'open', { format: 'money' }),
    kpi('members_expiring', L('Forfaits expirés à relancer', 'Expired packages to follow up', 'Paquetes caducados'), 'memberships', 'count', 'overdue', { tone: 'warn' }),
    kpi('gift_balance', L('Cartes cadeaux en circulation', 'Gift cards outstanding', 'Tarjetas regalo en circulación'), 'gift_cards', 'amount', 'open', { format: 'money', tone: 'info' }),
    kpi('comm_due', L('Commissions à payer', 'Commissions to pay', 'Comisiones por pagar'), 'commissions', 'amount', 'open', { format: 'money', tone: 'warn' }),
  ],
};

// ───────────────────────────── Restaurants et cafés ─────────────────────────────
const restaurant = modules('restaurant');
export const RESTAURANT: SectorPack = {
  code: 'restaurant',
  edition: L('Inovexa ERP Restauration', 'Inovexa ERP Restaurant', 'Inovexa ERP Restauración'),
  tagline: L('Fiches techniques, pertes, réceptions HACCP, événements et hygiène.', 'Recipes, waste, HACCP deliveries, events and hygiene.', 'Escandallos, mermas, recepciones APPCC, eventos e higiene.'),
  chart: 'events',
  core: ['revenue_month', 'stock_alerts', 'purchases_month', 'appointments_today'],
  modules: [
    restaurant('recipes', 'REC', L('Fiches techniques', 'Recipes and costing', 'Escandallos'), L('fiche technique', 'recipe', 'escandallo'), {
      titleLabel: L('Plat', 'Dish', 'Plato'),
      amount: L('Coût matière', 'Food cost', 'Coste de materia prima'), quantity: L('Portions', 'Portions', 'Raciones'),
      fields: [mny('selling_price', L('Prix de vente', 'Selling price', 'Precio de venta')), memo('ingredients', L('Ingrédients (un par ligne)', 'Ingredients (one per line)', 'Ingredientes (uno por línea)')), nb('prep', L('Préparation (minutes)', 'Prep time (minutes)', 'Preparación (minutos)'))],
      statuses: [S.draft, S.active, st('retired', L('Retirée de la carte', 'Off the menu', 'Fuera de carta'), 'gray', true)],
    }),
    restaurant('waste', 'PRT', L('Pertes et gaspillage', 'Waste log', 'Mermas'), L('perte', 'loss', 'merma'), {
      titleLabel: L('Produit', 'Product', 'Producto'),
      quantity: L('Quantité', 'Quantity', 'Cantidad'), amount: L('Valeur perdue', 'Value lost', 'Valor perdido'), date: L('Date', 'Date', 'Fecha'),
      fields: [sel('reason', L('Cause', 'Cause', 'Causa'), [['expired', L('Périmé', 'Expired', 'Caducado')], ['prep', L('Erreur de préparation', 'Prep error', 'Error de preparación')], ['customer', L('Retour client', 'Customer return', 'Devolución')], ['other', L('Autre', 'Other', 'Otro')]])],
      statuses: [st('recorded', L('Enregistrée', 'Recorded', 'Registrada'), 'gray', true)],
    }),
    restaurant('deliveries', 'LIV', L('Réceptions de marchandises', 'Goods received', 'Recepción de mercancías'), L('réception', 'delivery', 'recepción'), {
      titleLabel: L('Livraison', 'Delivery', 'Entrega'),
      party: L('Fournisseur', 'Supplier', 'Proveedor'), amount: L('Montant', 'Amount', 'Importe'), date: L('Date', 'Date', 'Fecha'),
      fields: [nb('temperature', L('Température à réception (°C)', 'Temperature on arrival (°C)', 'Temperatura al recibir (°C)'), { signed: true }), txt('invoice_no', L('N° de facture ou BL', 'Invoice or delivery note no.', 'N.º de factura o albarán'))],
      statuses: [st('to_check', L('À contrôler', 'To check', 'Por controlar'), 'amber'), st('accepted', L('Acceptée', 'Accepted', 'Aceptada'), 'green', true), st('refused', L('Refusée', 'Refused', 'Rechazada'), 'red', true, true)],
    }),
    restaurant('events', 'EVT', L('Banquets et événements', 'Banquets and events', 'Banquetes y eventos'), L('événement', 'event', 'evento'), {
      titleLabel: L('Événement', 'Event', 'Evento'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Montant', 'Amount', 'Importe'), quantity: L('Convives', 'Guests', 'Comensales'), due: L('Date de l’événement', 'Event date', 'Fecha del evento'),
      fields: [mny('deposit', L('Acompte versé', 'Deposit paid', 'Anticipo pagado')), memo('menu', L('Menu', 'Menu', 'Menú'))],
      statuses: [st('quote', L('Devis', 'Quote', 'Presupuesto'), 'gray'), S.confirmed, S.done, S.cancelled],
    }),
    restaurant('hygiene', 'HYG', L('Contrôles d’hygiène', 'Hygiene checks', 'Controles de higiene'), L('contrôle', 'check', 'control'), {
      titleLabel: L('Zone contrôlée', 'Area checked', 'Zona controlada'),
      party: L('Contrôlé par', 'Checked by', 'Controlado por'), date: L('Date', 'Date', 'Fecha'), due: L('Correction avant le', 'Fix by', 'Corregir antes del'),
      fields: [memo('findings', L('Constats', 'Findings', 'Hallazgos')), memo('fix', L('Correction à faire', 'Fix needed', 'Corrección necesaria'))],
      statuses: [st('ok', L('Conforme', 'Compliant', 'Conforme'), 'green', true), st('to_fix', L('À corriger', 'To fix', 'Por corregir'), 'red')],
    }),
  ],
  kpis: [
    kpi('events_next', L('Événements à venir', 'Upcoming events', 'Eventos próximos'), 'events', 'count', 'open', { tone: 'info' }),
    kpi('events_value', L('Valeur des événements', 'Events value', 'Valor de eventos'), 'events', 'amount', 'open', { format: 'money', tone: 'good' }),
    kpi('waste_month', L('Pertes du mois', 'Waste this month', 'Mermas del mes'), 'waste', 'amount', 'month', { format: 'money', tone: 'bad' }),
    kpi('deliv_check', L('Réceptions à contrôler', 'Deliveries to check', 'Recepciones por controlar'), 'deliveries', 'count', 'open', { tone: 'warn' }),
    kpi('hyg_fix', L('Non-conformités hygiène', 'Hygiene issues', 'Incidencias de higiene'), 'hygiene', 'count', 'open', { tone: 'bad' }),
    kpi('recipes_active', L('Plats à la carte', 'Dishes on the menu', 'Platos en carta'), 'recipes', 'count', { status: ['active'] }),
  ],
};

// ───────────────────────────── Hôtellerie et tourisme (nouveau) ─────────────────────────────
const hospitality = modules('hospitality');
export const HOSPITALITY: SectorPack = {
  code: 'hospitality',
  edition: L('Inovexa ERP Hôtellerie', 'Inovexa ERP Hospitality', 'Inovexa ERP Hotelería'),
  tagline: L('Réservations, chambres, agences, forfaits et demandes des clients.', 'Bookings, rooms, travel agencies, packages and guest requests.', 'Reservas, habitaciones, agencias, paquetes y solicitudes de huéspedes.'),
  chart: 'bookings',
  core: ['revenue_month', 'appointments_today', 'receivables', 'stock_alerts'],
  modules: [
    hospitality('bookings', 'RSV', L('Réservations', 'Bookings', 'Reservas'), L('réservation', 'booking', 'reserva'), {
      titleLabel: L('Nom du séjour', 'Stay name', 'Nombre de la estancia'),
      party: L('Client', 'Guest', 'Huésped'), amount: L('Montant du séjour', 'Stay amount', 'Importe de la estancia'), quantity: L('Nuits', 'Nights', 'Noches'), date: L('Arrivée', 'Arrival', 'Llegada'), due: L('Départ', 'Departure', 'Salida'),
      fields: [txt('room', L('Chambre', 'Room', 'Habitación')), nb('guests', L('Personnes', 'Guests', 'Personas')), sel('channel', L('Canal', 'Channel', 'Canal'), [['direct', L('Direct', 'Direct', 'Directo')], ['phone', L('Téléphone', 'Phone', 'Teléfono')], ['ota', L('Plateforme en ligne', 'Online platform', 'Plataforma en línea')], ['agency', L('Agence', 'Agency', 'Agencia')]]), sel('board', L('Formule', 'Board', 'Régimen'), [['bb', L('Petit-déjeuner', 'Bed and breakfast', 'Alojamiento y desayuno')], ['hb', L('Demi-pension', 'Half board', 'Media pensión')], ['fb', L('Pension complète', 'Full board', 'Pensión completa')], ['ai', L('Tout compris', 'All inclusive', 'Todo incluido')]]), mny('deposit', L('Acompte', 'Deposit', 'Anticipo'))],
      statuses: [st('option', L('Option', 'Option', 'Opción'), 'gray'), S.confirmed, st('checked_in', L('En séjour', 'In house', 'Alojado'), 'blue'), st('checked_out', L('Parti', 'Checked out', 'Salido'), 'green', true), S.cancelled, st('no_show', L('Absent', 'No-show', 'No presentado'), 'red', true, true)],
    }),
    hospitality('rooms', 'CHB', L('Chambres et ménage', 'Rooms and housekeeping', 'Habitaciones y limpieza'), L('chambre', 'room', 'habitación'), {
      titleLabel: L('N° de chambre', 'Room no.', 'N.º de habitación'),
      amount: L('Tarif de base', 'Base rate', 'Tarifa base'), quantity: L('Capacité', 'Capacity', 'Capacidad'),
      fields: [sel('type', L('Type', 'Type', 'Tipo'), [['single', L('Simple', 'Single', 'Individual')], ['double', L('Double', 'Double', 'Doble')], ['suite', L('Suite', 'Suite', 'Suite')], ['family', L('Familiale', 'Family', 'Familiar')]]), nb('floor', L('Étage', 'Floor', 'Planta'))],
      statuses: [st('clean', L('Prête', 'Clean', 'Limpia'), 'green'), st('dirty', L('À nettoyer', 'Dirty', 'Sucia'), 'amber'), st('occupied', L('Occupée', 'Occupied', 'Ocupada'), 'blue'), st('maintenance', L('En travaux', 'Out of order', 'Fuera de servicio'), 'red')],
    }),
    hospitality('agencies', 'AGE', L('Agences et tour-opérateurs', 'Travel agencies', 'Agencias y turoperadores'), L('contrat d’agence', 'agency contract', 'contrato de agencia'), {
      titleLabel: L('Contrat', 'Contract', 'Contrato'),
      party: L('Agence', 'Agency', 'Agencia'), amount: L('Commission due', 'Commission due', 'Comisión adeudada'), quantity: L('Nuitées vendues', 'Nights sold', 'Noches vendidas'), date: L('Début', 'Start', 'Inicio'), due: L('Fin', 'End', 'Fin'),
      fields: [nb('commission_rate', L('Commission (%)', 'Commission (%)', 'Comisión (%)'), { min: 0, max: 100 }), nb('allotment', L('Chambres allouées', 'Rooms allotted', 'Habitaciones asignadas'))],
      statuses: [S.active, st('to_settle', L('Commission à régler', 'Commission to settle', 'Comisión por liquidar'), 'amber'), S.ended],
    }),
    hospitality('packages', 'FOR', L('Forfaits et excursions', 'Packages and excursions', 'Paquetes y excursiones'), L('forfait', 'package', 'paquete'), {
      titleLabel: L('Forfait', 'Package', 'Paquete'),
      party: L('Prestataire', 'Provider', 'Proveedor'), amount: L('Prix', 'Price', 'Precio'), quantity: L('Places', 'Seats', 'Plazas'), date: L('Départ', 'Departure', 'Salida'),
      fields: [txt('program', L('Programme', 'Programme', 'Programa')), mny('cost', L('Coût prestataire', 'Provider cost', 'Coste del proveedor'))],
      statuses: [S.planned, st('open_booking', L('Ouvert à la vente', 'Open for sale', 'A la venta'), 'blue'), st('full', L('Complet', 'Full', 'Completo'), 'amber'), S.done],
    }),
    hospitality('guest_requests', 'DEM', L('Demandes et réclamations', 'Guest requests and complaints', 'Solicitudes y quejas'), L('demande', 'request', 'solicitud'), {
      titleLabel: L('Demande', 'Request', 'Solicitud'),
      party: L('Client', 'Guest', 'Huésped'), amount: L('Geste commercial', 'Goodwill gesture', 'Compensación'), date: L('Date', 'Date', 'Fecha'),
      fields: [txt('room', L('Chambre', 'Room', 'Habitación')), sel('kind', L('Nature', 'Type', 'Tipo'), [['request', L('Demande', 'Request', 'Solicitud')], ['complaint', L('Réclamation', 'Complaint', 'Queja')], ['praise', L('Compliment', 'Compliment', 'Elogio')]]), memo('resolution', L('Réponse apportée', 'Resolution', 'Respuesta'))],
      statuses: [S.open, S.inProgress, S.closed],
    }),
  ],
  kpis: [
    kpi('stay_in', L('Clients en séjour', 'Guests in house', 'Huéspedes alojados'), 'bookings', 'count', { status: ['checked_in'] }, { tone: 'info' }),
    kpi('stay_next', L('Arrivées à venir', 'Upcoming arrivals', 'Próximas llegadas'), 'bookings', 'count', { status: ['option', 'confirmed'] }, { tone: 'good' }),
    kpi('stay_month', L('Séjours confirmés du mois', 'Confirmed stays this month', 'Estancias confirmadas del mes'), 'bookings', 'amount', 'month', { format: 'money', tone: 'good', counted: ['confirmed', 'checked_in', 'checked_out'] }),
    kpi('rooms_dirty', L('Chambres à nettoyer', 'Rooms to clean', 'Habitaciones por limpiar'), 'rooms', 'count', { status: ['dirty'] }, { tone: 'warn' }),
    kpi('rooms_out', L('Chambres hors service', 'Rooms out of order', 'Habitaciones fuera de servicio'), 'rooms', 'count', { status: ['maintenance'] }, { tone: 'bad' }),
    kpi('agency_due', L('Commissions agences à régler', 'Agency commissions due', 'Comisiones de agencias'), 'agencies', 'amount', { status: ['to_settle'] }, { format: 'money', tone: 'warn' }),
    kpi('complaints', L('Réclamations ouvertes', 'Open complaints', 'Quejas abiertas'), 'guest_requests', 'count', 'open', { tone: 'bad' }),
  ],
};

// ───────────────────────────── Éducation et formation ─────────────────────────────
const education = modules('education');
export const EDUCATION: SectorPack = {
  code: 'education',
  edition: L('Inovexa ERP Éducation', 'Inovexa ERP Education', 'Inovexa ERP Educación'),
  tagline: L('Inscriptions, mensualités, sessions de formation, formateurs et attestations.', 'Enrolments, monthly fees, training sessions, trainers and certificates.', 'Matrículas, mensualidades, sesiones de formación, formadores y certificados.'),
  chart: 'tuition',
  core: ['revenue_month', 'receivables', 'employees', 'appointments_today'],
  modules: [
    education('enrollments', 'INS', L('Inscriptions', 'Enrolments', 'Matrículas'), L('inscription', 'enrolment', 'matrícula'), {
      titleLabel: L('Apprenant', 'Learner', 'Alumno'),
      party: L('Responsable ou entreprise', 'Guardian or company', 'Tutor o empresa'), amount: L('Frais d’inscription', 'Enrolment fee', 'Cuota de matrícula'), date: L('Date d’inscription', 'Enrolment date', 'Fecha de matrícula'),
      fields: [txt('program', L('Formation ou classe', 'Programme or class', 'Programa o clase'), { required: true }), txt('phone', L('Téléphone du responsable', 'Guardian phone', 'Teléfono del tutor')), txt('group', L('Groupe', 'Group', 'Grupo'))],
      statuses: [st('pre', L('Pré-inscrit', 'Pre-registered', 'Preinscrito'), 'gray'), st('enrolled', L('Inscrit', 'Enrolled', 'Matriculado'), 'green'), st('suspended', L('Suspendu', 'Suspended', 'Suspendido'), 'amber'), st('graduated', L('Diplômé', 'Graduated', 'Graduado'), 'blue', true), st('withdrawn', L('Parti', 'Withdrawn', 'Baja'), 'gray', true, true)],
    }),
    education('tuition', 'MEN', L('Mensualités', 'Monthly fees', 'Mensualidades'), L('mensualité', 'monthly fee', 'mensualidad'), {
      titleLabel: L('Apprenant', 'Learner', 'Alumno'),
      party: L('Payeur', 'Payer', 'Pagador'), amount: L('Montant', 'Amount', 'Importe'), due: L('Échéance', 'Due date', 'Vencimiento'),
      fields: [txt('month', L('Mois concerné', 'Month', 'Mes')), sel('method', L('Mode de paiement', 'Payment method', 'Forma de pago'), [['cash', L('Espèces', 'Cash', 'Efectivo')], ['cheque', L('Chèque', 'Cheque', 'Cheque')], ['transfer', L('Virement', 'Transfer', 'Transferencia')], ['card', L('Carte', 'Card', 'Tarjeta')]])],
      statuses: [st('due', L('À payer', 'Due', 'Pendiente'), 'amber'), st('partial', L('Partiel', 'Partial', 'Parcial'), 'blue'), S.paid, st('waived', L('Exonéré', 'Waived', 'Exento'), 'gray', true, true)],
    }),
    education('sessions', 'SES', L('Sessions de formation', 'Training sessions', 'Sesiones de formación'), L('session', 'session', 'sesión'), {
      titleLabel: L('Formation', 'Course', 'Curso'),
      party: L('Formateur', 'Trainer', 'Formador'), amount: L('Prix par participant', 'Price per participant', 'Precio por participante'), quantity: L('Places', 'Seats', 'Plazas'), date: L('Début', 'Start', 'Inicio'), due: L('Fin', 'End', 'Fin'),
      fields: [txt('room', L('Salle', 'Room', 'Aula')), nb('enrolled', L('Inscrits', 'Enrolled', 'Inscritos')), txt('schedule', L('Horaires', 'Schedule', 'Horario'))],
      statuses: [S.planned, st('open', L('Inscriptions ouvertes', 'Open for enrolment', 'Inscripción abierta'), 'blue'), S.inProgress, st('completed', L('Terminée', 'Completed', 'Completada'), 'green', true), S.cancelled],
    }),
    education('trainers', 'FOR', L('Formateurs et vacations', 'Trainers and fees', 'Formadores y honorarios'), L('vacation', 'trainer fee', 'honorario'), {
      titleLabel: L('Mission', 'Assignment', 'Misión'),
      party: L('Formateur', 'Trainer', 'Formador'), quantity: L('Heures', 'Hours', 'Horas'), amount: L('Rémunération', 'Fee', 'Honorarios'), due: L('À payer avant', 'Pay by', 'Pagar antes de'),
      fields: [mny('hourly_rate', L('Taux horaire', 'Hourly rate', 'Tarifa por hora'))],
      statuses: [st('to_pay', L('À payer', 'To pay', 'Por pagar'), 'amber'), S.paid],
    }),
    education('certificates', 'ATT', L('Attestations et diplômes', 'Certificates', 'Certificados'), L('attestation', 'certificate', 'certificado'), {
      titleLabel: L('Apprenant', 'Learner', 'Alumno'),
      date: L('Date de délivrance', 'Issue date', 'Fecha de emisión'),
      fields: [txt('program', L('Formation', 'Programme', 'Programa')), txt('grade', L('Résultat ou mention', 'Result or grade', 'Resultado o calificación')), txt('number', L('N° d’attestation', 'Certificate no.', 'N.º de certificado'), { unique: true })],
      statuses: [st('requested', L('Demandée', 'Requested', 'Solicitado'), 'amber'), st('issued', L('Délivrée', 'Issued', 'Emitido'), 'green', true)],
    }),
  ],
  kpis: [
    kpi('enrolled', L('Apprenants inscrits', 'Learners enrolled', 'Alumnos matriculados'), 'enrollments', 'count', { status: ['enrolled'] }, { tone: 'good' }),
    kpi('pre', L('Pré-inscriptions à confirmer', 'Pre-registrations to confirm', 'Preinscripciones por confirmar'), 'enrollments', 'count', { status: ['pre'] }, { tone: 'warn' }),
    kpi('fees_due', L('Mensualités à encaisser', 'Fees to collect', 'Mensualidades por cobrar'), 'tuition', 'amount', 'open', { format: 'money', tone: 'warn' }),
    kpi('fees_late', L('Mensualités en retard', 'Overdue fees', 'Mensualidades vencidas'), 'tuition', 'amount', 'overdue', { format: 'money', tone: 'bad' }),
    kpi('sessions_run', L('Sessions en cours', 'Sessions running', 'Sesiones en curso'), 'sessions', 'count', { status: ['open', 'in_progress'] }, { tone: 'info' }),
    kpi('trainers_due', L('Vacations à payer', 'Trainer fees to pay', 'Honorarios por pagar'), 'trainers', 'amount', 'open', { format: 'money' }),
  ],
};
