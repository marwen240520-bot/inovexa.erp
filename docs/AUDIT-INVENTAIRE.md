# Audit d'inventaire — état réel de la plateforme (Phase 1)

> Généré par `backend/scripts/docs/audit-inventory.ts` (analyse statique du code + catalogue PostgreSQL). Ne pas modifier à la main : relancer le script.
>
> **Lecture honnête** : ce document compte et classe ce qui EXISTE dans le code. Il ne prouve pas qu'une fonctionnalité marche : « présent » ≠ « vérifié ». Les tests réellement exécutés (avec leurs résultats) figurent dans `docs/AUDIT-PHASE1-RAPPORT.md`. Les colonnes « indice » sont des heuristiques de lecture du code, à confirmer par un test.

## 1. Chiffres clés (comptés par le script)

| Élément | Nombre |
|---|---:|
| Classes de contrôleurs (API) | 45 |
| Routes HTTP déclarées | 380 |
| Entités TypeORM | 54 |
| Migrations versionnées | 34 |
| Tests unitaires jest : fichiers / cas écrits (`it`/`test`) | 32 / 379 |
| Suites de bout en bout serveur (e2e, vraie base PostgreSQL) | 27 |
| Pages de l'interface (Next.js) | 118 |
| Composants React (fichiers .tsx) | 75 |
| Tests d'interface vitest : fichiers / cas écrits | 6 / 49 |
| Parcours Playwright (navigateur réel) : fichiers / cas écrits | 11 / 28 |
| Appels d'API repérés dans l'interface (analyse statique) | 339 |
| Secteurs / modules métier par secteur | 19 / 91 |

« Cas écrits » = appels `it(`/`test(` comptés dans le code. Le nombre de cas EXÉCUTÉS est plus élevé quand un test est répété par une boucle ou `it.each` : voir le rapport pour les nombres réellement obtenus.

## 2. Contrôleurs et routes

Colonnes : routes GET / POST / PUT / PATCH / DELETE ; **RBAC** = ressource du garde global `AccessGuard` (`resourceForPath`) — « aucune » : aucun droit par rôle appliqué par le garde global ; **Contrôle dans le code** = le fichier du contrôleur contient un contrôle explicite (heuristique : `isPlatformAdmin`, `permissions.can`, `ForbiddenException`…) ; **Corps hors DTO validé** = `@Body()` qui n'est pas une classe à décorateurs `class-validator` (littéral, `any`, `interface`, classe sans décorateur) : le pipe global ne le valide pas, la validation éventuelle se fait dans le service (non mesurée ici) ; **Requête libre** = `@Query() q: any` ; **Appelées par l'UI** = routes atteintes par au moins un appel repéré dans l'interface (heuristique, sous-estime les appels dynamiques).

| Contrôleur | Chemin | GET | POST | PUT | PATCH | DEL | Garde | RBAC | Contrôle dans le code | Corps hors DTO validé | Requête libre | Appelées par l'UI |
|---|---|--:|--:|--:|--:|--:|---|---|---|--:|--:|--:|
| AppController | / | 2 | 0 | 0 | 0 | 0 | aucun (public ou garde de route) | aucune | — | 0 | 0 | 0/2 |
| AccountController | /account | 3 | 0 | 2 | 0 | 0 | JwtAuthGuard | aucune | assertOwner, ForbiddenException | 0 | 0 | 5/5 |
| AccountingController | /accounting | 11 | 8 | 1 | 0 | 0 | JwtAuthGuard | accounting | — | 0 | 0 | 15/20 |
| AdminController | /admin | 4 | 2 | 0 | 3 | 2 | JwtAuthGuard, AdminGuard | aucune | — | 0 | 0 | 0/11 |
| AdminSaasController | /admin | 10 | 12 | 1 | 4 | 4 | JwtAuthGuard, AdminGuard | aucune | — | 8 | 0 | 20/31 |
| AppointmentsController | /appointments | 3 | 1 | 1 | 1 | 1 | JwtAuthGuard | appointments | — | 3 | 0 | 6/7 |
| AuditController | /audit | 1 | 0 | 0 | 0 | 0 | JwtAuthGuard | audit | — | 0 | 0 | 0/1 |
| AuthController | /auth | 1 | 15 | 0 | 0 | 0 | aucun (public ou garde de route) | aucune | — | 0 | 0 | 2/16 |
| InvitationAcceptController | /auth/invitation | 1 | 1 | 0 | 0 | 0 | aucun (public ou garde de route) | aucune | — | 0 | 0 | 0/2 |
| CategoriesController | /categories | 2 | 1 | 1 | 0 | 1 | JwtAuthGuard | products | — | 0 | 0 | 3/5 |
| ClientModulesController | /client-modules | 4 | 0 | 1 | 0 | 1 | JwtAuthGuard | aucune | isPlatformAdmin, ForbiddenException | 0 | 0 | 0/6 |
| ClientsController | /clients | 2 | 2 | 1 | 1 | 1 | JwtAuthGuard | clients | — | 0 | 0 | 5/7 |
| CompanyController | /company | 3 | 0 | 1 | 0 | 0 | JwtAuthGuard | company | — | 0 | 0 | 3/4 |
| CrmController | /crm | 6 | 2 | 4 | 0 | 2 | JwtAuthGuard | clients, suppliers | — | 0 | 0 | 9/14 |
| DepartmentsController | /departments | 1 | 1 | 0 | 0 | 1 | JwtAuthGuard | hr | — | 0 | 0 | 1/3 |
| DocumentsController | /documents | 9 | 14 | 2 | 0 | 1 | JwtAuthGuard | documents | — | 0 | 0 | 20/26 |
| EmployeesController | /employees | 3 | 2 | 1 | 1 | 1 | JwtAuthGuard | hr | — | 0 | 0 | 5/8 |
| ExpensesController | /expenses | 1 | 1 | 0 | 0 | 1 | JwtAuthGuard | finance | — | 0 | 0 | 1/3 |
| FinanceController | /finance | 4 | 3 | 0 | 0 | 3 | JwtAuthGuard | finance | — | 0 | 0 | 7/10 |
| HrController | /hr | 5 | 7 | 2 | 0 | 1 | JwtAuthGuard | hr, payroll | — | 1 | 0 | 14/15 |
| IaController | /ia | 6 | 1 | 0 | 0 | 0 | JwtAuthGuard | reports | PermissionsService, this.permissions | 0 | 0 | 0/7 |
| InvoicesController | /invoices | 4 | 2 | 1 | 2 | 1 | JwtAuthGuard | documents | PermissionsService, this.permissions | 0 | 0 | 2/10 |
| LogisticsController | /logistics | 5 | 1 | 1 | 3 | 1 | JwtAuthGuard | logistics | ForbiddenException | 5 | 0 | 5/11 |
| NotificationsController | /notifications | 1 | 4 | 0 | 0 | 0 | JwtAuthGuard | aucune | PermissionsService, this.permissions | 0 | 0 | 5/5 |
| ObjectivesController | /objectives | 1 | 1 | 1 | 0 | 1 | JwtAuthGuard | projects | — | 2 | 0 | 3/4 |
| OnboardingController | /onboarding | 1 | 0 | 0 | 1 | 0 | JwtAuthGuard | aucune | — | 1 | 0 | 2/2 |
| OrdersController | /orders | 3 | 2 | 1 | 1 | 1 | JwtAuthGuard | orders | — | 0 | 0 | 6/8 |
| PosController | /pos | 5 | 3 | 0 | 0 | 0 | JwtAuthGuard | pos | PermissionsService, this.permissions | 1 | 0 | 7/8 |
| ProductsController | /products | 2 | 2 | 1 | 2 | 1 | JwtAuthGuard | products | — | 0 | 0 | 5/8 |
| SuggestionsController | /products/suggestions | 0 | 1 | 0 | 0 | 0 | JwtAuthGuard | products | — | 0 | 0 | 1/1 |
| ProjectsController | /projects | 3 | 2 | 1 | 1 | 2 | JwtAuthGuard | projects | — | 4 | 0 | 8/9 |
| PublicController | /public | 4 | 1 | 0 | 0 | 0 | aucun (public ou garde de route) | aucune | — | 0 | 0 | 1/5 |
| PurchasesController | /purchases | 2 | 2 | 0 | 1 | 1 | JwtAuthGuard | purchases | — | 0 | 0 | 5/6 |
| ReportsController | /reports | 6 | 1 | 0 | 0 | 1 | JwtAuthGuard | reports | PermissionsService, this.permissions | 0 | 0 | 1/8 |
| BusinessReportsController | /reports/business | 3 | 0 | 0 | 0 | 0 | JwtAuthGuard | reports | — | 0 | 0 | 3/3 |
| SalesController | /sales | 3 | 2 | 0 | 1 | 1 | JwtAuthGuard | sales | — | 0 | 0 | 5/7 |
| SectorModulesController | /sector | 14 | 7 | 2 | 0 | 1 | JwtAuthGuard | sector | — | 7 | 0 | 17/24 |
| StockController | /stock | 11 | 7 | 2 | 2 | 0 | JwtAuthGuard | stock | — | 0 | 0 | 22/22 |
| SuppliersController | /suppliers | 3 | 2 | 1 | 1 | 1 | JwtAuthGuard | suppliers | — | 0 | 0 | 5/8 |
| TeamController | /team | 3 | 5 | 0 | 1 | 2 | JwtAuthGuard | team | PermissionsService, assertOwner | 0 | 0 | 0/11 |
| TransporteurController | /transporteur | 2 | 0 | 0 | 1 | 0 | JwtAuthGuard | carrier_portal | ForbiddenException | 1 | 0 | 3/3 |
| TransporteursController | /transporteurs | 2 | 1 | 1 | 0 | 1 | JwtAuthGuard | logistics | ForbiddenException | 2 | 0 | 4/5 |
| UploadController | /upload | 1 | 1 | 1 | 0 | 1 | JwtAuthGuard | aucune | — | 0 | 0 | 2/4 |
| UsersController | /users | 2 | 0 | 0 | 2 | 0 | JwtAuthGuard | aucune | isPlatformAdmin, ForbiddenException | 0 | 0 | 4/4 |
| WorkspaceSearchController | /workspace-search | 1 | 0 | 0 | 0 | 0 | JwtAuthGuard | aucune | PermissionsService, this.permissions | 0 | 0 | 1/1 |

### Corps de requête (`@Body()`)

| Type du corps | Routes | Validé par le pipe global ? |
|---|--:|---|
| Classe DTO avec décorateurs `class-validator` | 106 | oui (liste blanche ; `@StrictFields()` = champ en trop refusé) |
| Classe sans aucun décorateur | 0 | non : la liste blanche retire tous les champs — à vérifier |
| `interface` / `type` | 0 | non (effacé à l'exécution) |
| Objet littéral `{ … }` | 4 | non |
| `any` / `object` / `Record<…>` / sans type | 31 | non |
| Type introuvable dans `src` | 0 | non (type importé d'ailleurs) |
| **Routes avec un corps** | **141** | |

Routes dont le corps n'est pas validé par le pipe global (35) — la validation peut exister dans le service : à confirmer route par route, en commençant par celles qui engagent de l'argent ou des droits :

| Route | Type du corps | Nature |
|---|---|---|
| POST /admin/sectors | `any` | any |
| PATCH /admin/sectors/:id | `any` | any |
| POST /admin/sectors/:id/categories | `any` | any |
| PATCH /admin/sectors/:id/categories/:catId | `any` | any |
| POST /admin/sectors/:id/items | `any` | any |
| PATCH /admin/sectors/:id/items/:itemId | `any` | any |
| POST /admin/service-offers | `any` | any |
| PATCH /admin/service-offers/:id | `any` | any |
| POST /appointments | `any` | any |
| PUT /appointments/:id | `any` | any |
| PATCH /appointments/:id/status | `any` | any |
| PUT /hr/payroll/settings | `any` | any |
| POST /logistics/client/shipments | `any` | any |
| PUT /logistics/client/shipments/:id | `any` | any |
| PATCH /logistics/client/shipments/:id/assign | `{ transporteurId: number }` | inline |
| PATCH /logistics/client/shipments/:id/status | `{ status: string }` | inline |
| PATCH /logistics/transporteur/shipments/:id/status | `{ status: string }` | inline |
| POST /objectives | `any` | any |
| PUT /objectives/:id | `any` | any |
| PATCH /onboarding | `any` | any |
| POST /pos/checkout | `any` | any |
| POST /projects | `any` | any |
| PUT /projects/:id | `any` | any |
| POST /projects/:id/tasks | `any` | any |
| PATCH /projects/:id/tasks/:taskId | `any` | any |
| POST /sector/records/:module | `unknown` | any |
| PUT /sector/records/:module/:id | `unknown` | any |
| POST /sector/records/:module/:id/schedule | `unknown` | any |
| PUT /sector/records/:module/:id/lines | `unknown` | any |
| POST /sector/records/:module/:id/stock | `unknown` | any |
| POST /sector/records/:module/:id/serve | `unknown` | any |
| POST /sector/records/:module/:id/complete | `unknown` | any |
| PATCH /transporteur/shipments/:id/status | `{ status: string }` | inline |
| POST /transporteurs | `any` | any |
| PUT /transporteurs/:id | `any` | any |

## 3. Modules cœur demandés par la mission

Chaque ligne agrège les contrôleurs du module. « Indice » = heuristique de lecture du code, pas une vérification fonctionnelle. **Archivage (colonne)** = l'entité du module porte une colonne d'archivage ou de désactivation (`deletedAt`, `archived`, `isActive`…) ou un `status` qui permet de désactiver/annuler la fiche (clients, fournisseurs, salariés : `inactive` ; projets, ventes, achats, commandes : `cancelled`), sinon la suppression est définitive ; **UI → API** = routes du module atteintes par l'interface / routes du module ; **Références e2e** = appels de test serveur qui visent le chemin du module (plus il est bas, moins le module est exercé).

| Module | Routes | Liste / fiche | Créer | Modifier | Supprimer | Archivage (colonne) | Export (indice) | Pagination serveur (indice) | Recherche serveur (indice) | Pages UI | UI → API | Références e2e |
|---|--:|:-:|:-:|:-:|:-:|---|:-:|:-:|:-:|--:|--:|--:|
| Recherche globale (le tableau de bord agrège les autres modules) | 1 | liste | non | non | non | sans objet | non | oui | oui | 1 | 1/1 | 8 |
| Clients | 7 | liste + fiche | oui | oui | oui | client:status | non | oui | oui | 4 | 5/7 | 109 |
| Fournisseurs | 8 | liste + fiche | oui | oui | oui | supplier:status | non | oui | oui | 1 | 5/8 | 37 |
| Produits et catégories | 14 | liste + fiche | oui | oui | oui | product:isActive | non | oui | oui | 3 | 9/14 | 150 |
| Stock | 22 | liste + fiche | oui | oui | non | warehouse:isActive, stock-count:status | non | oui | oui | 10 | 22/22 | 54 |
| Ventes | 7 | liste + fiche | oui | oui | oui | sale:status | non | oui | oui | 1 | 5/7 | 26 |
| Achats | 6 | liste + fiche | oui | oui | oui | purchase:status | non | oui | oui | 1 | 5/6 | 20 |
| Devis, factures, avoirs, règlements | 36 | liste + fiche | oui | oui | oui | invoice:status | oui | oui | oui | 15 | 22/36 | 249 |
| Commandes | 8 | liste + fiche | oui | oui | oui | order:status | non | oui | oui | 1 | 6/8 | 26 |
| Comptabilité | 20 | liste + fiche | oui | oui | non | account:active, bank-statement-line:status | oui | oui | non | 6 | 15/20 | 49 |
| Trésorerie et finance | 13 | liste | oui | non | oui | aucune | non | oui | oui | 8 | 8/13 | 60 |
| Caisse (POS) | 8 | liste + fiche | oui | non | non | cash-session:status | non | non | non | 2 | 7/8 | 40 |
| Ressources humaines et paie | 26 | liste + fiche | oui | oui | oui | employee:status, leave-request:status, payslip:status | oui | oui | oui | 4 | 20/26 | 93 |
| CRM et rendez-vous | 21 | liste + fiche | oui | oui | oui | price-list:active, appointment:status | non | oui | oui | 2 | 15/21 | 78 |
| Projets et objectifs | 13 | liste + fiche | oui | oui | oui | project:status | non | oui | oui | 2 | 11/13 | 74 |
| Logistique et transporteurs | 19 | liste + fiche | oui | oui | oui | shipment:status, transporteur:isActive | non | non | non | 4 | 12/19 | 67 |
| Notifications | 5 | liste | oui | non | non | aucune | non | oui | non | 0 | 5/5 | 23 |
| Rapports, analyses et exports | 11 | liste + fiche | oui | non | oui | aucune | oui | non | non | 14 | 4/11 | 40 |
| Assistant IA | 7 | liste | oui | non | non | aucune | oui | non | non | 5 | 0/7 | 68 |
| Utilisateurs, équipe et société | 43 | liste + fiche | oui | oui | oui | user:isActive | non | non | non | 5 | 13/43 | 324 |
| Plateforme SaaS (compte, administration) | 59 | liste + fiche | oui | oui | oui | sector:isActive | non | oui | oui | 7 | 26/59 | 216 |
| Modules métier par secteur | 24 | liste + fiche | oui | oui | oui | sector-record:archivedAt | oui | oui | oui | 2 | 17/24 | 296 |

## 4. Isolation entre sociétés (RLS) — mesurée sur la base

Mesure faite sur la base de la génération (compte « postgres » — super-utilisateur : ce compte contourne RLS, il ne sert ici qu'à LIRE le catalogue ; l'API et les tests RLS utilisent un rôle ordinaire).

| Mesure | Valeur |
|---|---:|
| Tables dans le schéma public | 66 |
| Tables avec RLS activé | 47 |
| Tables avec RLS **forcé** (appliqué même au propriétaire de la table) | 47 |
| Tables sans RLS | 19 |
| Nombre annoncé par `docs/RLS.md` | 47 |

**Tables sans RLS portant une colonne de société** (là, seul le code filtre par société) :

| Table | Colonne(s) | Exclusion documentée dans `docs/RLS.md` ? |
|---|---|:-:|
| audit_logs | userId | oui |
| notifications | userId | oui |
| paddle_subscriptions | userId | oui |
| refresh_tokens | userId | oui |
| subscription_payments | userId | oui |
| support_messages | userId | oui |
| team_invitations | ownerId | oui |
| transporteurs | clientId, userId | oui |
| users | ownerId | oui |

Tables sans RLS et sans colonne de société (données de plateforme : plans, secteurs, réglages…) : admin, auth_attempts, payment_webhook_events, plans, platform_settings, schema_migrations, sector_categories, sector_items, sectors, service_offers.

Politiques : 41 tables filtrent sur `userId`, 2 sur `clientId`, 4 par jointure sur leur table mère.

**Nommage** : la clé de société du code est la colonne `userId` (identifiant du PROPRIÉTAIRE de la société), pas `company_id`. Colonnes nommées `companyId`/`company_id` trouvées : aucune.

### Intégrité référentielle (clés étrangères) — mesurée sur la base

| Mesure | Valeur |
|---|---:|
| Clés étrangères déclarées dans le schéma public | 3 |
| Colonnes `*Id` (hors `userId`/`ownerId`) | 87 |
| …dont identifiants externes ou références polymorphes (pas de clé étrangère possible : `taxId`, `paddle*`, `entityId`, `refId`, `actorId`, `partyId`…) | 24 |
| Colonnes de référence interne | 63 |
| …avec clé étrangère | 2 |
| …**sans** clé étrangère (intégrité garantie par le code seul) | 61 |

Clés étrangères existantes : `products.categoryId` → `categories` (NO ACTION) ; `products.userId` → `users` (NO ACTION) ; `purchases.productId` → `products` (NO ACTION).

Colonnes de référence interne sans clé étrangère, par table : `appointments` (clientId) ; `bank_statement_lines` (bankAccountId, matchedPaymentId) ; `client_modules` (clientId) ; `clients` (priceListId) ; `crm_interactions` (documentId) ; `document_installments` (documentId) ; `document_lines` (documentId, productId, sourceLineId, warehouseId) ; `documents` (creditedDocumentId, warehouseId) ; `invoices` (clientId, documentId, supplierId) ; `journal_lines` (entryId) ; `leave_requests` (employeeId) ; `orders` (clientId, documentId, productId) ; `payments` (bankAccountId, creditNoteId, documentId) ; `payslips` (employeeId) ; `price_list_items` (priceListId, productId) ; `production_orders` (productId) ; `project_tasks` (projectId) ; `projects` (clientId) ; `purchases` (documentId, posSessionId) ; `sales` (documentId, posSessionId, productId) ; `sector_categories` (parentId, sectorId) ; `sector_items` (categoryId, sectorId) ; `sector_record_events` (recordId) ; `sector_record_lines` (productId, recordId) ; `sector_records` (clientId, documentId, employeeId, parentId, productId, supplierId) ; `shipments` (clientId, transporteurId) ; `stock_count_lines` (countId, productId) ; `stock_counts` (warehouseId) ; `stock_levels` (productId, warehouseId) ; `stock_lots` (productId, warehouseId) ; `stock_movements` (productId, warehouseId) ; `team_invitations` (acceptedUserId) ; `transporteurs` (clientId).

_La classification « externe / polymorphe » est une heuristique sur le NOM des colonnes (listée dans le script) ; elle sert à ne pas surcompter, pas à prouver qu'une colonne ne devrait pas avoir de clé étrangère._

## 5. Interface ↔ API : appels sans route correspondante

339 appels d'API repérés dans `frontend/app`, `components` et `lib` (chemin littéral ou gabarit `${…}` ; 12 chemins de fichiers statiques — images, vidéos, `/uploads` — exclus) ; **339** retrouvent une route du serveur (même verbe, mêmes segments, paramètres comme jokers) ; **0** n'en retrouvent aucune. Un appel « sans route » est soit un lien cassé (écran qui échoue), soit un appel dont le chemin est construit dynamiquement et que l'analyse ne sait pas lire : chaque ligne est à vérifier, aucune n'est présumée cassée.

Routes du serveur qu'aucun appel repéré n'atteint (hors authentification, administration et pages publiques) : **100** sur 380. Ce n'est pas une anomalie en soi (webhooks, API externes, appels dynamiques) ; c'est la liste de départ pour chercher des fonctions sans écran.

## 6. Secteurs et modules métier — maturité mesurée sur les définitions

Niveau 1 = suivi structuré (statuts libres) ; niveau 2 = workflow ; niveau 3 = règle métier exécutée par le serveur (calcul, disponibilité, traçabilité, écriture de stock, facture en brouillon). Source unique : `sector-modules.maturity.ts`. Un module de niveau 3 n'est « vérifié » que si une suite e2e l'exerce (voir `sector.e2e.js`).

| Secteur | Modules | Niveau 1 | Niveau 2 | Niveau 3 | Indicateurs (KPI) | Modules couverts par un KPI |
|---|--:|--:|--:|--:|--:|--:|
| commerce | 5 | 1 | 0 | 4 | 6 | 5/5 |
| wholesale | 5 | 1 | 1 | 3 | 6 | 4/5 |
| ecommerce | 4 | 1 | 2 | 1 | 6 | 4/4 |
| automotive | 4 | 1 | 1 | 2 | 6 | 3/4 |
| manufacturing | 5 | 0 | 2 | 3 | 7 | 4/5 |
| textile | 5 | 1 | 0 | 4 | 6 | 4/5 |
| agrifood | 5 | 2 | 0 | 3 | 6 | 4/5 |
| construction | 7 | 3 | 1 | 3 | 6 | 5/7 |
| energy | 5 | 0 | 2 | 3 | 6 | 4/5 |
| healthcare | 5 | 1 | 2 | 2 | 6 | 4/5 |
| beauty | 4 | 1 | 0 | 3 | 5 | 3/4 |
| restaurant | 5 | 1 | 1 | 3 | 6 | 5/5 |
| hospitality | 5 | 3 | 0 | 2 | 7 | 4/5 |
| education | 5 | 0 | 2 | 3 | 6 | 4/5 |
| services | 4 | 0 | 1 | 3 | 6 | 4/4 |
| realestate | 5 | 3 | 0 | 2 | 6 | 4/5 |
| nonprofit | 5 | 1 | 3 | 1 | 7 | 5/5 |
| logistics | 5 | 2 | 3 | 0 | 7 | 5/5 |
| other | 3 | 2 | 1 | 0 | 5 | 3/3 |
| **Total** | **91** | **24** | **22** | **45** | **116** | **78/91** |

## 7. Tests existants (inventaire écrit, pas résultats)

| Suite e2e serveur | Appels `check(` écrits |
|---|--:|
| contact.e2e.js | 11 |
| cookie-session.e2e.js | 22 |
| cookie-upgrade.e2e.js | 11 |
| docs.e2e.js | 107 |
| erp.e2e.js | 100 |
| exceptions-validation.e2e.js | 35 |
| flows.e2e.js | 98 |
| ia-routes.e2e.js | 58 |
| integrity.e2e.js | 87 |
| international.e2e.js | 101 |
| isolation-matrix.e2e.js | 15 |
| isolation.e2e.js | 17 |
| legacy-invoices.e2e.js | 35 |
| links.e2e.js | 32 |
| mass-assignment.e2e.js | 16 |
| modules.e2e.js | 79 |
| onboarding.e2e.js | 44 |
| refresh-session.e2e.js | 25 |
| rls.e2e.js | 29 |
| saas.e2e.js | 258 |
| sector-rules.e2e.js | 63 |
| sector.e2e.js | 224 |
| security.e2e.js | 98 |
| stats-sql.e2e.js | 25 |
| team-invitations.e2e.js | 44 |
| validation-matrix.e2e.js | 66 |
| validation.e2e.js | 39 |

Tests unitaires jest : 32 fichiers, 379 cas écrits. Interface : 6 fichiers vitest (49 cas écrits) et 11 fichiers Playwright (28 parcours, navigateur réel). Les e2e répètent leurs vérifications dans des boucles : le nombre exécuté est supérieur au nombre écrit.

## 8. Constats dérivés des mesures ci-dessus

Chaque constat renvoie à une table de ce document. Le classement P1/P2/P3 et le jugement sur la gravité sont dans `docs/AUDIT-PHASE1-RAPPORT.md`.

1. **Intégrité référentielle** : 2 colonne(s) de référence interne sur 63 ont une clé étrangère (3 clés étrangères au total dans le schéma) — 61 références ne sont garanties que par le code (suppression d'un parent, orphelins). Mesure faite sur le schéma, pas sur des données de production.
2. **Corps de requête** : 35 routes sur 141 (avec corps) ne passent pas par un DTO validé : AdminSaasController (8), SectorModulesController (7), LogisticsController (5), ProjectsController (4), AppointmentsController (3), ObjectivesController (2), TransporteursController (2), HrController (1), OnboardingController (1), PosController (1), TransporteurController (1).
3. **Aucune ressource RBAC dans le garde global** : /account [AccountController ; garde de contrôleur : JwtAuthGuard ; contrôle dans le code : assertOwner, ForbiddenException] ; /admin [AdminController ; garde de contrôleur : JwtAuthGuard, AdminGuard ; contrôle dans le code : —] ; /admin [AdminSaasController ; garde de contrôleur : JwtAuthGuard, AdminGuard ; contrôle dans le code : —] ; /client-modules [ClientModulesController ; garde de contrôleur : JwtAuthGuard ; contrôle dans le code : isPlatformAdmin, ForbiddenException] ; /notifications [NotificationsController ; garde de contrôleur : JwtAuthGuard ; contrôle dans le code : PermissionsService, this.permissions] ; /onboarding [OnboardingController ; garde de contrôleur : JwtAuthGuard ; contrôle dans le code : —] ; /upload [UploadController ; garde de contrôleur : JwtAuthGuard ; contrôle dans le code : —] ; /users [UsersController ; garde de contrôleur : JwtAuthGuard ; contrôle dans le code : isPlatformAdmin, ForbiddenException] ; /workspace-search [WorkspaceSearchController ; garde de contrôleur : JwtAuthGuard ; contrôle dans le code : PermissionsService, this.permissions]. Un contrôleur sans ressource RBAC n'est pas forcément ouvert : lire le garde de contrôleur et le contrôle dans le code (ex. `AdminGuard` pour /admin).
4. **Pas de pagination serveur détectée** sur les listes de : Caisse (POS), Logistique et transporteurs, Rapports, analyses et exports, Assistant IA, Utilisateurs, équipe et société.
5. **Suppression sans archivage ni statut** (la route DELETE existe, aucune colonne `deletedAt`/`archived`/`isActive` ni `status` dans les entités du module ; depuis la phase 2, la suppression d'une fiche encore référencée est de toute façon refusée en 409) : Trésorerie et finance, Rapports, analyses et exports.
6. **Pages sans appel repéré vers les routes du module** : Assistant IA (peut venir d'appels dynamiques).
7. **Maturité sectorielle** : 24 modules sur 91 restent au niveau 1 (suivi structuré, sans règle métier exécutée) : commerce.loyalty, wholesale.reseller_prices, ecommerce.campaigns, automotive.vehicles, textile.fabrics, agrifood.plots, agrifood.certifications, construction.site_diary, construction.equipment, construction.safety, healthcare.equipment, beauty.service_menu, restaurant.hygiene, hospitality.agencies, hospitality.packages, hospitality.guest_requests, realestate.properties, realestate.leads, realestate.mandates, nonprofit.members, logistics.fleet, logistics.fuel, other.assets, other.requests.

