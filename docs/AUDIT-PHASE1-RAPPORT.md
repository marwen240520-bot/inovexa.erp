# Rapport d'audit — Phase 1 (état réel) et livraison v5

Rédigé le 16 décembre 2026. Base de comparaison : commit `6ef2334` de `marwen240520-bot/inovexa.erp`.

> **Suite :** les phases 2 à 8 sont réalisées et rapportées dans [BILAN-PHASES-2-A-8.md](BILAN-PHASES-2-A-8.md) (état final, tests lancés, migrations, ce qui n'est pas fait). Ce rapport reste la photographie de la phase 1 : ses chiffres sont ceux de l'état initial.

**Rien n'a été committé, poussé ni déployé par l'assistant. Aucune migration n'a été exécutée sur une base de production.** Les sondes décrites plus bas ont été faites sur une base de développement locale, avec un compte jetable.

Ce rapport sépare trois choses : ce qui a été **mesuré** (script ou test réellement lancé), ce qui a été **lu** (code relu à la main) et ce qui reste **non vérifié**. Un document de conception n'est jamais pris pour une preuve : « présent dans le code » ne veut pas dire « fonctionne ».

---

## 0. L'essentiel

- **Phase 1 (audit d'inventaire) : faite.** Les chiffres viennent d'un script relançable (`npm run docs:audit`, résultat dans `docs/AUDIT-INVENTAIRE.md`), pas d'une estimation.
- **Votre demande « inscription par édition + pages du site » : faite et testée dans un vrai navigateur.** Avant le formulaire, le client choisit son édition (« Inovexa ERP Commerce », « Inovexa ERP BTP »… avec son logo), puis remplit le formulaire.
- **Aucun défaut bloquant (P1) n'est confirmé par une mesure.** Cela ne prouve pas qu'il n'y en a pas : voir §8.
- **Six sujets P2 (à traiter en phases 2 et 3)**, dont trois sont les plus importants : 
  1. presque aucune clé étrangère en base (2 colonnes de référence sur 63), et la suppression d'un client **facturé** réussit ;
  2. 64 routes sur 141 (celles qui reçoivent un corps) ne passent pas par un contrôle de saisie automatique ;
  3. les listes des modules cœur n'ont ni pagination ni recherche côté serveur.
- **Phases 2 à 8 : NON faites.** Ce rapport ne les déclare pas terminées. Le §10 donne, pour chacune, le critère qui permettra de dire « terminé ».

---

## 1. Périmètre, méthode et limites

| Ce qui a été fait | Comment |
|---|---|
| Inventaire du code | Script TypeScript (`backend/scripts/docs/audit-inventory.ts`) : 45 contrôleurs, 377 routes, entités, migrations, tests, pages, appels d'API de l'interface. |
| Mesure de la base | Le même script interroge le catalogue PostgreSQL (tables, RLS, politiques, clés étrangères) d'une base de **développement** migrée localement. |
| Lecture ciblée | Suppression d'un client, d'un produit, d'un document, validation du paiement en caisse et de la mise à jour de la société, page IA, page Achats. |
| Sondes sur compte jetable | Création/suppression de clients, produits, factures brouillon ; envoi de champs `id`/`userId` interdits. |
| Tests lancés | Voir §6 (tous les nombres de ce rapport viennent d'exécutions réelles). |

**Limites à connaître :**
- L'analyse est **statique** : elle lit le code, elle ne l'exécute pas. Les « indices » (pagination, recherche, export) sont des heuristiques. Un appel construit dynamiquement peut échapper au script.
- Les mesures de base portent sur le **schéma** d'une base de développement, pas sur des données de production. Je n'ai pas mesuré d'orphelins réels.
- Les 64 corps de requête non validés n'ont pas tous été relus : seuls le paiement en caisse et la mise à jour de la société l'ont été (ils valident à la main).

---

## 2. État initial mesuré

| Élément | Valeur |
|---|---:|
| Contrôleurs / routes HTTP | 45 / 377 |
| Entités / migrations | 54 / 32 |
| Tables du schéma public (base de développement) | 66 |
| Tables avec RLS activé **et forcé** | 47 (41 sur `userId`, 2 sur `clientId`, 4 par jointure sur leur table mère) |
| Tables sans RLS | 19 (dont 9 portent une colonne de société : toutes documentées dans `docs/RLS.md`) |
| Pages / composants de l'interface | 118 / 75 |
| Appels d'API repérés dans l'interface | 339 (338 retrouvent une route du serveur, 1 aucune) |
| Routes du serveur qu'aucun appel repéré n'atteint | 99 sur 377 (liste de départ pour chercher des fonctions sans écran, pas une anomalie en soi) |
| Secteurs / modules métier | 19 / 91 |
| Maturité des 91 modules | 56 au niveau 1 (suivi structuré), 4 au niveau 2 (workflow), 31 au niveau 3 (règle métier exécutée) |
| Indicateurs (KPI) sectoriels | 116, couvrant 78 modules sur 91 |
| Tests écrits | jest 29 fichiers / 333 cas ; e2e serveur 19 suites ; vitest 5 fichiers / 42 cas ; Playwright 4 fichiers / 9 cas |

Détail par module cœur (liste, création, modification, suppression, archivage, export, pagination, recherche, pages, références de tests) : `docs/AUDIT-INVENTAIRE.md`, section 3.

---

## 3. Ce que contient cette livraison

### 3.1 Inscription par édition
- Avant tout champ, l'écran d'inscription affiche les **19 éditions** en cartes : logo, nom (« Inovexa ERP Commerce »…), accroche et puces de modules. Une **recherche** filtre par métier ou par module et dit quand rien ne correspond. Un bouton « Polyvalent » reste disponible.
- Après le choix, le formulaire s'ouvre avec un rappel de l'édition et de ses modules, et un lien pour en changer.
- Un lien `/auth/register?sector=textile` ouvre directement le formulaire de l'édition choisie.
- Les 19 logos sont dans `frontend/public/images/editions/` (SVG, 80 Ko au total).

### 3.2 Pages du site
- **Produits** : une fiche par édition avec ses **vrais modules** (générés depuis les définitions du serveur, pas recopiés à la main) et un lien « Créer mon compte » qui ouvre l'inscription sur cette édition.
- **Accueil** : bloc des éditions avec logos, qui mène à leur fiche. **Contact** : seul un titre est corrigé (majuscule en trop, FR/EN/ES) ; la page n'a pas été refondue.

### 3.3 Une seule source pour les éditions et la maturité
- `frontend/lib/editionModules.ts` est **généré** depuis les définitions du serveur (`npm run docs:editions`). Un test unitaire échoue si le fichier est périmé (garde-fou contre la dérive).
- Les niveaux de maturité 1/2/3 viennent d'un seul fichier (`sector-modules.maturity.ts`) utilisé par le catalogue et l'audit. Le catalogue régénéré est identique octet pour octet à celui d'avant.

### 3.4 Audit d'inventaire
`npm run docs:audit` produit `docs/AUDIT-INVENTAIRE.md`. Il mesure aussi l'isolation (RLS) et l'intégrité référentielle sur la base indiquée par `DATABASE_URL`.

### 3.5 Isolation : documentation et test
- `team_invitations` (invitations d'équipe) n'a pas de RLS : l'acceptation se fait avant l'identification, par jeton haché. C'est désormais **expliqué dans `docs/RLS.md`** et **testé** : une seconde société ne peut ni lister, ni renvoyer, ni supprimer les invitations de la première (5 contrôles ajoutés, 38 → 43).
- Un test e2e dépendait de la date du jour (alerte « échéance sous 7 jours ») : il est devenu indépendant de la date.

### 3.6 Fichiers
113 fichiers diffèrent du commit de base. En les comparant à toutes vos livraisons précédentes (zips phase 1 à v4) :

| | Fichiers |
|---|---:|
| Identiques à ce que vous avez déjà reçu | 52 |
| Déjà livrés, puis modifiés | 7 |
| **Jamais livrés** | **54** |

Les 54 fichiers jamais livrés : les 19 logos, les 6 contenus de pages du site, 5 composants du site, 3 composants d'authentification, 2 composants d'accueil, la page d'inscription, la feuille de style du site, 2 fichiers de bibliothèque, 4 tests navigateur, 1 test vitest, 2 tests unitaires, 1 test e2e, 2 fichiers du moteur sectoriel (éditions, maturité), 2 scripts de génération, `backend/package.json` (3 scripts ajoutés, aucune dépendance), `docs/AUDIT-INVENTAIRE.md` et ce rapport (`docs/AUDIT-PHASE1-RAPPORT.md`, nommé ainsi car le dépôt interdit les fichiers `RAPPORT-*.md`).

Les 7 fichiers modifiés depuis la dernière livraison : `CHANGELOG.md`, `docs/RLS.md`, `backend/scripts/docs/sector-catalogue.ts`, `backend/test/e2e/sector.e2e.js` et 3 fichiers du moteur sectoriel (`manufacturing.service.ts`, `sector-modules.manufacturing.ts`, `sector-modules.service.ts`, qui partagent maintenant la liste des modules à lignes).

**Aucune fonctionnalité existante n'a été supprimée.** Dans cette livraison, aucun module métier du tableau de bord (clients, ventes, achats, stock, facturation, comptabilité, RH…) n'est modifié : côté interface, les fichiers touchés sont l'inscription et ses composants, le site public et les tests ; côté serveur, le moteur des modules sectoriels, les scripts de génération et les tests.

---

## 4. Constats

Classement : **P1** = bloquant (perte ou fuite de données, faille d'isolation) ; **P2** = à corriger avant une mise en production sérieuse ; **P3** = amélioration ou point à connaître.

### P1 — aucun confirmé

Ce qui a été cherché et **n'a rien donné** : lecture d'une autre société (RLS, suite `isolation`, suite `rls`), envoi de `id`/`userId` pour s'approprier une ligne (suite `mass-assignment`, plus une sonde sur projets, dépenses et employés : l'`id` fourni est ignoré), invitations d'équipe d'une autre société (nouveau test). Absence de preuve ≠ preuve d'absence : voir §8.

### P2

| # | Constat | Preuve | Risque | Proposition (phase) |
|---|---|---|---|---|
| P2-1 | **Clés étrangères quasi absentes.** 3 clés étrangères dans tout le schéma ; sur 63 colonnes de référence interne, 2 en ont une (`products.categoryId`, `purchases.productId`). | Audit §4 bis. Sonde : supprimer un client qui a une facture brouillon → **200** ; la facture reste, avec son instantané (nom, identifiant fiscal, adresse) mais son `partyId` ne pointe plus vers rien. Supprimer un produit lié à un achat → 409 (seule clé existante) ; lié seulement à une ligne de facture → 200. | Références orphelines (relevés, CRM, écritures par tiers, mouvements de stock) ; perte irréversible d'une fiche. **Atténuant** : le document facture reste lisible grâce à son instantané. | Refuser la suppression d'un tiers ou produit référencé (409 clair) et proposer l'archivage ; ajouter les clés en deux temps (`NOT VALID` puis `VALIDATE`) après comptage des orphelins sur une copie des vraies données (phase 2, migration sur autorisation). |
| P2-2 | **Suppression définitive sans archivage** (constat initial : « 11 modules cœur »). **Correction du constat après relecture du code en phase 2** : ce chiffre venait d'une heuristique trop étroite (colonnes `deletedAt`/`archived`/`isActive` seulement). Clients, fournisseurs et salariés ont déjà un `status` (`active`/`inactive`, route `PATCH :id/status`) ; projets, ventes, achats et commandes ont un statut avec `cancelled` ; les dépôts ont `isActive`. Seuls les **produits** n'avaient aucun moyen d'être retirés sans être détruits. | Audit §3 (colonne « Archivage ») et constat 5 de l'audit régénéré : il ne reste que « Trésorerie et finance » et « Rapports » sans archivage ni statut (saisies sans référence entrante). | Un clic pouvait détruire une fiche **produit** déjà vendue ou stockée. **Atténuant** : une facture émise ne se supprime pas (seuls les brouillons : `lockDraft`). | **Traité en phase 2** : un produit référencé ne se supprime plus (409 clair) et peut être **archivé / restauré** (migration `1797390000000-ProductsArchive`, colonne `isActive`, `PATCH /products/:id/archive` et `/restore`, `GET /products?archived=true|all`, bouton « Archiver » et bascule « Voir les archivés » sur la page Produits). Audit corrigé (reconnaît le statut). |
| P2-3 | **Saisie non validée automatiquement** : 64 routes sur 141 (avec corps) ; 16 routes lisent `@Query() q: any`. | Audit §2 et finding 3/4. Par contrôleur : AdminSaasController 13, SectorModulesController 7, LogisticsController 5, ProjectsController 4, AdminController 3, AppointmentsController 3… (liste complète dans l'audit). Relus : paiement en caisse et mise à jour de la société, qui valident à la main. | Valeur absurde → erreur 500 ou donnée incorrecte stockée. Les 62 autres n'ont pas été relus. | DTO avec `@StrictFields()` d'abord sur les routes qui touchent l'argent et le stock (phase 3). |
| P2-4 | **Pas de pagination ni de recherche côté serveur** sur les listes de 14 modules, dont 12 modules métier (clients, fournisseurs, produits, ventes, achats, commandes, trésorerie, caisse, RH, projets, logistique, rapports) ; s'y ajoutent l'assistant IA et l'équipe. | Audit §3 ; vérifié par `grep` : ces contrôleurs n'ont aucun `@Query`. La page IA charge 12 listes complètes d'un coup. | Lenteur et mémoire quand une société dépasse quelques milliers de lignes. **Non mesuré** : aucun jeu de données volumineux n'a été testé. | Paramètres optionnels `page`/`limit`/`q`, réponse inchangée par défaut pour ne rien casser (phase 2), puis mesure (phase 7). |
| P2-5 | **Assistant IA non vérifié de bout en bout.** Les 7 routes `/ia/*` du serveur ne sont appelées par aucun écran ; l'écran IA charge les listes et calcule dans le navigateur ; le chat passe par une route Next (`app/api/ai/chat`). 3 références de test seulement. | Audit §3 (« 0/7 », 3 références e2e) et lecture de `AiApp.tsx`. | On ne peut pas annoncer l'IA comme validée. | Décider quelles routes garder ; tests (phase 5/6). |
| P2-6 | **API d'administration héritée** : 11 routes (`/admin/clients*`, `/admin/stats`, `/admin/users/:id/modules`) qu'aucun écran n'appelle ; elles sont couvertes par la suite e2e `saas` (7 références). 99 routes sans appel d'interface au total. | Audit §2 et §5. | Surface d'attaque et dette si elles sont mortes ; **mais aucune ne doit être supprimée sans votre accord**. | Confirmer avec vous l'usage (phase 3). |

### P3

| # | Constat | Détail |
|---|---|---|
| P3-1 | Achats : si `PATCH /purchases/:id/status` échoue, l'écran retombe sur `PUT /purchases/:id`, qui n'existe pas (toujours 404) et **masque le vrai message d'erreur** du serveur. | `frontend/app/dashboard/purchases/page.tsx` ligne 461. Seul appel d'interface sans route. **Corrigé en phase 2** : la page n'appelle plus qu'une route (`PATCH /purchases/:id/status`) et affiche le message exact du serveur ; l'ancien repli vers `PUT /purchases/:id` est supprimé. |
| P3-2 | 56 modules sectoriels sur 91 sont au niveau 1 (suivi structuré, sans règle métier exécutée). | Liste dans l'audit §8. Tous n'ont pas besoin d'une règle : décision par secteur avec vous (phase 4). |
| P3-3 | Peu de tests e2e sur : recherche globale (3 appels de test), achats (4), IA (3). | Audit §3. |
| P3-4 | La clé de société est la colonne `userId` (identifiant du propriétaire), pas `company_id`. | Simple question de nom, documentée dans `docs/RLS.md`. À savoir pour les futures requêtes. |
| P3-5 | Le test navigateur « session par cookie » est fragile sur un serveur de dev froid (voir §6). L'analytique Vercel est bloquée par la politique de sécurité en dev (message dans la console, sans effet sur l'usage). | À rendre robuste en phase 6. |

---

## 5. Ce qui tient (mesuré)

- **RLS** : 47 tables protégées, toutes avec RLS **forcé** (appliqué même au propriétaire de la table) ; le nombre annoncé par `docs/RLS.md` (47) est celui de la base. Aucune table avec colonne de société, sans RLS, ne reste sans explication.
- **Documents validés** (devis, factures, avoirs) : ni modifiables ni supprimables (409) ; seuls les brouillons se suppriment. Vérifié par la suite e2e `docs` (« document validé NON supprimable »).
- **Isolation** : suites `isolation` (16 contrôles), `rls` (87), `mass-assignment` (16), `security` (107), `team-invitations` (43) : 0 échec.
- **Interface ↔ serveur** : 338 appels sur 339 retrouvent une route (même verbe, mêmes segments).

---

## 6. Tests réellement exécutés

Tous lancés sur la version finale livrée.

### Serveur
| Contrôle | Résultat |
|---|---|
| `tsc --noEmit` | 0 erreur |
| `npm run lint` (cliquet à 456 avertissements) | 456 avertissements, **0 erreur** |
| `npx jest` | 29 suites, **381 tests réussis** |
| `npm run build` | réussi |
| e2e serveur, 19 suites, **RLS actif**, base PostgreSQL neuve | **1 488 contrôles réussis, 0 échec** |

Détail des 19 suites : contact 10, cookie-session 21, cookie-upgrade 10, docs 107, erp 104, international 101, isolation 16, legacy-invoices 35, links 34, mass-assignment 16, modules 100, onboarding 43, refresh-session 24, rls 87, saas 301, sector 230, security 107, team-invitations 43, validation 99.

### Interface
| Contrôle | Résultat |
|---|---|
| `tsc --noEmit` | 0 erreur |
| eslint (cliquet à 157 avertissements) | 157 avertissements, **0 erreur** |
| vitest | 5 fichiers, **58 tests réussis** |
| Build de production (copie de travail, hors ligne, polices Google simulées) | compilé, 118 pages statiques ; servi par `next start` : `/products` affiche 19 cartes d'édition et 19 liens d'inscription, `/auth/register` et `/` répondent 200 |
| **Playwright (Chromium réel), 9 tests** | **9 réussis** : inscription par édition (6), parcours facture (1), langues des factures (1), session par cookie (1, en mode cookie) |

Précisions :
- **Session par cookie** : au premier essai, ce test a échoué. Son jeton ne dure que 10 s ; le serveur de développement a compilé la page `/dashboard` à froid en 9,8 s, donc le cookie avait expiré avant la lecture. Relancé serveur chaud, il passe (5,4 s). Je n'y vois pas de régression du produit, mais le test reste fragile (P3-5).
- Les écrans d'inscription et du site ont aussi été regardés dans Chromium sur captures d'écran pendant le développement (non livrées).

### Le zip lui-même
Contrôle de livraison : le zip appliqué sur un export **neuf** du commit de base (aucun autre fichier de mon poste) → `tsc` sans erreur côté serveur et côté interface, jest **29 suites / 381 tests réussis**, vitest **5 fichiers / 58 tests réussis**. Le zip contient 113 fichiers (aucun PDF de test, journal, dossier de build ni secret) et passe `scripts/ci/forbidden-files.sh` (« Aucun fichier interdit »).

### Non exécuté
- Aucun test de charge, ni de performance sur gros volume.
- Pas de vérification systématique de l'affichage mobile (responsive) : prévue en phase 6.
- Pas d'audit d'accessibilité.
- Pas d'essai sur une base de production, ni sur une copie de vos vraies données.
- Les tests navigateur ont tourné sur le serveur de développement, pas sur un déploiement.

---

## 7. Migrations

**Aucune migration nouvelle dans cette livraison.** Les 5 migrations des modules sectoriels (`1797342737570-SectorModules` à `1797346244696-SectorModulesManufacturing`) viennent de vos livraisons précédentes ; elles doivent être jouées sur toute base qui ne les a pas encore reçues. **Ne rien exécuter en production sans sauvegarde et sans votre autorisation explicite.**

---

## 8. Risques restants

- **Intégrité des données** (P2-1, P2-2) : tant que ces points ne sont pas traités, une suppression peut laisser des références orphelines.
- **Saisie** (P2-3) : les routes non validées reposent sur le code de chaque service.
- **Performance** (P2-4) : inconnue au-delà de petits volumes.
- **Génération** : si les définitions de secteurs changent, relancer `npm run docs:editions`, `docs:catalogue` et `docs:audit`. Le test de dérive signale un fichier d'éditions périmé.
- **Audit statique** : faux positifs et faux négatifs possibles. Les constats cités ont été recoupés (par `grep`, lecture ou sonde) quand c'était possible, pas tous.
- **Fiabilité des preuves** : les tests tournent sur des bases de test avec peu de données ; ils ne remplacent pas un essai sur des données réelles.

---

## 9. Avant une mise en production

1. Sauvegarde complète de la base, **avec un essai de restauration**.
2. Jouer les migrations d'abord sur une **copie** ; relever la durée.
3. Vérifier que le compte de base utilisé par l'API **n'est ni super-utilisateur ni `BYPASSRLS`** (sinon la RLS est contournée). `npm run docs:audit` avec la même `DATABASE_URL` que l'API l'affiche dans sa section 4.
4. Variables d'environnement : adresses publiques en **https** (`API_PUBLIC_URL`, `FRONTEND_URL`), `SMTP_*` (sans eux : pas de vérification d'email ni de « mot de passe oublié »), secret JWT fort. Le démarrage de l'API signale déjà ces deux manques.
5. `npm run build` des deux côtés **avec accès Internet** (polices Google ; mon build a été fait hors ligne avec une police simulée).
6. Rejouer jest, les 19 suites e2e avec RLS, vitest et Playwright sur l'environnement de préparation.
7. Plan de retour arrière : tag git de la version actuelle + procédure de restauration testée.
8. Votre autorisation écrite avant tout déploiement.

---

## 10. Plan des phases 2 à 8

> Réalisé : voir [BILAN-PHASES-2-A-8.md](BILAN-PHASES-2-A-8.md) § 0 pour le statut de chaque phase (la phase 7 est partielle : les écrans qui chargent des listes entières ne sont pas réécrits).

Une phase n'est « terminée » que si **tous** ses critères sont remplis, avec les tests lancés et leurs nombres dans le rapport.

| Phase | Contenu | Critère de fin |
|---|---|---|
| **1** Audit et inventaire | Fait (ce rapport). | Inventaire généré, constats prouvés, limites dites. ✔ |
| **2** Corrections du cœur ERP | P2-1 (refus de suppression si référencé, 409 clair), P2-2 (archivage), P2-4 (pagination/recherche optionnelles), P3-1. | Un test e2e par correction ; réponses actuelles inchangées sans paramètre ; jest, e2e, lint et tsc au vert ; zéro fonctionnalité retirée. |
| **3** Sécurité et isolation | P2-3 (DTO sur les 64 corps et 16 requêtes libres, par ordre de risque), P2-6, matrice « société B ne lit ni ne modifie rien de A » sur chaque liste cœur. | Matrice automatique dans la suite e2e ; aucune route de saisie sans validation (ou exception justifiée par écrit). |
| **4** Secteurs et 91 modules | Décider avec vous quels modules de niveau 1 reçoivent une règle (P3-2). | Chaque module relevé : règle + test unitaire + contrôle e2e + catalogue régénéré. |
| **5** Stock, facturation, comptabilité | Scénarios de bout en bout : facture → stock → écritures → trésorerie, y compris depuis les modules sectoriels ; IA (P2-5). | Scénarios e2e avec journal équilibré et mouvements de stock cohérents. |
| **6** Interface et Playwright | Parcours des modules cœur (client, produit, devis → facture → règlement, caisse, RH), mobile, états vides et d'erreur, cookie robuste (P3-5). | Parcours verts, sans erreur console, captures desktop et mobile relues. |
| **7** Performance | Jeu de données volumineux, mesure des listes et de la page IA, index. | Temps avant/après chiffrés ; seuils fixés ensemble. |
| **8** Tests globaux, documentation, préparation prod | Matrice complète, runbook, retour arrière, essai des migrations sur copie de vos données (avec autorisation). | Rapport final avec tests lancés, migrations, risques restants. |

**Ce qui n'est PAS terminé aujourd'hui** : les phases 2 à 8 ; la relecture des 62 corps de requête non validés ; toute mesure de performance ; l'audit de l'interface des modules cœur (seuls l'inscription et les pages publiques ont été testées en navigateur) ; l'essai sur données réelles.

---

## 11. Appliquer la livraison (PowerShell 5.1)

```powershell
cd C:\inovexa-erp
git status                                  # doit être propre avant de commencer
git checkout -b feature/inscription-par-edition
Copy-Item "$env:USERPROFILE\Downloads\Inovexa-complet-v5.zip" .
Expand-Archive -Path .\Inovexa-complet-v5.zip -DestinationPath . -Force
Remove-Item .\Inovexa-complet-v5.zip
git status --short                          # 61 fichiers réellement nouveaux ou modifiés
```

Contrôles (aucune dépendance nouvelle : pas de `npm ci` nécessaire) :

```powershell
cd C:\inovexa-erp\backend
npx tsc --noEmit
npm run lint
npx jest
npm run build
cd ..\frontend
npx tsc --noEmit
npx vitest run
npm run build
```

Commit et envoi, **à lancer par vous** (rien n'est poussé par l'assistant) :

```powershell
cd C:\inovexa-erp
git add -A
git commit -m "feat(site): inscription par édition Inovexa, pages du site, audit d'inventaire (phase 1)"
git push -u origin feature/inscription-par-edition     # puis ouvrir une demande de fusion
```

Si vous préférez votre habitude (directement sur `main`), remplacez les deux premières lignes du bloc d'application par `git checkout main` et la dernière commande par `git push origin main`.
