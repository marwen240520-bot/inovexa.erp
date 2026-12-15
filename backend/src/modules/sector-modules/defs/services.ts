import { L, S, SectorPack, kpi, memo, mny, modules, nb, sel, st, txt } from '../sector-modules.types';

/** Services : services professionnels, immobilier, associations et ONG, logistique, autres activités. */

// ───────────────────────────── Services professionnels ─────────────────────────────
const services = modules('services');
export const SERVICES: SectorPack = {
  code: 'services',
  edition: L('Inovexa ERP Services', 'Inovexa ERP Professional Services', 'Inovexa ERP Servicios'),
  tagline: L('Pipeline commercial, missions, feuilles de temps et honoraires récurrents.', 'Sales pipeline, engagements, timesheets and recurring fees.', 'Pipeline comercial, encargos, partes de horas y honorarios recurrentes.'),
  chart: 'proposals',
  core: ['revenue_month', 'receivables', 'projects_active', 'clients'],
  modules: [
    services('proposals', 'PRO', L('Propositions commerciales', 'Proposals', 'Propuestas comerciales'), L('proposition', 'proposal', 'propuesta'), {
      titleLabel: L('Objet de la proposition', 'Proposal subject', 'Objeto de la propuesta'),
      party: L('Prospect', 'Prospect', 'Cliente potencial'), amount: L('Montant proposé', 'Proposed amount', 'Importe propuesto'), date: L('Envoyée le', 'Sent on', 'Enviada el'), due: L('Relance le', 'Follow up on', 'Seguimiento el'),
      fields: [nb('probability', L('Probabilité de gain (%)', 'Win probability (%)', 'Probabilidad de éxito (%)'), { min: 0, max: 100 }), sel('source', L('Origine', 'Source', 'Origen'), [['referral', L('Recommandation', 'Referral', 'Recomendación')], ['web', L('Site ou réseaux', 'Web or social', 'Web o redes')], ['event', L('Événement', 'Event', 'Evento')], ['other', L('Autre', 'Other', 'Otro')]])],
      statuses: [st('lead', L('Piste', 'Lead', 'Contacto'), 'gray'), st('qualified', L('Qualifiée', 'Qualified', 'Calificada'), 'blue'), st('sent', L('Proposition envoyée', 'Proposal sent', 'Propuesta enviada'), 'amber'), st('won', L('Gagnée', 'Won', 'Ganada'), 'green', true), st('lost', L('Perdue', 'Lost', 'Perdida'), 'red', true, true)],
    }),
    services('engagements', 'MIS', L('Missions et contrats', 'Engagements', 'Encargos y contratos'), L('mission', 'engagement', 'encargo'), {
      titleLabel: L('Mission', 'Engagement', 'Encargo'),
      party: L('Client', 'Client', 'Cliente'), amount: L('Honoraires', 'Fees', 'Honorarios'), quantity: L('Heures budgétées', 'Budgeted hours', 'Horas presupuestadas'), date: L('Début', 'Start', 'Inicio'), due: L('Livraison', 'Delivery', 'Entrega'),
      fields: [txt('lead', L('Responsable', 'Lead', 'Responsable')), nb('progress', L('Avancement (%)', 'Progress (%)', 'Avance (%)'), { min: 0, max: 100 })],
      statuses: [S.confirmed, S.inProgress, st('delivered', L('Livrée', 'Delivered', 'Entregado'), 'green', true), S.cancelled],
    }),
    services('timesheets', 'TPS', L('Feuilles de temps', 'Timesheets', 'Partes de horas'), L('feuille de temps', 'timesheet', 'parte de horas'), {
      titleLabel: L('Tâche', 'Task', 'Tarea'),
      party: L('Collaborateur', 'Team member', 'Colaborador'), quantity: L('Heures', 'Hours', 'Horas'), amount: L('Valeur facturable', 'Billable value', 'Valor facturable'), date: L('Date', 'Date', 'Fecha'),
      fields: [txt('engagement', L('Mission', 'Engagement', 'Encargo')), mny('rate', L('Taux horaire', 'Hourly rate', 'Tarifa por hora'))],
      statuses: [S.draft, S.submitted, S.approved, st('billed', L('Facturée', 'Billed', 'Facturado'), 'green', true)],
    }),
    services('retainers', 'FOR', L('Honoraires récurrents', 'Retainers', 'Igualas'), L('forfait mensuel', 'retainer', 'iguala'), {
      titleLabel: L('Forfait', 'Retainer', 'Iguala'),
      party: L('Client', 'Client', 'Cliente'), amount: L('Montant mensuel', 'Monthly amount', 'Importe mensual'), date: L('Début', 'Start', 'Inicio'), due: L('Prochaine facturation', 'Next invoice', 'Próxima factura'),
      fields: [txt('scope', L('Prestations incluses', 'Services included', 'Servicios incluidos'))],
      statuses: [S.active, S.onHold, S.ended],
    }),
  ],
  kpis: [
    kpi('pipeline', L('Pipeline en cours', 'Open pipeline', 'Pipeline abierto'), 'proposals', 'amount', 'open', { format: 'money', tone: 'info' }),
    kpi('proposals_won', L('Propositions gagnées', 'Proposals won', 'Propuestas ganadas'), 'proposals', 'amount', { status: ['won'] }, { format: 'money', tone: 'good' }),
    kpi('followups', L('Relances en retard', 'Overdue follow-ups', 'Seguimientos vencidos'), 'proposals', 'count', 'overdue', { tone: 'bad' }),
    kpi('missions_run', L('Missions en cours', 'Engagements running', 'Encargos en curso'), 'engagements', 'count', { status: ['confirmed', 'in_progress'] }, { tone: 'info' }),
    kpi('hours_unbilled', L('Heures à facturer', 'Hours to bill', 'Horas por facturar'), 'timesheets', 'quantity', { status: ['approved'] }, { tone: 'warn' }),
    kpi('retainer_mrr', L('Honoraires récurrents / mois', 'Recurring fees / month', 'Igualas / mes'), 'retainers', 'amount', { status: ['active'] }, { format: 'money', tone: 'good' }),
  ],
};

// ───────────────────────────── Immobilier (nouveau) ─────────────────────────────
const realestate = modules('realestate');
export const REALESTATE: SectorPack = {
  code: 'realestate',
  edition: L('Inovexa ERP Immobilier', 'Inovexa ERP Real Estate', 'Inovexa ERP Inmobiliaria'),
  tagline: L('Biens, prospects et visites, baux, loyers et mandats.', 'Properties, leads and viewings, leases, rent and mandates.', 'Inmuebles, contactos y visitas, contratos, alquileres y mandatos.'),
  chart: 'rent',
  core: ['revenue_month', 'receivables', 'clients', 'projects_active'],
  modules: [
    realestate('properties', 'BIE', L('Biens immobiliers', 'Properties', 'Inmuebles'), L('bien', 'property', 'inmueble'), {
      titleLabel: L('Désignation du bien', 'Property', 'Inmueble'),
      party: L('Propriétaire', 'Owner', 'Propietario'), amount: L('Prix ou loyer demandé', 'Asking price or rent', 'Precio o alquiler pedido'), quantity: L('Surface (m²)', 'Area (m²)', 'Superficie (m²)'),
      fields: [sel('kind', L('Type', 'Type', 'Tipo'), [['apartment', L('Appartement', 'Apartment', 'Apartamento')], ['house', L('Maison ou villa', 'House or villa', 'Casa o villa')], ['land', L('Terrain', 'Land', 'Terreno')], ['shop', L('Local commercial', 'Shop', 'Local comercial')], ['office', L('Bureau', 'Office', 'Oficina')]]), sel('offer', L('Opération', 'Offer', 'Operación'), [['sale', L('Vente', 'Sale', 'Venta')], ['rent', L('Location', 'Rent', 'Alquiler')]]), txt('address', L('Adresse', 'Address', 'Dirección')), txt('city', L('Ville', 'City', 'Ciudad')), nb('rooms', L('Pièces', 'Rooms', 'Habitaciones'))],
      statuses: [st('available', L('Disponible', 'Available', 'Disponible'), 'green'), st('reserved', L('Réservé', 'Reserved', 'Reservado'), 'amber'), st('closed_deal', L('Vendu ou loué', 'Sold or let', 'Vendido o alquilado'), 'gray', true), st('withdrawn', L('Retiré', 'Withdrawn', 'Retirado'), 'gray', true, true)],
    }),
    realestate('leads', 'PRS', L('Prospects et visites', 'Leads and viewings', 'Contactos y visitas'), L('prospect', 'lead', 'contacto'), {
      titleLabel: L('Recherche', 'Search', 'Búsqueda'),
      party: L('Prospect', 'Lead', 'Contacto'), amount: L('Budget', 'Budget', 'Presupuesto'), due: L('Prochaine visite', 'Next viewing', 'Próxima visita'),
      fields: [txt('phone', L('Téléphone', 'Phone', 'Teléfono')), txt('property_ref', L('Bien visité', 'Property viewed', 'Inmueble visitado')), sel('source', L('Origine', 'Source', 'Origen'), [['listing', L('Annonce', 'Listing', 'Anuncio')], ['referral', L('Recommandation', 'Referral', 'Recomendación')], ['social', L('Réseaux sociaux', 'Social media', 'Redes sociales')]])],
      statuses: [st('new', L('Nouveau', 'New', 'Nuevo'), 'amber'), st('viewing', L('Visite prévue', 'Viewing planned', 'Visita prevista'), 'blue'), st('negotiating', L('Négociation', 'Negotiating', 'Negociando'), 'blue'), st('won', L('Conclu', 'Closed', 'Cerrado'), 'green', true), st('lost', L('Perdu', 'Lost', 'Perdido'), 'red', true, true)],
    }),
    realestate('leases', 'BAI', L('Baux', 'Leases', 'Contratos de alquiler'), L('bail', 'lease', 'contrato'), {
      titleLabel: L('Bien loué', 'Property let', 'Inmueble alquilado'),
      party: L('Locataire', 'Tenant', 'Inquilino'), amount: L('Loyer mensuel', 'Monthly rent', 'Alquiler mensual'), date: L('Début', 'Start', 'Inicio'), due: L('Fin du bail', 'Lease end', 'Fin del contrato'),
      fields: [mny('deposit', L('Dépôt de garantie', 'Deposit', 'Fianza')), nb('indexation', L('Révision annuelle (%)', 'Annual increase (%)', 'Revisión anual (%)'), { min: 0, max: 100 })],
      statuses: [S.active, st('to_renew', L('À renouveler', 'To renew', 'Por renovar'), 'amber'), S.ended],
    }),
    realestate('rent', 'LOY', L('Loyers', 'Rent collection', 'Cobro de alquileres'), L('loyer', 'rent payment', 'alquiler'), {
      titleLabel: L('Période', 'Period', 'Periodo'),
      party: L('Locataire', 'Tenant', 'Inquilino'), amount: L('Montant dû', 'Amount due', 'Importe adeudado'), due: L('Échéance', 'Due date', 'Vencimiento'),
      fields: [txt('property', L('Bien', 'Property', 'Inmueble')), txt('receipt_no', L('N° de quittance', 'Receipt no.', 'N.º de recibo'), { unique: true }), sel('method', L('Mode de paiement', 'Payment method', 'Forma de pago'), [['cash', L('Espèces', 'Cash', 'Efectivo')], ['cheque', L('Chèque', 'Cheque', 'Cheque')], ['transfer', L('Virement', 'Transfer', 'Transferencia')]])],
      statuses: [st('due', L('À encaisser', 'Due', 'Pendiente'), 'amber'), S.paid],
    }),
    realestate('mandates', 'MAN', L('Mandats', 'Mandates', 'Mandatos'), L('mandat', 'mandate', 'mandato'), {
      titleLabel: L('Bien confié', 'Property entrusted', 'Inmueble encargado'),
      party: L('Mandant', 'Principal', 'Mandante'), amount: L('Prix mandaté', 'Mandated price', 'Precio del mandato'), date: L('Signé le', 'Signed on', 'Firmado el'), due: L('Expire le', 'Expires on', 'Caduca el'),
      fields: [nb('commission', L('Commission (%)', 'Commission (%)', 'Comisión (%)'), { min: 0, max: 100 }), sel('exclusive', L('Nature', 'Type', 'Tipo'), [['exclusive', L('Exclusif', 'Exclusive', 'Exclusivo')], ['simple', L('Simple', 'Non-exclusive', 'Simple')]])],
      statuses: [S.active, S.expired, st('executed', L('Réalisé', 'Completed', 'Realizado'), 'green', true)],
    }),
  ],
  kpis: [
    kpi('props_available', L('Biens disponibles', 'Properties available', 'Inmuebles disponibles'), 'properties', 'count', { status: ['available'] }, { tone: 'good' }),
    kpi('props_value', L('Valeur du portefeuille', 'Portfolio value', 'Valor de la cartera'), 'properties', 'amount', { status: ['available', 'reserved'] }, { format: 'money' }),
    kpi('leads_open', L('Prospects actifs', 'Active leads', 'Contactos activos'), 'leads', 'count', 'open', { tone: 'info' }),
    kpi('rent_due', L('Loyers à encaisser', 'Rent to collect', 'Alquileres por cobrar'), 'rent', 'amount', 'open', { format: 'money', tone: 'warn' }),
    kpi('rent_late', L('Loyers en retard', 'Overdue rent', 'Alquileres vencidos'), 'rent', 'amount', 'overdue', { format: 'money', tone: 'bad' }),
    kpi('leases_renew', L('Baux à renouveler', 'Leases to renew', 'Contratos por renovar'), 'leases', 'count', { status: ['to_renew'] }, { tone: 'warn' }),
  ],
};

// ───────────────────────────── Associations et ONG (nouveau) ─────────────────────────────
const nonprofit = modules('nonprofit');
export const NONPROFIT: SectorPack = {
  code: 'nonprofit',
  edition: L('Inovexa ERP Associations', 'Inovexa ERP Nonprofit', 'Inovexa ERP Asociaciones'),
  tagline: L('Adhérents, subventions, dons, activités et rapports aux bailleurs.', 'Members, grants, donations, activities and donor reports.', 'Socios, subvenciones, donaciones, actividades e informes a donantes.'),
  chart: 'grants',
  core: ['revenue_month', 'employees', 'projects_active', 'clients'],
  modules: [
    nonprofit('grants', 'SUB', L('Subventions et projets financés', 'Grants and funded projects', 'Subvenciones y proyectos financiados'), L('subvention', 'grant', 'subvención'), {
      titleLabel: L('Projet', 'Project', 'Proyecto'),
      party: L('Bailleur', 'Donor', 'Donante'), amount: L('Montant accordé', 'Amount awarded', 'Importe concedido'), date: L('Début', 'Start', 'Inicio'), due: L('Fin du projet', 'Project end', 'Fin del proyecto'),
      fields: [txt('call_ref', L('Référence de l’appel', 'Call reference', 'Referencia de la convocatoria')), mny('spent', L('Dépensé à ce jour', 'Spent to date', 'Gastado a la fecha')), txt('lead', L('Responsable du projet', 'Project lead', 'Responsable del proyecto'))],
      statuses: [S.draft, S.submitted, st('awarded', L('Accordée', 'Awarded', 'Concedida'), 'green'), st('implementation', L('En exécution', 'In implementation', 'En ejecución'), 'blue'), S.closed, S.rejected],
    }),
    nonprofit('donor_reports', 'RAP', L('Rapports aux bailleurs', 'Donor reports', 'Informes a donantes'), L('rapport', 'report', 'informe'), {
      titleLabel: L('Rapport', 'Report', 'Informe'),
      party: L('Bailleur', 'Donor', 'Donante'), due: L('À remettre avant', 'Due by', 'Entregar antes de'),
      fields: [txt('project', L('Projet', 'Project', 'Proyecto')), sel('kind', L('Type', 'Type', 'Tipo'), [['narrative', L('Narratif', 'Narrative', 'Narrativo')], ['financial', L('Financier', 'Financial', 'Financiero')], ['final', L('Final', 'Final', 'Final')]]), memo('notes_for_team', L('Éléments à fournir', 'Inputs needed', 'Elementos necesarios'))],
      statuses: [st('to_write', L('À rédiger', 'To write', 'Por redactar'), 'amber'), st('in_review', L('En relecture', 'In review', 'En revisión'), 'blue'), st('sent', L('Remis', 'Submitted', 'Entregado'), 'green', true)],
    }),
    nonprofit('donations', 'DON', L('Dons et cotisations de soutien', 'Donations and sponsorship', 'Donaciones y patrocinios'), L('don', 'donation', 'donación'), {
      titleLabel: L('Objet', 'Purpose', 'Objeto'),
      party: L('Donateur ou sponsor', 'Donor or sponsor', 'Donante o patrocinador'), amount: L('Montant', 'Amount', 'Importe'), date: L('Date', 'Date', 'Fecha'),
      fields: [sel('kind', L('Nature', 'Type', 'Tipo'), [['donation', L('Don', 'Donation', 'Donación')], ['sponsor', L('Parrainage', 'Sponsorship', 'Patrocinio')], ['in_kind', L('En nature', 'In kind', 'En especie')]]), sel('restricted', L('Affectation', 'Use', 'Destino'), [['free', L('Libre', 'Unrestricted', 'Libre')], ['project', L('Affecté à un projet', 'Restricted to a project', 'Asignado a un proyecto')]])],
      statuses: [st('pledged', L('Promis', 'Pledged', 'Prometido'), 'amber'), st('received', L('Reçu', 'Received', 'Recibido'), 'green', true)],
    }),
    nonprofit('activities', 'ACT', L('Activités et bénéficiaires', 'Activities and beneficiaries', 'Actividades y beneficiarios'), L('activité', 'activity', 'actividad'), {
      titleLabel: L('Activité', 'Activity', 'Actividad'),
      party: L('Animateur', 'Facilitator', 'Facilitador'), quantity: L('Bénéficiaires', 'Beneficiaries', 'Beneficiarios'), amount: L('Coût', 'Cost', 'Coste'), date: L('Date', 'Date', 'Fecha'),
      fields: [txt('project', L('Projet', 'Project', 'Proyecto')), txt('location', L('Lieu', 'Location', 'Lugar')), nb('women', L('Dont femmes', 'Of which women', 'De ellas mujeres')), nb('youth', L('Dont jeunes (moins de 30 ans)', 'Of which youth (under 30)', 'De ellos jóvenes (menores de 30)'))],
      statuses: [S.planned, S.done, S.cancelled],
    }),
    nonprofit('members', 'ADH', L('Adhérents et cotisations', 'Members and dues', 'Socios y cuotas'), L('adhérent', 'member', 'socio'), {
      titleLabel: L('Nom de l’adhérent', 'Member name', 'Nombre del socio'),
      amount: L('Cotisation', 'Dues', 'Cuota'), date: L('Adhésion', 'Joined', 'Alta'), due: L('Cotisation valable jusqu’au', 'Dues valid until', 'Cuota válida hasta'),
      fields: [sel('kind', L('Catégorie', 'Category', 'Categoría'), [['founding', L('Fondateur', 'Founding', 'Fundador')], ['active', L('Actif', 'Active', 'Activo')], ['honorary', L('Honoraire', 'Honorary', 'Honorario')], ['supporter', L('Sympathisant', 'Supporter', 'Simpatizante')]]), txt('phone', L('Téléphone', 'Phone', 'Teléfono')), txt('email', L('Email', 'Email', 'Correo'))],
      statuses: [S.active, st('to_renew', L('À renouveler', 'To renew', 'Por renovar'), 'amber'), st('lapsed', L('Non à jour', 'Lapsed', 'Caducado'), 'gray', true)],
    }),
  ],
  kpis: [
    kpi('grants_active', L('Subventions en exécution', 'Grants in implementation', 'Subvenciones en ejecución'), 'grants', 'amount', { status: ['awarded', 'implementation'] }, { format: 'money', tone: 'good' }),
    kpi('grants_pending', L('Candidatures en attente', 'Applications pending', 'Solicitudes pendientes'), 'grants', 'count', { status: ['submitted'] }, { tone: 'info' }),
    kpi('reports_due', L('Rapports à remettre', 'Reports due', 'Informes por entregar'), 'donor_reports', 'count', 'open', { tone: 'warn' }),
    kpi('reports_late', L('Rapports en retard', 'Overdue reports', 'Informes vencidos'), 'donor_reports', 'count', 'overdue', { tone: 'bad' }),
    kpi('beneficiaries', L('Bénéficiaires touchés', 'Beneficiaries reached', 'Beneficiarios alcanzados'), 'activities', 'quantity', { status: ['done'] }, { tone: 'good' }),
    kpi('members_active', L('Adhérents à jour', 'Members in good standing', 'Socios al día'), 'members', 'count', { status: ['active'] }),
    kpi('donations_month', L('Dons reçus du mois', 'Donations received this month', 'Donaciones recibidas del mes'), 'donations', 'amount', 'month', { format: 'money', tone: 'good', counted: ['received'] }),
  ],
};

// ───────────────────────────── Logistique et transport ─────────────────────────────
const logistics = modules('logistics');
export const LOGISTICS: SectorPack = {
  code: 'logistics',
  edition: L('Inovexa ERP Logistique', 'Inovexa ERP Logistics', 'Inovexa ERP Logística'),
  tagline: L('Parc de véhicules, tournées, carburant, litiges et dossiers de transit.', 'Fleet, rounds, fuel, claims and customs files.', 'Flota, rutas, combustible, reclamaciones y expedientes de tránsito.'),
  chart: 'rounds',
  core: ['shipments_active', 'revenue_month', 'receivables', 'stock_alerts'],
  modules: [
    logistics('fleet', 'VEH', L('Parc de véhicules', 'Fleet', 'Flota'), L('véhicule', 'vehicle', 'vehículo'), {
      titleLabel: L('Immatriculation', 'Plate number', 'Matrícula'),
      party: L('Chauffeur attitré', 'Assigned driver', 'Conductor asignado'), quantity: L('Charge utile (kg)', 'Payload (kg)', 'Carga útil (kg)'), due: L('Prochaine révision', 'Next service', 'Próxima revisión'),
      fields: [txt('make', L('Marque et modèle', 'Make and model', 'Marca y modelo')), nb('mileage', L('Kilométrage', 'Mileage', 'Kilometraje'))],
      statuses: [st('available', L('Disponible', 'Available', 'Disponible'), 'green'), st('on_mission', L('En mission', 'On mission', 'En misión'), 'blue'), st('maintenance', L('En maintenance', 'In maintenance', 'En mantenimiento'), 'amber'), st('retired', L('Réformé', 'Retired', 'Retirado'), 'gray', true)],
    }),
    logistics('rounds', 'TRN', L('Tournées et missions', 'Rounds and missions', 'Rutas y misiones'), L('tournée', 'round', 'ruta'), {
      titleLabel: L('Tournée', 'Round', 'Ruta'),
      party: L('Chauffeur', 'Driver', 'Conductor'), quantity: L('Colis', 'Parcels', 'Bultos'), amount: L('Chiffre de la tournée', 'Round revenue', 'Ingresos de la ruta'), date: L('Date', 'Date', 'Fecha'),
      fields: [txt('plate', L('Véhicule', 'Vehicle', 'Vehículo')), nb('km', L('Kilomètres', 'Kilometres', 'Kilómetros')), nb('stops', L('Arrêts', 'Stops', 'Paradas'))],
      statuses: [S.planned, st('on_route', L('En route', 'On route', 'En ruta'), 'blue'), st('completed', L('Terminée', 'Completed', 'Completada'), 'green', true), S.cancelled],
    }),
    logistics('fuel', 'CAR', L('Carburant et frais', 'Fuel and running costs', 'Combustible y gastos'), L('plein ou frais', 'fuel or cost entry', 'repostaje o gasto'), {
      titleLabel: L('Véhicule', 'Vehicle', 'Vehículo'),
      quantity: L('Litres', 'Litres', 'Litros'), amount: L('Montant', 'Amount', 'Importe'), date: L('Date', 'Date', 'Fecha'),
      fields: [nb('odometer', L('Compteur (km)', 'Odometer (km)', 'Cuentakilómetros (km)')), sel('kind', L('Nature', 'Type', 'Tipo'), [['fuel', L('Carburant', 'Fuel', 'Combustible')], ['toll', L('Péage', 'Toll', 'Peaje')], ['repair', L('Réparation', 'Repair', 'Reparación')], ['tyres', L('Pneus', 'Tyres', 'Neumáticos')]])],
      statuses: [st('recorded', L('Enregistré', 'Recorded', 'Registrado'), 'gray', true)],
    }),
    logistics('claims', 'LIT', L('Litiges et colis endommagés', 'Claims and damaged parcels', 'Reclamaciones y bultos dañados'), L('litige', 'claim', 'reclamación'), {
      titleLabel: L('Objet', 'Subject', 'Asunto'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Indemnité', 'Compensation', 'Indemnización'), date: L('Date', 'Date', 'Fecha'),
      fields: [txt('tracking', L('N° de suivi', 'Tracking no.', 'N.º de seguimiento')), sel('kind', L('Nature', 'Type', 'Tipo'), [['lost', L('Perdu', 'Lost', 'Perdido')], ['damaged', L('Endommagé', 'Damaged', 'Dañado')], ['late', L('En retard', 'Late', 'Retrasado')]])],
      statuses: [S.open, st('investigating', L('En enquête', 'Investigating', 'En investigación'), 'blue'), st('settled', L('Réglé', 'Settled', 'Resuelta'), 'green', true), S.rejected],
    }),
    logistics('customs', 'DOU', L('Dossiers de transit et douane', 'Customs files', 'Expedientes de aduana'), L('dossier de transit', 'customs file', 'expediente de aduana'), {
      titleLabel: L('Marchandise', 'Goods', 'Mercancía'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Valeur en douane', 'Customs value', 'Valor en aduana'), due: L('Échéance', 'Due date', 'Vencimiento'),
      fields: [txt('declaration', L('N° de déclaration', 'Declaration no.', 'N.º de declaración')), txt('port', L('Port ou frontière', 'Port or border', 'Puerto o frontera')), mny('duties', L('Droits et taxes', 'Duties and taxes', 'Derechos e impuestos'))],
      statuses: [st('preparing', L('En préparation', 'Preparing', 'En preparación'), 'gray'), st('filed', L('Déposé', 'Filed', 'Presentado'), 'blue'), st('cleared', L('Dédouané', 'Cleared', 'Despachado'), 'green', true), st('blocked', L('Bloqué', 'Held', 'Retenido'), 'red')],
    }),
  ],
  kpis: [
    kpi('fleet_mission', L('Véhicules en mission', 'Vehicles on mission', 'Vehículos en misión'), 'fleet', 'count', { status: ['on_mission'] }, { tone: 'info' }),
    kpi('fleet_service', L('Révisions à faire', 'Services due', 'Revisiones pendientes'), 'fleet', 'count', 'overdue', { tone: 'bad' }),
    kpi('rounds_open', L('Tournées ouvertes', 'Open rounds', 'Rutas abiertas'), 'rounds', 'count', 'open', { tone: 'info' }),
    kpi('rounds_month', L('Chiffre des tournées du mois', 'Round revenue this month', 'Ingresos de rutas del mes'), 'rounds', 'amount', 'month', { format: 'money', tone: 'good' }),
    kpi('fuel_month', L('Carburant et frais du mois', 'Fuel and costs this month', 'Combustible y gastos del mes'), 'fuel', 'amount', 'month', { format: 'money', tone: 'bad' }),
    kpi('claims_open', L('Litiges ouverts', 'Open claims', 'Reclamaciones abiertas'), 'claims', 'count', 'open', { tone: 'bad' }),
    kpi('customs_blocked', L('Dossiers bloqués en douane', 'Files held in customs', 'Expedientes retenidos'), 'customs', 'count', { status: ['blocked'] }, { tone: 'bad' }),
  ],
};

// ───────────────────────────── Autre activité ─────────────────────────────
const other = modules('other');
export const OTHER: SectorPack = {
  code: 'other',
  edition: L('Inovexa ERP Polyvalent', 'Inovexa ERP General', 'Inovexa ERP General'),
  tagline: L('Contrats, équipements et demandes : l’essentiel pour toute activité.', 'Contracts, assets and requests: the essentials for any business.', 'Contratos, equipos y solicitudes: lo esencial para cualquier actividad.'),
  chart: 'contracts',
  core: ['revenue_month', 'receivables', 'clients', 'products'],
  modules: [
    other('contracts', 'CTR', L('Contrats', 'Contracts', 'Contratos'), L('contrat', 'contract', 'contrato'), {
      titleLabel: L('Contrat', 'Contract', 'Contrato'),
      party: L('Partenaire', 'Counterparty', 'Contraparte'), amount: L('Montant', 'Amount', 'Importe'), date: L('Début', 'Start', 'Inicio'), due: L('Échéance', 'End or renewal', 'Vencimiento'),
      fields: [sel('direction', L('Sens', 'Direction', 'Sentido'), [['sales', L('Vente', 'Sales', 'Venta')], ['purchase', L('Achat', 'Purchase', 'Compra')], ['service', L('Prestation', 'Service', 'Servicio')]]), memo('terms', L('Conditions', 'Terms', 'Condiciones'))],
      statuses: [S.draft, S.active, st('to_renew', L('À renouveler', 'To renew', 'Por renovar'), 'amber'), S.ended],
    }),
    other('assets', 'ACT', L('Équipements et actifs', 'Assets', 'Equipos y activos'), L('équipement', 'asset', 'activo'), {
      titleLabel: L('Équipement', 'Asset', 'Activo'),
      party: L('Affecté à', 'Assigned to', 'Asignado a'), amount: L('Valeur', 'Value', 'Valor'), date: L('Acquisition', 'Acquired', 'Adquisición'), due: L('Prochaine vérification', 'Next check', 'Próxima revisión'),
      fields: [txt('serial', L('N° de série', 'Serial no.', 'N.º de serie'), { unique: true }), txt('location', L('Emplacement', 'Location', 'Ubicación'))],
      statuses: [S.active, st('in_repair', L('En réparation', 'In repair', 'En reparación'), 'amber'), st('disposed', L('Sorti de l’inventaire', 'Disposed', 'Dado de baja'), 'gray', true)],
    }),
    other('requests', 'DEM', L('Demandes et suivi', 'Requests and follow-up', 'Solicitudes y seguimiento'), L('demande', 'request', 'solicitud'), {
      titleLabel: L('Demande', 'Request', 'Solicitud'),
      party: L('Demandeur', 'Requester', 'Solicitante'), date: L('Date', 'Date', 'Fecha'), due: L('Échéance', 'Due date', 'Vencimiento'),
      fields: [sel('priority', L('Priorité', 'Priority', 'Prioridad'), [['low', L('Basse', 'Low', 'Baja')], ['normal', L('Normale', 'Normal', 'Normal')], ['high', L('Haute', 'High', 'Alta')]]), memo('details', L('Détails', 'Details', 'Detalles'))],
      statuses: [S.open, S.inProgress, S.closed],
    }),
  ],
  kpis: [
    kpi('contracts_active', L('Contrats actifs', 'Active contracts', 'Contratos activos'), 'contracts', 'count', { status: ['active'] }, { tone: 'good' }),
    kpi('contracts_value', L('Valeur des contrats', 'Contract value', 'Valor de los contratos'), 'contracts', 'amount', { status: ['active', 'to_renew'] }, { format: 'money' }),
    kpi('contracts_renew', L('Contrats à renouveler', 'Contracts to renew', 'Contratos por renovar'), 'contracts', 'count', { status: ['to_renew'] }, { tone: 'warn' }),
    kpi('assets_check', L('Vérifications en retard', 'Overdue checks', 'Revisiones vencidas'), 'assets', 'count', 'overdue', { tone: 'bad' }),
    kpi('requests_open', L('Demandes ouvertes', 'Open requests', 'Solicitudes abiertas'), 'requests', 'count', 'open', { tone: 'info' }),
  ],
};
