// lib/editionModules.ts
// GÉNÉRÉ par backend/scripts/docs/edition-modules.ts à partir des définitions réelles des secteurs. NE PAS MODIFIER À LA MAIN :
// relancez `npx ts-node -T scripts/docs/edition-modules.ts` dans backend/ après tout changement de secteur ou de module.
// Un test (sector-modules-editions.spec.ts) échoue si ce fichier n'est plus à jour.

export type EditionBadge = "invoice" | "stock" | "workflow" | "lines";
export interface EditionModule { key: string; label: { fr: string; en: string; es: string }; badges: EditionBadge[] }
export interface EditionCatalogEntry { name: { fr: string; en: string; es: string }; tagline: { fr: string; en: string; es: string }; modules: EditionModule[] }

export const EDITION_CATALOG: Record<string, EditionCatalogEntry> = {
  commerce: {
    name: { fr: "Inovexa ERP Commerce", en: "Inovexa ERP Retail", es: "Inovexa ERP Comercio" },
    tagline: { fr: "Caisse, rayons, fidélité et réassort au même endroit.", en: "Checkout, shelves, loyalty and replenishment in one place.", es: "Caja, estanterías, fidelidad y reposición en un solo lugar." },
    modules: [
      { key: "promotions", label: { fr: "Promotions et remises", en: "Promotions and discounts", es: "Promociones y descuentos" }, badges: [] },
      { key: "loyalty", label: { fr: "Fidélité clients", en: "Customer loyalty", es: "Fidelidad de clientes" }, badges: [] },
      { key: "returns", label: { fr: "Retours et échanges", en: "Returns and exchanges", es: "Devoluciones y cambios" }, badges: ["stock", "workflow"] },
      { key: "replenishment", label: { fr: "Réassort", en: "Replenishment", es: "Reposición" }, badges: ["stock"] },
      { key: "cash_audit", label: { fr: "Écarts de caisse", en: "Cash discrepancies", es: "Diferencias de caja" }, badges: [] },
    ],
  },
  wholesale: {
    name: { fr: "Inovexa ERP Gros et Distribution", en: "Inovexa ERP Wholesale", es: "Inovexa ERP Mayoristas" },
    tagline: { fr: "Tournées, tarifs revendeurs, encours et arrivages.", en: "Delivery rounds, reseller prices, credit exposure and arrivals.", es: "Rutas, tarifas de revendedor, riesgo de crédito y llegadas." },
    modules: [
      { key: "rounds", label: { fr: "Tournées de livraison", en: "Delivery rounds", es: "Rutas de reparto" }, badges: ["workflow"] },
      { key: "reseller_prices", label: { fr: "Tarifs revendeurs", en: "Reseller prices", es: "Tarifas de revendedor" }, badges: [] },
      { key: "credit_limits", label: { fr: "Encours et limites de crédit", en: "Credit limits", es: "Límites de crédito" }, badges: [] },
      { key: "arrivals", label: { fr: "Arrivages et import", en: "Arrivals and imports", es: "Llegadas e importación" }, badges: ["stock"] },
      { key: "rebates", label: { fr: "Remises de fin d’année", en: "Year-end rebates", es: "Rappels de fin de año" }, badges: ["workflow"] },
    ],
  },
  ecommerce: {
    name: { fr: "Inovexa ERP E-commerce", en: "Inovexa ERP E-commerce", es: "Inovexa ERP E-commerce" },
    tagline: { fr: "Commandes web et réseaux sociaux, paiement à la livraison, campagnes et retours.", en: "Web and social orders, cash on delivery, campaigns and returns.", es: "Pedidos web y redes sociales, contra reembolso, campañas y devoluciones." },
    modules: [
      { key: "web_orders", label: { fr: "Commandes en ligne", en: "Online orders", es: "Pedidos en línea" }, badges: ["invoice", "workflow"] },
      { key: "cod_collections", label: { fr: "Encaissements à la livraison", en: "Cash-on-delivery collections", es: "Cobros contra reembolso" }, badges: ["workflow"] },
      { key: "campaigns", label: { fr: "Campagnes et influenceurs", en: "Campaigns and influencers", es: "Campañas e influencers" }, badges: [] },
      { key: "returns", label: { fr: "Retours clients", en: "Customer returns", es: "Devoluciones" }, badges: ["workflow"] },
    ],
  },
  automotive: {
    name: { fr: "Inovexa ERP Automobile", en: "Inovexa ERP Automotive", es: "Inovexa ERP Automoción" },
    tagline: { fr: "Ordres de réparation, parc clients, pièces et garanties.", en: "Repair orders, customer vehicles, parts and warranties.", es: "Órdenes de reparación, vehículos de clientes, recambios y garantías." },
    modules: [
      { key: "repair_orders", label: { fr: "Ordres de réparation", en: "Repair orders", es: "Órdenes de reparación" }, badges: ["invoice", "workflow"] },
      { key: "vehicles", label: { fr: "Véhicules clients", en: "Customer vehicles", es: "Vehículos de clientes" }, badges: [] },
      { key: "parts_requests", label: { fr: "Demandes de pièces", en: "Parts requests", es: "Solicitudes de recambios" }, badges: ["stock"] },
      { key: "warranties", label: { fr: "Garanties et réclamations", en: "Warranties and claims", es: "Garantías y reclamaciones" }, badges: ["workflow"] },
    ],
  },
  manufacturing: {
    name: { fr: "Inovexa ERP Industrie", en: "Inovexa ERP Manufacturing", es: "Inovexa ERP Industria" },
    tagline: { fr: "Nomenclatures, ordres de fabrication, maintenance, qualité et besoins matières.", en: "Bills of materials, work orders, maintenance, quality and material needs.", es: "Listas de materiales, órdenes de fabricación, mantenimiento, calidad y necesidades de material." },
    modules: [
      { key: "bom", label: { fr: "Nomenclatures", en: "Bills of materials", es: "Listas de materiales" }, badges: ["lines"] },
      { key: "work_orders", label: { fr: "Ordres de fabrication", en: "Work orders", es: "Órdenes de fabricación" }, badges: ["stock", "workflow"] },
      { key: "maintenance", label: { fr: "Maintenance des machines", en: "Machine maintenance", es: "Mantenimiento de máquinas" }, badges: ["workflow"] },
      { key: "quality", label: { fr: "Contrôle qualité", en: "Quality control", es: "Control de calidad" }, badges: ["workflow"] },
      { key: "material_needs", label: { fr: "Besoins matières", en: "Material needs", es: "Necesidades de material" }, badges: ["stock", "workflow"] },
    ],
  },
  textile: {
    name: { fr: "Inovexa ERP Textile", en: "Inovexa ERP Textile", es: "Inovexa ERP Textil" },
    tagline: { fr: "Modèles, tissus, production, façonniers et contrôle qualité.", en: "Models, fabrics, production, subcontractors and quality.", es: "Modelos, tejidos, producción, maquila y calidad." },
    modules: [
      { key: "collections", label: { fr: "Collections et modèles", en: "Collections and models", es: "Colecciones y modelos" }, badges: ["lines"] },
      { key: "fabrics", label: { fr: "Tissus et fournitures", en: "Fabrics and trims", es: "Tejidos y avíos" }, badges: [] },
      { key: "production_orders", label: { fr: "Ordres de production", en: "Production orders", es: "Órdenes de producción" }, badges: ["invoice"] },
      { key: "subcontracting", label: { fr: "Façonniers", en: "Subcontractors", es: "Maquila" }, badges: [] },
      { key: "quality", label: { fr: "Contrôle qualité et seconds choix", en: "Quality and seconds", es: "Calidad y segundas" }, badges: [] },
    ],
  },
  agrifood: {
    name: { fr: "Inovexa ERP Agroalimentaire", en: "Inovexa ERP Agri-food", es: "Inovexa ERP Agroalimentario" },
    tagline: { fr: "Parcelles, récoltes, lots traçables, certifications et dossiers export.", en: "Plots, harvests, traceable batches, certifications and export files.", es: "Parcelas, cosechas, lotes trazables, certificaciones y expedientes de exportación." },
    modules: [
      { key: "plots", label: { fr: "Parcelles et campagnes", en: "Plots and seasons", es: "Parcelas y campañas" }, badges: [] },
      { key: "harvests", label: { fr: "Récoltes et apports", en: "Harvests and intake", es: "Cosechas y recepciones" }, badges: [] },
      { key: "batches", label: { fr: "Lots de transformation", en: "Processing batches", es: "Lotes de transformación" }, badges: [] },
      { key: "certifications", label: { fr: "Certifications et contrôles", en: "Certifications and audits", es: "Certificaciones y controles" }, badges: [] },
      { key: "export_files", label: { fr: "Dossiers export", en: "Export files", es: "Expedientes de exportación" }, badges: ["invoice"] },
    ],
  },
  construction: {
    name: { fr: "Inovexa ERP BTP", en: "Inovexa ERP Construction", es: "Inovexa ERP Construcción" },
    tagline: { fr: "Journal de chantier, situations de travaux, sous-traitants, matériel et sécurité.", en: "Site diary, progress claims, subcontractors, equipment and safety.", es: "Diario de obra, certificaciones, subcontratistas, equipos y seguridad." },
    modules: [
      { key: "site_diary", label: { fr: "Journal de chantier", en: "Site diary", es: "Diario de obra" }, badges: [] },
      { key: "progress_claims", label: { fr: "Situations de travaux", en: "Progress claims", es: "Certificaciones de obra" }, badges: ["invoice", "workflow"] },
      { key: "budgets", label: { fr: "Budgets de chantier", en: "Site budgets", es: "Presupuestos de obra" }, badges: [] },
      { key: "quantities", label: { fr: "Métrés et avancement", en: "Quantities and progress", es: "Mediciones" }, badges: [] },
      { key: "subcontractors", label: { fr: "Sous-traitants", en: "Subcontractors", es: "Subcontratistas" }, badges: ["workflow"] },
      { key: "equipment", label: { fr: "Matériel et engins", en: "Equipment and machinery", es: "Equipos y maquinaria" }, badges: [] },
      { key: "safety", label: { fr: "Sécurité (HSE)", en: "Health and safety", es: "Seguridad (HSE)" }, badges: [] },
    ],
  },
  energy: {
    name: { fr: "Inovexa ERP Énergie", en: "Inovexa ERP Energy", es: "Inovexa ERP Energía" },
    tagline: { fr: "Installations solaires, interventions, contrats de maintenance et dossiers de subvention.", en: "Solar installations, interventions, service contracts and subsidy files.", es: "Instalaciones solares, intervenciones, contratos de mantenimiento y expedientes de subvención." },
    modules: [
      { key: "installations", label: { fr: "Installations", en: "Installations", es: "Instalaciones" }, badges: ["workflow"] },
      { key: "interventions", label: { fr: "Interventions techniques", en: "Technical interventions", es: "Intervenciones técnicas" }, badges: ["invoice"] },
      { key: "service_contracts", label: { fr: "Contrats de maintenance", en: "Service contracts", es: "Contratos de mantenimiento" }, badges: ["invoice"] },
      { key: "meter_readings", label: { fr: "Relevés de compteurs", en: "Meter readings", es: "Lecturas de contadores" }, badges: [] },
      { key: "subsidies", label: { fr: "Dossiers de subvention", en: "Subsidy files", es: "Expedientes de subvención" }, badges: ["workflow"] },
    ],
  },
  healthcare: {
    name: { fr: "Inovexa ERP Santé", en: "Inovexa ERP Healthcare", es: "Inovexa ERP Salud" },
    tagline: { fr: "Tiers-payant, péremptions, chaîne du froid et équipements : la gestion, pas le dossier médical.", en: "Insurance claims, expiry dates, cold chain and equipment: administration, not medical records.", es: "Seguros, caducidades, cadena de frío y equipos: gestión, no historia clínica." },
    modules: [
      { key: "insurance_claims", label: { fr: "Tiers-payant et remboursements", en: "Insurance claims", es: "Reembolsos de seguros" }, badges: ["workflow"] },
      { key: "expiry_watch", label: { fr: "Péremptions et retours fournisseur", en: "Expiry and supplier returns", es: "Caducidades y devoluciones" }, badges: ["stock"] },
      { key: "cold_chain", label: { fr: "Chaîne du froid", en: "Cold chain", es: "Cadena de frío" }, badges: [] },
      { key: "equipment", label: { fr: "Équipements et étalonnage", en: "Equipment and calibration", es: "Equipos y calibración" }, badges: [] },
      { key: "wholesaler_orders", label: { fr: "Commandes répartiteur", en: "Wholesaler orders", es: "Pedidos a mayorista" }, badges: ["workflow"] },
    ],
  },
  beauty: {
    name: { fr: "Inovexa ERP Beauté", en: "Inovexa ERP Beauty", es: "Inovexa ERP Belleza" },
    tagline: { fr: "Prestations, abonnements, cartes cadeaux et commissions des praticiens.", en: "Services, memberships, gift cards and staff commissions.", es: "Servicios, abonos, tarjetas regalo y comisiones del personal." },
    modules: [
      { key: "service_menu", label: { fr: "Carte des prestations", en: "Service menu", es: "Carta de servicios" }, badges: [] },
      { key: "memberships", label: { fr: "Abonnements et forfaits", en: "Memberships and packages", es: "Abonos y paquetes" }, badges: [] },
      { key: "gift_cards", label: { fr: "Cartes cadeaux", en: "Gift cards", es: "Tarjetas regalo" }, badges: [] },
      { key: "commissions", label: { fr: "Commissions des praticiens", en: "Staff commissions", es: "Comisiones del personal" }, badges: ["workflow"] },
    ],
  },
  restaurant: {
    name: { fr: "Inovexa ERP Restauration", en: "Inovexa ERP Restaurant", es: "Inovexa ERP Restauración" },
    tagline: { fr: "Fiches techniques, pertes, réceptions HACCP, événements et hygiène.", en: "Recipes, waste, HACCP deliveries, events and hygiene.", es: "Escandallos, mermas, recepciones APPCC, eventos e higiene." },
    modules: [
      { key: "recipes", label: { fr: "Fiches techniques", en: "Recipes and costing", es: "Escandallos" }, badges: ["stock", "lines"] },
      { key: "waste", label: { fr: "Pertes et gaspillage", en: "Waste log", es: "Mermas" }, badges: ["stock"] },
      { key: "deliveries", label: { fr: "Réceptions de marchandises", en: "Goods received", es: "Recepción de mercancías" }, badges: ["workflow"] },
      { key: "events", label: { fr: "Banquets et événements", en: "Banquets and events", es: "Banquetes y eventos" }, badges: ["invoice"] },
      { key: "hygiene", label: { fr: "Contrôles d’hygiène", en: "Hygiene checks", es: "Controles de higiene" }, badges: [] },
    ],
  },
  hospitality: {
    name: { fr: "Inovexa ERP Hôtellerie", en: "Inovexa ERP Hospitality", es: "Inovexa ERP Hotelería" },
    tagline: { fr: "Réservations, chambres, agences, forfaits et demandes des clients.", en: "Bookings, rooms, travel agencies, packages and guest requests.", es: "Reservas, habitaciones, agencias, paquetes y solicitudes de huéspedes." },
    modules: [
      { key: "bookings", label: { fr: "Réservations", en: "Bookings", es: "Reservas" }, badges: ["invoice", "workflow"] },
      { key: "rooms", label: { fr: "Chambres et ménage", en: "Rooms and housekeeping", es: "Habitaciones y limpieza" }, badges: [] },
      { key: "agencies", label: { fr: "Agences et tour-opérateurs", en: "Travel agencies", es: "Agencias y turoperadores" }, badges: [] },
      { key: "packages", label: { fr: "Forfaits et excursions", en: "Packages and excursions", es: "Paquetes y excursiones" }, badges: [] },
      { key: "guest_requests", label: { fr: "Demandes et réclamations", en: "Guest requests and complaints", es: "Solicitudes y quejas" }, badges: [] },
    ],
  },
  education: {
    name: { fr: "Inovexa ERP Éducation", en: "Inovexa ERP Education", es: "Inovexa ERP Educación" },
    tagline: { fr: "Inscriptions, mensualités, sessions de formation, formateurs et attestations.", en: "Enrolments, monthly fees, training sessions, trainers and certificates.", es: "Matrículas, mensualidades, sesiones de formación, formadores y certificados." },
    modules: [
      { key: "enrollments", label: { fr: "Inscriptions", en: "Enrolments", es: "Matrículas" }, badges: ["workflow"] },
      { key: "tuition", label: { fr: "Mensualités", en: "Monthly fees", es: "Mensualidades" }, badges: ["invoice"] },
      { key: "sessions", label: { fr: "Sessions de formation", en: "Training sessions", es: "Sesiones de formación" }, badges: ["workflow"] },
      { key: "trainers", label: { fr: "Formateurs et vacations", en: "Trainers and fees", es: "Formadores y honorarios" }, badges: ["workflow"] },
      { key: "certificates", label: { fr: "Attestations et diplômes", en: "Certificates", es: "Certificados" }, badges: ["workflow"] },
    ],
  },
  services: {
    name: { fr: "Inovexa ERP Services", en: "Inovexa ERP Professional Services", es: "Inovexa ERP Servicios" },
    tagline: { fr: "Pipeline commercial, missions, feuilles de temps et honoraires récurrents.", en: "Sales pipeline, engagements, timesheets and recurring fees.", es: "Pipeline comercial, encargos, partes de horas y honorarios recurrentes." },
    modules: [
      { key: "proposals", label: { fr: "Propositions commerciales", en: "Proposals", es: "Propuestas comerciales" }, badges: ["workflow"] },
      { key: "engagements", label: { fr: "Missions et contrats", en: "Engagements", es: "Encargos y contratos" }, badges: ["invoice"] },
      { key: "timesheets", label: { fr: "Feuilles de temps", en: "Timesheets", es: "Partes de horas" }, badges: ["invoice"] },
      { key: "retainers", label: { fr: "Honoraires récurrents", en: "Retainers", es: "Igualas" }, badges: ["invoice"] },
    ],
  },
  realestate: {
    name: { fr: "Inovexa ERP Immobilier", en: "Inovexa ERP Real Estate", es: "Inovexa ERP Inmobiliaria" },
    tagline: { fr: "Biens, prospects et visites, baux, loyers et mandats.", en: "Properties, leads and viewings, leases, rent and mandates.", es: "Inmuebles, contactos y visitas, contratos, alquileres y mandatos." },
    modules: [
      { key: "properties", label: { fr: "Biens immobiliers", en: "Properties", es: "Inmuebles" }, badges: [] },
      { key: "leads", label: { fr: "Prospects et visites", en: "Leads and viewings", es: "Contactos y visitas" }, badges: [] },
      { key: "leases", label: { fr: "Baux", en: "Leases", es: "Contratos de alquiler" }, badges: ["workflow"] },
      { key: "rent", label: { fr: "Loyers", en: "Rent collection", es: "Cobro de alquileres" }, badges: ["invoice", "workflow"] },
      { key: "mandates", label: { fr: "Mandats", en: "Mandates", es: "Mandatos" }, badges: [] },
    ],
  },
  nonprofit: {
    name: { fr: "Inovexa ERP Associations", en: "Inovexa ERP Nonprofit", es: "Inovexa ERP Asociaciones" },
    tagline: { fr: "Adhérents, subventions, dons, activités et rapports aux bailleurs.", en: "Members, grants, donations, activities and donor reports.", es: "Socios, subvenciones, donaciones, actividades e informes a donantes." },
    modules: [
      { key: "grants", label: { fr: "Subventions et projets financés", en: "Grants and funded projects", es: "Subvenciones y proyectos financiados" }, badges: ["workflow"] },
      { key: "donor_reports", label: { fr: "Rapports aux bailleurs", en: "Donor reports", es: "Informes a donantes" }, badges: ["workflow"] },
      { key: "donations", label: { fr: "Dons et cotisations de soutien", en: "Donations and sponsorship", es: "Donaciones y patrocinios" }, badges: ["workflow"] },
      { key: "activities", label: { fr: "Activités et bénéficiaires", en: "Activities and beneficiaries", es: "Actividades y beneficiarios" }, badges: [] },
      { key: "members", label: { fr: "Adhérents et cotisations", en: "Members and dues", es: "Socios y cuotas" }, badges: [] },
    ],
  },
  logistics: {
    name: { fr: "Inovexa ERP Logistique", en: "Inovexa ERP Logistics", es: "Inovexa ERP Logística" },
    tagline: { fr: "Parc de véhicules, tournées, carburant, litiges et dossiers de transit.", en: "Fleet, rounds, fuel, claims and customs files.", es: "Flota, rutas, combustible, reclamaciones y expedientes de tránsito." },
    modules: [
      { key: "fleet", label: { fr: "Parc de véhicules", en: "Fleet", es: "Flota" }, badges: [] },
      { key: "rounds", label: { fr: "Tournées et missions", en: "Rounds and missions", es: "Rutas y misiones" }, badges: ["workflow"] },
      { key: "fuel", label: { fr: "Carburant et frais", en: "Fuel and running costs", es: "Combustible y gastos" }, badges: [] },
      { key: "claims", label: { fr: "Litiges et colis endommagés", en: "Claims and damaged parcels", es: "Reclamaciones y bultos dañados" }, badges: ["workflow"] },
      { key: "customs", label: { fr: "Dossiers de transit et douane", en: "Customs files", es: "Expedientes de aduana" }, badges: ["workflow"] },
    ],
  },
  other: {
    name: { fr: "Inovexa ERP Polyvalent", en: "Inovexa ERP General", es: "Inovexa ERP General" },
    tagline: { fr: "Contrats, équipements et demandes : l’essentiel pour toute activité.", en: "Contracts, assets and requests: the essentials for any business.", es: "Contratos, equipos y solicitudes: lo esencial para cualquier actividad." },
    modules: [
      { key: "contracts", label: { fr: "Contrats", en: "Contracts", es: "Contratos" }, badges: ["workflow"] },
      { key: "assets", label: { fr: "Équipements et actifs", en: "Assets", es: "Equipos y activos" }, badges: [] },
      { key: "requests", label: { fr: "Demandes et suivi", en: "Requests and follow-up", es: "Solicitudes y seguimiento" }, badges: [] },
    ],
  },
};
