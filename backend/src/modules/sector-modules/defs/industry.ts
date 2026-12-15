import { L, S, SectorPack, kpi, memo, mny, modules, nb, sel, st, txt } from '../sector-modules.types';

/** Production : industrie, textile, agroalimentaire, bâtiment, énergie. */

// ───────────────────────────── Industrie et fabrication ─────────────────────────────
const manufacturing = modules('manufacturing');
export const MANUFACTURING: SectorPack = {
  code: 'manufacturing',
  edition: L('Inovexa ERP Industrie', 'Inovexa ERP Manufacturing', 'Inovexa ERP Industria'),
  tagline: L('Nomenclatures, ordres de fabrication, maintenance, qualité et besoins matières.', 'Bills of materials, work orders, maintenance, quality and material needs.', 'Listas de materiales, órdenes de fabricación, mantenimiento, calidad y necesidades de material.'),
  chart: 'work_orders',
  core: ['revenue_month', 'stock_alerts', 'purchases_month', 'receivables'],
  modules: [
    manufacturing('bom', 'NOM', L('Nomenclatures', 'Bills of materials', 'Listas de materiales'), L('nomenclature', 'bill of materials', 'lista de materiales'), {
      titleLabel: L('Produit fini', 'Finished product', 'Producto terminado'),
      quantity: L('Quantité produite par lot', 'Output per batch', 'Producción por lote'), amount: L('Coût matières estimé', 'Estimated material cost', 'Coste de materiales estimado'),
      fields: [txt('version', L('Version', 'Version', 'Versión')), memo('components', L('Composants (un par ligne : matière × quantité)', 'Components (one per line: material × quantity)', 'Componentes (uno por línea: material × cantidad)')), nb('yield', L('Rendement attendu (%)', 'Expected yield (%)', 'Rendimiento esperado (%)'), { min: 0, max: 100 })],
      statuses: [S.draft, S.active, st('obsolete', L('Obsolète', 'Obsolete', 'Obsoleta'), 'gray', true)],
    }),
    manufacturing('work_orders', 'OF', L('Ordres de fabrication', 'Work orders', 'Órdenes de fabricación'), L('ordre de fabrication', 'work order', 'orden de fabricación'), {
      titleLabel: L('Produit à fabriquer', 'Product to make', 'Producto a fabricar'),
      party: L('Atelier ou ligne', 'Workshop or line', 'Taller o línea'), quantity: L('Quantité à produire', 'Quantity to produce', 'Cantidad a producir'), amount: L('Coût prévu', 'Planned cost', 'Coste previsto'),
      date: L('Début', 'Start', 'Inicio'), due: L('Fin prévue', 'Planned end', 'Fin prevista'),
      fields: [nb('produced', L('Quantité produite', 'Quantity produced', 'Cantidad producida')), nb('scrap', L('Rebuts', 'Scrap', 'Desechos')), mny('actual_cost', L('Coût réel des matières', 'Actual material cost', 'Coste real de materiales')), txt('bom_ref', L('Nomenclature', 'Bill of materials', 'Lista de materiales'))],
      statuses: [S.planned, st('released', L('Lancé', 'Released', 'Lanzada'), 'blue'), S.inProgress, S.done, S.cancelled],
    }),
    manufacturing('maintenance', 'MNT', L('Maintenance des machines', 'Machine maintenance', 'Mantenimiento de máquinas'), L('intervention', 'intervention', 'intervención'), {
      titleLabel: L('Machine', 'Machine', 'Máquina'),
      party: L('Technicien', 'Technician', 'Técnico'), amount: L('Coût', 'Cost', 'Coste'), due: L('Échéance', 'Due date', 'Vencimiento'),
      fields: [txt('machine_code', L('Code machine', 'Machine code', 'Código de máquina')), sel('type', L('Type', 'Type', 'Tipo'), [['preventive', L('Préventive', 'Preventive', 'Preventivo')], ['corrective', L('Corrective', 'Corrective', 'Correctivo')]]), nb('downtime', L('Arrêt (heures)', 'Downtime (hours)', 'Parada (horas)')), memo('work_done', L('Travaux réalisés', 'Work done', 'Trabajos realizados'))],
      statuses: [S.planned, S.inProgress, st('postponed', L('Reportée', 'Postponed', 'Aplazada'), 'amber'), S.done],
    }),
    manufacturing('quality', 'QUA', L('Contrôle qualité', 'Quality control', 'Control de calidad'), L('contrôle', 'inspection', 'inspección'), {
      titleLabel: L('Produit ou lot contrôlé', 'Product or batch inspected', 'Producto o lote controlado'),
      party: L('Contrôleur', 'Inspector', 'Inspector'), quantity: L('Taille du lot', 'Batch size', 'Tamaño del lote'), date: L('Date du contrôle', 'Inspection date', 'Fecha del control'),
      fields: [txt('batch', L('N° de lot', 'Batch no.', 'N.º de lote')), nb('defects', L('Défauts constatés', 'Defects found', 'Defectos encontrados')), memo('findings', L('Constats', 'Findings', 'Hallazgos'))],
      statuses: [st('to_check', L('À contrôler', 'To inspect', 'Por controlar'), 'amber'), st('passed', L('Conforme', 'Passed', 'Conforme'), 'green', true), st('failed', L('Non conforme', 'Failed', 'No conforme'), 'red', true), st('rework', L('À retravailler', 'Rework', 'Retrabajo'), 'blue')],
    }),
    manufacturing('material_needs', 'BES', L('Besoins matières', 'Material needs', 'Necesidades de material'), L('besoin matière', 'material need', 'necesidad de material'), {
      titleLabel: L('Matière première', 'Raw material', 'Materia prima'),
      party: L('Fournisseur proposé', 'Suggested supplier', 'Proveedor sugerido'), quantity: L('Quantité', 'Quantity', 'Cantidad'), amount: L('Coût estimé', 'Estimated cost', 'Coste estimado'), due: L('Nécessaire le', 'Needed by', 'Necesario el'),
      fields: [txt('work_order', L('Ordre de fabrication', 'Work order', 'Orden de fabricación')), sel('priority', L('Priorité', 'Priority', 'Prioridad'), [['normal', L('Normale', 'Normal', 'Normal')], ['urgent', L('Urgente', 'Urgent', 'Urgente')]])],
      statuses: [st('needed', L('À acheter', 'To buy', 'Por comprar'), 'amber'), S.ordered, S.received, S.cancelled],
    }),
  ],
  kpis: [
    kpi('of_running', L('Fabrications en cours', 'Work orders running', 'Fabricaciones en curso'), 'work_orders', 'count', { status: ['released', 'in_progress'] }, { tone: 'info' }),
    kpi('of_late', L('Fabrications en retard', 'Late work orders', 'Fabricaciones retrasadas'), 'work_orders', 'count', 'overdue', { tone: 'bad' }),
    kpi('of_qty', L('Quantité à produire', 'Quantity to produce', 'Cantidad a producir'), 'work_orders', 'quantity', 'open'),
    kpi('maint_open', L('Maintenances à faire', 'Maintenance to do', 'Mantenimientos pendientes'), 'maintenance', 'count', 'open', { tone: 'warn' }),
    kpi('maint_late', L('Maintenances en retard', 'Overdue maintenance', 'Mantenimientos vencidos'), 'maintenance', 'count', 'overdue', { tone: 'bad' }),
    kpi('qc_failed', L('Contrôles non conformes', 'Failed inspections', 'Controles no conformes'), 'quality', 'count', { status: ['failed', 'rework'] }, { tone: 'bad' }),
    kpi('needs_open', L('Besoins matières ouverts', 'Open material needs', 'Necesidades abiertas'), 'material_needs', 'amount', 'open', { format: 'money', tone: 'warn' }),
  ],
};

// ───────────────────────────── Textile et habillement ─────────────────────────────
const textile = modules('textile');
export const TEXTILE: SectorPack = {
  code: 'textile',
  edition: L('Inovexa ERP Textile', 'Inovexa ERP Textile', 'Inovexa ERP Textil'),
  tagline: L('Modèles, tissus, production, façonniers et contrôle qualité.', 'Models, fabrics, production, subcontractors and quality.', 'Modelos, tejidos, producción, maquila y calidad.'),
  chart: 'production_orders',
  core: ['revenue_month', 'stock_alerts', 'purchases_month', 'receivables'],
  modules: [
    textile('collections', 'MOD', L('Collections et modèles', 'Collections and models', 'Colecciones y modelos'), L('modèle', 'model', 'modelo'), {
      titleLabel: L('Modèle', 'Model', 'Modelo'),
      amount: L('Coût de revient', 'Cost price', 'Coste de producción'),
      fields: [txt('season', L('Saison', 'Season', 'Temporada')), mny('target_price', L('Prix de vente visé', 'Target selling price', 'Precio de venta objetivo')), memo('tech_sheet', L('Fiche technique', 'Tech sheet', 'Ficha técnica'))],
      statuses: [st('design', L('Création', 'Design', 'Diseño'), 'gray'), st('sampling', L('Échantillonnage', 'Sampling', 'Muestreo'), 'blue'), S.approved, st('discontinued', L('Arrêté', 'Discontinued', 'Descontinuado'), 'gray', true)],
    }),
    textile('fabrics', 'TIS', L('Tissus et fournitures', 'Fabrics and trims', 'Tejidos y avíos'), L('tissu', 'fabric', 'tejido'), {
      titleLabel: L('Tissu ou fourniture', 'Fabric or trim', 'Tejido o avío'),
      party: L('Fournisseur', 'Supplier', 'Proveedor'), quantity: L('Métrage', 'Length (m)', 'Metraje (m)'), amount: L('Montant', 'Amount', 'Importe'), due: L('Livraison prévue', 'Expected delivery', 'Entrega prevista'),
      fields: [txt('composition', L('Composition', 'Composition', 'Composición')), nb('width', L('Laize (cm)', 'Width (cm)', 'Ancho (cm)')), txt('color', L('Coloris', 'Colour', 'Color')), txt('lot', L('N° de lot', 'Lot no.', 'N.º de lote'))],
      statuses: [S.ordered, S.received, st('used', L('Consommé', 'Used', 'Consumido'), 'gray', true)],
    }),
    textile('production_orders', 'OPR', L('Ordres de production', 'Production orders', 'Órdenes de producción'), L('ordre de production', 'production order', 'orden de producción'), {
      titleLabel: L('Modèle', 'Model', 'Modelo'),
      party: L('Client ou marque', 'Customer or brand', 'Cliente o marca'), quantity: L('Pièces', 'Pieces', 'Piezas'), amount: L('Valeur de la commande', 'Order value', 'Valor del pedido'), due: L('Livraison', 'Delivery', 'Entrega'),
      fields: [txt('sizes', L('Tailles', 'Sizes', 'Tallas')), txt('color', L('Coloris', 'Colour', 'Color')), nb('cut', L('Pièces coupées', 'Pieces cut', 'Piezas cortadas')), nb('packed', L('Pièces emballées', 'Pieces packed', 'Piezas empaquetadas'))],
      statuses: [st('cutting', L('Coupe', 'Cutting', 'Corte'), 'gray'), st('sewing', L('Confection', 'Sewing', 'Confección'), 'blue'), st('finishing', L('Finition', 'Finishing', 'Acabado'), 'amber'), st('packed', L('Emballé', 'Packed', 'Empaquetado'), 'blue'), S.delivered, S.cancelled],
    }),
    textile('subcontracting', 'FAC', L('Façonniers', 'Subcontractors', 'Maquila'), L('envoi en façon', 'subcontract job', 'envío a maquila'), {
      titleLabel: L('Travail confié', 'Work sent out', 'Trabajo enviado'),
      party: L('Façonnier', 'Subcontractor', 'Maquilador'), quantity: L('Pièces envoyées', 'Pieces sent', 'Piezas enviadas'), amount: L('Prix de façon', 'Subcontract price', 'Precio de maquila'), date: L('Envoi', 'Sent on', 'Enviado el'), due: L('Retour prévu', 'Expected back', 'Regreso previsto'),
      fields: [sel('stage', L('Étape', 'Stage', 'Etapa'), [['cutting', L('Coupe', 'Cutting', 'Corte')], ['sewing', L('Confection', 'Sewing', 'Confección')], ['washing', L('Lavage', 'Washing', 'Lavado')], ['embroidery', L('Broderie', 'Embroidery', 'Bordado')]]), nb('returned', L('Pièces rendues', 'Pieces returned', 'Piezas devueltas'))],
      statuses: [S.shipped, S.inProgress, st('returned', L('Retourné', 'Returned', 'Devuelto'), 'green', true), st('disputed', L('Litige', 'Disputed', 'En disputa'), 'red')],
    }),
    textile('quality', 'QLT', L('Contrôle qualité et seconds choix', 'Quality and seconds', 'Calidad y segundas'), L('contrôle', 'inspection', 'control'), {
      titleLabel: L('Lot contrôlé', 'Batch inspected', 'Lote controlado'),
      party: L('Contrôleur', 'Inspector', 'Inspector'), quantity: L('Pièces contrôlées', 'Pieces inspected', 'Piezas controladas'), date: L('Date', 'Date', 'Fecha'),
      fields: [nb('defects', L('Pièces défectueuses', 'Defective pieces', 'Piezas defectuosas')), sel('defect_type', L('Défaut principal', 'Main defect', 'Defecto principal'), [['stitching', L('Couture', 'Stitching', 'Costura')], ['stain', L('Tache', 'Stain', 'Mancha')], ['size', L('Mesure', 'Measurement', 'Medida')], ['fabric', L('Tissu', 'Fabric', 'Tejido')]])],
      statuses: [st('to_check', L('À contrôler', 'To inspect', 'Por controlar'), 'amber'), st('passed', L('Conforme', 'Passed', 'Conforme'), 'green', true), st('seconds', L('Second choix', 'Seconds', 'Segunda'), 'gray', true), st('rework', L('À reprendre', 'Rework', 'Retrabajo'), 'blue')],
    }),
  ],
  kpis: [
    kpi('po_running', L('Productions en cours', 'Orders in production', 'Órdenes en producción'), 'production_orders', 'count', { status: ['cutting', 'sewing', 'finishing', 'packed'] }, { tone: 'info' }),
    kpi('po_pieces', L('Pièces en production', 'Pieces in production', 'Piezas en producción'), 'production_orders', 'quantity', 'open'),
    kpi('po_late', L('Livraisons en retard', 'Late deliveries', 'Entregas retrasadas'), 'production_orders', 'count', 'overdue', { tone: 'bad' }),
    kpi('sub_out', L('Pièces chez les façonniers', 'Pieces at subcontractors', 'Piezas en maquila'), 'subcontracting', 'quantity', 'open', { tone: 'warn' }),
    kpi('fabric_wait', L('Tissus attendus', 'Fabrics on order', 'Tejidos pendientes'), 'fabrics', 'count', { status: ['ordered'] }),
    kpi('qc_rework', L('Pièces à reprendre', 'Lots to rework', 'Lotes a reprocesar'), 'quality', 'count', { status: ['rework'] }, { tone: 'bad' }),
  ],
};

// ───────────────────────────── Agriculture et agroalimentaire ─────────────────────────────
const agrifood = modules('agrifood');
export const AGRIFOOD: SectorPack = {
  code: 'agrifood',
  edition: L('Inovexa ERP Agroalimentaire', 'Inovexa ERP Agri-food', 'Inovexa ERP Agroalimentario'),
  tagline: L('Parcelles, récoltes, lots traçables, certifications et dossiers export.', 'Plots, harvests, traceable batches, certifications and export files.', 'Parcelas, cosechas, lotes trazables, certificaciones y expedientes de exportación.'),
  chart: 'harvests',
  core: ['revenue_month', 'stock_alerts', 'lots_expiring', 'shipments_active'],
  modules: [
    agrifood('plots', 'PAR', L('Parcelles et campagnes', 'Plots and seasons', 'Parcelas y campañas'), L('parcelle', 'plot', 'parcela'), {
      titleLabel: L('Parcelle', 'Plot', 'Parcela'),
      party: L('Exploitant', 'Grower', 'Productor'), quantity: L('Surface (ha)', 'Area (ha)', 'Superficie (ha)'), amount: L('Budget de campagne', 'Season budget', 'Presupuesto de campaña'), date: L('Début de campagne', 'Season start', 'Inicio de campaña'),
      fields: [txt('crop', L('Culture', 'Crop', 'Cultivo')), txt('season', L('Campagne', 'Season', 'Campaña')), sel('irrigation', L('Irrigation', 'Irrigation', 'Riego'), [['rainfed', L('Pluvial', 'Rainfed', 'Secano')], ['drip', L('Goutte à goutte', 'Drip', 'Goteo')], ['sprinkler', L('Aspersion', 'Sprinkler', 'Aspersión')]])],
      statuses: [S.planned, st('growing', L('En culture', 'Growing', 'En cultivo'), 'blue'), st('harvested', L('Récoltée', 'Harvested', 'Cosechada'), 'green', true)],
    }),
    agrifood('harvests', 'REC', L('Récoltes et apports', 'Harvests and intake', 'Cosechas y recepciones'), L('apport', 'delivery', 'recepción'), {
      titleLabel: L('Produit', 'Product', 'Producto'),
      party: L('Agriculteur ou parcelle', 'Grower or plot', 'Productor o parcela'), quantity: L('Poids (kg)', 'Weight (kg)', 'Peso (kg)'), amount: L('Valeur', 'Value', 'Valor'), date: L('Date de réception', 'Intake date', 'Fecha de recepción'),
      fields: [txt('lot', L('N° de lot d’apport', 'Intake lot no.', 'N.º de lote de recepción')), txt('variety', L('Variété', 'Variety', 'Variedad')), sel('grade', L('Calibre ou qualité', 'Grade', 'Calidad'), [['extra', L('Extra', 'Extra', 'Extra')], ['first', L('Première', 'First', 'Primera')], ['second', L('Seconde', 'Second', 'Segunda')]]), nb('moisture', L('Humidité (%)', 'Moisture (%)', 'Humedad (%)'), { min: 0, max: 100 })],
      statuses: [S.received, st('processing', L('En transformation', 'In processing', 'En transformación'), 'blue'), st('stored', L('Stocké', 'Stored', 'Almacenado'), 'green', true)],
    }),
    agrifood('batches', 'LOT', L('Lots de transformation', 'Processing batches', 'Lotes de transformación'), L('lot', 'batch', 'lote'), {
      titleLabel: L('Produit fini', 'Finished product', 'Producto terminado'),
      quantity: L('Quantité entrée (kg)', 'Input quantity (kg)', 'Cantidad de entrada (kg)'), amount: L('Coût du lot', 'Batch cost', 'Coste del lote'), date: L('Date de production', 'Production date', 'Fecha de producción'), due: L('DLC / DLUO', 'Best before', 'Caducidad'),
      fields: [txt('lot_no', L('N° de lot', 'Batch no.', 'N.º de lote'), { required: true, unique: true }), nb('output', L('Quantité obtenue (kg)', 'Output (kg)', 'Cantidad obtenida (kg)')), txt('origin', L('Lots d’apport utilisés (séparés par des virgules)', 'Intake lots used (comma-separated)', 'Lotes de recepción usados (separados por comas)'))],
      statuses: [S.inProgress, st('packed', L('Conditionné', 'Packed', 'Envasado'), 'blue'), st('shipped', L('Expédié', 'Shipped', 'Enviado'), 'green', true)],
    }),
    agrifood('certifications', 'CER', L('Certifications et contrôles', 'Certifications and audits', 'Certificaciones y controles'), L('certification', 'certification', 'certificación'), {
      titleLabel: L('Certification ou contrôle', 'Certification or audit', 'Certificación o control'),
      party: L('Organisme', 'Body', 'Organismo'), amount: L('Coût', 'Cost', 'Coste'), date: L('Délivrée le', 'Issued on', 'Emitida el'), due: L('Expire le', 'Expires on', 'Caduca el'),
      fields: [sel('scheme', L('Référentiel', 'Scheme', 'Referencial'), [['bio', L('Bio', 'Organic', 'Ecológico')], ['iso22000', L('ISO 22000', 'ISO 22000', 'ISO 22000')], ['haccp', L('HACCP', 'HACCP', 'HACCP')], ['globalgap', L('GlobalG.A.P.', 'GlobalG.A.P.', 'GlobalG.A.P.')], ['other', L('Autre', 'Other', 'Otro')]]), txt('cert_no', L('N° de certificat', 'Certificate no.', 'N.º de certificado'))],
      statuses: [st('valid', L('Valide', 'Valid', 'Vigente'), 'green'), st('to_renew', L('À renouveler', 'To renew', 'Por renovar'), 'amber'), S.expired],
    }),
    agrifood('export_files', 'EXP', L('Dossiers export', 'Export files', 'Expedientes de exportación'), L('dossier export', 'export file', 'expediente de exportación'), {
      titleLabel: L('Marchandise', 'Goods', 'Mercancía'),
      party: L('Client à l’étranger', 'Foreign customer', 'Cliente en el extranjero'), amount: L('Valeur', 'Value', 'Valor'), quantity: L('Poids (kg)', 'Weight (kg)', 'Peso (kg)'), due: L('Départ prévu', 'Planned departure', 'Salida prevista'),
      fields: [txt('lots', L('Lots expédiés (séparés par des virgules)', 'Lots shipped (comma-separated)', 'Lotes enviados (separados por comas)')), sel('incoterm', L('Incoterm', 'Incoterm', 'Incoterm'), [['EXW', L('EXW', 'EXW', 'EXW')], ['FOB', L('FOB', 'FOB', 'FOB')], ['CIF', L('CIF', 'CIF', 'CIF')], ['DAP', L('DAP', 'DAP', 'DAP')]]), txt('destination', L('Destination', 'Destination', 'Destino')), txt('container', L('N° de conteneur', 'Container no.', 'N.º de contenedor')), memo('documents', L('Documents (phyto, EUR.1, facture…)', 'Documents (phyto, EUR.1, invoice…)', 'Documentos (fito, EUR.1, factura…)'))],
      statuses: [st('preparing', L('En préparation', 'Preparing', 'En preparación'), 'gray'), st('customs', L('En douane', 'In customs', 'En aduana'), 'amber'), S.shipped, S.delivered],
    }),
  ],
  kpis: [
    kpi('harvest_kg', L('Récolte du mois (kg)', 'Harvest this month (kg)', 'Cosecha del mes (kg)'), 'harvests', 'quantity', 'month', { tone: 'good' }),
    kpi('harvest_value', L('Valeur reçue ce mois', 'Value received this month', 'Valor recibido este mes'), 'harvests', 'amount', 'month', { format: 'money' }),
    kpi('batches_open', L('Lots en cours', 'Batches in progress', 'Lotes en curso'), 'batches', 'count', 'open', { tone: 'info' }),
    kpi('batches_expiring', L('Lots proches de la DLC', 'Batches near expiry', 'Lotes próximos a caducar'), 'batches', 'count', 'overdue', { tone: 'bad' }),
    kpi('cert_renew', L('Certifications à renouveler', 'Certifications to renew', 'Certificaciones por renovar'), 'certifications', 'count', { status: ['to_renew'] }, { tone: 'warn' }),
    kpi('export_open', L('Dossiers export ouverts', 'Open export files', 'Expedientes abiertos'), 'export_files', 'amount', 'open', { format: 'money', tone: 'info' }),
  ],
};

// ───────────────────────────── Construction et BTP ─────────────────────────────
const construction = modules('construction');
export const CONSTRUCTION: SectorPack = {
  code: 'construction',
  edition: L('Inovexa ERP BTP', 'Inovexa ERP Construction', 'Inovexa ERP Construcción'),
  tagline: L('Journal de chantier, situations de travaux, sous-traitants, matériel et sécurité.', 'Site diary, progress claims, subcontractors, equipment and safety.', 'Diario de obra, certificaciones, subcontratistas, equipos y seguridad.'),
  chart: 'progress_claims',
  core: ['revenue_month', 'projects_active', 'stock_alerts', 'receivables'],
  modules: [
    construction('site_diary', 'JRN', L('Journal de chantier', 'Site diary', 'Diario de obra'), L('rapport journalier', 'daily report', 'parte diario'), {
      titleLabel: L('Chantier', 'Site', 'Obra'),
      party: L('Chef de chantier', 'Site manager', 'Jefe de obra'), quantity: L('Ouvriers présents', 'Workers on site', 'Operarios en obra'), date: L('Date', 'Date', 'Fecha'),
      fields: [sel('weather', L('Météo', 'Weather', 'Clima'), [['good', L('Dégagé', 'Clear', 'Despejado')], ['rain', L('Pluie', 'Rain', 'Lluvia')], ['wind', L('Vent fort', 'Strong wind', 'Viento fuerte')], ['heat', L('Forte chaleur', 'Extreme heat', 'Calor extremo')]]), memo('work', L('Travaux réalisés', 'Work done', 'Trabajos realizados')), memo('issues', L('Problèmes rencontrés', 'Issues', 'Incidencias'))],
      statuses: [S.draft, st('validated', L('Validé', 'Validated', 'Validado'), 'green', true)],
    }),
    construction('progress_claims', 'SIT', L('Situations de travaux', 'Progress claims', 'Certificaciones de obra'), L('situation de travaux', 'progress claim', 'certificación de obra'), {
      titleLabel: L('Chantier', 'Site', 'Obra'),
      party: L('Maître d’ouvrage', 'Client', 'Promotor'), amount: L('Montant de la situation', 'Claim amount', 'Importe certificado'), date: L('Date', 'Date', 'Fecha'), due: L('Échéance de paiement', 'Payment due', 'Vencimiento de pago'),
      fields: [nb('number', L('N° de situation', 'Claim no.', 'N.º de certificación')), nb('progress', L('Avancement cumulé (%)', 'Cumulative progress (%)', 'Avance acumulado (%)'), { min: 0, max: 100 }), nb('retention', L('Retenue de garantie (%)', 'Retention (%)', 'Retención (%)'), { min: 0, max: 100 })],
      statuses: [S.draft, S.submitted, S.approved, st('invoiced', L('Facturée', 'Invoiced', 'Facturada'), 'blue'), S.paid],
    }),
    construction('budgets', 'BUD', L('Budgets de chantier', 'Site budgets', 'Presupuestos de obra'), L('ligne de budget', 'budget line', 'partida de presupuesto'), {
      titleLabel: L('Chantier', 'Site', 'Obra'),
      amount: L('Budget prévu (HT)', 'Planned budget (excl. tax)', 'Presupuesto previsto'), date: L('Date', 'Date', 'Fecha'),
      fields: [txt('lot', L('Lot ou poste', 'Work package', 'Capítulo'), { required: true })],
      statuses: [S.draft, S.approved, st('closed', L('Clos', 'Closed', 'Cerrado'), 'gray', true)],
    }),
    construction('quantities', 'MET', L('Métrés et avancement', 'Quantities and progress', 'Mediciones'), L('métré', 'measurement', 'medición'), {
      titleLabel: L('Poste', 'Item', 'Partida'),
      quantity: L('Quantité exécutée', 'Executed quantity', 'Cantidad ejecutada'), amount: L('Valeur exécutée (HT)', 'Executed value (excl. tax)', 'Valor ejecutado'), date: L('Date du relevé', 'Survey date', 'Fecha de medición'),
      fields: [txt('site', L('Chantier', 'Site', 'Obra'), { required: true }), txt('unit', L('Unité (m², m³, ml…)', 'Unit (m², m³…)', 'Unidad (m², m³…)')), mny('unit_price', L('Prix unitaire (HT)', 'Unit price (excl. tax)', 'Precio unitario')), nb('planned_quantity', L('Quantité prévue au marché', 'Contract quantity', 'Cantidad contratada'))],
      statuses: [S.draft, st('validated', L('Validé', 'Validated', 'Validado'), 'green', true)],
    }),
    construction('subcontractors', 'STR', L('Sous-traitants', 'Subcontractors', 'Subcontratistas'), L('situation de sous-traitant', 'subcontractor claim', 'certificación de subcontratista'), {
      titleLabel: L('Lot ou corps d’état', 'Package or trade', 'Paquete u oficio'),
      party: L('Sous-traitant', 'Subcontractor', 'Subcontratista'), amount: L('Montant', 'Amount', 'Importe'), due: L('Échéance', 'Due date', 'Vencimiento'),
      fields: [txt('site', L('Chantier', 'Site', 'Obra')), nb('progress', L('Avancement (%)', 'Progress (%)', 'Avance (%)'), { min: 0, max: 100 })],
      statuses: [S.submitted, S.approved, S.paid, S.rejected],
    }),
    construction('equipment', 'ENG', L('Matériel et engins', 'Equipment and machinery', 'Equipos y maquinaria'), L('engin', 'machine', 'máquina'), {
      titleLabel: L('Engin ou matériel', 'Machine or equipment', 'Máquina o equipo'),
      party: L('Chantier d’affectation', 'Assigned site', 'Obra asignada'), amount: L('Coût de location ou d’usage', 'Rental or usage cost', 'Coste de alquiler o uso'), quantity: L('Heures ou jours', 'Hours or days', 'Horas o días'), due: L('Retour prévu', 'Return date', 'Devolución prevista'),
      fields: [txt('plate', L('Immatriculation ou n° de série', 'Plate or serial no.', 'Matrícula o n.º de serie')), sel('ownership', L('Propriété', 'Ownership', 'Propiedad'), [['owned', L('Propre', 'Owned', 'Propio')], ['rented', L('Loué', 'Rented', 'Alquilado')]])],
      statuses: [st('available', L('Disponible', 'Available', 'Disponible'), 'green'), st('on_site', L('Sur chantier', 'On site', 'En obra'), 'blue'), st('maintenance', L('En maintenance', 'In maintenance', 'En mantenimiento'), 'amber'), st('returned', L('Rendu', 'Returned', 'Devuelto'), 'gray', true)],
    }),
    construction('safety', 'HSE', L('Sécurité (HSE)', 'Health and safety', 'Seguridad (HSE)'), L('événement sécurité', 'safety event', 'evento de seguridad'), {
      titleLabel: L('Constat', 'Observation', 'Observación'),
      party: L('Responsable', 'Responsible', 'Responsable'), date: L('Date', 'Date', 'Fecha'), due: L('Action avant le', 'Action by', 'Acción antes del'),
      fields: [txt('site', L('Chantier', 'Site', 'Obra')), sel('kind', L('Nature', 'Type', 'Tipo'), [['incident', L('Accident ou incident', 'Accident or incident', 'Accidente o incidente')], ['near_miss', L('Presqu’accident', 'Near miss', 'Casi accidente')], ['inspection', L('Inspection', 'Inspection', 'Inspección')]]), memo('action', L('Action corrective', 'Corrective action', 'Acción correctiva'))],
      statuses: [S.open, st('action_planned', L('Action planifiée', 'Action planned', 'Acción planificada'), 'blue'), S.closed],
    }),
  ],
  kpis: [
    kpi('claims_open', L('Situations à encaisser', 'Claims to collect', 'Certificaciones por cobrar'), 'progress_claims', 'amount', { status: ['submitted', 'approved', 'invoiced'] }, { format: 'money', tone: 'good' }),
    kpi('claims_late', L('Situations en retard', 'Overdue claims', 'Certificaciones vencidas'), 'progress_claims', 'count', 'overdue', { tone: 'bad' }),
    kpi('sub_due', L('Sous-traitants à payer', 'Subcontractors to pay', 'Subcontratistas por pagar'), 'subcontractors', 'amount', { status: ['approved'] }, { format: 'money', tone: 'warn' }),
    kpi('equip_site', L('Engins sur chantier', 'Machines on site', 'Máquinas en obra'), 'equipment', 'count', { status: ['on_site'] }, { tone: 'info' }),
    kpi('hse_open', L('Événements sécurité ouverts', 'Open safety events', 'Eventos de seguridad abiertos'), 'safety', 'count', 'open', { tone: 'bad' }),
    kpi('diary_month', L('Rapports du mois', 'Reports this month', 'Partes del mes'), 'site_diary', 'count', 'month'),
  ],
};

// ───────────────────────────── Énergie et services techniques ─────────────────────────────
const energy = modules('energy');
export const ENERGY: SectorPack = {
  code: 'energy',
  edition: L('Inovexa ERP Énergie', 'Inovexa ERP Energy', 'Inovexa ERP Energía'),
  tagline: L('Installations solaires, interventions, contrats de maintenance et dossiers de subvention.', 'Solar installations, interventions, service contracts and subsidy files.', 'Instalaciones solares, intervenciones, contratos de mantenimiento y expedientes de subvención.'),
  chart: 'installations',
  core: ['revenue_month', 'stock_alerts', 'receivables', 'projects_active'],
  modules: [
    energy('installations', 'INS', L('Installations', 'Installations', 'Instalaciones'), L('installation', 'installation', 'instalación'), {
      titleLabel: L('Site ou installation', 'Site or installation', 'Sitio o instalación'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Montant du contrat', 'Contract amount', 'Importe del contrato'), quantity: L('Puissance (kWc)', 'Capacity (kWp)', 'Potencia (kWp)'), date: L('Début des travaux', 'Works start', 'Inicio de obras'), due: L('Mise en service prévue', 'Planned commissioning', 'Puesta en marcha prevista'),
      fields: [sel('kind', L('Type', 'Type', 'Tipo'), [['pv', L('Photovoltaïque', 'Photovoltaic', 'Fotovoltaica')], ['water_heater', L('Chauffe-eau solaire', 'Solar water heater', 'Termo solar')], ['ev_charger', L('Borne de recharge', 'EV charger', 'Punto de recarga')], ['other', L('Autre', 'Other', 'Otro')]]), txt('address', L('Adresse du site', 'Site address', 'Dirección del sitio'))],
      statuses: [st('survey', L('Visite technique', 'Survey', 'Visita técnica'), 'gray'), st('quote', L('Devis', 'Quote', 'Presupuesto'), 'amber'), st('installing', L('En installation', 'Installing', 'En instalación'), 'blue'), st('commissioned', L('Mise en service', 'Commissioned', 'En servicio'), 'green', true), S.cancelled],
    }),
    energy('interventions', 'INT', L('Interventions techniques', 'Technical interventions', 'Intervenciones técnicas'), L('intervention', 'intervention', 'intervención'), {
      titleLabel: L('Objet', 'Subject', 'Asunto'),
      party: L('Technicien', 'Technician', 'Técnico'), amount: L('Montant facturé', 'Amount billed', 'Importe facturado'), date: L('Date', 'Date', 'Fecha'), due: L('À faire avant', 'Due by', 'Antes del'),
      fields: [txt('customer', L('Client', 'Customer', 'Cliente')), txt('site', L('Site', 'Site', 'Sitio')), memo('report', L('Compte rendu', 'Report', 'Informe'))],
      statuses: [S.planned, S.inProgress, S.done, S.cancelled],
    }),
    energy('service_contracts', 'CTR', L('Contrats de maintenance', 'Service contracts', 'Contratos de mantenimiento'), L('contrat', 'contract', 'contrato'), {
      titleLabel: L('Contrat', 'Contract', 'Contrato'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Redevance annuelle', 'Annual fee', 'Cuota anual'), date: L('Début', 'Start', 'Inicio'), due: L('Fin', 'End', 'Fin'),
      fields: [nb('visits', L('Visites par an', 'Visits per year', 'Visitas al año'))],
      statuses: [S.active, st('expiring', L('À renouveler', 'To renew', 'Por renovar'), 'amber'), S.ended],
    }),
    energy('meter_readings', 'REL', L('Relevés de compteurs', 'Meter readings', 'Lecturas de contadores'), L('relevé', 'reading', 'lectura'), {
      titleLabel: L('Compteur', 'Meter', 'Contador'),
      party: L('Client', 'Customer', 'Cliente'), quantity: L('Consommation (kWh)', 'Consumption (kWh)', 'Consumo (kWh)'), amount: L('Montant', 'Amount', 'Importe'), date: L('Date du relevé', 'Reading date', 'Fecha de lectura'),
      fields: [txt('meter_no', L('N° de compteur', 'Meter no.', 'N.º de contador')), nb('previous', L('Ancien index', 'Previous index', 'Índice anterior')), nb('current', L('Nouvel index', 'Current index', 'Índice actual'))],
      statuses: [st('recorded', L('Relevé', 'Recorded', 'Registrada'), 'blue'), st('billed', L('Facturé', 'Billed', 'Facturada'), 'green', true)],
    }),
    energy('subsidies', 'SUB', L('Dossiers de subvention', 'Subsidy files', 'Expedientes de subvención'), L('dossier de subvention', 'subsidy file', 'expediente de subvención'), {
      titleLabel: L('Dossier', 'File', 'Expediente'),
      party: L('Client', 'Customer', 'Cliente'), amount: L('Subvention attendue', 'Expected subsidy', 'Subvención esperada'), due: L('Échéance du dossier', 'File deadline', 'Plazo del expediente'),
      fields: [txt('programme', L('Programme', 'Programme', 'Programa')), txt('file_no', L('N° de dossier', 'File no.', 'N.º de expediente'))],
      statuses: [st('preparing', L('En préparation', 'Preparing', 'En preparación'), 'gray'), S.submitted, S.approved, S.paid, S.rejected],
    }),
  ],
  kpis: [
    kpi('inst_running', L('Installations en cours', 'Installations in progress', 'Instalaciones en curso'), 'installations', 'count', { status: ['survey', 'quote', 'installing'] }, { tone: 'info' }),
    kpi('inst_kw', L('Puissance en chantier (kWc)', 'Capacity in progress (kWp)', 'Potencia en curso (kWp)'), 'installations', 'quantity', 'open'),
    kpi('inst_value', L('Contrats en cours', 'Contracts in progress', 'Contratos en curso'), 'installations', 'amount', 'open', { format: 'money', tone: 'good' }),
    kpi('int_late', L('Interventions en retard', 'Late interventions', 'Intervenciones retrasadas'), 'interventions', 'count', 'overdue', { tone: 'bad' }),
    kpi('ctr_renew', L('Contrats à renouveler', 'Contracts to renew', 'Contratos por renovar'), 'service_contracts', 'count', { status: ['expiring'] }, { tone: 'warn' }),
    kpi('sub_wait', L('Subventions attendues', 'Subsidies expected', 'Subvenciones esperadas'), 'subsidies', 'amount', { status: ['submitted', 'approved'] }, { format: 'money', tone: 'good' }),
  ],
};
