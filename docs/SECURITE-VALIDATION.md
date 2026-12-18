# Validation des saisies et isolation entre sociétés

> Phase 3 du chantier de professionnalisation. Ce document décrit **ce qui existe et ce qui est testé**, route par route
> pour les exceptions. Les chiffres viennent de `npm run docs:audit` (inventaire généré dans `docs/AUDIT-INVENTAIRE.md`)
> et des suites de tests citées ; aucune ligne n'est une promesse sans test.

## 1. Mécanisme

### 1.1 Pipe global (`backend/src/common/validation.ts`, installé dans `main.ts`)

| Cas | Comportement |
|---|---|
| Corps typé par une classe DTO (`class-validator`) | `transform` + **liste blanche** : tout champ non déclaré est retiré en silence avant le contrôleur (y compris `__proto__` et `constructor`). |
| DTO marqué `@StrictFields()` (inscription, connexion Google, équipe, stock…) | Un champ en trop est **refusé** (400). Pour les routes où envoyer `role` ou `modules` ne peut être qu'une tentative d'abus. |
| Corps ou requête **sans** DTO (`any`, `unknown`, littéral) | Garde de **structure** appliquée à toutes ces routes : clés `__proto__` / `constructor` / `prototype` refusées à tout niveau, profondeur ≤ 12, tableaux ≤ 20 000 éléments, objets ≤ 500 clés. Le service valide ensuite champ par champ (voir § 3). |

### 1.2 Décorateurs partagés (`backend/src/common/dto.ts`)

`Amount` (montant fini, borné), `Text` (texte rogné, longueur maximale), `OptionalEmail`, `DateLike`, `Flag`, `OneOf`
(liste fermée), `FlagMap` (table de booléens), `Secret`, `StringList`, `StringMap` (table de textes courts, nombre de clés
et longueurs bornés). Toute propriété d'un DTO porte au moins un décorateur : sans décorateur la liste blanche la retirerait.

### 1.3 `plainText` (`backend/src/common/plain-text.ts`)

Les services qui lisaient `String(valeur)` enregistraient `[object Object]` quand on leur envoyait un objet, et `String(['a'])`
valait `a` pour le contrôle mais l'original était stocké. `plainText(valeur, libellé)` accepte texte, nombre, booléen ; renvoie
`''` pour `null` / absent ; **refuse** (400, « `<libellé> : un texte est attendu.` ») objet, liste et fonction. Il est branché dans
les services d'agenda, projets, logistique, secteurs (administration), enregistrements sectoriels, transporteurs et statut
d'expédition.

### 1.4 Erreurs de base de données

`backend/src/common/db-errors.filter.ts` : violation de clé étrangère (23503) → **409** avec un message clair ; entier illisible
côté base → **400** (jamais 500).

## 2. Couverture mesurée

| Mesure | Valeur | Source |
|---|--:|---|
| Routes (contrôleurs, 45) | 379 | `docs/AUDIT-INVENTAIRE.md` |
| Routes avec un corps | 141 | idem |
| … dont corps à **DTO validé** | **106** | idem |
| … dont corps sans DTO (justifiées, § 3) | **35** | idem |
| Routes avec `@Query() q: any` | **0** | idem |

Avant le chantier (audit de phase 1, même script) : 64 routes sans DTO sur 141, 16 requêtes `@Query() q: any` ; `PUT /company` (la plus exposée : plan comptable, barème de paie, logo) est
désormais typée par `UpdateCompanyDto`.

## 3. Routes sans DTO : où chacune est validée, et la preuve

Règle appliquée : **pas de route sans validation** ; quand un DTO n'est pas la bonne forme (champs dépendant du module choisi,
du secteur, de la société…), le service valide avec une **liste de champs fermée** et la preuve est un test e2e qui envoie des
valeurs absurdes et vérifie (a) le refus en 400 et (b) que **rien n'est enregistré** (nombre de lignes inchangé).
Suite : `backend/test/e2e/exceptions-validation.e2e.js` (**60 contrôles**).

| Routes | Validation (fichier → fonction) | Ce qui est refusé |
|---|---|---|
| `POST /appointments`, `PUT /appointments/:id`, `PATCH /appointments/:id/status` | `appointments.service.ts` → `clean()` | titre objet, date illisible, fin avant début, statut inconnu, client étranger |
| `POST /objectives`, `PUT /objectives/:id` | `objectives.service.ts` → `clean()` | indicateur inconnu, période inconnue, cible négative ou texte, valeur actuelle illisible (objectif libre) |
| `POST /projects`, `PUT /projects/:id`, `POST /projects/:id/tasks`, `PATCH /projects/:id/tasks/:taskId` | `projects.service.ts` → `clean()` / `cleanTask()` | statut et priorité hors liste, budget négatif, dates incohérentes, identifiants étrangers |
| `POST /transporteurs`, `PUT /transporteurs/:id` | `transporteurs.service.ts` → `clean()` | nom / e-mail / mot de passe objet, e-mail invalide |
| `PATCH /transporteur/shipments/:id/status` | `transporteur.service.ts` → `updateShipmentStatus` | statut inconnu, objet, **liste** (voir § 5) |
| `POST/PUT /logistics/client/shipments`, `PATCH …/assign`, `PATCH …/status`, `PATCH /logistics/transporteur/shipments/:id/status` | `logistics.service.ts` → `cleanText` / `cleanAmount` / `cleanDate` / `cleanStatus` / `cleanTransporteurId` | montants négatifs, dates illisibles, statut hors liste, transporteur d'une autre société ; l'ancienne route `/logistics/transporteur/…` reste fermée (403) aux comptes transporteur |
| `PUT /hr/payroll/settings` | `hr.service.ts` → `updateSettings` | taux hors 0-100, barèmes non objets, semaine de travail invalide |
| `PATCH /onboarding` | `onboarding.service.ts` → `cleanPatch` (liste blanche de types) | corps sans champ exploitable (400), types faux |
| `POST /pos/checkout` | `pos.service.ts` → `checkout` | mode inconnu, 0 ou plus de 100 lignes, quantité non entière ou hors 1…100 000, prix hors bornes |
| `POST/PUT /sector/records/:module…` (7 routes : enregistrement, planification, lignes, stock, service, clôture) | `sector-modules.service.ts` → `cleanRecordInput(def, corps)` d'après la définition du module | statut inconnu, montant / quantité / dates illisibles ou énormes, échéance avant la date, champs de type liste fermée hors liste |
| `POST/PATCH /admin/sectors…`, `…/categories…`, `…/items…`, `POST/PATCH /admin/service-offers…` (8 routes) | `saas/sectors.service.ts` → `sectorPatch` / `saveCategory` / `saveItem` / `saveOffer` | nom objet, prix et marge hors bornes, TVA hors taux autorisés, catégorie parente d'un autre secteur, code secteur inconnu |

La même suite vérifie aussi `PUT /company` (typée depuis la phase 3), `PUT /hr/payroll/settings` (barème : plus de 12 tranches
refusé) et le refus d'un stock insuffisant à la caisse. Le total de la matrice complète est donné dans le bilan final.

## 4. Isolation entre sociétés

Suite `backend/test/e2e/isolation-matrix.e2e.js` (**14 contrôles**, vrais avec et sans RLS) :

* deux sociétés commerce (A et B) et deux sociétés industrie (A2 et B2) ;
* A possède une ressource de **chaque** type cœur : clients, fournisseurs, catégories, produits + stock, employés, projets +
  tâche, ventes, achats, commandes, devis, dépenses, budget, compte bancaire, rendez-vous, objectif, transporteur,
  expédition, entrepôt, liste de prix, interaction CRM, écriture et compte comptables, congé, rapport enregistré, discussion IA ;
* **66 listes et vues** lues par B : aucune ne contient un repère de A, aucune ne répond en 5xx ;
* **84 tentatives** de B (lecture, modification, suppression, actions) sur les identifiants de A : toutes en 404 ou 403 ;
* A est **intacte** ensuite (quantité en stock, enregistrements) ;
* **15 tentatives** de B2 sur les enregistrements sectoriels de A2 : toutes refusées, A2 intact.

La base est protégée une seconde fois par la sécurité au niveau des lignes (RLS) : **47 tables** (liste dans `docs/RLS.md`,
politique `tenant_isolation`). Les tables volontairement hors RLS (`transporteurs`, `users`, `audit_logs`…) sont isolées par le
code ; la matrice ci-dessus est donc exécutée **avec et sans RLS** pour prouver que le cloisonnement ne repose pas sur une seule
couche. `docs/RLS.md` décrit le contexte de connexion par session et le test fail-closed.

## 5. Défauts trouvés et corrigés pendant la phase

| Défaut | Effet | Correction | Test |
|---|---|---|---|
| `PUT /company` acceptait n'importe quel type pour les champs texte, `accountMap` et `payrollSettings` | un objet enregistré dans l'adresse ; un plan comptable ou un barème de paie illisibles pouvaient casser la comptabilité et la paie de la société | `UpdateCompanyDto` (longueurs = tailles des colonnes, `accountMap` ≤ 120 entrées, `numbering` ≤ 40) ; `payrollSettings` n'est plus modifiable par cette route (la route dédiée `PUT /hr/payroll/settings` la valide) | `test/unit/phase3-dtos.spec.ts` (26) + e2e |
| Statut d'expédition envoyé sous forme de liste (`["delivered"]`) | le contrôle lisait `String(statut)` mais la base recevait l'original : valeur `{"delivered"}` qui sortait de tous les filtres | `plainText` puis comparaison à la liste, et **on enregistre la valeur nettoyée** | e2e « Transporteurs et expéditions » |
| Objectif libre avec valeur actuelle illisible | la progression repassait silencieusement à zéro | refus 400 avec le nom du champ | e2e « Objectifs » |
| Objets reçus là où un texte était attendu (agenda, projets, logistique, secteurs, transporteurs) | `String({a:1})` enregistré sous la forme `[object Object]` | `plainText` | e2e + unitaires |

## 6. Décisions

* **API d'administration historique** (`/admin/clients*`, `/admin/stats`, `/admin/users/:id/modules`) : **conservée**
  (aucune suppression de fonctionnalité). Elle est réservée au compte plateforme ; ses corps sont validés (`admin.dto.ts`)
  et couverts par la matrice de validation.
* **Changement de comportement documenté** : `PUT /company` ne modifie plus `payrollSettings`.
* Les trois routes de statut d'expédition restent distinctes (propriétaire, transporteur, ancienne route) : leurs droits
  n'ont pas changé.

## 7. Comment rejouer

```powershell
cd backend
npm run build
$env:E2E_ADMIN_URL = "postgres://postgres@127.0.0.1:5433/postgres"
$env:E2E_RLS = "1"
$env:E2E_ONLY = "validation-matrix"      # 100 contrôles : DTO des routes typées
bash test/e2e/run.sh
$env:E2E_ONLY = "isolation-matrix"       # 14 contrôles : société B ne voit rien de A
bash test/e2e/run.sh
$env:E2E_ONLY = "exceptions-validation"  # 60 contrôles : routes sans DTO
bash test/e2e/run.sh
npx jest test/unit/phase3-dtos.spec.ts   # 26 tests unitaires
npm run docs:audit                       # régénère les chiffres de la section 2
```
