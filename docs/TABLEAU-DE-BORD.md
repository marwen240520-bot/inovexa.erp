# Tableau de bord unique (v12)

La page `/dashboard` de chaque société est **une seule page**, qui regroupe l'ancien tableau de bord général et l'ancien tableau de bord du secteur (le métier), puis
ajoute, pour **chaque module ouvert**, une carte avec **au moins un indicateur pour chaque page du module** et **un graphique** (barres, anneau, segments, classement ou avancement) qui résume ses données,
comme le faisaient les graphiques de l'ancien tableau de bord. Elle est construite à partir des modules que la société a ouverts (`users.modules`) :
deux sociétés n'ont donc pas la même page, ni deux membres d'une équipe qui n'ont pas les mêmes droits.

**Ce que la v11 change** (demande : retirer « Vos modules », un visuel par module ouvert, retirer « Votre métier » du menu) :
- la grille d'icônes **« Vos modules »** n'existe plus sur la page (`ModuleLauncher.tsx` est supprimé) ;
- **chaque carte de module ouvert reçoit un graphique** (25 graphiques sur les 23 entrées du menu qui ont des indicateurs, voir plus bas), lu par une nouvelle route `GET /home/charts` ;
- la rubrique **« Votre métier »** (et son unique entrée « Mon métier ») n'existe plus dans le menu : ordinateur, tiroir du téléphone et recherche Ctrl K. Le contenu du métier est le bloc `#metier` de la page, et les pages des modules du métier s'ouvrent depuis ses cartes.

**Ce que la v12 change** (demande : que la page, quand beaucoup de modules sont ouverts, ait un aspect plus professionnel — lue comme un travail de **mise en page**, sans retirer ni changer un seul chiffre) :
- une **barre du haut collée** à l'écran quand on descend : une pastille par bloc de la page (vue d'ensemble, métier, activité, une par rubrique de modules) qui dit où l'on est et qui mène au bloc ; l'heure de lecture et « Actualiser » y restent à portée ;
- des **chiffres clés plus soignés** : évolution en pastille colorée (▲ ▼) avec « vs mois préc. » et, pour le chiffre d'affaires, les achats et le résultat du mois, la **courbe des six derniers mois**, tirée du graphique du même module (rien de plus à lire sur le serveur) ;
- des **cartes de module à plat et alignées** : puce d'icône, titre-lien, deux chiffres principaux placés sur les mêmes lignes, graphiques séparés par un trait fin, pied de carte en bas ; cartes d'une rangée de même hauteur, sans colonne vide ; **carte large** pour un module à plusieurs graphiques (Ventes, Finances) ;
  chaque rubrique (Commercial, Approvisionnement, Stock & livraison, Finance & RH, Pilotage) a son icône et son nombre de modules ;
- les blocs activité et métier : cartes d'une même rangée de même hauteur, message « Rien à signaler » centré dans la carte.
Aucune route, aucune migration, aucune table : **seule l'interface change**. Tous les textes, compteurs, liens, indicateurs et graphiques de la v11 sont conservés, avec les mêmes attributs de test (`data-kpi`, `data-entry`, `data-chart`…) ; aucun fichier n'est supprimé.

Rien n'est retiré côté données : aucune migration, aucune table modifiée. Les pages des modules du métier (`/dashboard/sector/<module>`) restent. Seule la **page**
du tableau de bord du secteur (`/dashboard/sector`) a disparu en v10 : son adresse redirige (307) vers le bloc « métier » du tableau de bord (`/dashboard#metier`).

## Ce que la page affiche, dans cet ordre
1. **Bandeau habituel** (salutation, recherche, cloche, thème, profil), puis le guide « Bien démarrer avec Inovexa ERP ». Le bandeau est inchangé ; depuis la v13, la liste du guide (six tâches au plus) **suit les modules ouverts, complétés par les modules du métier** : voir `docs/GUIDE-DEMARRAGE.md`.
2. **Barre du haut** (collée en haut de l'écran quand on descend, ancre : aucune) : une pastille par bloc affiché — « Vue d'ensemble », « Métier », « Activité », puis une par rubrique de modules (Commercial, Approvisionnement, Stock & livraison, Finance & RH, Pilotage) ;
   la pastille du bloc qu'on lit est marquée (`aria-current="location"`), un clic mène au bloc (défilement doux, immédiat si le système demande moins de mouvement). À droite : l'heure de la dernière lecture et **Actualiser**, qui relit tout sans cache
   (indicateurs, graphiques, activité, métier) sans remonter la page ; le bouton est grisé tant qu'une lecture est en cours. La liste de pastilles n'est dessinée qu'à partir de deux blocs ; sur téléphone elle défile de côté et le bouton se réduit à son icône.
3. **Vue d'ensemble** (ancre `#apercu`) : jusqu'à quatre chiffres clés, les premiers disponibles dans cet ordre : chiffre d'affaires du mois, achats du mois, résultat du mois, trésorerie, créances,
   commandes en attente, stock sous le seuil, clients… (`HEADLINE_PRIORITY`, `lib/homeOverview.ts`) : une société qui n'a pas ouvert la Finance voit donc d'autres chiffres, jamais un trou.
   Chaque tuile montre sa valeur, son évolution (pastille ▲ ▼ ▬ et « vs mois préc. », quand elle a un sens) et, pour **le chiffre d'affaires, les achats et le résultat du mois**, la courbe des six derniers mois : c'est la série du graphique du même module
   (`sales_revenue_6m`, `purchases_spend_6m`, `finance_result_6m`), dont la dernière barre est la valeur du mois en cours. Pas de graphique du même module (la trésorerie, par exemple), graphique vide ou indisponible, moins de trois mois ou que des zéros : pas de courbe.
4. **Actions rapides** : celles d'un module (nouvelle vente, produit, client, rapports) n'apparaissent que si le module est ouvert ; profil et paramètres toujours.
5. **Le métier** (tableau de bord du secteur, ancre `#metier`) : titre de l'édition, indicateurs du métier, alertes, graphiques, modules du métier, échéances dépassées,
   dernières saisies. C'est exactement le contenu de l'ancien tableau de bord du secteur ; il est lu par `/sector/dashboard`, `/sector/alerts` et `/sector/pack` (inchangés).
   Il n'apparaît que pour les rôles qui ont le droit « secteur : lecture ».
6. **Activité** (si Ventes, Achats, Commandes ou Factures sont ouverts) : ventes et achats par période (jour, semaine, mois, trimestre, année), meilleurs produits,
   meilleurs clients, dernières opérations. Chaque bloc n'existe que si son module est ouvert et lisible.
7. **Indicateurs et graphiques de vos modules** : une carte par module ouvert, groupées comme la barre latérale (Commercial, Approvisionnement, Stock & livraison, Finance & RH, Pilotage).
   Chaque carte montre ses **deux premiers indicateurs**, puis **son ou ses graphiques**, puis « Tous les indicateurs (N) » qui ouvre les autres ; « Tout déplier » / « Tout replier » agit sur toute la page.
   Les indicateurs au-delà des deux premiers sont **repliés au chargement** (une ligne à changer si vous préférez les voir dépliés) ; les graphiques sont toujours visibles.
   Chaque indicateur et chaque titre de graphique est un lien vers **la page qu'il résume**. L'en-tête de la section indique « N indicateurs · M modules · K graphiques ».
   **Mise en page des cartes (v12)** : une carte par ligne sur téléphone, deux dès 640 px, trois dès 1 280 px. Les cartes d'une même rangée ont la même hauteur, leur pied (« Tous les indicateurs ») reste en bas et leurs graphiques occupent la place ;
   une rangée incomplète est remplie par ses cartes (pas de colonne vide) et une carte seule sur sa ligne ne dépasse pas la moitié de la largeur ; un module à deux graphiques ou plus a une **carte large** (deux tiers de la rangée, ou toute la largeur), graphiques côte à côte.
   Les deux chiffres principaux d'une carte sont placés sur les mêmes lignes (nom, valeur, évolution) même si un nom passe sur deux lignes ou si un seul des deux a une évolution.
   Chaque rubrique est une ancre (`#groupe-commercial`, `#groupe-procurement`, `#groupe-inventory`, `#groupe-finance`, `#groupe-insights`) ; le bloc métier est `#metier` et l'activité `#activite`.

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

## Un graphique par module ouvert (v11)
Chaque carte de module ouvert montre, sous ses deux premiers indicateurs, **le ou les graphiques de ses données**, comme l'ancien tableau de bord montrait des courbes (ventes, bénéfice, produits).
Le catalogue (`backend/src/modules/home/home.charts.ts`) contient **25 graphiques** : 11 barres, 6 anneaux, 5 barres de segments, 2 classements (barres horizontales) et 1 liste d'avancement,
répartis sur les **23 entrées du menu qui ont des indicateurs** (Ventes et Finance en ont deux). Chaque entrée du menu qui a des indicateurs a donc au moins un graphique, et chacun des 19 modules au choix aussi :
le test `home-charts.spec.ts` échoue sinon. Le tableau ci-dessous est **généré depuis le code** (`HOME_CHARTS`).

| Entrée du menu | Module (users.modules) | Graphique | Genre | Ce qui est compté | Format | Page ouverte au clic | Droit(s) de lecture |
|---|---|---|---|---|---|---|---|
| sales | sales | Chiffre d’affaires par mois | barres | 6 derniers mois | money | `/dashboard/sales` | sales:view |
| sales | sales | Ventes par mode de paiement | anneau | 6 derniers mois | money | `/dashboard/sales` | sales:view |
| orders | orders | Commandes par statut | segments | 12 derniers mois | number | `/dashboard/orders` | orders:view |
| documents | invoices | Factures clients par état de paiement | segments | 12 derniers mois · TTC | money | `/dashboard/documents` | documents:view |
| clients | clients | Nouveaux clients par mois | barres | 6 derniers mois | number | `/dashboard/clients/overview` | clients:view |
| appointments | appointments | Rendez-vous des 7 prochains jours | barres | Hors annulés | number | `/dashboard/appointments` | appointments:view |
| pos | pos | Encaissements en caisse par jour | barres | 7 derniers jours | money | `/dashboard/pos` | pos:view |
| pos-sessions | pos | Sessions de caisse | segments | 90 derniers jours | number | `/dashboard/pos/sessions` | pos:view |
| purchases | purchases | Achats par mois | barres | 6 derniers mois | money | `/dashboard/purchases` | purchases:view |
| suppliers | suppliers | Principaux fournisseurs | classement | Achats des 12 derniers mois | money | `/dashboard/suppliers` | suppliers:view |
| products | products | État du stock des produits | segments | Tous les produits | number | `/dashboard/products` | products:view |
| suggestions | products | Produits les plus en manque | classement | Unités manquantes pour atteindre le stock minimum | number | `/dashboard/products/suggestions` | products:view |
| categories | categories | Produits par catégorie | anneau | Les 5 plus grandes | number | `/dashboard/categories` | products:view |
| stock | stock | Entrées et sorties de stock | barres | Unités, 6 derniers mois | number | `/dashboard/stock/movements` | stock:view |
| logistics | logistics | Livraisons par statut | anneau | 12 derniers mois | number | `/dashboard/logistics/shipments` | logistics:view |
| finance | finance | Résultat par mois | barres | Ventes − achats − dépenses · 6 mois | money | `/dashboard/finance` | finance:view |
| finance | finance | Dépenses par catégorie | anneau | 6 derniers mois | money | `/dashboard/finance/expenses` | finance:view |
| accounting | finance | Écritures comptables par mois | barres | 6 derniers mois | number | `/dashboard/accounting/journal` | accounting:view |
| hr | hr | Employés actifs par service | anneau | Les 5 plus grands | number | `/dashboard/hr` | hr:view |
| projects | projects | Projets par état | segments | Tous les projets | number | `/dashboard/projects` | projects:view |
| objectives | objectives | Avancement des objectifs en cours | avancement | Les 5 qui se terminent en premier | percent | `/dashboard/objectives` | projects:view |
| reports | reports | Rapports générés par mois | barres | 6 derniers mois | number | `/dashboard/reports/saved` | reports:view |
| business-reports | reports | Marge brute par mois | barres | 6 derniers mois | money | `/dashboard/reports/business/margins` | reports:view |
| analytics | analytics | Ventes par produit | anneau | Top 5 des 6 derniers mois | money | `/dashboard/analytics` | reports:view |
| ai | ai | Vos questions à l’assistant | barres | 7 derniers jours | number | `/dashboard/ai/chat` | tout membre |

**Les cinq genres** : *barres* (une ou deux séries, une barre par mois ou par jour ; une valeur négative — résultat, marge — descend sous la ligne zéro, en rouge) ; *anneau* (parts d'un total, avec le total au centre et une légende : valeur et pourcentage) ;
*segments* (une barre empilée pour les états : commandes, factures, projets, stock) ; *classement* (les 5 premiers avec leur valeur, le plus grand en tête) ; *avancement* (objectifs : pourcentage, valeur atteinte, cible et unité).
Une part qui ne tient pas dans les cinq premières s'appelle « Autres » et est grise ; c'est la seule part grise d'un anneau ou d'un classement (« Sans catégorie », « Sans service », « Non précisé » prennent une couleur de la palette, sinon deux lignes grises côte à côte dans la légende ne se distinguent pas). Dans les segments d'états, le gris est celui d'un état qui ne compte pas (annulé, non suivi en stock), au plus un par graphique. Les états sont toujours listés dans l'ordre du processus (commandes : en attente, confirmées, en préparation, expédiées, livrées, annulées), même à zéro.

**Règles** (les mêmes que pour les indicateurs, plus une) :
- un graphique n'est **calculé** que si **son module est ouvert** pour la société **et** si la personne a le droit de **lire la page qu'il résume** (colonne « Droit(s) ») ; un membre d'équipe ne voit donc que ses graphiques ;
- un graphique n'est jamais orphelin : s'il est visible, sa carte contient au moins un indicateur visible (test `home-charts.spec.ts`) ;
- **annulé = ignoré** (ventes, achats, commandes) et **fenêtre de temps fixe** dite sous le titre (6 mois, 12 mois, 7 jours…) ; les mois sans donnée valent 0, les mois sont toujours tous là ;
- un graphique **sans donnée** (société neuve) affiche « Pas encore de données », pas une surface vide ; un graphique dont la **lecture échoue** affiche « Graphique indisponible » : seul lui, jamais le reste de la page ;
- l'assistant (Intelligence artificielle) est **personnel** : chacun ne compte que ses propres questions ; les anciens messages sans auteur restent au propriétaire de la société ;
- les montants sont dans **la devise de la société** (réglage « Société » du profil) ; les titres, précisions et libellés des états existent en français, anglais et espagnol.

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
- `GET /home/charts` → `{ generatedAt, charts: [{ id, entry, module, kind, format, title, hint (fr/en/es), href, unit, series, points | slices, total, empty, unavailable }] }`. **Une requête SQL par graphique visible**
  (au plus **six en même temps**), jamais plus de cinq parts + « Autres » ; une lecture qui échoue donne `unavailable: true` pour ce graphique seulement. Les droits et modules ouverts sont ceux des indicateurs.
- `GET /home/activity?period=day|week|month|quarter|year` → ventes et achats par tranche (jour : 7 jours ; semaine : 4 semaines ; mois : les 12 mois de l'année ;
  trimestre : les 4 de l'année ; année : 5 ans), 5 meilleurs produits et clients, 8 dernières opérations. Période invalide → 400.
- **Multi-société et RLS** : chaque requête (indicateur ou graphique) filtre sur la société (`$1` = `req.user.userId`, jamais une valeur de l'adresse ; livraisons et transporteurs sur `"clientId"`) et passe par la
  connexion de la requête, donc sous la protection RLS de la base. L'assistant est **personnel** : chacun ne compte que ses propres questions.
- Le garde global ne protège pas `home` comme une ressource : le droit se vérifie indicateur par indicateur. Sans jeton : 401. Administrateur de la plateforme et transporteur : aucun indicateur.
- **À déployer avant l'interface** : l'interface appelle ces trois routes (`/home/overview`, `/home/charts`, `/home/activity`).

## Interface
Composants dans `frontend/components/dashboard/` (Tailwind, dossier ajouté à `content` dans `tailwind.config.js`) : `HomeDashboard` (la page), `HeadlineBand`, `KpiTile`, `ModuleKpiCards`,
`ModuleChart` (les cinq genres de graphiques), `MetierDashboard` (ex-tableau de bord du secteur), `ActivitySection`, `RoleHome`, et, **v12**, `PageToolbar` (barre du haut), `Sparkline` (courbe d'un chiffre clé), `useModuleGroups` (rubriques de modules ouverts, dans l'ordre du menu)
et `styles.ts` (classes communes : titres de bloc, anneau de focus, marge d'ancre, ombre). Logique pure testée : `lib/homeOverview.ts` (indicateurs), `lib/homeCharts.ts` (graphiques : couleurs, pourcentages,
hauteur des barres, arcs de l'anneau, texte lu par les lecteurs d'écran) et **`lib/homeLayout.ts`** (v12 : ancres, pastilles de la barre, bloc courant selon le défilement, graphique d'un chiffre clé, géométrie de la courbe, carte large) ; appels : `lib/homeApi.ts`.
Le composant `Card` du kit (`components/erp/kit.tsx`) reçoit une option `fill` (la carte remplit la case de sa grille et centre un message vide) : sans elle, rien ne change pour les 119 autres usages.
`app/dashboard/page.tsx` ne garde que l'en-tête, le guide de démarrage et le choix entre `HomeDashboard` et `RoleHome` (1438 → environ 400 lignes).
- **Téléphone** : même page, en une colonne ; tuiles de deux par ligne ; zones à toucher d'au moins 36 px (titres des cartes : 44 px, titres de graphiques : 32 px) ; texte d'au moins 11 px, y compris dans les graphiques.
  La taille d'une valeur diminue quand le texte est long (« −1 621,000 DT » tient sur une ligne) ; un nom très long dans un classement ou une légende est coupé par des points de suspension, le nom complet reste dans l'infobulle.
- **Graphiques sans bibliothèque** : HTML et CSS, avec du SVG seulement pour les arcs de l'anneau. Aucune dépendance de plus, rien de plus à télécharger. Chaque valeur est un vrai texte (lisible par les lecteurs d'écran : chaque graphique a une description
  d'une phrase avec ses valeurs exactes) ; les tailles qui dépendent des données passent par de petites fonctions, pas par du style en ligne écrit à la main (le cliquet de qualité ne bouge pas).
- **Couleurs** : toujours des **variables du thème** (`--theme-primary`, `--theme-success-solid`…), jamais une couleur écrite en dur dans un style. Raison : `app/theme-remap.css` remplace, sur les thèmes clairs, les couleurs en dur d'un fond en ligne par la teinte
  foncée du thème, mais pas celles d'un trait SVG ; avec des couleurs en dur, la pastille de la légende était plus foncée que l'arc qu'elle désigne (défaut vu sur les captures, corrigé, couvert par un test qui lit le CSS et par un test navigateur qui compare les deux couleurs).
  Les couleurs sans équivalent dans le thème (bleu-vert « alt », gris « Autres », trois couleurs de la palette) sont écrites en dur dans des teintes que le thème ne remplace pas.
- **Chargement** : l'ancienne page lisait sept listes complètes (ventes, achats, clients, produits, factures, commandes, employés) ; la nouvelle ne lit que `/home/overview`, `/home/charts`,
  `/home/activity` et les trois lectures du métier. `lib/routeData.ts` précharge le profil, `/home/overview` et `/home/charts` (testé : `tests/route-data.test.ts`) ; le bloc « métier » attend les chiffres pour ne pas sauter à l'écran.
  **Les graphiques sont lus à part** : les chiffres s'affichent sans les attendre, chaque carte montre un emplacement gris de la hauteur d'un graphique, puis les dessins le remplacent (la carte ne saute presque pas).
  Si la lecture des graphiques échoue (réseau, serveur pas encore à jour), un bandeau « Les graphiques n'ont pas pu être chargés. Les indicateurs ci-dessous sont à jour. » avec « Réessayer » apparaît ; les indicateurs et le reste de la page ne bougent pas.
  Si le site passait en ligne **avant** le serveur, un message d'erreur avec « Réessayer » remplacerait les indicateurs ; le bloc « métier » (routes `/sector/*`, inchangées) et le reste de l'application fonctionneraient.
- **Langues** : français, anglais, espagnol (titres, libellés des indicateurs, textes).
- **Barre du haut collée (v12)** : `position: sticky` ne marche pas sous un ancêtre dont le débordement est en `hidden` (il en fait une zone de défilement, et la barre n'a plus rien à suivre). Le conteneur de la page et le `<body>` coupaient le débordement de côté en `hidden` ; ils le coupent
  maintenant en `clip` (même effet visuel, sans zone de défilement) : classe `ix-home-shell` sur le conteneur, et `body.ix-sticky-ok` qui n'existe **que pendant que ce tableau de bord est affiché** (`app/globals.css`) : les autres pages gardent leur règle d'avant (testé : le `<body>` est en `clip` sur le tableau de bord, en `hidden` ailleurs).
  Contrôlé : la barre colle à 0 px en haut (bureau, thème sombre, téléphone), la page n'a aucun défilement de côté. La pastille courante se calcule à partir de la position des blocs (ligne de lecture juste sous la barre ; tout en bas de la page, la dernière) ; un clic fixe la pastille cliquée jusqu'à la fin du défilement.
- **Cartes (v12)** : rangées en `flex-wrap` (et non en grille) pour que les cartes d'une rangée incomplète s'élargissent ; alignement des chiffres principaux par **sous-grille CSS** (`grid-template-rows: subgrid`, Chrome 117, Firefox 71, Safari 16). Sur un navigateur plus ancien les valeurs ne sont plus sur la même ligne, mais tout reste lisible.
  Aucun style en ligne ajouté dans le tableau de bord ; les classes sont celles de Tailwind (le dossier `components/dashboard` est déjà dans `content`) et les couleurs viennent des variables du thème (clair et sombre).

## Performance (mesurée)
Base jetable `inovexa_perf` (jeu de la phase 7), API de production en local, RLS actif, médiane de 3 mesures après une passe de chauffe (`BASE=http://127.0.0.1:4110 node backend/scripts/perf/measure-home.js`, à côté de `measure-perf.js`) :

| Société | Ancienne page (7 listes complètes) | Nouvelle page v11 (`/home/overview` + `/home/charts` + `/home/activity` + 3 lectures du métier, en parallèle) | `/home/overview` seul | `/home/charts` seul |
|---|---|---|---|---|
| « grande » : 150 000 ventes, 20 000 produits, 20 000 clients, 150 000 mouvements de stock, 90 000 documents | 3,8 s, **114 Mo** transférés | **1,7 s, 48 Ko** | 1,1 s (72 indicateurs) | **0,31 s, 15 Ko** (22 graphiques) |
| « moyenne » : 15 000 ventes, 2 000 produits… | 0,38 s, 11 Mo | 0,48 s, 47 Ko | 0,27 s | 0,07 s |

Le seuil de 2 s proposé au bilan de la phase 7 pour le tableau de bord est donc **respecté, avec une marge plus mince qu'en v10** (1,7 s pour la grande société, contre 1,4 s avant les graphiques : ils ajoutent six lectures à une machine de deux cœurs déjà occupée) ; l'ancien était à 3,8 s.
**Les graphiques n'ajoutent rien au délai des chiffres** : ils sont lus à part (`/home/charts`) et la page n'attend pas pour afficher les indicateurs. La société d'essai de performance n'a pas ouvert tous les modules : 22 graphiques sur 25 (5 vides, aucun indisponible).
Les 25 requêtes de graphiques lancées une à une sur la grande société coûtent **385 ms au total** dans la base ; la plus lente 82 ms (ventes par produit), puis 61 ms (marge brute), 55 ms (chiffre d'affaires), 44 ms (résultat), toutes les autres sous 35 ms ; le serveur les lance par groupes de six, ce qui donne les 0,31 s ci-dessus.
Sur la grande société, les requêtes d'indicateurs prises une à une :
les six indicateurs « multi-tables » (résultat du mois, marge de l'année, flux de trésorerie, produits sans vente, actions recommandées, situation nette) coûtent 0,67 s à eux seuls
(la requête « ventes » : 0,22 s ; « documents » : 0,11 s ; toutes les autres sont sous 0,06 s). Piste d'amélioration **non faite et non mesurée** : lancer ces six calculs chacun dans sa propre requête, en parallèle, devrait raccourcir `/home/overview` (la base de l'essai n'a que deux cœurs,
le gain réel dépendra de votre serveur) ; elle change la règle « une requête par table » testée côté serveur, donc je ne l'ai pas faite sans votre accord.
Mesure rejouable : `BASE=http://127.0.0.1:4110 node backend/scripts/perf/measure-home.js` (le script mesure maintenant aussi `/home/charts` et la page complète avec les graphiques).
Ces mesures sont celles d'un poste de développement (2 cœurs, base et API sur la même machine) : elles montrent l'ordre de grandeur, pas un engagement pour votre serveur.

## Ce qui est supprimé, ce qui reste
| Supprimé (définitivement) | Remplacé par |
|---|---|
| `app/dashboard/sector/page.tsx` — la page du tableau de bord du secteur | redirection `/dashboard/sector` → `/dashboard#metier` (`next.config.js`, 307) |
| `components/erp/SectorDashboard.tsx` et `SectorGlance.tsx` | `components/dashboard/MetierDashboard.tsx` (même contenu, dans la page unique) |
| `components/dashboard/HomeViewSwitch.tsx` — bouton « Accueil \| Vue générale » | la page unique |
| l'ancien tableau de bord général (sept lectures de listes, calculs dans le navigateur) | `/home/overview` et `/home/activity` |
| **v11** `components/dashboard/ModuleLauncher.tsx` — la grille d'icônes « Vos modules » (ordinateur) | les cartes de module du tableau de bord (indicateurs **et graphiques**) ; le menu latéral, qui a les mêmes rubriques |
| **v11** la rubrique « Votre métier » du menu (ordinateur, tiroir du téléphone, recherche Ctrl K) et son unique entrée « Mon métier » (`/dashboard#metier`) | le bloc « métier » de la page (ancre `#metier`) ; les pages des modules du métier s'ouvrent depuis ses cartes « modules du métier » |

Restent : les pages des modules du métier (`/dashboard/sector/<module>` : liste, création, modification, suppression, export — 91 modules, 19 éditions), tous les droits, et le bloc « métier » de la page.
**Aucune fonctionnalité n'est retirée** : les pages du métier ne sont plus dans le menu, mais chacune reste atteignable depuis une carte du bloc « métier » du tableau de bord, depuis les liens des alertes du métier (notifications, inchangés :
`/dashboard/sector/<module>`) et par son adresse. Sur ordinateur comme sur téléphone, le menu ne contient plus que les rubriques des modules ouverts.

## Décisions à valider
1. **Cartes de modules repliées au chargement** (deux indicateurs chacune). Pour les voir toutes dépliées : une valeur par défaut à changer dans `ModuleKpiCards.tsx`.
2. **La grille « Vos modules » est retirée** (v11, demande du client : « remove Vos modules »). Le menu latéral reste le moyen d'ouvrir un module ; le composant `ModuleLauncher.tsx` est supprimé du dépôt (commande en fin de livraison).
3. **`/dashboard/sector` est une redirection temporaire (307)**, pas permanente : à passer en permanente quand les anciens favoris auront disparu.
4. **Définitions plus strictes** que celles de l'ancien tableau de bord général : annulés exclus partout ; flux de trésorerie sur la base encaissement ; marge « avant impôt » ; situation nette « estimée ».
   Les anciennes « approximations » fixes (25 % d'impôt, 30 % d'actifs) ne sont plus affichées. Les chiffres peuvent donc différer de ceux de l'ancienne page.
5. **Constats hors périmètre, non modifiés** : (a) le chiffre d'affaires « du mois » de l'ancien endpoint du secteur (`/sector/dashboard`, noyau) compte les ventes annulées — il n'est plus affiché
   (le tableau de bord unique utilise `revenue_month`, qui les exclut) ; (b) l'écran historique de finance (`FinanceApp.tsx`) utilise toutes les ventes, annulées comprises, avec des approximations fixes de 25 % d'impôt et 30 % d'actifs.
6. **Le magasinier voit les indicateurs de documents** (factures, devis…) si son rôle a le droit de lire les documents ; le droit est celui de la page, pas du rôle.
7. **Mise en production** : déployer le serveur avant l'interface (le site appelle maintenant `GET /home/charts`). Aucune migration. Retour arrière : redéployer les deux versions précédentes (les routes `/home/*` peuvent rester).
8. **Lecture de la demande** (v11) : « pour chaque module ouvert, un KPI comme diagramme, pie, segmentation ou cartes, pour donner une information comme l'ancien dashboard » est comprise ainsi : **chaque carte de module ouvert garde ses cartes d'indicateurs et reçoit un graphique**
   (barres, anneau, segments, classement ou avancement selon la nature des données). « min sidebare » est lu comme « de la barre latérale » : la rubrique « Votre métier » et l'entrée « Mon métier » en sont retirées. Si vous vouliez autre chose (par exemple garder « Votre métier » dans le menu), c'est une entrée à rajouter dans `components/Sidebar.tsx`.
9. **Choix de présentation à valider** : (a) les graphiques sont **toujours visibles** (seuls les indicateurs au-delà des deux premiers sont repliés) ; (b) un module a un graphique, deux pour Ventes et Finance ; (c) les graphiques n'ont ni bibliothèque ni animation ;
   (d) les états de commande sont listés dans l'ordre du processus (en attente, confirmées, en préparation, expédiées, livrées, annulées) avec **une couleur chacun** — une sixième teinte (bleu-vert, `alt`) a été ajoutée car « en préparation » et « confirmées » avaient la même couleur ;
   (e) *(v11, remplacé en v12 : les cartes d'une rangée ont de nouveau la même hauteur, avec le pied de carte en bas et les graphiques qui occupent la place)* ; (f) les fonds des pistes (anneau, segments, classement, avancement) sont plus marqués qu'avant pour voir où la barre s'arrête ; (g) le gris est réservé à « Autres » : « Sans catégorie », « Sans service » et « Non précisé » ont une vraie couleur (vu sur capture : deux lignes grises dans la légende des catégories).
11. **Lecture de la demande** (v12) : « que le tableau de bord, quand des modules sont ouverts, ait un aspect plus professionnel » est lue comme un **travail de mise en page** : rien n'est retiré, aucun chiffre ne change, le serveur n'est pas touché. Si vous pensiez à autre chose (par exemple un autre jeu de couleurs, ou moins de graphiques), dites-le : c'est un réglage de l'interface.
12. **Courbe des chiffres clés** : seulement pour le chiffre d'affaires, les achats et le résultat du mois, parce que ce sont les trois chiffres dont le graphique du même module est une série mensuelle qui se termine par le mois en cours. La trésorerie, les créances, les commandes en attente… n'ont pas de série mensuelle, donc pas de courbe (une tuile sans courbe laisse un peu de blanc en bas) ; en ajouter demande un graphique de plus côté serveur.
13. **Barre du haut toujours affichée** (sauf liste de pastilles : à partir de deux blocs). Elle reste collée en haut de l'écran ; si vous préférez qu'elle défile avec la page, c'est la classe `sticky` de `PageToolbar.tsx` à retirer (et la règle `body.ix-sticky-ok` de `globals.css` n'a alors plus d'objet).
14. **Carte large** : un module à deux graphiques ou plus (Ventes, Finances dans l'essai) prend deux tiers de la rangée (toute la largeur si elle est seule) ; une carte seule sur sa ligne est limitée à la moitié de la largeur, pour qu'un graphique ne s'étire pas sur 1 000 px. Seuil : `WIDE_FROM = 2` dans `lib/homeLayout.ts`.
15. **Règle de débordement** : `hidden` devient `clip` sur le conteneur du tableau de bord et sur `<body>` tant que la page est affichée (voir « Interface »). Navigateurs plus anciens que Chrome 90, Firefox 81, Safari 16 : la barre ne reste pas collée, tout le reste est identique.
10. **Les pages des modules du métier ne sont plus dans le menu** (ni dans Ctrl K) : elles s'ouvrent depuis le bloc « métier » du tableau de bord. Si vous voulez aussi les voir dans le menu, c'est une rubrique à rajouter ; je ne l'ai pas fait parce que vous avez demandé de retirer « Votre métier ».

## Tests
- Jest `backend/test/unit/home-kpis.spec.ts` (27) : un indicateur au moins par page de chaque module, isolation (aucune table sans filtre de société), droits d'un membre d'équipe,
  modules fermés, couleurs, une requête par table, une table illisible n'efface pas le reste, périodes.
- Jest `backend/test/unit/home-charts.spec.ts` (28) : catalogue bien formé (trois langues, module connu, page existante), **un graphique au moins par entrée du menu qui a des indicateurs et par module au choix**, jamais de graphique orphelin,
  isolation (chaque table filtrée sur la société, chaque jointure dans la même société), règles de comptage reprises des indicateurs, forme des cinq genres (valeurs par série et par tranche, valeurs négatives, parts à zéro, « Autres » gris,
  ordre des états), **deux états d'un même graphique n'ont jamais la même couleur** et **au plus une part grise par graphique**, modules fermés, droits d'un membre, assistant personnel, lecture impossible, jamais plus de six requêtes en même temps.
- e2e serveur `backend/test/e2e/home.e2e.js` (**152 contrôles**, RLS actif, base PostgreSQL réelle) : 79 indicateurs pour une société qui a ouvert les 19 modules, aucun indicateur vide, valeurs exactes sur un jeu de données
  (ventes annulées ignorées, mois précédent), deux sociétés étanches, un paramètre `userId` dans l'adresse sans effet, fermeture et réouverture d'un module, magasinier ; **section « Graphiques »** : les 25 graphiques de la société
  d'essai avec leurs valeurs exactes (barres, anneaux, segments, classements, avancement, mois négatifs, « Autres », états anciens rapprochés), aucun graphique vide, chaque graphique a sa carte, et **les graphiques de la société A ne bougent pas après l'activité de la société D**.
- Vitest `tests/home-overview.test.ts` (37), `tests/route-data.test.ts` (4) et `tests/home-charts.test.ts` (40 : couleurs, dont un test qui lit `app/theme-remap.css` et refuse toute couleur de graphique que le thème remplacerait ; pourcentages ; hauteur des barres ; arcs ; texte lu par les lecteurs d'écran).
- Playwright `e2e/modules/accueil-bureau.spec.ts` : ordre des blocs, valeurs identiques à l'API, une lecture de `/home/*` seulement, **un indicateur pour chaque page de chaque module**, cartes repliées et dépliées,
  module fermé puis rouvert (le bloc, ses indicateurs et son entrée de menu disparaissent puis reviennent), période de l'activité, Actualiser, anglais et espagnol, ancienne adresse du secteur (redirection et ancre),
  **absence de la grille « Vos modules » et de la rubrique « Votre métier »** (bureau, téléphone, Ctrl K), clic sur un module, un indicateur, édition Hôtellerie. `secteur.spec.ts` (bloc « métier » et blocs des modules mis en forme ; les pages des modules du métier
  restent atteignables depuis ses cartes) et `mobile-pages.spec.ts` (tableau de bord complet, tous modules ouverts et tous blocs dépliés, sans débordement ni texte ou zone à toucher trop petits).
- Vitest `tests/home-layout.test.ts` (**v12**, 25 tests) : ancres et pastilles (une par bloc présent, dans l'ordre, rubriques dans l'ordre du menu, aucune pour un bloc absent), bloc courant selon le défilement (ligne de lecture, bas de page, listes vides), carte large (seuil), courbe d'un chiffre clé
  (les trois chiffres qui en ont une, graphique absent, vide ou indisponible, moins de trois mois, que des zéros) et géométrie de la courbe (bornes, valeurs égales, arrondis).
- Playwright `e2e/modules/accueil-presentation.spec.ts` (**v12**, 10 tests : 9 sur ordinateur, 10 sur téléphone) : **barre du haut** (une pastille par bloc de la page, dans l'ordre, chacune mène à un bloc qui existe, les rubriques portent leur titre, une seule pastille courante ; **en anglais et en espagnol** : nom accessible de la barre, pastilles et « Actualiser » traduits) ; **barre collée** (à 0 px après avoir descendu, aucun défilement de côté,
  « Actualiser » depuis le bas de la page relit sans remonter) ; **clic et défilement** (le bloc cliqué est sous la barre, sa pastille reste la courante même après la fin du défilement, la pastille suit le bloc affiché, la dernière tout en bas) ; **aucun module ouvert** (pas de liste d'une seule pastille, « Actualiser » reste) ;
  **règle de débordement** (le `<body>` est en `clip` sur le tableau de bord et en `hidden` sur la page d'un module, après navigation dans l'application) ; **cartes** (même hauteur et pieds alignés dans une rangée, pas de colonne vide, rien ne déborde, une carte à plusieurs graphiques plus large qu'une carte à un graphique, pleine largeur sur téléphone) ;
  **deux chiffres principaux alignés** (noms, valeurs et évolutions sur les mêmes lignes dans toutes les cartes) ; **courbes des chiffres clés** (une courbe exactement quand le serveur envoie le graphique du même module, aucun emplacement gris resté) ; **téléphone** (la liste des pastilles défile de côté, zones à toucher ≥ 36 px, la pastille courante reste visible dans la liste).
  `accueil-bureau.spec.ts` lit désormais la valeur et l'évolution d'un indicateur par leurs attributs (`data-kpi-value`, `data-kpi-delta`) et non par leur rang dans la tuile ; aucune attente n'a été assouplie.
- Playwright `e2e/modules/accueil-graphiques.spec.ts` (7 tests, bureau **et** téléphone) : chaque graphique envoyé par `/home/charts` est dessiné dans la carte de son module, **avec les valeurs exactes** (barres, arcs, segments, parts) et le lien du titre ;
  **la pastille de la légende a exactement la couleur de l'arc ou du segment**, et deux parts d'un même graphique n'ont jamais la même couleur ; texte d'au moins 11 px, aucun graphique plus large que sa carte, barres proportionnelles ;
  « Actualiser » relit `/home/charts` sans cache, un clic sur un titre ouvre la page qu'il résume ; anglais et espagnol ; **états** (chargement, panne de `/home/charts` avec « Réessayer », un seul graphique indisponible) ; données imposées au dessin
  (barres négatives sous la ligne zéro, valeur nulle réduite à un trait, noms interminables coupés, anneau à sept parts). Le test de couleur a été **éprouvé par mutation** : en remettant une couleur en dur dans une famille que le thème remplace,
  il échoue avec « arc rgb(16, 185, 129), pastille rgb(12, 131, 93) » ; de même pour un texte de 10 px et un nom qui n'est plus coupé.

## Vérification du ZIP
Le ZIP a été appliqué sur un **export neuf du commit de base** (`6ef2334`), puis vérifié de bout en bout : installation, serveur, interface, navigateur. Les chiffres portent sur l'ensemble cumulé du ZIP (phases précédentes comprises).
- **Serveur** : `tsc` sans erreur ; lint 444 avertissements (le plafond, pas un de plus) ; Jest **36 suites, 559 tests** ; build ; tests e2e avec RLS actif : **30 suites, 2 489 contrôles, aucun échec** (dont les 152 de `home.e2e.js` et les 114 de `onboarding-tasks.e2e.js`, v13).
- **Interface** : `tsc` sans erreur ; lint 154 avertissements (plafond 157) ; Vitest **15 fichiers, 279 tests** (dont les 25 de `home-layout.test.ts` et les 20 de `onboarding-tasks.test.ts`, v13) ; build ; `npm run quality` **vert** : styles en ligne 3 473 (référence 3 548), appels `fetch` directs 135 (référence 142), fichiers de plus de 1 000 lignes 18 (référence 19). Les composants de la v11 et de la v12 (graphiques, cartes de module, barre du haut, courbes) n'ajoutent aucun style en ligne (classes Tailwind et variables du thème) : le compteur est celui de la v11.
- **Navigateur** (Chrome, build de production, RLS actif) : `parcours` 15 réussis, 1 ignoré (le test du cookie, qui exige sa propre pile) ; `bureau` + `mobile` : **290 réussis**, 11 ignorés (chaque test propre à un format d'écran s'ignore sur l'autre), dont les 7 tests de `accueil-graphiques.spec.ts` sur ordinateur **et** sur téléphone, et les 10 de `accueil-presentation.spec.ts` (19 réussis : 9 sur ordinateur, 10 sur téléphone, car le test propre au téléphone s'ignore sur ordinateur) et les 11 de `guide-demarrage.spec.ts` (v13) sur ordinateur **et** sur téléphone ; mode cookie : 3 essais sur 3 réussis.
- **Regard sur les captures (v12)** : la page a été photographiée sur ordinateur (1 366 px) et sur téléphone (412 px, émulation Pixel 7), en thème clair puis en thème sombre, sur trois sociétés de démonstration (tous les modules ouverts : 23 cartes, 79 indicateurs, 25 graphiques ; une partie des modules : 12 cartes, 49 indicateurs, 14 graphiques ; aucun module du cœur : le bloc « métier » seul, sans liste de pastilles), et relue à l'œil. Défauts vus sur les captures ou mesurés par un test, et corrigés avant la vérification :
  cartes d'une rangée de hauteurs inégales ; colonne vide à droite des rangées incomplètes ; valeurs des deux chiffres principaux d'une carte sur des lignes différentes (sous-grille CSS) ; « Rien à signaler » collé en haut d'une carte haute ; barre qui ne restait pas collée (le conteneur de la page coupait le débordement en `hidden`, remplacé par `clip`) ; sur téléphone, pastille courante mal ramenée dans la liste qui défile (le calcul partait d'un mauvais repère : la liste est maintenant positionnée).
  Imperfections connues et acceptées : une tuile sans courbe (trésorerie) laisse un peu de blanc (décision 12) ; une carte seule sur sa ligne n'occupe que la moitié de la largeur (décision 14).
- **Regard sur les captures (v11)** : la page a été photographiée sur ordinateur (1 366 px) et sur téléphone (390 px), en thème clair puis en thème sombre, sur une société de démonstration qui a ouvert tous les modules (25 graphiques), et relue à l'œil. Défauts vus à la relecture et corrigés avant la vérification :
  pastille de légende d'une autre teinte que l'anneau (le thème clair remplace les couleurs en dur des pastilles mais pas celles du tracé : toutes les couleurs passent maintenant par des variables du thème) ; « En préparation » et « Confirmées » de la même couleur (teinte `alt` ajoutée) ;
  grand vide sous les cartes courtes (cartes étirées) ; fonds de pistes presque invisibles ; deux lignes grises côte à côte (« Sans catégorie » et « Autres ») dans la légende des catégories.
- Entre le ZIP vérifié et le ZIP livré, seule la documentation diffère (l'ajout de ces chiffres : `CHANGELOG.md`, ce document, `docs/MISE-EN-PRODUCTION.md`) ; le code et les tests sont identiques octet pour octet. Seule différence de l'export neuf avec ma copie de travail : le dossier `backend/uploads/` (avatars envoyés par les tests de navigateur), ignoré par `git` et donc absent du ZIP.

## Ce qui n'est pas vérifié
- Les tests tournent sur Chromium ; Firefox et Safari ne sont pas essayés.
- Les tests de couleur et de lisibilité des graphiques tournent en thème clair ; le thème sombre a été vérifié sur capture, pas par un test automatique.
- La barre collée, la sous-grille et la courbe sont vérifiées sur Chromium (ordinateur 1 280 et 1 366 px, émulation Pixel 7), pas sur Firefox ni Safari ; les versions minimales ci-dessus viennent des tables de compatibilité, pas d'un essai.
- Les pastilles de la barre en anglais et en espagnol sont contrôlées en libellés (bureau et téléphone) ; leur largeur sur téléphone n'est pas mesurée dans ces langues.
- Les temps ci-dessus sont ceux d'une machine de développement et d'une société de 150 000 ventes ; un volume dix fois plus grand n'est pas mesuré.
- Les flèches d'évolution avec des données sur deux mois ne sont pas dans les captures automatiques (le jeu d'essai n'a que le mois courant) ; leur calcul est testé (Vitest, e2e serveur).
