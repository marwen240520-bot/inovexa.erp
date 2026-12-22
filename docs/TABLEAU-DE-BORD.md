# Tableau de bord unique (v10)

La page `/dashboard` de chaque société est **une seule page**, qui regroupe l'ancien tableau de bord général et l'ancien tableau de bord du secteur (le métier), puis
ajoute **au moins un indicateur pour chaque page de chaque module ouvert**. Elle est construite à partir des modules que la société a ouverts (`users.modules`) :
deux sociétés n'ont donc pas la même page, ni deux membres d'une équipe qui n'ont pas les mêmes droits.

Rien n'est retiré côté données : aucune migration, aucune table modifiée. Les pages des modules du métier (`/dashboard/sector/<module>`) restent. Seule la **page**
du tableau de bord du secteur (`/dashboard/sector`) disparaît : son adresse redirige (307) vers le bloc « métier » du tableau de bord (`/dashboard#metier`).

## Ce que la page affiche, dans cet ordre
1. **Bandeau habituel** (salutation, recherche, cloche, thème, profil) et guide de démarrage — inchangés.
2. **Vos modules** (ordinateur seulement, largeur ≥ 1024 px) : la grille d'icônes de la v8, une carte par rubrique du menu. Inchangée.
3. **Actualiser** : relit tout sans cache ; l'heure de la dernière lecture est affichée.
4. **Vue d'ensemble** : jusqu'à quatre chiffres clés, les premiers disponibles dans cet ordre : chiffre d'affaires du mois, achats du mois, résultat du mois, trésorerie, créances,
   commandes en attente, stock sous le seuil, clients… (`HEADLINE_PRIORITY`, `lib/homeOverview.ts`) : une société qui n'a pas ouvert la Finance voit donc d'autres chiffres, jamais un trou.
5. **Actions rapides** : celles d'un module (nouvelle vente, produit, client, rapports) n'apparaissent que si le module est ouvert ; profil et paramètres toujours.
6. **Le métier** (tableau de bord du secteur, ancre `#metier`) : titre de l'édition, indicateurs du métier, alertes, graphiques, modules du métier, échéances dépassées,
   dernières saisies. C'est exactement le contenu de l'ancien tableau de bord du secteur ; il est lu par `/sector/dashboard`, `/sector/alerts` et `/sector/pack` (inchangés).
   Il n'apparaît que pour les rôles qui ont le droit « secteur : lecture ».
7. **Activité** (si Ventes, Achats, Commandes ou Factures sont ouverts) : ventes et achats par période (jour, semaine, mois, trimestre, année), meilleurs produits,
   meilleurs clients, dernières opérations. Chaque bloc n'existe que si son module est ouvert et lisible.
8. **Indicateurs de vos modules** : une carte par module ouvert, groupées comme la barre latérale (Commercial, Approvisionnement, Stock & livraison, Finance & RH, Pilotage).
   Chaque carte montre ses **deux premiers indicateurs** ; « Tous les indicateurs (N) » ouvre les autres ; « Tout déplier » / « Tout replier » agit sur toute la page.
   Les cartes sont **repliées au chargement** (une ligne à changer si vous préférez les voir dépliées). Chaque indicateur est un lien vers **la page qu'il résume**.

Si aucun module n'est ouvert, ou si les droits ne permettent de lire aucun chiffre, la page dit pourquoi et renvoie vers « Gérer les modules ».
L'administrateur de la plateforme et le transporteur n'ont pas cette page (ce ne sont pas des sociétés) : ils gardent un accueil minimal (`components/dashboard/RoleHome.tsx`).

## Un indicateur au moins par page de chaque module
Le catalogue (`backend/src/modules/home/home.kpis.ts`) contient **79 indicateurs** répartis sur **23 entrées du menu** ; le test
`home-kpis.spec.ts` échoue si une page de `MODULE_MENUS` (le menu de chaque module) n'a aucun indicateur, et le test navigateur `accueil-bureau.spec.ts` contrôle la même chose
dans l'interface (un indicateur par page, chaque lien mène à une page qui existe). Le tableau ci-dessous est **généré depuis le code** (`HOME_KPIS`).

Les indicateurs de la **paie** (page réservée à la Tunisie) portent la mention `payroll` : le serveur les envoie, l'écran les masque pour une société hors de Tunisie.

| Entrée du menu | Module (users.modules) | Indicateur | Page ouverte au clic | Format | Droit(s) de lecture |
|---|---|---|---|---|---|
| products | products | Produits et services | `/dashboard/products` | number | products:view |
| suggestions | products | Produits à réapprovisionner | `/dashboard/products/suggestions` | number | products:view |
| categories | categories | Catégories | `/dashboard/categories` | number | products:view |
| stock | stock | Unités en stock | `/dashboard/stock` | number | stock:view |
| stock | stock | Produits en rupture | `/dashboard/stock/levels` | number | stock:view |
| stock | stock | Dépôts actifs | `/dashboard/stock/warehouses` | number | stock:view |
| stock | stock | Mouvements de stock (30 jours) | `/dashboard/stock/movements` | number | stock:view |
| stock | stock | Lots qui périment sous 30 jours | `/dashboard/stock/lots` | number | stock:view |
| stock | stock | Inventaires en cours | `/dashboard/stock/counts` | number | stock:view |
| stock | stock | Produits sous le seuil d’alerte | `/dashboard/stock/alerts` | number | stock:view |
| stock | stock | Unités sorties du stock (30 jours) | `/dashboard/stock/rotation` | number | stock:view |
| stock | stock | Valeur du stock (coût moyen) | `/dashboard/stock/valuation` | money | stock:view |
| sales | sales | Chiffre d’affaires du mois | `/dashboard/sales` | money | sales:view |
| sales | sales | Ventes du mois | `/dashboard/sales` | number | sales:view |
| purchases | purchases | Achats du mois | `/dashboard/purchases` | money | purchases:view |
| pos | pos | Encaissé en caisse aujourd’hui | `/dashboard/pos` | money | pos:view |
| pos-sessions | pos | Sessions de caisse ouvertes | `/dashboard/pos/sessions` | number | pos:view |
| orders | orders | Commandes en attente | `/dashboard/orders` | number | orders:view |
| orders | orders | Commandes du mois (montant) | `/dashboard/orders` | money | orders:view |
| clients | clients | Clients | `/dashboard/clients` | number | clients:view |
| clients | clients | Nouveaux clients du mois | `/dashboard/clients/overview` | number | clients:view |
| clients | clients | Clients à relancer | `/dashboard/clients/followups` | number | clients:view, documents:view |
| clients | clients | Listes de prix actives | `/dashboard/clients/prices` | number | clients:view |
| suppliers | suppliers | Fournisseurs | `/dashboard/suppliers` | number | suppliers:view |
| documents | invoices | Facturé ce mois (TTC) | `/dashboard/documents` | money | documents:view |
| documents | invoices | Devis en attente | `/dashboard/documents/quotes` | number | documents:view |
| documents | invoices | Bons de livraison à facturer | `/dashboard/documents/delivery-notes` | number | documents:view |
| documents | invoices | Avoirs émis ce mois | `/dashboard/documents/credit-notes` | money | documents:view |
| documents | invoices | Factures fournisseurs à payer | `/dashboard/documents/supplier-invoices` | number | documents:view |
| documents | invoices | Bons de commande en cours | `/dashboard/documents/purchase-orders` | number | documents:view |
| documents | invoices | Réceptions du mois | `/dashboard/documents/goods-receipts` | number | documents:view |
| documents | invoices | Avoirs fournisseurs du mois | `/dashboard/documents/supplier-credit-notes` | money | documents:view |
| documents | invoices | Règlements du mois | `/dashboard/documents/payments` | money | documents:view |
| documents | invoices | Créances clients | `/dashboard/documents/payments/clients` | money | documents:view |
| documents | invoices | Dettes fournisseurs | `/dashboard/documents/payments/suppliers` | money | documents:view |
| hr | hr | Employés actifs | `/dashboard/hr` | number | hr:view |
| hr | hr | Coût employeur du mois (paie) (local : payroll) | `/dashboard/hr/payroll` | money | payroll:view |
| hr | hr | Congés à valider | `/dashboard/hr/leaves` | number | hr:view |
| hr | hr | Salaires à renseigner (local : payroll) | `/dashboard/hr/payroll/settings` | number | payroll:view |
| finance | finance | Trésorerie (comptes bancaires) | `/dashboard/finance` | money | finance:view |
| finance | finance | Résultat du mois (ventes − achats − dépenses) | `/dashboard/finance/income` | money | finance:view |
| finance | finance | Situation nette estimée | `/dashboard/finance/balance` | money | finance:view |
| finance | finance | Flux de trésorerie du mois (règlements − dépenses) | `/dashboard/finance/cashflow` | money | finance:view |
| finance | finance | Dépenses du mois | `/dashboard/finance/expenses` | money | finance:view |
| finance | finance | Factures impayées | `/dashboard/finance/invoices` | number | finance:view, documents:view |
| finance | finance | Budget de l’année | `/dashboard/finance/budget` | money | finance:view |
| finance | finance | Marge de l’année (avant impôt) | `/dashboard/finance/ratios` | percent | finance:view |
| accounting | finance | Écritures du mois | `/dashboard/accounting/journal` | number | accounting:view |
| accounting | finance | Écart débit / crédit (doit être nul) | `/dashboard/accounting/balance` | money | accounting:view |
| accounting | finance | Résultat comptable de l’année | `/dashboard/accounting/result` | money | accounting:view |
| accounting | finance | TVA nette du mois (collectée − déductible) | `/dashboard/accounting/vat` | money | accounting:view |
| accounting | finance | Lignes bancaires à rapprocher | `/dashboard/accounting/bank` | number | accounting:view |
| logistics | logistics | Livraisons en cours | `/dashboard/logistics/shipments` | number | logistics:view |
| logistics | logistics | Transporteurs actifs | `/dashboard/logistics/carriers` | number | logistics:view |
| logistics | logistics | Livraisons terminées (30 jours) | `/dashboard/logistics/analytics` | number | logistics:view |
| appointments | appointments | Rendez-vous aujourd’hui | `/dashboard/appointments` | number | appointments:view |
| appointments | appointments | Rendez-vous sur 7 jours | `/dashboard/appointments` | number | appointments:view |
| projects | projects | Projets actifs | `/dashboard/projects` | number | projects:view |
| projects | projects | Tâches ouvertes | `/dashboard/projects` | number | projects:view |
| objectives | objectives | Objectifs en cours | `/dashboard/objectives` | number | projects:view |
| objectives | objectives | Avancement moyen des objectifs | `/dashboard/objectives` | percent | projects:view |
| reports | reports | Rapports générés ce mois | `/dashboard/reports/generate` | number | reports:view |
| reports | reports | Rapports sauvegardés | `/dashboard/reports/saved` | number | reports:view |
| business-reports | reports | Ventes des 30 derniers jours | `/dashboard/reports/business` | money | reports:view |
| business-reports | reports | Marge brute du mois | `/dashboard/reports/business/margins` | money | reports:view |
| business-reports | reports | Valeur de vente du stock | `/dashboard/reports/business/stock` | money | reports:view |
| analytics | analytics | Croissance du chiffre d’affaires (vs mois précédent) | `/dashboard/analytics` | percent | reports:view |
| analytics | analytics | Panier moyen (30 jours) | `/dashboard/analytics/sales` | money | reports:view |
| analytics | analytics | Produits vendus (30 jours) | `/dashboard/analytics/products` | number | reports:view |
| analytics | analytics | Clients actifs (30 jours) | `/dashboard/analytics/clients` | number | reports:view |
| analytics | analytics | Commandes (30 jours) | `/dashboard/analytics/orders` | number | reports:view |
| analytics | analytics | Taux d’encaissement des factures (12 mois) | `/dashboard/analytics/invoices` | percent | reports:view |
| analytics | analytics | Départements | `/dashboard/analytics/employees` | number | reports:view, hr:view |
| analytics | analytics | Taux de livraison (30 jours) | `/dashboard/analytics/logistics` | percent | reports:view, logistics:view |
| ai | ai | Questions posées à l’assistant | `/dashboard/ai` | number | tout membre |
| ai | ai | Questions à l’assistant (30 jours) | `/dashboard/ai/chat` | number | tout membre |
| ai | ai | CA mensuel moyen (3 derniers mois) | `/dashboard/ai/forecasts` | money | reports:view |
| ai | ai | Actions recommandées (stock + relances) | `/dashboard/ai/recommendations` | number | reports:view, stock:view, documents:view |
| ai | ai | Produits sans vente (90 jours) | `/dashboard/ai/analytics` | number | reports:view, products:view |

## Règles de calcul (à valider avec votre comptable)
- **Annulé = ignoré** : ventes, achats et commandes annulés ne comptent jamais ; pour les documents, « valide » = verrouillé et non annulé.
- **Évolution** : quand elle a un sens, l'indicateur affiche l'écart avec le **mois précédent** (flèche et pourcentage). La couleur de l'évolution n'est donnée que lorsque le sens
  est sans ambiguïté (plus de chiffre d'affaires = bien ; plus de créances = ni bien ni mal, flèche grise).
- **Couleur de la valeur** : une alerte à zéro est verte (rien à signaler) ; un résultat ou un flux négatif est rouge.
- **Résultat du mois** = ventes − achats − dépenses du mois. **Flux de trésorerie du mois** = règlements − dépenses (base encaissement). **Marge de l'année** « avant impôt ».
  **Situation nette** « estimée ». Ces définitions sont plus strictes que les anciennes approximations du tableau de bord général (voir « Décisions à valider »).
- Un indicateur dont la lecture échoue affiche « — » ; il n'efface pas le reste de la page (une requête par table).

## Serveur
Nouveau module `backend/src/modules/home/` (aucune migration) :
- `GET /home/overview` → `{ generatedAt, kpis: [{ id, entry, module, label (fr/en/es), format, tone, href, value, previous }] }`. Les indicateurs d'une même table partagent **une seule requête**
  (au plus six tables lues en même temps). Un indicateur n'est calculé que si **son module est ouvert** pour la société **et** si la personne a le droit de **lire la page qu'il résume**.
- `GET /home/activity?period=day|week|month|quarter|year` → ventes et achats par tranche (jour : 7 jours ; semaine : 4 semaines ; mois : les 12 mois de l'année ;
  trimestre : les 4 de l'année ; année : 5 ans), 5 meilleurs produits et clients, 8 dernières opérations. Période invalide → 400.
- **Multi-société et RLS** : chaque requête filtre sur la société (`$1` = `req.user.userId`, jamais une valeur de l'adresse ; livraisons et transporteurs sur `"clientId"`) et passe par la
  connexion de la requête, donc sous la protection RLS de la base. L'assistant est **personnel** : chacun ne compte que ses propres questions.
- Le garde global ne protège pas `home` comme une ressource : le droit se vérifie indicateur par indicateur. Sans jeton : 401. Administrateur de la plateforme et transporteur : aucun indicateur.
- **À déployer avant l'interface** : l'interface appelle ces deux routes.

## Interface
Composants dans `frontend/components/dashboard/` (Tailwind, dossier ajouté à `content` dans `tailwind.config.js`) : `HomeDashboard` (la page), `HeadlineBand`, `KpiTile`, `ModuleKpiCards`,
`MetierDashboard` (ex-tableau de bord du secteur), `ActivitySection`, `ModuleLauncher`, `RoleHome`. Logique pure testée : `lib/homeOverview.ts` ; appels : `lib/homeApi.ts`.
`app/dashboard/page.tsx` ne garde que l'en-tête, le guide de démarrage et le choix entre `HomeDashboard` et `RoleHome` (1438 → environ 400 lignes).
- **Téléphone** : pas de grille de modules ; même page, en une colonne ; tuiles de deux par ligne ; zones à toucher d'au moins 36 px (titres des cartes : 44 px) ; texte d'au moins 11 px.
  La taille d'une valeur diminue quand le texte est long (« −1 621,000 DT » tient sur une ligne).
- **Chargement** : l'ancienne page lisait sept listes complètes (ventes, achats, clients, produits, factures, commandes, employés) ; la nouvelle ne lit que `/home/overview`,
  `/home/activity` et les trois lectures du métier. `lib/routeData.ts` précharge le profil et `/home/overview` (testé : `tests/route-data.test.ts`) ; le bloc « métier » attend les chiffres pour ne pas sauter à l'écran.
  Si le site passait en ligne **avant** le serveur, un message d'erreur avec « Réessayer » remplacerait les indicateurs ; le bloc « métier » (routes `/sector/*`, inchangées) et le reste de l'application fonctionneraient.
- **Langues** : français, anglais, espagnol (titres, libellés des indicateurs, textes).

## Performance (mesurée)
Base jetable `inovexa_perf` (jeu de la phase 7), API de production en local, RLS actif, médiane de 3 mesures après une passe de chauffe (`BASE=http://127.0.0.1:4110 node backend/scripts/perf/measure-home.js`, à côté de `measure-perf.js`) :

| Société | Ancienne page (7 listes complètes) | Nouvelle page (`/home/overview` + `/home/activity` + 3 lectures du métier) | `/home/overview` seul |
|---|---|---|---|
| « grande » : 150 000 ventes, 20 000 produits, 20 000 clients, 150 000 mouvements de stock, 90 000 documents | 3,7 s, **114 Mo** transférés | **1,4 s, 33 Ko** | 1,2 s (72 indicateurs) |
| « moyenne » : 15 000 ventes, 2 000 produits… | 0,35 s, 11 Mo | 0,39 s, 32 Ko | 0,27 s |

Le seuil de 2 s proposé au bilan de la phase 7 pour le tableau de bord est donc **respecté** (1,4 s pour la grande société) ; l'ancien était à 3,7 s. Sur la grande société, les requêtes d'indicateurs prises une à une :
les six indicateurs « multi-tables » (résultat du mois, marge de l'année, flux de trésorerie, produits sans vente, actions recommandées, situation nette) coûtent 0,67 s à eux seuls
(la requête « ventes » : 0,22 s ; « documents » : 0,11 s ; toutes les autres sont sous 0,06 s). Piste d'amélioration **non faite et non mesurée** : lancer ces six calculs chacun dans sa propre requête, en parallèle, devrait raccourcir `/home/overview` (la base de l'essai n'a que deux cœurs,
le gain réel dépendra de votre serveur) ; elle change la règle « une requête par table » testée côté serveur, donc je ne l'ai pas faite sans votre accord.
Ces mesures sont celles d'un poste de développement (2 cœurs, base et API sur la même machine) : elles montrent l'ordre de grandeur, pas un engagement pour votre serveur.

## Ce qui est supprimé, ce qui reste
| Supprimé (définitivement) | Remplacé par |
|---|---|
| `app/dashboard/sector/page.tsx` — la page du tableau de bord du secteur | redirection `/dashboard/sector` → `/dashboard#metier` (`next.config.js`, 307) |
| `components/erp/SectorDashboard.tsx` et `SectorGlance.tsx` | `components/dashboard/MetierDashboard.tsx` (même contenu, dans la page unique) |
| `components/dashboard/HomeViewSwitch.tsx` — bouton « Accueil \| Vue générale » | la page unique |
| l'ancien tableau de bord général (sept lectures de listes, calculs dans le navigateur) | `/home/overview` et `/home/activity` |

Restent : les pages des modules du métier (`/dashboard/sector/<module>` : liste, création, modification, suppression, export), l'entrée « Mon métier » du menu (elle ouvre `/dashboard#metier` et reste
allumée sur les pages des modules du métier), la grille « Vos modules » (ordinateur), tous les droits, toutes les éditions (19) et tous les modules du métier (91).
Les liens des alertes du métier (notifications) pointent vers `/dashboard/sector/<module>` : inchangés.

## Décisions à valider
1. **Cartes de modules repliées au chargement** (deux indicateurs chacune). Pour les voir toutes dépliées : une valeur par défaut à changer dans `ModuleKpiCards.tsx`.
2. **La grille « Vos modules » reste sur ordinateur**, au-dessus du reste (demande de la v8). Elle fait double emploi avec le menu ; on peut la retirer sans toucher au reste.
3. **`/dashboard/sector` est une redirection temporaire (307)**, pas permanente : à passer en permanente quand les anciens favoris auront disparu.
4. **Définitions plus strictes** que celles de l'ancien tableau de bord général : annulés exclus partout ; flux de trésorerie sur la base encaissement ; marge « avant impôt » ; situation nette « estimée ».
   Les anciennes « approximations » fixes (25 % d'impôt, 30 % d'actifs) ne sont plus affichées. Les chiffres peuvent donc différer de ceux de l'ancienne page.
5. **Constats hors périmètre, non modifiés** : (a) le chiffre d'affaires « du mois » de l'ancien endpoint du secteur (`/sector/dashboard`, noyau) compte les ventes annulées — il n'est plus affiché
   (le tableau de bord unique utilise `revenue_month`, qui les exclut) ; (b) l'écran historique de finance (`FinanceApp.tsx`) utilise toutes les ventes, annulées comprises, avec des approximations fixes de 25 % d'impôt et 30 % d'actifs.
6. **Le magasinier voit les indicateurs de documents** (factures, devis…) si son rôle a le droit de lire les documents ; le droit est celui de la page, pas du rôle.
7. **Mise en production** : déployer le serveur avant l'interface. Aucune migration. Retour arrière : redéployer les deux versions précédentes (la route `/home/*` peut rester).

## Tests
- Jest `backend/test/unit/home-kpis.spec.ts` (27) : un indicateur au moins par page de chaque module, isolation (aucune table sans filtre de société), droits d'un membre d'équipe,
  modules fermés, couleurs, une requête par table, une table illisible n'efface pas le reste, périodes.
- e2e serveur `backend/test/e2e/home.e2e.js` (67 contrôles, RLS actif) : 79 indicateurs pour une société qui a ouvert les 19 modules, aucun indicateur vide, valeurs exactes sur un jeu de données
  (ventes annulées ignorées, mois précédent), deux sociétés étanches, un paramètre `userId` dans l'adresse sans effet, fermeture et réouverture d'un module, magasinier.
- Vitest `tests/home-overview.test.ts` (37) et `tests/route-data.test.ts` (4).
- Playwright `e2e/modules/accueil-bureau.spec.ts` : ordre des blocs, valeurs identiques à l'API, une lecture de `/home/*` seulement, **un indicateur pour chaque page de chaque module**, cartes repliées et dépliées,
  module fermé puis rouvert (le bloc, ses indicateurs et son entrée de menu disparaissent puis reviennent), période de l'activité, Actualiser, anglais et espagnol, ancienne adresse du secteur (redirection et ancre),
  entrée « métier » du menu, clic sur un module, un indicateur, édition Hôtellerie. `secteur.spec.ts` (bloc « métier » et blocs des modules mis en forme) et `mobile-pages.spec.ts` (tableau de bord complet, tous
  modules ouverts et tous blocs dépliés, sans débordement ni texte ou zone à toucher trop petits).

## Vérification du ZIP
Le ZIP a été appliqué sur un **export neuf du commit de base** (`6ef2334`), puis vérifié de bout en bout : installation, serveur, interface, navigateur. Les chiffres portent sur l'ensemble cumulé du ZIP (phases précédentes comprises).
- **Serveur** : `tsc` sans erreur ; lint 444 avertissements (le plafond, pas un de plus) ; Jest **34 suites, 500 tests** ; build ; tests e2e avec RLS actif : **29 suites, 2 290 contrôles, aucun échec**.
- **Interface** : `tsc` sans erreur ; lint 154 avertissements (plafond 157) ; Vitest **12 fichiers, 194 tests** ; build ; `npm run quality` **vert** : styles en ligne 3 473 (référence 3 548, 3 565 à la v9), appels `fetch` directs 135 (référence 142), fichiers de plus de 1 000 lignes 18 (référence 19). La réécriture de l'accueil (1 438 → environ 400 lignes, composants Tailwind) retire plus de styles en ligne qu'elle n'en ajoute (aucun) ; les références sont abaissées en conséquence (`frontend/quality-baseline.json`).
- **Navigateur** (Chrome, build de production, RLS actif) : `parcours` 15 réussis, 1 ignoré (le test du cookie, qui exige sa propre pile) ; `bureau` + `mobile` : **235 réussis**, 10 ignorés (chaque test propre à un format d'écran s'ignore sur l'autre) ; mode cookie : 3 essais sur 3 réussis.
- **Regard sur les captures** : le tableau de bord a été photographié sur ordinateur (1280 px) et sur téléphone (412 px) puis relu à l'œil. Trois défauts vus à la relecture ont été corrigés avant la vérification : légende du graphique d'activité invisible,
  montant négatif coupé sur deux lignes (« −1 621,000 » puis « DT » seul), libellés d'indicateurs tronqués.
- Entre le ZIP vérifié et le ZIP livré, seule la documentation diffère (l'ajout de ces chiffres) ; le code et les tests sont identiques octet pour octet.

## Ce qui n'est pas vérifié
- Les tests tournent sur Chromium ; Firefox et Safari ne sont pas essayés.
- Les temps ci-dessus sont ceux d'une machine de développement et d'une société de 150 000 ventes ; un volume dix fois plus grand n'est pas mesuré.
- Les flèches d'évolution avec des données sur deux mois ne sont pas dans les captures automatiques (le jeu d'essai n'a que le mois courant) ; leur calcul est testé (Vitest, e2e serveur).
