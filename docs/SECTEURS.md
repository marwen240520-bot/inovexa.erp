# Éditions par secteur — « Inovexa ERP Industrie », « Inovexa ERP Commerce »…

Chaque secteur d'activité a **ses modules métier** et **son tableau de bord**. 19 secteurs : commerce, distribution (gros), santé,
construction, éducation, restauration, logistique, industrie, services, agroalimentaire, automobile, vente en ligne, textile, beauté,
**hôtellerie et tourisme, immobilier, énergie et environnement, associations et ONG** (les quatre derniers : catalogue version 5), et « autre ».

## Ce que voit un client
- Le bloc **« métier »** du tableau de bord unique (`/dashboard#metier`) : indicateurs de l'édition, alertes, graphiques, **cartes des modules du métier**, échéances dépassées, dernières saisies. Depuis la v11 il n'y a **plus de rubrique « Votre métier » ni d'entrée « Mon métier » dans le menu** (ordinateur, téléphone, Ctrl K) : les pages des modules du métier s'ouvrent depuis les cartes « modules du métier » de ce bloc, depuis les liens des alertes et par leur adresse ; le bouton « Tableau de bord » de chaque page de module ramène au bloc. L'ancienne adresse `/dashboard/sector` y redirige.
- Chaque module : `/dashboard/sector/<module>` — liste, recherche, filtre par statut / en retard, création, modification, suppression.
- Tableau de bord (`/dashboard`) : **une seule page** qui contient le tableau de bord du métier en entier et les indicateurs de chaque module ouvert (v10) ; voir [TABLEAU-DE-BORD.md](TABLEAU-DE-BORD.md).
- Les modules génériques (ventes, stock, clients, factures…) restent communs ; le secteur ajoute ce qui lui est propre
  (ordres de fabrication et maintenance en industrie, baux et loyers en immobilier, subventions et dons en association…).

## Architecture : un module = une définition, pas une table
Tout repose sur **une seule table** `sector_records` (protégée par RLS comme les autres, politique `tenant_isolation`).
Colonnes communes : référence, titre, tiers, statut, montant, quantité, date, échéance ; champs propres au module dans `data` (jsonb).

| Fichier | Rôle |
|---|---|
| `backend/src/modules/sector-modules/sector-modules.types.ts` | types et constructeurs (`txt`, `sel`, `st`, `kpi`, `modules(secteur)`…) |
| `backend/src/modules/sector-modules/defs/*.ts` | les 19 jeux de modules (trade, industry, hospitality, services) |
| `backend/src/modules/sector-modules/sector-modules.defs.ts` | registre (`ALL_PACKS`, `packFor(secteur)`) |
| `backend/src/modules/sector-modules/sector-modules.service.ts` | liste/création/modification/suppression, validation, numérotation, tableau de bord |
| `frontend/lib/sectorModules.ts`, `components/dashboard/MetierDashboard.tsx` (bloc « métier » du tableau de bord), `app/dashboard/sector/[module]` | écrans génériques construits depuis les définitions |

API (toutes derrière `JwtAuthGuard`, ressource de droits `sector`) :
`GET /sector/pack`, `GET /sector/dashboard`, `GET|POST /sector/records/:module`, `PUT|DELETE /sector/records/:module/:id`.

## Droits, données sensibles, archivage
Deux niveaux : le garde global vérifie la ressource `sector` (méthode HTTP → voir / créer / modifier / supprimer) ; puis le service vérifie, **par module et par
action**, le droit général ET celui de la **famille de données** du module (`sector-modules.access.ts`) :

| Famille | Droit | Modules (exemples) | Rôles par défaut |
|---|---|---|---|
| (opérationnel) | `sector:*` | fabrication, chambres, biens, stocks… | tous (le lecteur lit, le magasinier saisit) |
| finance | `sector_finance:*` | loyers, baux, scolarité, dons, subventions, situations, plafonds de crédit | propriétaire, responsable, comptable |
| rémunérations | `sector_hr:*` | commissions, vacations, formateurs | propriétaire, responsable ; comptable en lecture |
| données personnelles | `sector_personal:*` | prospects, adhérents, apprenants, véhicules clients | propriétaire, responsable, commercial |

Actions : `view`, `create`, `edit`, `delete` (= **archiver**), `restore`. Un module non autorisé disparaît du menu, du tableau de bord et des listes (403 en accès direct).
Le propriétaire peut accorder une famille à un membre (Équipe → droits supplémentaires, ex. `sector_finance:view`). Les indicateurs du socle (chiffre d'affaires,
créances, employés…) exigent aussi le droit de lecture du module concerné.

**Aucune suppression définitive** : « supprimer » archive (`archivedAt`, `archivedBy`) ; l'enregistrement quitte listes, totaux et indicateurs et se restaure
(`POST …/restore`). Chaque création, modification (avant → après), changement de statut, archivage et restauration est écrit dans `sector_record_events`
(même transaction, RLS) et consultable (`GET …/:id/history`).

**Relations** : chaque module peut se rattacher à une vraie fiche du cœur (client, fournisseur, produit, employé — identifiant vérifié dans la société, droit de lecture exigé) et à un enregistrement parent d’un autre module du même secteur (`sector-modules.links.ts`) ; l’historique trace les liens ajoutés ou retirés, et on n’archive pas un parent qui a des enfants actifs.

**Workflows** : treize modules clés (ordres de fabrication, réservations, situations de travaux, loyers, subventions, retours, commandes web…) n’acceptent que les transitions de leur cycle ; un état final ne se rouvre pas. Une correction passe par `forceStatus: true` et le droit `sector:restore`, et reste tracée (`workflowOverride`). Un nouvel enregistrement démarre au premier statut.

**Indicateurs** : un statut `void` (annulé, refusé, perdu, absent, retourné) ne compte dans aucun total sauf si l'indicateur le nomme ; `counted` limite un montant aux
opérations abouties (dons reçus, remboursements effectués, séjours confirmés, réparations acceptées).

**Validations** : montants et quantités ≥ 0 (sauf `signedAmount` / `signedQuantity` / `signed`), `min` / `max` par champ (taux 0–100), échéance ≥ date de l'opération
(y compris en modification partielle), `unique` (n° de série, VIN, lot, carte) parmi les enregistrements actifs.

## Ajouter un module à un secteur
Dans `defs/<famille>.ts`, ajouter un appel au constructeur du secteur :
```ts
manufacturing('audits', 'AUD', L('Audits internes', 'Internal audits', 'Auditorías internas'), L('contrôle', 'check', 'control'), {
  titleLabel: L('Lot ou produit', 'Batch or product', 'Lote o producto'),
  due: L('À contrôler avant le', 'Check before', 'Controlar antes del'),
  fields: [sel('result', L('Résultat', 'Result', 'Resultado'), [['ok', L('Conforme', 'Compliant', 'Conforme')], ['ko', L('Non conforme', 'Non-compliant', 'No conforme')]])],
  statuses: [S.planned, S.inProgress, S.done],
}),
```
Aucune migration, aucun écran à écrire. Règles (vérifiées par `test/unit/sector-modules.spec.ts`) : préfixe de référence unique dans le secteur,
textes dans les trois langues, au moins un statut, un statut final (`done`) pour tout module à échéance (et tout statut `void` est final), indicateurs qui pointent vers des modules/statuts existants. Un module qui porte de l'argent, une rémunération ou des données personnelles se classe dans `MODULE_FAMILY` (`sector-modules.access.ts`).
Les libellés des indicateurs doivent dire ce que leur **portée** compte (`open` = non terminés, `overdue` = non terminés et échéance dépassée, `month` = daté du mois).

## Ajouter un secteur
1. `saas-defaults.ts` : entrée dans `DEFAULT_SECTORS` (avant `other`), modules génériques conseillés, catégories d'exemple ; incrémenter `CATALOG_VERSION`.
2. `saas-settings.service.ts` : une étape `upgradeToVn` qui insère le secteur dans les bases déjà installées (sans toucher à ce que l'administrateur a modifié).
3. `frontend/lib/catalog.ts` (nom, description, modules dans les 3 langues) et `components/site/SectorIcon.tsx` ; `catalog-sync.spec.ts` vérifie la concordance.
4. `defs/…` : le `SectorPack` du secteur (modules, indicateurs, courbe) et son entrée dans `ALL_PACKS`.

## Tests
- `backend/test/unit/sector-modules.spec.ts` : cohérence des 19 jeux de définitions, validation des saisies, calcul des indicateurs.
- `backend/test/unit/sector-modules-phase1.spec.ts` : indicateurs sans opérations annulées, droits par famille et par rôle, validations, historique.
- `backend/test/e2e/sector.e2e.js` : API réelle sous RLS avec un rôle ordinaire — modules par secteur, numérotation, validation,
  cloisonnement entre sociétés, archivage / restauration / historique, KPI sans annulés, droits par rôle et par famille (lecteur, commercial, comptable,
  magasinier), tableau de bord. Lancer : `E2E_ADMIN_URL=postgres://… E2E_RLS=1 E2E_ONLY=sector npm run test:e2e`.


## Facturer, exporter, alerter

- **Facturer** (`POST /sector/records/:module/:id/invoice`) : crée un brouillon de facture client dans Documents. Modules et statuts éligibles : voir `sector-modules.billing.ts`. Le montant du module est traité comme **HT**. Rien n'est numéroté, stocké ni comptabilisé avant la validation dans Documents.
- **Export Excel** (`GET /sector/records/:module/export?lang=fr|en|es` + filtres de la liste).
- **Alertes** (`GET /sector/alerts`).

## Industrie : nomenclatures et fabrication (niveau 3)

- `GET|PUT /sector/records/bom/:id/lines` : composants (≤ 200 lignes, un produit une seule fois, produits stockables de la société).
- `POST /sector/records/work_orders/:id/complete` `{ produced?, scrap?, warehouseId? }` : consommation = quantité par lot × (produites + rebuts) ÷ sortie du lot ; entrée du produit fini au coût de revient (matières ÷ unités bonnes). Prérequis : ordre lancé ou en cours, produit fini et nomenclature **active** rattachés, stock suffisant (jamais de stock négatif).

## Hôtellerie, immobilier, BTP, restauration, PDF, alertes

- Réservation : `data.room` doit correspondre au n° de chambre ; chevauchement → 409 ; contrôle sur l'état final (création et modification), verrou par chambre.
- `GET /sector/availability?from=AAAA-MM-JJ&to=AAAA-MM-JJ` (366 nuits au plus).
- `POST /sector/records/leases/:id/schedule { months }` : crée des loyers « À encaisser » via la création normale (droits, validations, historique).
- Situations de travaux : n° unique par chantier (titre), avancement cumulé croissant avec le n°.
- Recettes : `GET|PUT /sector/records/recipes/:id/lines` ; `amount` = coût matière total, coût par portion = amount ÷ portions.
- `GET /sector/records/:module/:id/pdf?lang=fr|en|es`.
- Notifications : types `sector_late`, `sector_late_finance`, `sector_late_hr`, `sector_late_personal`.

## Mouvement de stock depuis un module

`POST /sector/records/:module/:id/stock { warehouseId? }` — modules : `commerce.replenishment` et `manufacturing.material_needs` (entrée, statut Reçu, coût = montant ÷ quantité), `commerce.returns` (entrée, statut Remboursé), `restaurant.waste` (sortie, statut Enregistré), `healthcare.expiry_watch` (sortie, statuts Retourné, Crédité, Détruit). Droits : `sector:edit` + `stock:edit`.
