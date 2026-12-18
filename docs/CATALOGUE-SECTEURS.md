# Catalogue des secteurs et de leurs modules

> Généré automatiquement depuis le code (`backend/scripts/docs/sector-catalogue.ts`) : 19 secteurs, 91 modules.
> Ne pas modifier à la main : relancer le script après un changement de définition.

Chaque module partage les mêmes règles : référence automatique, archivage (jamais de suppression), historique des changements, recherche, filtres statut et « en retard », notes libres, isolation par société. Les montants et quantités ne sont jamais négatifs (sauf mention), les échéances ne précèdent jamais la date, les statuts neutralisés (✖) ne comptent dans aucun total.

## Niveaux de maturité (lecture honnête)

- **Niveau 1** — suivi structuré : champs, statuts, échéances, archivage, historique, droits, indicateurs fiables, liens vers clients/fournisseurs/produits/employés. Ce n’est PAS un module ERP métier complet.
- **Niveau 2** — niveau 1 + workflow : seules les transitions du cycle réel sont permises (ordres de fabrication, réservations, situations de travaux, loyers, subventions…).
- **Niveau 3** — module métier avancé (lignes de détail, calculs, écritures de stock/facturation) : **réalisé pour les modules marqués « niveau 3 » ci-dessous** (Industrie, Hôtellerie, Immobilier, BTP, Restauration, plus les réceptions/retours/pertes qui mouvementent le stock et les modules facturables des autres secteurs) ; les autres modules restent aux niveaux 1 et 2. Prévu ensuite dans cet ordre : industrie (suite : besoins matières, qualité), hôtellerie (chambres, disponibilités), BTP (budgets, métrés, situations), immobilier (baux, échéanciers, quittances), restauration (recettes, coûts, stock).

## Sommaire

| Secteur | Édition | Modules |
|---|---|---|
| `commerce` | Inovexa ERP Commerce | Promotions et remises, Fidélité clients, Retours et échanges, Réassort, Écarts de caisse |
| `wholesale` | Inovexa ERP Gros et Distribution | Tournées de livraison, Tarifs revendeurs, Encours et limites de crédit, Arrivages et import, Remises de fin d’année |
| `ecommerce` | Inovexa ERP E-commerce | Commandes en ligne, Encaissements à la livraison, Campagnes et influenceurs, Retours clients |
| `automotive` | Inovexa ERP Automobile | Ordres de réparation, Véhicules clients, Demandes de pièces, Garanties et réclamations |
| `manufacturing` | Inovexa ERP Industrie | Nomenclatures, Ordres de fabrication, Maintenance des machines, Contrôle qualité, Besoins matières |
| `textile` | Inovexa ERP Textile | Collections et modèles, Tissus et fournitures, Ordres de production, Façonniers, Contrôle qualité et seconds choix |
| `agrifood` | Inovexa ERP Agroalimentaire | Parcelles et campagnes, Récoltes et apports, Lots de transformation, Certifications et contrôles, Dossiers export |
| `construction` | Inovexa ERP BTP | Journal de chantier, Situations de travaux, Budgets de chantier, Métrés et avancement, Sous-traitants, Matériel et engins, Sécurité (HSE) |
| `energy` | Inovexa ERP Énergie | Installations, Interventions techniques, Contrats de maintenance, Relevés de compteurs, Dossiers de subvention |
| `healthcare` | Inovexa ERP Santé | Tiers-payant et remboursements, Péremptions et retours fournisseur, Chaîne du froid, Équipements et étalonnage, Commandes répartiteur |
| `beauty` | Inovexa ERP Beauté | Carte des prestations, Abonnements et forfaits, Cartes cadeaux, Commissions des praticiens |
| `restaurant` | Inovexa ERP Restauration | Fiches techniques, Pertes et gaspillage, Réceptions de marchandises, Banquets et événements, Contrôles d’hygiène |
| `hospitality` | Inovexa ERP Hôtellerie | Réservations, Chambres et ménage, Agences et tour-opérateurs, Forfaits et excursions, Demandes et réclamations |
| `education` | Inovexa ERP Éducation | Inscriptions, Mensualités, Sessions de formation, Formateurs et vacations, Attestations et diplômes |
| `services` | Inovexa ERP Services | Propositions commerciales, Missions et contrats, Feuilles de temps, Honoraires récurrents |
| `realestate` | Inovexa ERP Immobilier | Biens immobiliers, Prospects et visites, Baux, Loyers, Mandats |
| `nonprofit` | Inovexa ERP Associations | Subventions et projets financés, Rapports aux bailleurs, Dons et cotisations de soutien, Activités et bénéficiaires, Adhérents et cotisations |
| `logistics` | Inovexa ERP Logistique | Parc de véhicules, Tournées et missions, Carburant et frais, Litiges et colis endommagés, Dossiers de transit et douane |
| `other` | Inovexa ERP Polyvalent | Contrats, Équipements et actifs, Demandes et suivi |

## Inovexa ERP Commerce

*Caisse, rayons, fidélité et réassort au même endroit.* — code secteur `commerce`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Promotions et remises → 2. Fidélité clients → 3. Retours et échanges → 4. Réassort → 5. Écarts de caisse

**Tableau de bord** : courbe sur « Réassort » (6 mois) et répartition par statut.

Indicateurs du secteur : Promotions actives — nombre · statuts active ; Clients fidélisés — nombre · statuts active ; Retours à traiter — nombre · non terminés ; Remboursé ce mois — montant · du mois (hors annulés) · seuls : refunded ; Réassort en cours — montant · non terminés ; Écarts à justifier — nombre · non terminés.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Ventes du mois, Produits sous le seuil d’alerte, Créances clients.

#### 1. Promotions et remises (`commerce.promotions`, réf. PRM-AAAA-0001)
Un enregistrement = un(e) **promotion**.
- **Colonnes communes** : Intitulé : Nom de la promotion · Date : Début · Échéance : Fin
- **Champs propres** :
  - Type (choix ; Pourcentage / Montant fixe / 2 achetés = 1 offert)
  - Valeur de la remise (nombre)
  - Produits ou rayon concerné (texte)
- **Statuts** : Planifié → Actif → Terminée ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : remise en pourcentage limitée à 100 % ; une promotion active a une valeur positive, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Promotions actives (nombre · statuts active)

#### 2. Fidélité clients (`commerce.loyalty`, réf. FID-AAAA-0001)
Un enregistrement = un(e) **carte de fidélité**.
- **Colonnes communes** : Intitulé : Titulaire · Tiers : Client · Quantité : Points · Montant : Total dépensé · Échéance : Expiration
- **Champs propres** :
  - N° de carte (texte ; unique)
  - Niveau (choix ; Bronze / Argent / Or)
- **Statuts** : Actif → Suspendue → Expiré ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients)
- **Droits** : données sensibles — Données personnelles (`sector_personal`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres), relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Clients fidélisés (nombre · statuts active)

#### 3. Retours et échanges (`commerce.returns`, réf. RET-AAAA-0001)
Un enregistrement = un(e) **retour**.
- **Colonnes communes** : Intitulé : Article retourné · Tiers : Client · Quantité : Quantité · Montant : Montant remboursé · Date : Date du retour
- **Champs propres** :
  - Motif (choix ; Défectueux / Mauvais article / Changement d’avis / Autre)
  - Solution (choix ; Remboursement / Échange / Avoir)
- **Statuts** : Demandé → Approuvé → Traité ✔ (final) → Refusé ✖ (neutralisé)
- **Workflow** (transitions permises) : Demandé → Approuvé / Refusé ; Approuvé → Traité / Refusé
- **Relations** : Client (fiche clients) ; Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : mouvement de stock unique (entrée, depuis : refunded), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Retours à traiter (nombre · non terminés) ; Remboursé ce mois (montant · du mois (hors annulés) · seuls : refunded)

#### 4. Réassort (`commerce.replenishment`, réf. REA-AAAA-0001)
Un enregistrement = un(e) **demande de réassort**.
- **Colonnes communes** : Intitulé : Produit à réassortir · Tiers : Fournisseur · Quantité : Quantité · Montant : Valeur estimée · Échéance : Date souhaitée
- **Champs propres** :
  - Rayon ou magasin (texte)
  - Priorité (choix ; Normale / Urgente)
- **Statuts** : À commander → Commandé → Reçu ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Fournisseur (fiche suppliers) ; Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : mouvement de stock unique (entrée, depuis : received), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Réassort en cours (montant · non terminés)

#### 5. Écarts de caisse (`commerce.cash_audit`, réf. CAI-AAAA-0001)
Un enregistrement = un(e) **clôture de caisse**.
- **Colonnes communes** : Intitulé : Caisse ou caissier · Montant : Écart (peut être négatif) · Date : Date
- **Champs propres** :
  - Montant théorique (montant)
  - Montant compté (montant)
  - Explication (texte long)
- **Statuts** : À justifier → Justifié ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : écart = compté − attendu, calculé par le serveur ; un écart non nul ne se justifie qu’avec une explication. 
- **Indicateurs alimentés** : Écarts à justifier (nombre · non terminés)

## Inovexa ERP Gros et Distribution

*Tournées, tarifs revendeurs, encours et arrivages.* — code secteur `wholesale`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Tournées de livraison → 2. Tarifs revendeurs → 3. Encours et limites de crédit → 4. Arrivages et import → 5. Remises de fin d’année

**Tableau de bord** : courbe sur « Tournées de livraison » (6 mois) et répartition par statut.

Indicateurs du secteur : Tournées en cours — nombre · non terminés ; Valeur en transit — montant · non terminés ; Clients bloqués — nombre · statuts blocked ; Limites à réviser — nombre · statuts under_review ; Arrivages attendus — nombre · non terminés ; Remises à payer — montant · non terminés.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Créances clients, Produits sous le seuil d’alerte, Achats du mois.

#### 1. Tournées de livraison (`wholesale.rounds`, réf. TRN-AAAA-0001)
Un enregistrement = un(e) **tournée**.
- **Colonnes communes** : Intitulé : Tournée · Tiers : Chauffeur · Quantité : Colis · Montant : Valeur transportée · Date : Date
- **Champs propres** :
  - Véhicule (texte)
  - Zone (texte)
  - Nombre d’arrêts (nombre)
- **Statuts** : Planifié → Chargée → En route → Livré ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** (transitions permises) : Planifié → Chargée / Annulé ; Chargée → En route / Planifié / Annulé ; En route → Livré / Annulé
- **Relations** : Employé (fiche employees)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Tournées en cours (nombre · non terminés) ; Valeur en transit (montant · non terminés)

#### 2. Tarifs revendeurs (`wholesale.reseller_prices`, réf. TAR-AAAA-0001)
Un enregistrement = un(e) **contrat de prix**.
- **Colonnes communes** : Intitulé : Intitulé du contrat · Tiers : Revendeur · Date : Valable du · Échéance : Valable jusqu’au
- **Champs propres** :
  - Palier (choix ; A / B / C)
  - Remise (%) (nombre ; 0–100)
  - Volume minimum (nombre)
- **Statuts** : Brouillon → Actif → Expiré ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients) ; Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres), relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.

#### 3. Encours et limites de crédit (`wholesale.credit_limits`, réf. ENC-AAAA-0001)
Un enregistrement = un(e) **limite de crédit**.
- **Colonnes communes** : Intitulé : Dossier · Tiers : Client · Montant : Limite accordée · Échéance : À réviser le
- **Champs propres** :
  - Encours actuel (montant)
  - Risque (choix ; Faible / Moyen / Élevé)
- **Statuts** : Approuvé → À réviser → Bloqué
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients)
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : encours supérieur à la limite accordée : le dossier passe automatiquement « À réviser », relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Clients bloqués (nombre · statuts blocked) ; Limites à réviser (nombre · statuts under_review)

#### 4. Arrivages et import (`wholesale.arrivals`, réf. ARR-AAAA-0001)
Un enregistrement = un(e) **arrivage**.
- **Colonnes communes** : Intitulé : Marchandise · Tiers : Fournisseur · Quantité : Colis · Montant : Valeur · Échéance : Arrivée prévue
- **Champs propres** :
  - Unités par colis (nombre)
  - N° de conteneur (texte)
  - Port (texte)
  - Douane (choix ; En attente / Dédouané)
- **Statuts** : Attendu → Au port → En douane → Reçu ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Fournisseur (fiche suppliers) ; Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : conversion des colis en unités (colis × unités par colis) et entrée en stock au coût unitaire, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Arrivages attendus (nombre · non terminés)

#### 5. Remises de fin d’année (`wholesale.rebates`, réf. RFA-AAAA-0001)
Un enregistrement = un(e) **remise de fin d’année**.
- **Colonnes communes** : Intitulé : Objet · Tiers : Client · Montant : Remise · Échéance : À régler avant
- **Champs propres** :
  - Chiffre d’affaires de l’année (montant)
  - Taux (%) (nombre ; 0–100)
- **Statuts** : À calculer → Approuvé → Payé ✔ (final)
- **Workflow** (transitions permises) : À calculer → Approuvé ; Approuvé → Payé / À calculer
- **Relations** : Client (fiche clients)
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : remise = chiffre d’affaires × taux, calculée par le serveur ; une remise approuvée ou payée est positive, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Remises à payer (montant · non terminés)

## Inovexa ERP E-commerce

*Commandes web et réseaux sociaux, paiement à la livraison, campagnes et retours.* — code secteur `ecommerce`, 4 modules.

**Étapes du métier (ordre conseillé)** : 1. Commandes en ligne → 2. Encaissements à la livraison → 3. Campagnes et influenceurs → 4. Retours clients

**Tableau de bord** : courbe sur « Commandes en ligne » (6 mois) et répartition par statut.

Indicateurs du secteur : Commandes à préparer — nombre · statuts new, packed ; Commandes du mois — nombre · du mois (hors annulés) ; Chiffre web du mois — montant · du mois (hors annulés) ; À récupérer des transporteurs — montant · non terminés ; Budget campagnes en cours — montant · non terminés ; Retours à traiter — nombre · non terminés.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Produits sous le seuil d’alerte, Livraisons en cours, Clients.

#### 1. Commandes en ligne (`ecommerce.web_orders`, réf. WEB-AAAA-0001)
Un enregistrement = un(e) **commande en ligne**.
- **Colonnes communes** : Intitulé : Articles commandés · Tiers : Client · Quantité : Articles · Montant : Total · Date : Date de commande
- **Champs propres** :
  - Canal (choix ; Site web / Facebook / Instagram / TikTok / Marketplace)
  - Paiement (choix ; À la livraison / Carte / Virement)
  - Ville (texte)
  - N° de suivi (texte)
- **Statuts** : Nouvelle → Préparée → Expédié → Livré ✔ (final) → Retournée ✖ (neutralisé) → Annulé ✖ (neutralisé)
- **Workflow** (transitions permises) : Nouvelle → Préparée / Annulé ; Préparée → Expédié / Annulé ; Expédié → Livré / Retournée ; Livré → Retournée
- **Relations** : Client (fiche clients) ; Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : facturation en brouillon (depuis : shipped, delivered), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Commandes à préparer (nombre · statuts new, packed) ; Commandes du mois (nombre · du mois (hors annulés)) ; Chiffre web du mois (montant · du mois (hors annulés))

#### 2. Encaissements à la livraison (`ecommerce.cod_collections`, réf. COD-AAAA-0001)
Un enregistrement = un(e) **encaissement**.
- **Colonnes communes** : Intitulé : Bordereau · Tiers : Transporteur · Quantité : Colis · Montant : Montant à reverser · Échéance : Reversement attendu
- **Champs propres** :
  - Réf. d’envoi (texte)
- **Statuts** : À encaisser → Encaissé → Reversé ✔ (final) → Litige
- **Workflow** (transitions permises) : À encaisser → Encaissé / Litige ; Encaissé → Reversé / Litige ; Litige → Encaissé / Reversé
- **Relations** : aucune
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : À récupérer des transporteurs (montant · non terminés)

#### 3. Campagnes et influenceurs (`ecommerce.campaigns`, réf. CMP-AAAA-0001)
Un enregistrement = un(e) **campagne**.
- **Colonnes communes** : Intitulé : Campagne · Tiers : Influenceur ou agence · Montant : Budget · Date : Début · Échéance : Fin
- **Champs propres** :
  - Canal (choix ; Facebook / Instagram / TikTok / Google)
  - Ventes générées (montant)
- **Statuts** : Planifié → En ligne → Terminé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Budget campagnes en cours (montant · non terminés)

#### 4. Retours clients (`ecommerce.returns`, réf. RTN-AAAA-0001)
Un enregistrement = un(e) **retour**.
- **Colonnes communes** : Intitulé : Article · Tiers : Client · Montant : Remboursement · Date : Date
- **Champs propres** :
  - Commande d’origine (texte)
  - Motif (choix ; Taille ou modèle / Défectueux / Non conforme / Autre)
- **Statuts** : Demandé → Reçu → Remboursé ✔ (final) → Refusé ✖ (neutralisé)
- **Workflow** (transitions permises) : Demandé → Reçu / Refusé ; Reçu → Remboursé / Refusé
- **Relations** : Client (fiche clients) ; Produit (fiche products) ; parent : Commandes en ligne
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Retours à traiter (nombre · non terminés)

## Inovexa ERP Automobile

*Ordres de réparation, parc clients, pièces et garanties.* — code secteur `automotive`, 4 modules.

**Étapes du métier (ordre conseillé)** : 1. Ordres de réparation → 2. Véhicules clients → 3. Demandes de pièces → 4. Garanties et réclamations

**Tableau de bord** : courbe sur « Ordres de réparation » (6 mois) et répartition par statut.

Indicateurs du secteur : Véhicules à l’atelier — nombre · statuts approved, in_repair ; Prêts à livrer — nombre · statuts ready ; Livraisons en retard — nombre · en retard ; Réparations acceptées du mois — montant · du mois (hors annulés) · seuls : approved, in_repair, ready, delivered ; Pièces en attente — nombre · non terminés ; Réclamations ouvertes — nombre · non terminés.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Produits sous le seuil d’alerte, Rendez-vous aujourd’hui, Créances clients.

#### 1. Ordres de réparation (`automotive.repair_orders`, réf. OR-AAAA-0001)
Un enregistrement = un(e) **ordre de réparation**.
- **Colonnes communes** : Intitulé : Intervention · Tiers : Client · Montant : Montant du devis · Date : Entrée · Échéance : Livraison prévue
- **Champs propres** :
  - Immatriculation (texte ; obligatoire)
  - Véhicule (texte)
  - Kilométrage (nombre)
  - Diagnostic (texte long)
- **Statuts** : Devis → Approuvé → En réparation → Prêt → Livré ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** (transitions permises) : Devis → Approuvé / Annulé ; Approuvé → En réparation / Annulé ; En réparation → Prêt / Annulé ; Prêt → Livré
- **Relations** : Client (fiche clients) ; Employé (fiche employees)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : facturation en brouillon (depuis : approved, in_repair, ready, delivered), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Véhicules à l’atelier (nombre · statuts approved, in_repair) ; Prêts à livrer (nombre · statuts ready) ; Livraisons en retard (nombre · en retard) ; Réparations acceptées du mois (montant · du mois (hors annulés) · seuls : approved, in_repair, ready, delivered)

#### 2. Véhicules clients (`automotive.vehicles`, réf. VEH-AAAA-0001)
Un enregistrement = un(e) **véhicule**.
- **Colonnes communes** : Intitulé : Immatriculation · Tiers : Propriétaire · Quantité : Kilométrage · Échéance : Prochaine révision
- **Champs propres** :
  - Marque (texte)
  - Modèle (texte)
  - Année (nombre)
  - N° de châssis (texte ; unique)
- **Statuts** : Actif → Inactif ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients)
- **Droits** : données sensibles — Données personnelles (`sector_personal`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres), relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.

#### 3. Demandes de pièces (`automotive.parts_requests`, réf. PCE-AAAA-0001)
Un enregistrement = un(e) **demande de pièce**.
- **Colonnes communes** : Intitulé : Pièce · Tiers : Fournisseur · Quantité : Quantité · Montant : Prix d’achat · Échéance : Attendue le
- **Champs propres** :
  - Référence (texte)
  - Véhicule concerné (texte)
- **Statuts** : Demandée → Commandé → Arrivée → Montée ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Fournisseur (fiche suppliers) ; Produit (fiche products) ; parent : Ordres de réparation
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : mouvement de stock unique (sortie, depuis : mounted), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Pièces en attente (nombre · non terminés)

#### 4. Garanties et réclamations (`automotive.warranties`, réf. GAR-AAAA-0001)
Un enregistrement = un(e) **réclamation**.
- **Colonnes communes** : Intitulé : Objet de la réclamation · Tiers : Client · Montant : Coût pour l’atelier · Date : Date
- **Champs propres** :
  - Ordre de réparation lié (texte)
  - Détails (texte long)
- **Statuts** : Ouvert → Approuvé → Refusée ✖ (neutralisé) → Clôturé ✔ (final)
- **Workflow** (transitions permises) : Ouvert → Approuvé / Refusée ; Approuvé → Clôturé
- **Relations** : Client (fiche clients) ; parent : Ordres de réparation
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Réclamations ouvertes (nombre · non terminés)

## Inovexa ERP Industrie

*Nomenclatures, ordres de fabrication, maintenance, qualité et besoins matières.* — code secteur `manufacturing`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Nomenclatures → 2. Ordres de fabrication → 3. Maintenance des machines → 4. Contrôle qualité → 5. Besoins matières

**Tableau de bord** : courbe sur « Ordres de fabrication » (6 mois) et répartition par statut.

Indicateurs du secteur : Fabrications en cours — nombre · statuts released, in_progress ; Fabrications en retard — nombre · en retard ; Quantité à produire — quantité · non terminés ; Maintenances à faire — nombre · non terminés ; Maintenances en retard — nombre · en retard ; Contrôles non conformes — nombre · statuts failed, rework ; Besoins matières ouverts — montant · non terminés.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Produits sous le seuil d’alerte, Achats du mois, Créances clients.

#### 1. Nomenclatures (`manufacturing.bom`, réf. NOM-AAAA-0001)
Un enregistrement = un(e) **nomenclature**.
- **Colonnes communes** : Intitulé : Produit fini · Quantité : Quantité produite par lot · Montant : Coût matières estimé
- **Champs propres** :
  - Version (texte)
  - Composants (un par ligne : matière × quantité) (texte long)
  - Rendement attendu (%) (nombre ; 0–100)
- **Statuts** : Brouillon → Actif → Obsolète ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : composants (produits du stock × quantités) et coût estimé recalculé, relié au cœur de l’ERP. 

#### 2. Ordres de fabrication (`manufacturing.work_orders`, réf. OF-AAAA-0001)
Un enregistrement = un(e) **ordre de fabrication**.
- **Colonnes communes** : Intitulé : Produit à fabriquer · Tiers : Atelier ou ligne · Quantité : Quantité à produire · Montant : Coût prévu · Date : Début · Échéance : Fin prévue
- **Champs propres** :
  - Quantité produite (nombre)
  - Rebuts (nombre)
  - Coût réel des matières (montant)
  - Nomenclature (texte)
- **Statuts** : Planifié → Lancé → En cours → Terminé ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** (transitions permises) : Planifié → Lancé / Annulé ; Lancé → En cours / Planifié / Annulé ; En cours → Terminé / Annulé
- **Relations** : Produit (fiche products) ; Employé (fiche employees) ; parent : Nomenclatures
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : terminer = sortie des matières, entrée du produit fini au coût de revient, une seule fois (tout ou rien), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Fabrications en cours (nombre · statuts released, in_progress) ; Fabrications en retard (nombre · en retard) ; Quantité à produire (quantité · non terminés)

#### 3. Maintenance des machines (`manufacturing.maintenance`, réf. MNT-AAAA-0001)
Un enregistrement = un(e) **intervention**.
- **Colonnes communes** : Intitulé : Machine · Tiers : Technicien · Montant : Coût · Échéance : Échéance
- **Champs propres** :
  - Code machine (texte)
  - Type (choix ; Préventive / Corrective)
  - Arrêt (heures) (nombre)
  - Travaux réalisés (texte long)
- **Statuts** : Planifié → En cours → Reportée → Terminé ✔ (final)
- **Workflow** (transitions permises) : Planifié → En cours / Reportée ; En cours → Terminé / Reportée ; Reportée → Planifié / En cours
- **Relations** : Employé (fiche employees)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Maintenances à faire (nombre · non terminés) ; Maintenances en retard (nombre · en retard)

#### 4. Contrôle qualité (`manufacturing.quality`, réf. QUA-AAAA-0001)
Un enregistrement = un(e) **contrôle**.
- **Colonnes communes** : Intitulé : Produit ou lot contrôlé · Tiers : Contrôleur · Quantité : Taille du lot · Date : Date du contrôle
- **Champs propres** :
  - N° de lot (texte)
  - Défauts constatés (nombre)
  - Constats (texte long)
- **Statuts** : À contrôler → Conforme ✔ (final) → Non conforme ✔ (final) → À retravailler
- **Workflow** (transitions permises) : À contrôler → Conforme / Non conforme ; Non conforme → À retravailler ; À retravailler → À contrôler
- **Relations** : Employé (fiche employees) ; Produit (fiche products) ; parent : Ordres de fabrication
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Contrôles non conformes (nombre · statuts failed, rework)

#### 5. Besoins matières (`manufacturing.material_needs`, réf. BES-AAAA-0001)
Un enregistrement = un(e) **besoin matière**.
- **Colonnes communes** : Intitulé : Matière première · Tiers : Fournisseur proposé · Quantité : Quantité · Montant : Coût estimé · Échéance : Nécessaire le
- **Champs propres** :
  - Ordre de fabrication (texte)
  - Priorité (choix ; Normale / Urgente)
- **Statuts** : À acheter → Commandé → Reçu ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** (transitions permises) : À acheter → Commandé / Annulé ; Commandé → Reçu / Annulé
- **Relations** : Fournisseur (fiche suppliers) ; Produit (fiche products) ; parent : Ordres de fabrication
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : mouvement de stock unique (entrée, depuis : received), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Besoins matières ouverts (montant · non terminés)

## Inovexa ERP Textile

*Modèles, tissus, production, façonniers et contrôle qualité.* — code secteur `textile`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Collections et modèles → 2. Tissus et fournitures → 3. Ordres de production → 4. Façonniers → 5. Contrôle qualité et seconds choix

**Tableau de bord** : courbe sur « Ordres de production » (6 mois) et répartition par statut.

Indicateurs du secteur : Productions en cours — nombre · statuts cutting, sewing, finishing, packed ; Pièces en production — quantité · non terminés ; Livraisons en retard — nombre · en retard ; Pièces chez les façonniers — quantité · non terminés ; Tissus attendus — nombre · statuts ordered ; Pièces à reprendre — nombre · statuts rework.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Produits sous le seuil d’alerte, Achats du mois, Créances clients.

#### 1. Collections et modèles (`textile.collections`, réf. MOD-AAAA-0001)
Un enregistrement = un(e) **modèle**.
- **Colonnes communes** : Intitulé : Modèle · Montant : Coût de revient
- **Champs propres** :
  - Saison (texte)
  - Prix de vente visé (montant)
  - Fiche technique (texte long)
- **Statuts** : Création → Échantillonnage → Approuvé → Arrêté ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : nomenclature du modèle (tissus et fournitures × quantités) et coût de revient, relié au cœur de l’ERP. 

#### 2. Tissus et fournitures (`textile.fabrics`, réf. TIS-AAAA-0001)
Un enregistrement = un(e) **tissu**.
- **Colonnes communes** : Intitulé : Tissu ou fourniture · Tiers : Fournisseur · Quantité : Métrage · Montant : Montant · Échéance : Livraison prévue
- **Champs propres** :
  - Composition (texte)
  - Laize (cm) (nombre)
  - Coloris (texte)
  - N° de lot (texte)
- **Statuts** : Commandé → Reçu ✔ (final) → Consommé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Fournisseur (fiche suppliers) ; Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres), relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Tissus attendus (nombre · statuts ordered)

#### 3. Ordres de production (`textile.production_orders`, réf. OPR-AAAA-0001)
Un enregistrement = un(e) **ordre de production**.
- **Colonnes communes** : Intitulé : Modèle · Tiers : Client ou marque · Quantité : Pièces · Montant : Valeur de la commande · Échéance : Livraison
- **Champs propres** :
  - Tailles (texte)
  - Coloris (texte)
  - Pièces coupées (nombre)
  - Pièces emballées (nombre)
- **Statuts** : Coupe → Confection → Finition → Emballé → Livré ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients) ; Produit (fiche products) ; parent : Collections et modèles
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : besoins matières = nomenclature du modèle × pièces, avec stock disponible et manque, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Productions en cours (nombre · statuts cutting, sewing, finishing, packed) ; Pièces en production (quantité · non terminés) ; Livraisons en retard (nombre · en retard)

#### 4. Façonniers (`textile.subcontracting`, réf. FAC-AAAA-0001)
Un enregistrement = un(e) **envoi en façon**.
- **Colonnes communes** : Intitulé : Travail confié · Tiers : Façonnier · Quantité : Pièces envoyées · Montant : Prix de façon · Date : Envoi · Échéance : Retour prévu
- **Champs propres** :
  - Étape (choix ; Coupe / Confection / Lavage / Broderie)
  - Pièces rendues (nombre)
- **Statuts** : Expédié → En cours → Retourné ✔ (final) → Litige
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : pièces rendues ≤ pièces envoyées ; un retour se saisit avec le nombre de pièces rendues. 
- **Indicateurs alimentés** : Pièces chez les façonniers (quantité · non terminés)

#### 5. Contrôle qualité et seconds choix (`textile.quality`, réf. QLT-AAAA-0001)
Un enregistrement = un(e) **contrôle**.
- **Colonnes communes** : Intitulé : Lot contrôlé · Tiers : Contrôleur · Quantité : Pièces contrôlées · Date : Date
- **Champs propres** :
  - Pièces défectueuses (nombre)
  - Défaut principal (choix ; Couture / Tache / Mesure / Tissu)
- **Statuts** : À contrôler → Conforme ✔ (final) → Second choix ✔ (final) → À reprendre
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Employé (fiche employees) ; parent : Ordres de production
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : pièces défectueuses ≤ pièces contrôlées ; un contrôle avec des défauts n’est jamais classé conforme, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Pièces à reprendre (nombre · statuts rework)

## Inovexa ERP Agroalimentaire

*Parcelles, récoltes, lots traçables, certifications et dossiers export.* — code secteur `agrifood`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Parcelles et campagnes → 2. Récoltes et apports → 3. Lots de transformation → 4. Certifications et contrôles → 5. Dossiers export

**Tableau de bord** : courbe sur « Récoltes et apports » (6 mois) et répartition par statut.

Indicateurs du secteur : Récolte du mois (kg) — quantité · du mois (hors annulés) ; Valeur reçue ce mois — montant · du mois (hors annulés) ; Lots en cours — nombre · non terminés ; Lots proches de la DLC — nombre · en retard ; Certifications à renouveler — nombre · statuts to_renew ; Dossiers export ouverts — montant · non terminés.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Produits sous le seuil d’alerte, Lots qui périment sous 30 jours, Livraisons en cours.

#### 1. Parcelles et campagnes (`agrifood.plots`, réf. PAR-AAAA-0001)
Un enregistrement = un(e) **parcelle**.
- **Colonnes communes** : Intitulé : Parcelle · Tiers : Exploitant · Quantité : Surface (ha) · Montant : Budget de campagne · Date : Début de campagne
- **Champs propres** :
  - Culture (texte)
  - Campagne (texte)
  - Irrigation (choix ; Pluvial / Goutte à goutte / Aspersion)
- **Statuts** : Planifié → En culture → Récoltée ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.

#### 2. Récoltes et apports (`agrifood.harvests`, réf. REC-AAAA-0001)
Un enregistrement = un(e) **apport**.
- **Colonnes communes** : Intitulé : Produit · Tiers : Agriculteur ou parcelle · Quantité : Poids (kg) · Montant : Valeur · Date : Date de réception
- **Champs propres** :
  - N° de lot d’apport (texte)
  - Variété (texte)
  - Calibre ou qualité (choix ; Extra / Première / Seconde)
  - Humidité (%) (nombre ; 0–100)
- **Statuts** : Reçu ✔ (final) → En transformation → Stocké ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : numéro de lot d’apport, base de la traçabilité. 
- **Indicateurs alimentés** : Récolte du mois (kg) (quantité · du mois (hors annulés)) ; Valeur reçue ce mois (montant · du mois (hors annulés))

#### 3. Lots de transformation (`agrifood.batches`, réf. LOT-AAAA-0001)
Un enregistrement = un(e) **lot**.
- **Colonnes communes** : Intitulé : Produit fini · Quantité : Quantité entrée (kg) · Montant : Coût du lot · Date : Date de production · Échéance : DLC / DLUO
- **Champs propres** :
  - N° de lot (texte ; obligatoire ; unique)
  - Quantité obtenue (kg) (nombre)
  - Lots d’apport utilisés (séparés par des virgules) (texte)
- **Statuts** : En cours → Conditionné → Expédié ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : traçabilité d’un lot dans les deux sens (apports → lot fabriqué → expéditions), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Lots en cours (nombre · non terminés) ; Lots proches de la DLC (nombre · en retard)

#### 4. Certifications et contrôles (`agrifood.certifications`, réf. CER-AAAA-0001)
Un enregistrement = un(e) **certification**.
- **Colonnes communes** : Intitulé : Certification ou contrôle · Tiers : Organisme · Montant : Coût · Date : Délivrée le · Échéance : Expire le
- **Champs propres** :
  - Référentiel (choix ; Bio / ISO 22000 / HACCP / GlobalG.A.P. / Autre)
  - N° de certificat (texte)
- **Statuts** : Valide → À renouveler → Expiré ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Certifications à renouveler (nombre · statuts to_renew)

#### 5. Dossiers export (`agrifood.export_files`, réf. EXP-AAAA-0001)
Un enregistrement = un(e) **dossier export**.
- **Colonnes communes** : Intitulé : Marchandise · Tiers : Client à l’étranger · Quantité : Poids (kg) · Montant : Valeur · Échéance : Départ prévu
- **Champs propres** :
  - Lots expédiés (séparés par des virgules) (texte)
  - Incoterm (choix ; EXW / FOB / CIF / DAP)
  - Destination (texte)
  - N° de conteneur (texte)
  - Documents (phyto, EUR.1, facture…) (texte long)
- **Statuts** : En préparation → En douane → Expédié → Livré ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : lots expédiés, rattachés à la traçabilité, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Dossiers export ouverts (montant · non terminés)

## Inovexa ERP BTP

*Journal de chantier, situations de travaux, sous-traitants, matériel et sécurité.* — code secteur `construction`, 7 modules.

**Étapes du métier (ordre conseillé)** : 1. Journal de chantier → 2. Situations de travaux → 3. Budgets de chantier → 4. Métrés et avancement → 5. Sous-traitants → 6. Matériel et engins → 7. Sécurité (HSE)

**Tableau de bord** : courbe sur « Situations de travaux » (6 mois) et répartition par statut.

Indicateurs du secteur : Situations à encaisser — montant · statuts submitted, approved, invoiced ; Situations en retard — nombre · en retard ; Sous-traitants à payer — montant · statuts approved ; Engins sur chantier — nombre · statuts on_site ; Événements sécurité ouverts — nombre · non terminés ; Rapports du mois — nombre · du mois (hors annulés).

Indicateurs du socle ERP : Chiffre d’affaires du mois, Projets actifs, Produits sous le seuil d’alerte, Créances clients.

#### 1. Journal de chantier (`construction.site_diary`, réf. JRN-AAAA-0001)
Un enregistrement = un(e) **rapport journalier**.
- **Colonnes communes** : Intitulé : Chantier · Tiers : Chef de chantier · Quantité : Ouvriers présents · Date : Date
- **Champs propres** :
  - Météo (choix ; Dégagé / Pluie / Vent fort / Forte chaleur)
  - Travaux réalisés (texte long)
  - Problèmes rencontrés (texte long)
- **Statuts** : Brouillon → Validé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Employé (fiche employees)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres), relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Rapports du mois (nombre · du mois (hors annulés))

#### 2. Situations de travaux (`construction.progress_claims`, réf. SIT-AAAA-0001)
Un enregistrement = un(e) **situation de travaux**.
- **Colonnes communes** : Intitulé : Chantier · Tiers : Maître d’ouvrage · Montant : Montant de la situation · Date : Date · Échéance : Échéance de paiement
- **Champs propres** :
  - N° de situation (nombre)
  - Avancement cumulé (%) (nombre ; 0–100)
  - Retenue de garantie (%) (nombre ; 0–100)
- **Statuts** : Brouillon → Soumis → Approuvé → Facturée → Payé ✔ (final)
- **Workflow** (transitions permises) : Brouillon → Soumis ; Soumis → Approuvé / Brouillon ; Approuvé → Facturée ; Facturée → Payé
- **Relations** : Client (fiche clients)
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : avancement cumulé cohérent d’une situation à l’autre, n° unique par chantier, facturation en brouillon, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Situations à encaisser (montant · statuts submitted, approved, invoiced) ; Situations en retard (nombre · en retard)

#### 3. Budgets de chantier (`construction.budgets`, réf. BUD-AAAA-0001)
Un enregistrement = un(e) **ligne de budget**.
- **Colonnes communes** : Intitulé : Chantier · Montant : Budget prévu (HT) · Date : Date
- **Champs propres** :
  - Lot ou poste (texte ; obligatoire)
- **Statuts** : Brouillon → Approuvé → Clos ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : budget approuvé par chantier et lot, comparé aux métrés et aux situations (synthèse budgétaire). 

#### 4. Métrés et avancement (`construction.quantities`, réf. MET-AAAA-0001)
Un enregistrement = un(e) **métré**.
- **Colonnes communes** : Intitulé : Poste · Quantité : Quantité exécutée · Montant : Valeur exécutée (HT) · Date : Date du relevé
- **Champs propres** :
  - Chantier (texte ; obligatoire)
  - Unité (m², m³, ml…) (texte)
  - Prix unitaire (HT) (montant)
  - Quantité prévue au marché (nombre)
- **Statuts** : Brouillon → Validé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : valeur exécutée = quantité × prix unitaire, dépassement de budget signalé. 

#### 5. Sous-traitants (`construction.subcontractors`, réf. STR-AAAA-0001)
Un enregistrement = un(e) **situation de sous-traitant**.
- **Colonnes communes** : Intitulé : Lot ou corps d’état · Tiers : Sous-traitant · Montant : Montant · Échéance : Échéance
- **Champs propres** :
  - Chantier (texte)
  - Avancement (%) (nombre ; 0–100)
- **Statuts** : Soumis → Approuvé → Payé ✔ (final) → Refusé ✖ (neutralisé)
- **Workflow** (transitions permises) : Soumis → Approuvé / Refusé ; Approuvé → Payé / Refusé
- **Relations** : Fournisseur (fiche suppliers)
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Sous-traitants à payer (montant · statuts approved)

#### 6. Matériel et engins (`construction.equipment`, réf. ENG-AAAA-0001)
Un enregistrement = un(e) **engin**.
- **Colonnes communes** : Intitulé : Engin ou matériel · Tiers : Chantier d’affectation · Quantité : Heures ou jours · Montant : Coût de location ou d’usage · Échéance : Retour prévu
- **Champs propres** :
  - Immatriculation ou n° de série (texte)
  - Propriété (choix ; Propre / Loué)
- **Statuts** : Disponible → Sur chantier → En maintenance → Rendu ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Engins sur chantier (nombre · statuts on_site)

#### 7. Sécurité (HSE) (`construction.safety`, réf. HSE-AAAA-0001)
Un enregistrement = un(e) **événement sécurité**.
- **Colonnes communes** : Intitulé : Constat · Tiers : Responsable · Date : Date · Échéance : Action avant le
- **Champs propres** :
  - Chantier (texte)
  - Nature (choix ; Accident ou incident / Presqu’accident / Inspection)
  - Action corrective (texte long)
- **Statuts** : Ouvert → Action planifiée → Clôturé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Employé (fiche employees)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres), relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Événements sécurité ouverts (nombre · non terminés)

## Inovexa ERP Énergie

*Installations solaires, interventions, contrats de maintenance et dossiers de subvention.* — code secteur `energy`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Installations → 2. Interventions techniques → 3. Contrats de maintenance → 4. Relevés de compteurs → 5. Dossiers de subvention

**Tableau de bord** : courbe sur « Installations » (6 mois) et répartition par statut.

Indicateurs du secteur : Installations en cours — nombre · statuts survey, quote, installing ; Puissance en chantier (kWc) — quantité · non terminés ; Contrats en cours — montant · non terminés ; Interventions en retard — nombre · en retard ; Contrats à renouveler — nombre · statuts expiring ; Subventions attendues — montant · statuts submitted, approved.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Produits sous le seuil d’alerte, Créances clients, Projets actifs.

#### 1. Installations (`energy.installations`, réf. INS-AAAA-0001)
Un enregistrement = un(e) **installation**.
- **Colonnes communes** : Intitulé : Site ou installation · Tiers : Client · Quantité : Puissance (kWc) · Montant : Montant du contrat · Date : Début des travaux · Échéance : Mise en service prévue
- **Champs propres** :
  - Type (choix ; Photovoltaïque / Chauffe-eau solaire / Borne de recharge / Autre)
  - Adresse du site (texte)
- **Statuts** : Visite technique → Devis → En installation → Mise en service ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** (transitions permises) : Visite technique → Devis / Annulé ; Devis → En installation / Visite technique / Annulé ; En installation → Mise en service / Annulé
- **Relations** : Client (fiche clients)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Installations en cours (nombre · statuts survey, quote, installing) ; Puissance en chantier (kWc) (quantité · non terminés) ; Contrats en cours (montant · non terminés)

#### 2. Interventions techniques (`energy.interventions`, réf. INT-AAAA-0001)
Un enregistrement = un(e) **intervention**.
- **Colonnes communes** : Intitulé : Objet · Tiers : Technicien · Montant : Montant facturé · Date : Date · Échéance : À faire avant
- **Champs propres** :
  - Client (texte)
  - Site (texte)
  - Compte rendu (texte long)
- **Statuts** : Planifié → En cours → Terminé ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Employé (fiche employees) ; parent : Installations
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : facturation en brouillon (depuis : done), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Interventions en retard (nombre · en retard)

#### 3. Contrats de maintenance (`energy.service_contracts`, réf. CTR-AAAA-0001)
Un enregistrement = un(e) **contrat**.
- **Colonnes communes** : Intitulé : Contrat · Tiers : Client · Montant : Redevance annuelle · Date : Début · Échéance : Fin
- **Champs propres** :
  - Visites par an (nombre)
- **Statuts** : Actif → À renouveler → Terminé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients) ; parent : Installations
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : facturation en brouillon (depuis : active, expiring), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Contrats à renouveler (nombre · statuts expiring)

#### 4. Relevés de compteurs (`energy.meter_readings`, réf. REL-AAAA-0001)
Un enregistrement = un(e) **relevé**.
- **Colonnes communes** : Intitulé : Compteur · Tiers : Client · Quantité : Consommation (kWh) · Montant : Montant · Date : Date du relevé
- **Champs propres** :
  - N° de compteur (texte)
  - Ancien index (nombre)
  - Nouvel index (nombre)
- **Statuts** : Relevé → Facturé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients) ; parent : Installations
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : consommation (kWh) = index actuel − index précédent, calculée par le serveur ; un index qui recule est refusé, relié au cœur de l’ERP. 

#### 5. Dossiers de subvention (`energy.subsidies`, réf. SUB-AAAA-0001)
Un enregistrement = un(e) **dossier de subvention**.
- **Colonnes communes** : Intitulé : Dossier · Tiers : Client · Montant : Subvention attendue · Échéance : Échéance du dossier
- **Champs propres** :
  - Programme (texte)
  - N° de dossier (texte)
- **Statuts** : En préparation → Soumis → Approuvé → Payé ✔ (final) → Refusé ✖ (neutralisé)
- **Workflow** (transitions permises) : En préparation → Soumis ; Soumis → Approuvé / Refusé / En préparation ; Approuvé → Payé
- **Relations** : Client (fiche clients)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Subventions attendues (montant · statuts submitted, approved)

## Inovexa ERP Santé

*Tiers-payant, péremptions, chaîne du froid et équipements : la gestion, pas le dossier médical.* — code secteur `healthcare`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Tiers-payant et remboursements → 2. Péremptions et retours fournisseur → 3. Chaîne du froid → 4. Équipements et étalonnage → 5. Commandes répartiteur

**Tableau de bord** : courbe sur « Tiers-payant et remboursements » (6 mois) et répartition par statut.

Indicateurs du secteur : Remboursements à recevoir — montant · statuts submitted ; Dossiers à déposer — nombre · statuts to_file ; Lots à retourner — nombre · non terminés ; Valeur à risque — montant · non terminés ; Alertes de température — nombre · non terminés ; Étalonnages à faire — nombre · statuts to_calibrate.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Produits sous le seuil d’alerte, Lots qui périment sous 30 jours, Rendez-vous aujourd’hui.

#### 1. Tiers-payant et remboursements (`healthcare.insurance_claims`, réf. TPA-AAAA-0001)
Un enregistrement = un(e) **dossier de remboursement**.
- **Colonnes communes** : Intitulé : Lot de dossiers · Tiers : Caisse ou assureur · Quantité : Nombre de dossiers · Montant : Montant à recevoir · Date : Date de dépôt · Échéance : Paiement attendu
- **Champs propres** :
  - Organisme (choix ; Assurance maladie publique / Assurance privée / Mutuelle)
  - Période (texte)
- **Statuts** : À déposer → Soumis → Payé ✔ (final) → Refusé ✖ (neutralisé)
- **Workflow** (transitions permises) : À déposer → Soumis ; Soumis → Payé / Refusé
- **Relations** : aucune
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Remboursements à recevoir (montant · statuts submitted) ; Dossiers à déposer (nombre · statuts to_file)

#### 2. Péremptions et retours fournisseur (`healthcare.expiry_watch`, réf. PER-AAAA-0001)
Un enregistrement = un(e) **lot à surveiller**.
- **Colonnes communes** : Intitulé : Produit · Tiers : Fournisseur · Quantité : Quantité · Montant : Valeur · Échéance : Date de péremption
- **Champs propres** :
  - N° de lot (texte)
- **Statuts** : À retourner → Retourné → Avoir reçu ✔ (final) → Détruit ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Fournisseur (fiche suppliers) ; Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : mouvement de stock unique (sortie, depuis : returned, credited, destroyed), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Lots à retourner (nombre · non terminés) ; Valeur à risque (montant · non terminés)

#### 3. Chaîne du froid (`healthcare.cold_chain`, réf. FRO-AAAA-0001)
Un enregistrement = un(e) **relevé de température**.
- **Colonnes communes** : Intitulé : Réfrigérateur ou chambre froide · Tiers : Relevé par · Quantité : Température (°C) (peut être négative) · Date : Date
- **Champs propres** :
  - Minimum toléré (°C) (nombre ; peut être négatif)
  - Maximum toléré (°C) (nombre ; peut être négatif)
  - Mesure prise (texte long)
- **Statuts** : Conforme ✔ (final) → Hors plage
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : relevé hors de la plage min–max classé automatiquement en alerte ; il ne redevient « conforme » qu’avec une action corrective. 
- **Indicateurs alimentés** : Alertes de température (nombre · non terminés)

#### 4. Équipements et étalonnage (`healthcare.equipment`, réf. EQP-AAAA-0001)
Un enregistrement = un(e) **équipement**.
- **Colonnes communes** : Intitulé : Équipement · Tiers : Prestataire · Montant : Coût de la dernière intervention · Échéance : Prochain étalonnage
- **Champs propres** :
  - N° de série (texte ; unique)
  - Emplacement (texte)
- **Statuts** : En service → À étalonner → Hors service ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Étalonnages à faire (nombre · statuts to_calibrate)

#### 5. Commandes répartiteur (`healthcare.wholesaler_orders`, réf. REP-AAAA-0001)
Un enregistrement = un(e) **commande**.
- **Colonnes communes** : Intitulé : Commande · Tiers : Répartiteur ou fournisseur · Quantité : Lignes · Montant : Montant · Date : Envoyée le · Échéance : Livraison attendue
- **Champs propres** :
  - Urgence (choix ; Normale / Urgente)
- **Statuts** : Brouillon → Commandé → Reçu ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** (transitions permises) : Brouillon → Commandé / Annulé ; Commandé → Reçu / Annulé
- **Relations** : Fournisseur (fiche suppliers)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.

## Inovexa ERP Beauté

*Prestations, abonnements, cartes cadeaux et commissions des praticiens.* — code secteur `beauty`, 4 modules.

**Étapes du métier (ordre conseillé)** : 1. Carte des prestations → 2. Abonnements et forfaits → 3. Cartes cadeaux → 4. Commissions des praticiens

**Tableau de bord** : courbe sur « Abonnements et forfaits » (6 mois) et répartition par statut.

Indicateurs du secteur : Forfaits actifs — nombre · statuts active ; Valeur des forfaits en cours — montant · non terminés ; Forfaits expirés à relancer — nombre · en retard ; Cartes cadeaux en circulation — montant · non terminés ; Commissions à payer — montant · non terminés.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Rendez-vous aujourd’hui, Produits sous le seuil d’alerte, Clients.

#### 1. Carte des prestations (`beauty.service_menu`, réf. PRE-AAAA-0001)
Un enregistrement = un(e) **prestation**.
- **Colonnes communes** : Intitulé : Prestation · Quantité : Durée (minutes) · Montant : Prix
- **Champs propres** :
  - Catégorie (choix ; Coiffure / Ongles / Soins du visage / Soins du corps / Hammam et spa)
- **Statuts** : Actif → Inactif ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.

#### 2. Abonnements et forfaits (`beauty.memberships`, réf. ABO-AAAA-0001)
Un enregistrement = un(e) **forfait**.
- **Colonnes communes** : Intitulé : Forfait · Tiers : Cliente · Quantité : Séances restantes · Montant : Prix payé · Date : Achat · Échéance : Valable jusqu’au
- **Champs propres** :
  - Séances achetées (nombre)
- **Statuts** : Actif → Épuisé ✔ (final) → Expiré ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : séances restantes ≤ séances achetées (un nouveau forfait démarre plein) ; forfait épuisé = « Utilisé », relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Forfaits actifs (nombre · statuts active) ; Valeur des forfaits en cours (montant · non terminés) ; Forfaits expirés à relancer (nombre · en retard)

#### 3. Cartes cadeaux (`beauty.gift_cards`, réf. CAD-AAAA-0001)
Un enregistrement = un(e) **carte cadeau**.
- **Colonnes communes** : Intitulé : Code · Tiers : Bénéficiaire · Montant : Valeur · Échéance : Expire le
- **Champs propres** :
  - Solde restant (montant)
  - Acheteur (texte)
- **Statuts** : Actif → Utilisée ✔ (final) → Expiré ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : solde ≤ valeur de la carte (égal à la valeur à la création) ; carte soldée = « Utilisée » ; une carte ne s’utilise pas avec un solde restant. 
- **Indicateurs alimentés** : Cartes cadeaux en circulation (montant · non terminés)

#### 4. Commissions des praticiens (`beauty.commissions`, réf. COM-AAAA-0001)
Un enregistrement = un(e) **commission**.
- **Colonnes communes** : Intitulé : Période · Tiers : Praticien · Montant : Commission · Échéance : À payer avant
- **Champs propres** :
  - Chiffre généré (montant)
  - Taux (%) (nombre ; 0–100)
- **Statuts** : À payer → Payé ✔ (final)
- **Workflow** (transitions permises) : À payer → Payé
- **Relations** : Employé (fiche employees)
- **Droits** : données sensibles — Rémunérations (`sector_hr`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : commission = chiffre généré × taux, calculée par le serveur ; pas de paiement à 0, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Commissions à payer (montant · non terminés)

## Inovexa ERP Restauration

*Fiches techniques, pertes, réceptions HACCP, événements et hygiène.* — code secteur `restaurant`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Fiches techniques → 2. Pertes et gaspillage → 3. Réceptions de marchandises → 4. Banquets et événements → 5. Contrôles d’hygiène

**Tableau de bord** : courbe sur « Banquets et événements » (6 mois) et répartition par statut.

Indicateurs du secteur : Événements à venir — nombre · non terminés ; Valeur des événements — montant · non terminés ; Pertes du mois — montant · du mois (hors annulés) ; Réceptions à contrôler — nombre · non terminés ; Non-conformités hygiène — nombre · non terminés ; Plats à la carte — nombre · statuts active.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Produits sous le seuil d’alerte, Achats du mois, Rendez-vous aujourd’hui.

#### 1. Fiches techniques (`restaurant.recipes`, réf. REC-AAAA-0001)
Un enregistrement = un(e) **fiche technique**.
- **Colonnes communes** : Intitulé : Plat · Quantité : Portions · Montant : Coût matière
- **Champs propres** :
  - Prix de vente (montant)
  - Ingrédients (un par ligne) (texte long)
  - Préparation (minutes) (nombre)
- **Statuts** : Brouillon → Actif → Retirée de la carte ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Produit (fiche products)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : ingrédients (produits du stock × quantités), coût matière et coût par portion, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Plats à la carte (nombre · statuts active)

#### 2. Pertes et gaspillage (`restaurant.waste`, réf. PRT-AAAA-0001)
Un enregistrement = un(e) **perte**.
- **Colonnes communes** : Intitulé : Produit · Quantité : Quantité · Montant : Valeur perdue · Date : Date
- **Champs propres** :
  - Cause (choix ; Périmé / Erreur de préparation / Retour client / Autre)
- **Statuts** : Enregistrée ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Produit (fiche products) ; Employé (fiche employees)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : mouvement de stock unique (sortie, depuis : recorded), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Pertes du mois (montant · du mois (hors annulés))

#### 3. Réceptions de marchandises (`restaurant.deliveries`, réf. LIV-AAAA-0001)
Un enregistrement = un(e) **réception**.
- **Colonnes communes** : Intitulé : Livraison · Tiers : Fournisseur · Montant : Montant · Date : Date
- **Champs propres** :
  - Température à réception (°C) (nombre ; peut être négatif)
  - N° de facture ou BL (texte)
- **Statuts** : À contrôler → Acceptée ✔ (final) → Refusée ✖ (neutralisé)
- **Workflow** (transitions permises) : À contrôler → Acceptée / Refusée
- **Relations** : Fournisseur (fiche suppliers)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Réceptions à contrôler (nombre · non terminés)

#### 4. Banquets et événements (`restaurant.events`, réf. EVT-AAAA-0001)
Un enregistrement = un(e) **événement**.
- **Colonnes communes** : Intitulé : Événement · Tiers : Client · Quantité : Convives · Montant : Montant · Échéance : Date de l’événement
- **Champs propres** :
  - Acompte versé (montant)
  - Menu (texte long)
- **Statuts** : Devis → Confirmé → Terminé ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : facturation en brouillon (depuis : confirmed, done), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Événements à venir (nombre · non terminés) ; Valeur des événements (montant · non terminés)

#### 5. Contrôles d’hygiène (`restaurant.hygiene`, réf. HYG-AAAA-0001)
Un enregistrement = un(e) **contrôle**.
- **Colonnes communes** : Intitulé : Zone contrôlée · Tiers : Contrôlé par · Date : Date · Échéance : Correction avant le
- **Champs propres** :
  - Constats (texte long)
  - Correction à faire (texte long)
- **Statuts** : Conforme ✔ (final) → À corriger
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Employé (fiche employees)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres), relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Non-conformités hygiène (nombre · non terminés)

## Inovexa ERP Hôtellerie

*Réservations, chambres, agences, forfaits et demandes des clients.* — code secteur `hospitality`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Réservations → 2. Chambres et ménage → 3. Agences et tour-opérateurs → 4. Forfaits et excursions → 5. Demandes et réclamations

**Tableau de bord** : courbe sur « Réservations » (6 mois) et répartition par statut.

Indicateurs du secteur : Clients en séjour — nombre · statuts checked_in ; Arrivées à venir — nombre · statuts option, confirmed ; Séjours confirmés du mois — montant · du mois (hors annulés) · seuls : confirmed, checked_in, checked_out ; Chambres à nettoyer — nombre · statuts dirty ; Chambres hors service — nombre · statuts maintenance ; Commissions agences à régler — montant · statuts to_settle ; Réclamations ouvertes — nombre · non terminés.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Rendez-vous aujourd’hui, Créances clients, Produits sous le seuil d’alerte.

#### 1. Réservations (`hospitality.bookings`, réf. RSV-AAAA-0001)
Un enregistrement = un(e) **réservation**.
- **Colonnes communes** : Intitulé : Nom du séjour · Tiers : Client · Quantité : Nuits · Montant : Montant du séjour · Date : Arrivée · Échéance : Départ
- **Champs propres** :
  - Chambre (texte)
  - Personnes (nombre)
  - Canal (choix ; Direct / Téléphone / Plateforme en ligne / Agence)
  - Formule (choix ; Petit-déjeuner / Demi-pension / Pension complète / Tout compris)
  - Acompte (montant)
- **Statuts** : Option → Confirmé → En séjour → Parti ✔ (final) → Annulé ✖ (neutralisé) → Absent ✖ (neutralisé)
- **Workflow** (transitions permises) : Option → Confirmé / Annulé ; Confirmé → En séjour / Annulé / Absent ; En séjour → Parti
- **Relations** : Client (fiche clients)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : une chambre ne se réserve pas deux fois (disponibilités), facturation en brouillon, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Clients en séjour (nombre · statuts checked_in) ; Arrivées à venir (nombre · statuts option, confirmed) ; Séjours confirmés du mois (montant · du mois (hors annulés) · seuls : confirmed, checked_in, checked_out)

#### 2. Chambres et ménage (`hospitality.rooms`, réf. CHB-AAAA-0001)
Un enregistrement = un(e) **chambre**.
- **Colonnes communes** : Intitulé : N° de chambre · Quantité : Capacité · Montant : Tarif de base
- **Champs propres** :
  - Type (choix ; Simple / Double / Suite / Familiale)
  - Étage (nombre)
- **Statuts** : Prête → À nettoyer → Occupée → En travaux
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : disponibilité par période (chambre libre, occupée, en travaux). 
- **Indicateurs alimentés** : Chambres à nettoyer (nombre · statuts dirty) ; Chambres hors service (nombre · statuts maintenance)

#### 3. Agences et tour-opérateurs (`hospitality.agencies`, réf. AGE-AAAA-0001)
Un enregistrement = un(e) **contrat d’agence**.
- **Colonnes communes** : Intitulé : Contrat · Tiers : Agence · Quantité : Nuitées vendues · Montant : Commission due · Date : Début · Échéance : Fin
- **Champs propres** :
  - Commission (%) (nombre ; 0–100)
  - Chambres allouées (nombre)
- **Statuts** : Actif → Commission à régler → Terminé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Commissions agences à régler (montant · statuts to_settle)

#### 4. Forfaits et excursions (`hospitality.packages`, réf. FOR-AAAA-0001)
Un enregistrement = un(e) **forfait**.
- **Colonnes communes** : Intitulé : Forfait · Tiers : Prestataire · Quantité : Places · Montant : Prix · Date : Départ
- **Champs propres** :
  - Programme (texte)
  - Coût prestataire (montant)
- **Statuts** : Planifié → Ouvert à la vente → Complet → Terminé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.

#### 5. Demandes et réclamations (`hospitality.guest_requests`, réf. DEM-AAAA-0001)
Un enregistrement = un(e) **demande**.
- **Colonnes communes** : Intitulé : Demande · Tiers : Client · Montant : Geste commercial · Date : Date
- **Champs propres** :
  - Chambre (texte)
  - Nature (choix ; Demande / Réclamation / Compliment)
  - Réponse apportée (texte long)
- **Statuts** : Ouvert → En cours → Clôturé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients) ; parent : Réservations
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres), relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Réclamations ouvertes (nombre · non terminés)

## Inovexa ERP Éducation

*Inscriptions, mensualités, sessions de formation, formateurs et attestations.* — code secteur `education`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Inscriptions → 2. Mensualités → 3. Sessions de formation → 4. Formateurs et vacations → 5. Attestations et diplômes

**Tableau de bord** : courbe sur « Mensualités » (6 mois) et répartition par statut.

Indicateurs du secteur : Apprenants inscrits — nombre · statuts enrolled ; Pré-inscriptions à confirmer — nombre · statuts pre ; Mensualités à encaisser — montant · non terminés ; Mensualités en retard — montant · en retard ; Sessions en cours — nombre · statuts open, in_progress ; Vacations à payer — montant · non terminés.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Créances clients, Employés, Rendez-vous aujourd’hui.

#### 1. Inscriptions (`education.enrollments`, réf. INS-AAAA-0001)
Un enregistrement = un(e) **inscription**.
- **Colonnes communes** : Intitulé : Apprenant · Tiers : Responsable ou entreprise · Montant : Frais d’inscription · Date : Date d’inscription
- **Champs propres** :
  - Formation ou classe (texte ; obligatoire)
  - Téléphone du responsable (texte)
  - Groupe (texte)
- **Statuts** : Pré-inscrit → Inscrit → Suspendu → Diplômé ✔ (final) → Parti ✖ (neutralisé)
- **Workflow** (transitions permises) : Pré-inscrit → Inscrit / Parti ; Inscrit → Suspendu / Diplômé / Parti ; Suspendu → Inscrit / Parti
- **Relations** : aucune
- **Droits** : données sensibles — Données personnelles (`sector_personal`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Apprenants inscrits (nombre · statuts enrolled) ; Pré-inscriptions à confirmer (nombre · statuts pre)

#### 2. Mensualités (`education.tuition`, réf. MEN-AAAA-0001)
Un enregistrement = un(e) **mensualité**.
- **Colonnes communes** : Intitulé : Apprenant · Tiers : Payeur · Montant : Montant · Échéance : Échéance
- **Champs propres** :
  - Mois concerné (texte)
  - Mode de paiement (choix ; Espèces / Chèque / Virement / Carte)
- **Statuts** : À payer → Partiel → Payé ✔ (final) → Exonéré ✖ (neutralisé)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : parent : Inscriptions
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : facturation en brouillon (depuis : due, partial), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Mensualités à encaisser (montant · non terminés) ; Mensualités en retard (montant · en retard)

#### 3. Sessions de formation (`education.sessions`, réf. SES-AAAA-0001)
Un enregistrement = un(e) **session**.
- **Colonnes communes** : Intitulé : Formation · Tiers : Formateur · Quantité : Places · Montant : Prix par participant · Date : Début · Échéance : Fin
- **Champs propres** :
  - Salle (texte)
  - Inscrits (nombre)
  - Horaires (texte)
- **Statuts** : Planifié → Inscriptions ouvertes → En cours → Terminée ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** (transitions permises) : Planifié → Inscriptions ouvertes / Annulé ; Inscriptions ouvertes → En cours / Annulé ; En cours → Terminée / Annulé
- **Relations** : Employé (fiche employees)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : inscrits ≤ places : une session complète n’accepte plus d’inscription, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Sessions en cours (nombre · statuts open, in_progress)

#### 4. Formateurs et vacations (`education.trainers`, réf. FOR-AAAA-0001)
Un enregistrement = un(e) **vacation**.
- **Colonnes communes** : Intitulé : Mission · Tiers : Formateur · Quantité : Heures · Montant : Rémunération · Échéance : À payer avant
- **Champs propres** :
  - Taux horaire (montant)
- **Statuts** : À payer → Payé ✔ (final)
- **Workflow** (transitions permises) : À payer → Payé
- **Relations** : Employé (fiche employees)
- **Droits** : données sensibles — Rémunérations (`sector_hr`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : rémunération = heures × taux horaire, calculée par le serveur ; pas de paiement à 0, relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Vacations à payer (montant · non terminés)

#### 5. Attestations et diplômes (`education.certificates`, réf. ATT-AAAA-0001)
Un enregistrement = un(e) **attestation**.
- **Colonnes communes** : Intitulé : Apprenant · Date : Date de délivrance
- **Champs propres** :
  - Formation (texte)
  - Résultat ou mention (texte)
  - N° d’attestation (texte ; unique)
- **Statuts** : Demandée → Délivrée ✔ (final)
- **Workflow** (transitions permises) : Demandée → Délivrée
- **Relations** : parent : Inscriptions
- **Droits** : données sensibles — Données personnelles (`sector_personal`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.

## Inovexa ERP Services

*Pipeline commercial, missions, feuilles de temps et honoraires récurrents.* — code secteur `services`, 4 modules.

**Étapes du métier (ordre conseillé)** : 1. Propositions commerciales → 2. Missions et contrats → 3. Feuilles de temps → 4. Honoraires récurrents

**Tableau de bord** : courbe sur « Propositions commerciales » (6 mois) et répartition par statut.

Indicateurs du secteur : Pipeline en cours — montant · non terminés ; Propositions gagnées — montant · statuts won ; Relances en retard — nombre · en retard ; Missions en cours — nombre · statuts confirmed, in_progress ; Heures à facturer — quantité · statuts approved ; Honoraires récurrents / mois — montant · statuts active.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Créances clients, Projets actifs, Clients.

#### 1. Propositions commerciales (`services.proposals`, réf. PRO-AAAA-0001)
Un enregistrement = un(e) **proposition**.
- **Colonnes communes** : Intitulé : Objet de la proposition · Tiers : Prospect · Montant : Montant proposé · Date : Envoyée le · Échéance : Relance le
- **Champs propres** :
  - Probabilité de gain (%) (nombre ; 0–100)
  - Origine (choix ; Recommandation / Site ou réseaux / Événement / Autre)
- **Statuts** : Piste → Qualifiée → Proposition envoyée → Gagnée ✔ (final) → Perdue ✖ (neutralisé)
- **Workflow** (transitions permises) : Piste → Qualifiée / Perdue ; Qualifiée → Proposition envoyée / Perdue ; Proposition envoyée → Gagnée / Perdue / Qualifiée
- **Relations** : Client (fiche clients)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Pipeline en cours (montant · non terminés) ; Propositions gagnées (montant · statuts won) ; Relances en retard (nombre · en retard)

#### 2. Missions et contrats (`services.engagements`, réf. MIS-AAAA-0001)
Un enregistrement = un(e) **mission**.
- **Colonnes communes** : Intitulé : Mission · Tiers : Client · Quantité : Heures budgétées · Montant : Honoraires · Date : Début · Échéance : Livraison
- **Champs propres** :
  - Responsable (texte)
  - Avancement (%) (nombre ; 0–100)
- **Statuts** : Confirmé → En cours → Livrée ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : facturation en brouillon (depuis : confirmed, in_progress, delivered), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Missions en cours (nombre · statuts confirmed, in_progress)

#### 3. Feuilles de temps (`services.timesheets`, réf. TPS-AAAA-0001)
Un enregistrement = un(e) **feuille de temps**.
- **Colonnes communes** : Intitulé : Tâche · Tiers : Collaborateur · Quantité : Heures · Montant : Valeur facturable · Date : Date
- **Champs propres** :
  - Mission (texte)
  - Taux horaire (montant)
- **Statuts** : Brouillon → Soumis → Approuvé → Facturée ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Employé (fiche employees) ; parent : Missions et contrats
- **Droits** : données sensibles — Rémunérations (`sector_hr`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : facturation en brouillon (depuis : approved), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Heures à facturer (quantité · statuts approved)

#### 4. Honoraires récurrents (`services.retainers`, réf. FOR-AAAA-0001)
Un enregistrement = un(e) **forfait mensuel**.
- **Colonnes communes** : Intitulé : Forfait · Tiers : Client · Montant : Montant mensuel · Date : Début · Échéance : Prochaine facturation
- **Champs propres** :
  - Prestations incluses (texte)
- **Statuts** : Actif → En pause → Terminé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients)
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : facturation en brouillon (depuis : active), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Honoraires récurrents / mois (montant · statuts active)

## Inovexa ERP Immobilier

*Biens, prospects et visites, baux, loyers et mandats.* — code secteur `realestate`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Biens immobiliers → 2. Prospects et visites → 3. Baux → 4. Loyers → 5. Mandats

**Tableau de bord** : courbe sur « Loyers » (6 mois) et répartition par statut.

Indicateurs du secteur : Biens disponibles — nombre · statuts available ; Valeur du portefeuille — montant · statuts available, reserved ; Prospects actifs — nombre · non terminés ; Loyers à encaisser — montant · non terminés ; Loyers en retard — montant · en retard ; Baux à renouveler — nombre · statuts to_renew.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Créances clients, Clients, Projets actifs.

#### 1. Biens immobiliers (`realestate.properties`, réf. BIE-AAAA-0001)
Un enregistrement = un(e) **bien**.
- **Colonnes communes** : Intitulé : Désignation du bien · Tiers : Propriétaire · Quantité : Surface (m²) · Montant : Prix ou loyer demandé
- **Champs propres** :
  - Type (choix ; Appartement / Maison ou villa / Terrain / Local commercial / Bureau)
  - Opération (choix ; Vente / Location)
  - Adresse (texte)
  - Ville (texte)
  - Pièces (nombre)
- **Statuts** : Disponible → Réservé → Vendu ou loué ✔ (final) → Retiré ✖ (neutralisé)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres), relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Biens disponibles (nombre · statuts available) ; Valeur du portefeuille (montant · statuts available, reserved)

#### 2. Prospects et visites (`realestate.leads`, réf. PRS-AAAA-0001)
Un enregistrement = un(e) **prospect**.
- **Colonnes communes** : Intitulé : Recherche · Tiers : Prospect · Montant : Budget · Échéance : Prochaine visite
- **Champs propres** :
  - Téléphone (texte)
  - Bien visité (texte)
  - Origine (choix ; Annonce / Recommandation / Réseaux sociaux)
- **Statuts** : Nouveau → Visite prévue → Négociation → Conclu ✔ (final) → Perdu ✖ (neutralisé)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : données sensibles — Données personnelles (`sector_personal`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Prospects actifs (nombre · non terminés)

#### 3. Baux (`realestate.leases`, réf. BAI-AAAA-0001)
Un enregistrement = un(e) **bail**.
- **Colonnes communes** : Intitulé : Bien loué · Tiers : Locataire · Montant : Loyer mensuel · Date : Début · Échéance : Fin du bail
- **Champs propres** :
  - Dépôt de garantie (montant)
  - Révision annuelle (%) (nombre ; 0–100)
- **Statuts** : Actif → À renouveler → Terminé ✔ (final)
- **Workflow** (transitions permises) : Actif → À renouveler / Terminé ; À renouveler → Actif / Terminé
- **Relations** : Client (fiche clients) ; parent : Biens immobiliers
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : génération de l’échéancier de loyers (rejouable sans doublon), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Baux à renouveler (nombre · statuts to_renew)

#### 4. Loyers (`realestate.rent`, réf. LOY-AAAA-0001)
Un enregistrement = un(e) **loyer**.
- **Colonnes communes** : Intitulé : Période · Tiers : Locataire · Montant : Montant dû · Échéance : Échéance
- **Champs propres** :
  - Bien (texte)
  - N° de quittance (texte ; unique)
  - Mode de paiement (choix ; Espèces / Chèque / Virement)
- **Statuts** : À encaisser → Payé ✔ (final)
- **Workflow** (transitions permises) : À encaisser → Payé
- **Relations** : Client (fiche clients) ; parent : Baux
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : facturation en brouillon (depuis : due), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Loyers à encaisser (montant · non terminés) ; Loyers en retard (montant · en retard)

#### 5. Mandats (`realestate.mandates`, réf. MAN-AAAA-0001)
Un enregistrement = un(e) **mandat**.
- **Colonnes communes** : Intitulé : Bien confié · Tiers : Mandant · Montant : Prix mandaté · Date : Signé le · Échéance : Expire le
- **Champs propres** :
  - Commission (%) (nombre ; 0–100)
  - Nature (choix ; Exclusif / Simple)
- **Statuts** : Actif → Expiré ✔ (final) → Réalisé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Client (fiche clients) ; parent : Biens immobiliers
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres), relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.

## Inovexa ERP Associations

*Adhérents, subventions, dons, activités et rapports aux bailleurs.* — code secteur `nonprofit`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Subventions et projets financés → 2. Rapports aux bailleurs → 3. Dons et cotisations de soutien → 4. Activités et bénéficiaires → 5. Adhérents et cotisations

**Tableau de bord** : courbe sur « Subventions et projets financés » (6 mois) et répartition par statut.

Indicateurs du secteur : Subventions en exécution — montant · statuts awarded, implementation ; Candidatures en attente — nombre · statuts submitted ; Rapports à remettre — nombre · non terminés ; Rapports en retard — nombre · en retard ; Bénéficiaires touchés — quantité · statuts done ; Adhérents à jour — nombre · statuts active ; Dons reçus du mois — montant · du mois (hors annulés) · seuls : received.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Employés, Projets actifs, Clients.

#### 1. Subventions et projets financés (`nonprofit.grants`, réf. SUB-AAAA-0001)
Un enregistrement = un(e) **subvention**.
- **Colonnes communes** : Intitulé : Projet · Tiers : Bailleur · Montant : Montant accordé · Date : Début · Échéance : Fin du projet
- **Champs propres** :
  - Référence de l’appel (texte)
  - Dépensé à ce jour (montant)
  - Responsable du projet (texte)
- **Statuts** : Brouillon → Soumis → Accordée → En exécution → Clôturé ✔ (final) → Refusé ✖ (neutralisé)
- **Workflow** (transitions permises) : Brouillon → Soumis ; Soumis → Accordée / Refusé / Brouillon ; Accordée → En exécution ; En exécution → Clôturé
- **Relations** : aucune
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Subventions en exécution (montant · statuts awarded, implementation) ; Candidatures en attente (nombre · statuts submitted)

#### 2. Rapports aux bailleurs (`nonprofit.donor_reports`, réf. RAP-AAAA-0001)
Un enregistrement = un(e) **rapport**.
- **Colonnes communes** : Intitulé : Rapport · Tiers : Bailleur · Échéance : À remettre avant
- **Champs propres** :
  - Projet (texte)
  - Type (choix ; Narratif / Financier / Final)
  - Éléments à fournir (texte long)
- **Statuts** : À rédiger → En relecture → Remis ✔ (final)
- **Workflow** (transitions permises) : À rédiger → En relecture ; En relecture → Remis / À rédiger
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Rapports à remettre (nombre · non terminés) ; Rapports en retard (nombre · en retard)

#### 3. Dons et cotisations de soutien (`nonprofit.donations`, réf. DON-AAAA-0001)
Un enregistrement = un(e) **don**.
- **Colonnes communes** : Intitulé : Objet · Tiers : Donateur ou sponsor · Montant : Montant · Date : Date
- **Champs propres** :
  - Nature (choix ; Don / Parrainage / En nature)
  - Affectation (choix ; Libre / Affecté à un projet)
- **Statuts** : Promis → Reçu ✔ (final)
- **Workflow** (transitions permises) : Promis → Reçu
- **Relations** : aucune
- **Droits** : données sensibles — Finance (`sector_finance`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Dons reçus du mois (montant · du mois (hors annulés) · seuls : received)

#### 4. Activités et bénéficiaires (`nonprofit.activities`, réf. ACT-AAAA-0001)
Un enregistrement = un(e) **activité**.
- **Colonnes communes** : Intitulé : Activité · Tiers : Animateur · Quantité : Bénéficiaires · Montant : Coût · Date : Date
- **Champs propres** :
  - Projet (texte)
  - Lieu (texte)
  - Dont femmes (nombre)
  - Dont jeunes (moins de 30 ans) (nombre)
- **Statuts** : Planifié → Terminé ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Employé (fiche employees)
- **Droits** : données sensibles — Données personnelles (`sector_personal`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 3 — module métier avancé : femmes et jeunes ≤ bénéficiaires de l’activité (chaque catégorie est comprise dans le total), relié au cœur de l’ERP. 
- **Indicateurs alimentés** : Bénéficiaires touchés (quantité · statuts done)

#### 5. Adhérents et cotisations (`nonprofit.members`, réf. ADH-AAAA-0001)
Un enregistrement = un(e) **adhérent**.
- **Colonnes communes** : Intitulé : Nom de l’adhérent · Montant : Cotisation · Date : Adhésion · Échéance : Cotisation valable jusqu’au
- **Champs propres** :
  - Catégorie (choix ; Fondateur / Actif / Honoraire / Sympathisant)
  - Téléphone (texte)
  - Email (texte)
- **Statuts** : Actif → À renouveler → Non à jour ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : données sensibles — Données personnelles (`sector_personal`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Adhérents à jour (nombre · statuts active)

## Inovexa ERP Logistique

*Parc de véhicules, tournées, carburant, litiges et dossiers de transit.* — code secteur `logistics`, 5 modules.

**Étapes du métier (ordre conseillé)** : 1. Parc de véhicules → 2. Tournées et missions → 3. Carburant et frais → 4. Litiges et colis endommagés → 5. Dossiers de transit et douane

**Tableau de bord** : courbe sur « Tournées et missions » (6 mois) et répartition par statut.

Indicateurs du secteur : Véhicules en mission — nombre · statuts on_mission ; Révisions à faire — nombre · en retard ; Tournées ouvertes — nombre · non terminés ; Chiffre des tournées du mois — montant · du mois (hors annulés) ; Carburant et frais du mois — montant · du mois (hors annulés) ; Litiges ouverts — nombre · non terminés ; Dossiers bloqués en douane — nombre · statuts blocked.

Indicateurs du socle ERP : Livraisons en cours, Chiffre d’affaires du mois, Créances clients, Produits sous le seuil d’alerte.

#### 1. Parc de véhicules (`logistics.fleet`, réf. VEH-AAAA-0001)
Un enregistrement = un(e) **véhicule**.
- **Colonnes communes** : Intitulé : Immatriculation · Tiers : Chauffeur attitré · Quantité : Charge utile (kg) · Échéance : Prochaine révision
- **Champs propres** :
  - Marque et modèle (texte)
  - Kilométrage (nombre)
- **Statuts** : Disponible → En mission → En maintenance → Réformé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : Employé (fiche employees)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres), relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Véhicules en mission (nombre · statuts on_mission) ; Révisions à faire (nombre · en retard)

#### 2. Tournées et missions (`logistics.rounds`, réf. TRN-AAAA-0001)
Un enregistrement = un(e) **tournée**.
- **Colonnes communes** : Intitulé : Tournée · Tiers : Chauffeur · Quantité : Colis · Montant : Chiffre de la tournée · Date : Date
- **Champs propres** :
  - Véhicule (texte)
  - Kilomètres (nombre)
  - Arrêts (nombre)
- **Statuts** : Planifié → En route → Terminée ✔ (final) → Annulé ✖ (neutralisé)
- **Workflow** (transitions permises) : Planifié → En route / Annulé ; En route → Terminée / Annulé
- **Relations** : Employé (fiche employees)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Tournées ouvertes (nombre · non terminés) ; Chiffre des tournées du mois (montant · du mois (hors annulés))

#### 3. Carburant et frais (`logistics.fuel`, réf. CAR-AAAA-0001)
Un enregistrement = un(e) **plein ou frais**.
- **Colonnes communes** : Intitulé : Véhicule · Quantité : Litres · Montant : Montant · Date : Date
- **Champs propres** :
  - Compteur (km) (nombre)
  - Nature (choix ; Carburant / Péage / Réparation / Pneus)
- **Statuts** : Enregistré ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Carburant et frais du mois (montant · du mois (hors annulés))

#### 4. Litiges et colis endommagés (`logistics.claims`, réf. LIT-AAAA-0001)
Un enregistrement = un(e) **litige**.
- **Colonnes communes** : Intitulé : Objet · Tiers : Client · Montant : Indemnité · Date : Date
- **Champs propres** :
  - N° de suivi (texte)
  - Nature (choix ; Perdu / Endommagé / En retard)
- **Statuts** : Ouvert → En enquête → Réglé ✔ (final) → Refusé ✖ (neutralisé)
- **Workflow** (transitions permises) : Ouvert → En enquête / Refusé ; En enquête → Réglé / Refusé
- **Relations** : Client (fiche clients)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Litiges ouverts (nombre · non terminés)

#### 5. Dossiers de transit et douane (`logistics.customs`, réf. DOU-AAAA-0001)
Un enregistrement = un(e) **dossier de transit**.
- **Colonnes communes** : Intitulé : Marchandise · Tiers : Client · Montant : Valeur en douane · Échéance : Échéance
- **Champs propres** :
  - N° de déclaration (texte)
  - Port ou frontière (texte)
  - Droits et taxes (montant)
- **Statuts** : En préparation → Déposé → Dédouané ✔ (final) → Bloqué
- **Workflow** (transitions permises) : En préparation → Déposé ; Déposé → Dédouané / Bloqué ; Bloqué → Déposé / Dédouané
- **Relations** : Client (fiche clients)
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow, relié au cœur de l’ERP. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Dossiers bloqués en douane (nombre · statuts blocked)

## Inovexa ERP Polyvalent

*Contrats, équipements et demandes : l’essentiel pour toute activité.* — code secteur `other`, 3 modules.

**Étapes du métier (ordre conseillé)** : 1. Contrats → 2. Équipements et actifs → 3. Demandes et suivi

**Tableau de bord** : courbe sur « Contrats » (6 mois) et répartition par statut.

Indicateurs du secteur : Contrats actifs — nombre · statuts active ; Valeur des contrats — montant · statuts active, to_renew ; Contrats à renouveler — nombre · statuts to_renew ; Vérifications en retard — nombre · en retard ; Demandes ouvertes — nombre · non terminés.

Indicateurs du socle ERP : Chiffre d’affaires du mois, Créances clients, Clients, Produits et services.

#### 1. Contrats (`other.contracts`, réf. CTR-AAAA-0001)
Un enregistrement = un(e) **contrat**.
- **Colonnes communes** : Intitulé : Contrat · Tiers : Partenaire · Montant : Montant · Date : Début · Échéance : Échéance
- **Champs propres** :
  - Sens (choix ; Vente / Achat / Prestation)
  - Conditions (texte long)
- **Statuts** : Brouillon → Actif → À renouveler → Terminé ✔ (final)
- **Workflow** (transitions permises) : Brouillon → Actif / Terminé ; Actif → À renouveler / Terminé ; À renouveler → Actif / Terminé
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 2 — suivi structuré avec workflow. Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Contrats actifs (nombre · statuts active) ; Valeur des contrats (montant · statuts active, to_renew) ; Contrats à renouveler (nombre · statuts to_renew)

#### 2. Équipements et actifs (`other.assets`, réf. ACT-AAAA-0001)
Un enregistrement = un(e) **équipement**.
- **Colonnes communes** : Intitulé : Équipement · Tiers : Affecté à · Montant : Valeur · Date : Acquisition · Échéance : Prochaine vérification
- **Champs propres** :
  - N° de série (texte ; unique)
  - Emplacement (texte)
- **Statuts** : Actif → En réparation → Sorti de l’inventaire ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Vérifications en retard (nombre · en retard)

#### 3. Demandes et suivi (`other.requests`, réf. DEM-AAAA-0001)
Un enregistrement = un(e) **demande**.
- **Colonnes communes** : Intitulé : Demande · Tiers : Demandeur · Date : Date · Échéance : Échéance
- **Champs propres** :
  - Priorité (choix ; Basse / Normale / Haute)
  - Détails (texte long)
- **Statuts** : Ouvert → En cours → Clôturé ✔ (final)
- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).
- **Relations** : aucune
- **Droits** : opérationnel (`sector`) · actions voir / créer / modifier / archiver / restaurer
- **Maturité métier** : niveau 1 — suivi structuré (statuts libres). Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.
- **Indicateurs alimentés** : Demandes ouvertes (nombre · non terminés)
