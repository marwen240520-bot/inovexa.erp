# Journal des modifications

### Tableau de bord plus professionnel quand beaucoup de modules sont ouverts (v12)
Détail et décisions à valider : `docs/TABLEAU-DE-BORD.md` (« Ce que la v12 change », décisions 11 à 15). **L'interface seule change** : aucune route, aucune migration, aucune table ni donnée touchée, aucun fichier supprimé. (Si la v11 n'est pas encore en ligne, déployer l'API avant le site, comme pour la v11 : le site appelle `GET /home/charts`.)
- **Barre du haut collée** (`components/dashboard/PageToolbar.tsx`) : une pastille par bloc de la page (« Vue d'ensemble », « Métier », « Activité », puis une par rubrique de modules : Commercial, Approvisionnement, Stock & livraison, Finance & RH, Pilotage) ; elle reste en haut de l'écran quand on descend, marque le bloc qu'on lit (`aria-current="location"`) et mène au bloc au clic ; l'heure de lecture et « Actualiser » y restent à portée (« Actualiser » relit sans remonter la page). Sur téléphone, la liste défile de côté et garde la pastille courante visible ; le bouton se réduit à son icône (nom accessible conservé).
- **Chiffres clés plus soignés** : évolution en pastille colorée (▲ ▼ ▬) avec « vs mois préc. » et, pour le chiffre d'affaires, les achats et le résultat du mois, la **courbe des six derniers mois** (`Sparkline.tsx`), tirée du graphique du même module : rien de plus à lire sur le serveur ; pas de courbe quand la série n'existe pas (la trésorerie, par exemple).
- **Cartes de module à plat et alignées** (`ModuleKpiCards.tsx`) : puce d'icône, titre-lien, deux chiffres principaux **sur les mêmes lignes** (sous-grille CSS : nom, valeur, évolution), graphiques séparés par un trait fin, pied de carte en bas ; cartes d'une rangée de même hauteur, sans colonne vide ; **carte large** pour un module à plusieurs graphiques (Ventes, Finances) ; rubriques avec icône et nombre de modules.
- **Blocs activité et métier** : cartes d'une rangée de même hauteur ; « Rien à signaler » centré dans la carte (option `fill` du composant `Card`, sans effet sur ses autres usages).
- **Technique** : pour qu'une barre puisse rester collée, le débordement de côté du conteneur de la page et du `<body>` passe de `hidden` à `clip` **tant que le tableau de bord est affiché** (classe `ix-sticky-ok`, retirée en le quittant ; les autres pages gardent leur règle d'avant). Logique pure dans `lib/homeLayout.ts`.
- **Rien n'est retiré** : tous les textes, compteurs, liens, indicateurs et graphiques de la v11 restent, avec leurs attributs de test. Nouveaux fichiers : `lib/homeLayout.ts`, `components/dashboard/{PageToolbar,Sparkline,useModuleGroups}.tsx`, `components/dashboard/styles.ts`, `tests/home-layout.test.ts`, `e2e/modules/accueil-presentation.spec.ts`.
- **Tests** : Vitest `home-layout.test.ts` (25) ; Playwright `accueil-presentation.spec.ts` (10 tests, bureau **et** téléphone) : une pastille par bloc dans l'ordre, barre collée à 0 px sans défilement de côté, clic et défilement, aucun module ouvert, règle `clip` seulement sur le tableau de bord, cartes de même hauteur et pieds alignés sans colonne vide, chiffres principaux alignés, courbes des chiffres clés, pastilles en anglais et en espagnol, téléphone (liste défilante, cibles ≥ 36 px, pastille courante visible). `accueil-bureau.spec.ts` lit la valeur et l'évolution par leurs attributs (`data-kpi-value`, `data-kpi-delta`) : aucune attente assouplie.
- **Captures relues à l'œil** (ordinateur 1 366 px, téléphone 412 px, thèmes clair et sombre ; société avec tous les modules, société avec une partie, société sans module du cœur) : six défauts corrigés avant la vérification : quatre vus sur les captures (cartes d'une rangée de hauteurs inégales, colonne vide à droite des rangées incomplètes, valeurs de deux chiffres principaux sur des lignes différentes, « Rien à signaler » collé en haut d'une carte haute) et deux mesurés (la barre ne restait pas collée tant que le conteneur de la page coupait le débordement en `hidden` ; sur téléphone, la pastille courante était mal ramenée dans la liste qui défile, le calcul partant d'un mauvais repère).
- **Vérification du ZIP** (appliqué sur un export neuf du commit de base `6ef2334` ; tout passe par le ZIP) : serveur `tsc`, lint 444 (le plafond), Jest 528 tests (35 suites), build, e2e avec RLS actif 29 suites et 2 375 contrôles, aucun échec ; interface `tsc`, lint 154 (plafond 157), Vitest 259 tests (14 fichiers), `npm run quality` vert (styles en ligne 3 473, référence 3 548), build ; navigateur (Chrome, build de production, RLS actif) `parcours` 15 réussis (1 ignoré), `bureau` + `mobile` **268 réussis**, 11 ignorés (chaque test propre à un format d'écran s'ignore sur l'autre), mode cookie 3 essais sur 3. Entre le ZIP vérifié et le ZIP livré, seule la documentation diffère.
- **Décisions à valider** : lecture de la demande (« que le tableau de bord, quand des modules sont ouverts, ait un aspect plus professionnel » = travail de mise en page seulement) ; courbe pour trois chiffres clés seulement ; barre toujours collée ; carte large à partir de deux graphiques ; règle `clip` (Chrome 90, Firefox 81, Safari 16 minimum pour la barre collée) — voir `docs/TABLEAU-DE-BORD.md` décisions 11 à 15.

### Un graphique par module ouvert ; « Vos modules » et « Votre métier » retirés (v11)
Détail, catalogue des 25 graphiques, règles de calcul, mesures et décisions à valider : `docs/TABLEAU-DE-BORD.md`. Aucune migration, aucune table ni donnée touchée. **Déployer l'API avant le site** (une route de plus, `GET /home/charts`, que le site appelle).
- **Retiré de `/dashboard`** : la grille d'icônes « Vos modules » (ordinateur) ; `frontend/components/dashboard/ModuleLauncher.tsx` est supprimé (à supprimer aussi dans votre dépôt : `Remove-Item frontend\components\dashboard\ModuleLauncher.tsx`). Le menu latéral reste le moyen d'ouvrir un module.
- **Retiré du menu** : la rubrique « Votre métier » et son unique entrée « Mon métier » (barre latérale de l'ordinateur, tiroir « Plus » du téléphone, recherche Ctrl K). **Aucune fonctionnalité n'est retirée** : les pages des modules du métier (`/dashboard/sector/<module>`, 91 modules) restent complètes ; elles s'ouvrent depuis les cartes « Modules du métier » du bloc métier de `/dashboard` (ancre `#metier`), depuis les alertes du métier et par leur adresse.
- **Un graphique au moins dans la carte de chaque module ouvert**, sous ses indicateurs : **25 graphiques** (11 barres, 6 anneaux, 5 segments, 2 classements, 1 avancement) pour 23 entrées du menu — chiffre d'affaires par mois et ventes par mode de paiement, commandes par statut, factures par état de paiement, produits par catégorie, état du stock, entrées et sorties de stock, résultat par mois, dépenses par catégorie, projets par état, avancement des objectifs, etc. (liste complète dans la doc). Un graphique est un lien vers la page qu'il résume ; il n'apparaît que si le module est ouvert **et** si la personne a les droits de la page (administrateur de la plateforme et transporteur : aucun). Un graphique sans donnée dit « Pas encore de données » ; un graphique illisible est signalé seul, sans casser les autres.
- **Serveur** : `GET /home/charts` (`backend/src/modules/home/home.charts.ts`, catalogue des 25 graphiques, une requête chacun, filtrée sur la société et passée par la connexion de la requête — RLS ; au plus six en même temps). La forme des données (pourcentages, « Autres », états à zéro, valeurs négatives) est une fonction pure, testée sans base.
- **Interface** : cartes de module = chiffres puis graphiques (`ModuleKpiCards.tsx`, `ModuleChart.tsx`, `lib/homeCharts.ts`, `lib/homeApi.ts`) ; **aucune bibliothèque, aucune animation** (HTML/CSS et cercles SVG), texte ≥ 11 px, trois langues. Les graphiques sont lus à part : les chiffres s'affichent sans les attendre (emplacements gris puis dessins) ; si la lecture échoue, un bandeau avec « Réessayer » apparaît et les chiffres restent. « Actualiser » relit aussi les graphiques.
- **Couleurs** : toutes passent par les variables du thème, pour que la pastille de la légende ait la teinte exacte du dessin dans les deux thèmes (un essai en dur avait donné un vert différent sur le thème clair) ; une sixième teinte (bleu-vert, `alt`) a été ajoutée pour que les six états d'une commande aient chacun leur couleur ; **le gris est réservé à « Autres »** (« Sans catégorie », « Sans service », « Non précisé » ont une vraie couleur : la capture du téléphone montrait deux lignes grises côte à côte) ; fonds de pistes plus marqués ; cartes alignées en haut (plus étirées à la hauteur de la plus haute de la rangée).
- **Performance** (société de 150 000 ventes, base jetable, RLS actif, médiane de 3) : `/home/charts` **0,31 s, 15 Ko** ; page complète (six lectures en parallèle) **1,7 s, 48 Ko**, contre 1,4 s en v10 et 3,8 s / 114 Mo pour l'ancienne page ; le seuil de 2 s tient, avec une marge plus mince. Les 25 requêtes lancées une à une coûtent 385 ms au total, la plus lente 82 ms. Mesure rejouable : `backend/scripts/perf/measure-home.js` (mesure maintenant aussi `/home/charts`).
- **Décisions à valider** : lecture de la demande (« pour chaque module ouvert, un graphique en plus des cartes » ; « min sidebare » = « de la barre latérale ») ; les graphiques sont toujours visibles, un par module (deux pour Ventes et Finance) ; les pages du métier ne sont plus dans le menu ; ordre des états de commande ; gris réservé à « Autres » — voir `docs/TABLEAU-DE-BORD.md`, § « Décisions à valider ».
- **Tests** : Jest `home-charts.spec.ts` (28 : catalogue, isolation, forme des cinq genres, une couleur par état, au plus un gris par graphique ; mutations vérifiées) et `home-kpis.spec.ts` (27) ; e2e serveur `home.e2e.js` (152 contrôles avec RLS actif, dont la section « Graphiques » : 25 graphiques, valeurs exactes, deux sociétés étanches, modules fermés, droits d'un magasinier) ; Vitest `home-charts.test.ts` (40), `home-overview.test.ts` (37), `route-data.test.ts` (4) ; Playwright `accueil-graphiques.spec.ts` (7 tests, ordinateur **et** téléphone : chaque graphique de l'API est dessiné avec ses valeurs exactes, pastille = dessin, lisibilité, lien et actualisation, anglais et espagnol, chargement lent, erreur 500, données imposées) ; `accueil-bureau.spec.ts` et `secteur.spec.ts` mis à jour (plus de grille ni de rubrique « Votre métier », y compris dans le tiroir du téléphone et dans Ctrl K). Trois défauts injectés exprès (couleur en dur, texte de 10 px, nom sans troncature) ont tous fait échouer le test attendu.
- **Vérification du ZIP** (export neuf du commit de base ; tout passe par le ZIP) : serveur `tsc`, lint 444 (plafond), Jest 528 tests (35 suites), build, e2e avec RLS actif 29 suites et 2 375 contrôles, aucun échec ; interface `tsc`, lint 154 (plafond 157), Vitest 234 tests (13 fichiers), build, `npm run quality` vert ; Playwright `parcours` 15 réussis (1 ignoré), `bureau` + `mobile` 249 réussis (10 ignorés par conception), session par cookie 3 essais sur 3. Entre le ZIP vérifié et le ZIP livré, seule la documentation diffère.
- **Captures relues à l'œil** (ordinateur 1 366 px, téléphone 390 px, thèmes clair et sombre) : cinq défauts vus et corrigés avant la vérification — pastille de légende d'une autre teinte que le dessin, deux états de commande de la même couleur, vide sous les cartes courtes, fonds de pistes presque invisibles, deux lignes grises côte à côte dans la légende des catégories. Le thème sombre est vérifié sur capture, pas par un test automatique.

### Tableau de bord unique : général + métier + indicateurs de chaque module ouvert (v10)
Détail, catalogue des 79 indicateurs, règles de calcul, mesures et décisions à valider : `docs/TABLEAU-DE-BORD.md`. Aucune migration, aucune table ni donnée touchée. **Déployer l'API avant le site** (deux nouvelles routes).
- **Une seule page `/dashboard`** : bandeau et guide habituels, grille « Vos modules » (ordinateur), chiffres clés, actions rapides, **bloc « métier »** (l'ancien tableau de bord du secteur, en entier : indicateurs, alertes, graphiques, modules du métier, échéances dépassées, dernières saisies), **activité** (ventes et achats par jour, semaine, mois, trimestre ou année ; meilleurs produits et clients ; dernières opérations) et **indicateurs de chaque module ouvert**.
- **Au moins un indicateur pour chaque page de chaque module ouvert** : 79 indicateurs pour 23 entrées du menu. Chaque carte de module montre ses deux premiers indicateurs ; « Tous les indicateurs (N) » ouvre les autres (cartes repliées au chargement, « Tout déplier » pour toute la page) ; chaque indicateur est un lien vers la page qu'il résume. La page est **dynamique** : elle suit les modules que la société a ouverts (`users.modules`) et les droits de la personne ; un module fermé fait disparaître sa carte, ses chiffres et ses actions rapides, et le retour du module les ramène.
- **Serveur** : nouveau module `backend/src/modules/home/` — `GET /home/overview` (indicateurs des modules ouverts, un seul passage par table, au plus six tables lues en même temps) et `GET /home/activity?period=day|week|month|quarter|year`. Chaque requête filtre sur la société et passe par la connexion de la requête (RLS) ; un indicateur n'est calculé que si son module est ouvert et si la personne a le droit de lire la page qu'il résume ; l'administrateur de la plateforme et le transporteur n'en reçoivent aucun.
- **Supprimé définitivement** : la page `/dashboard/sector` (son adresse redirige, 307, vers `/dashboard#metier`), `SectorDashboard.tsx`, `SectorGlance.tsx`, le bouton « Accueil | Vue générale » (`HomeViewSwitch.tsx`) et l'ancien calcul du tableau de bord général dans le navigateur. **Conservés** : les pages des modules du métier (`/dashboard/sector/<module>` : liste, création, modification, suppression, export), l'entrée « Mon métier » du menu (elle ouvre `/dashboard#metier`), les 19 éditions, les 91 modules du métier et tous les droits.
- **Performance** (société de 150 000 ventes, base jetable, API en local) : l'ancienne page lisait sept listes complètes, **3,7 s et 114 Mo** ; la nouvelle, **1,4 s et 33 Ko** (0,39 s pour une société de 15 000 ventes). Le seuil de 2 s proposé au bilan de la phase 7 pour le tableau de bord est respecté ; mesure rejouable : `backend/scripts/perf/measure-home.js`.
- **Téléphone** : même page, en une colonne ; les montants longs réduisent leur taille plutôt que de passer à la ligne ; texte ≥ 11 px, zones à toucher ≥ 36 px (titres de cartes : 44 px) ; aucun débordement (test sur les 79 indicateurs dépliés).
- **Définitions plus strictes que l'ancien tableau de bord général** (décisions à valider) : ventes, achats et commandes annulés exclus partout ; flux de trésorerie sur la base encaissement ; marge « avant impôt » ; situation nette « estimée » (les approximations fixes de 25 % d'impôt et 30 % d'actifs ne sont plus affichées). Les chiffres peuvent donc différer de ceux de l'ancienne page.
- **Constats hors périmètre, non modifiés** : le chiffre d'affaires du mois de l'ancien point `/sector/dashboard` compte les ventes annulées (il n'est plus affiché) ; l'écran historique de finance (`FinanceApp.tsx`) utilise toutes les ventes, annulées comprises, avec ces approximations fixes.
- **Textes** : la visite guidée (fr, en, es) décrit la page unique ; le chargement de l'accueil ne télécharge plus de liste complète (`lib/routeData.ts`).
- **Tests** : Jest `home-kpis.spec.ts` (27 : un indicateur au moins par page de chaque module, isolation, droits, modules fermés) ; e2e serveur `home.e2e.js` (67 contrôles, RLS actif : valeurs exactes, deux sociétés étanches, magasinier) ; Vitest `home-overview.test.ts` (37) et `route-data.test.ts` (4) ; Playwright `accueil-bureau.spec.ts` (ordre des blocs, valeurs identiques à l'API, un indicateur pour chaque page de chaque module, module fermé puis rouvert, périodes, langues, ancienne adresse, entrée de menu), `secteur.spec.ts`, `mobile-pages.spec.ts` (un test de plus : tableau de bord déplié sur téléphone).
- **Vérification du ZIP** (export neuf du commit de base ; tout passe par le ZIP) : serveur `tsc`, lint 444 (plafond), Jest 500 tests (34 suites), build, e2e avec RLS actif 29 suites et 2 290 contrôles, aucun échec ; interface `tsc`, lint 154 (plafond 157), Vitest 194 tests (12 fichiers), build, `npm run quality` **vert** (styles en ligne 3 473 pour une référence de 3 548 : la réécriture de l'accueil en retire plus qu'elle n'en ajoute ; références abaissées) ; Playwright `parcours` 15 réussis (1 ignoré : le cookie), `bureau` + `mobile` 235 réussis (10 ignorés par conception), mode cookie 3 sur 3. Le ZIP livré ne diffère du ZIP vérifié que par la documentation (ces chiffres).

### Version téléphone sur toutes les pages, étape « Modules » de l'assistant, rubriques toujours fermées (v9)
Détail, mesures avant/après et décisions à valider : `docs/MOBILE.md`, `docs/CONFIGURATION-COMPTE.md` (§ 1 bis), `docs/ACCUEIL-BUREAU.md`. Aucune fonctionnalité existante n'est retirée ; aucune migration ; ordinateur et tablette (≥ 768 px) inchangés.
- **Téléphone, toutes les pages** : un audit automatique des 120 pages (Pixel 7, 412 px) a relevé les mêmes défauts partout — texte de 6 à 10 px, champs de moins de 16 px, zones à toucher de 13 à 26 px, tableaux plus larges que l'écran, fin de page cachée par les boutons flottants. Ils sont réglés **une fois** dans `frontend/app/mobile.css` (sous `@media (max-width: 767px)` seulement) : texte ≥ 11 px, champs à 16 px et 44 px de haut, boutons ≥ 36 px, cases à cocher 24 px (28 px seules), liens isolés 36 px, interrupteurs à zone élargie, marge basse de 168 px.
- **Tableaux en cartes** : un tableau de trois colonnes ou plus qui déborde devient, sur téléphone, une pile de cartes (case et titre en haut, « colonne : valeur », actions en bas), sans changer les écrans : `components/ui/ResponsiveTables.tsx` + `lib/responsiveTable.ts` (20 tests). `data-stack="off"` garde un vrai tableau. Pas de carte dans une carte.
- **Barre du bas** : libellés sur deux lignes au plus ; le tiroir « Plus » montre ses rubriques en boutons fermés (`aria-expanded`), refermées à chaque ouverture.
- **Assistant `/setup` : quatrième étape « Modules »** — la personne choisit les modules de l'ERP qu'elle ouvre (rubriques fermées, présélection = modules conseillés de l'édition, trois raccourcis, compteur) ; remplace la case « Activer d'office les modules conseillés » de l'étape Secteur. Sélecteur partagé avec la page « Modules et secteur » (`components/modules/ModulePicker.tsx`, `lib/modulePicker.ts`, 17 tests).
- **API** : `POST /account/setup` accepte `enabledModules` (liste de clés ; l'emporte sur `applyModules` ; clé inconnue → 400 sans rien écrire ; `[]` = seuls tableau de bord, profil et paramètres). `modules`, `role` et `setupCompletedAt` restent refusés. Journal `setup_completed` : modules choisis.
- **Toutes les rubriques fermées au départ** : la barre latérale de l'ordinateur n'ouvre plus la rubrique de la page ouverte (un point et `aria-current="true"` la désignent) ; ce qu'on ouvre à la main est gardé pendant la navigation, un rechargement remet tout à fermé ; le tiroir « Plus » du téléphone, l'étape Modules et la page « Modules et secteur » aussi. La grille « Vos modules » de l'accueil de l'ordinateur (icônes, sans rubriques) est inchangée.
- **Mesures** (120 pages, avant → après) : texte de moins de 11 px sur 107 pages → 0 ; champs de moins de 16 px sur 70 → 0 ; tableaux plus larges que l'écran sur 27 → 0 ; zones à toucher de moins de 28 px sur 49 → 1 (l'interrupteur de « Guides », dont la zone à toucher fait 52 × 40 px) ; de moins de 36 px sur 99 → 16 (toutes au-dessus des 24 px du critère WCAG 2.2) ; aucune page plus large que l'écran, aucune commande recouverte, aucune erreur de console.
- **Vérification du ZIP** (export neuf du commit de base) : serveur `tsc`, lint 444 (plafond), Jest 473 tests, e2e avec RLS 28 suites ; interface `tsc`, lint 156 (plafond 157), Vitest 157 tests, build ; Playwright `parcours` 15 réussis, `bureau` + `mobile` 212 réussis (10 ignorés par conception), cookie 3 sur 3. `npm run quality` reste rouge sur les styles en ligne (3565 pour 3548 ; 3559 au commit de base ; +2 dans le tiroir « Plus »). Détail : `docs/MOBILE.md` § 7.
- **Tests** : Playwright `mobile-pages.spec.ts` (120 pages + cartes + contrôle des mesures, qui a révélé et fait corriger un angle mort : sur téléphone une page trop large élargit la fenêtre, `innerWidth` suivait le contenu), `tableaux-ordinateur.spec.ts` (l'ordinateur n'a pas changé), `inscription-configuration.spec.ts` et `accueil-bureau.spec.ts` mis à jour ; les mesures attendent la fin des animations d'entrée (`settleAnimations` : la vérification du ZIP a fait échouer une fois le test des cartes, qui mesurait une ligne des ventes en train de glisser, à -7 px ; 9 échecs sur 22 essais avant correction ; 8 essais sur 8 réussis après, puis la suite complète) ; Vitest `responsive-table`, `module-picker`, `setup` (44) ; Jest `account-setup.spec.ts` (30) ; e2e serveur `account-setup.e2e.js` (113 contrôles, avec RLS).

### Accueil du bureau : modules puis tableau de bord du métier, barre latérale repliée (v8)
Détail, décisions à valider et limites : `docs/ACCUEIL-BUREAU.md`. Aucune fonctionnalité existante n'est retirée ; aucune migration, aucune route de l'API modifiée.
- **Barre latérale** : toutes les rubriques sont **repliées** au chargement (avant : Commercial, Approvisionnement et Stock & livraison s'ouvraient seules). La rubrique de la page ouverte s'ouvre d'elle-même ; on ouvre et ferme à la main ; la visite guidée ouvre la rubrique de chaque entrée qu'elle présente.
- **Accueil sur ordinateur (≥ 1024 px, comptes clients)** : bouton **Accueil | Vue générale**, puis **grille « Vos modules »** (une carte par rubrique du menu, mêmes modules, même ordre, mêmes libellés et mêmes droits que la barre latérale ; pictogramme du secteur sur « Votre métier »), puis le **tableau de bord du métier en entier** (indicateurs, graphiques, échéances, dernières saisies, lien « Modules et alertes du métier »).
- **« Vue générale »** : l'ancien tableau de bord (indicateurs, graphiques, produits et clients principaux, actions rapides, activités récentes) reste à un clic ; il n'est lu que si on l'ouvre. Téléphone et tablette (< 1024 px), administrateur de la plateforme et transporteur : inchangés.
- **Chargement** : l'accueil du bureau ne demande plus les sept listes du tableau général. Un test navigateur a montré que le préchargement de `lib/routeData.ts` les demandait encore ; il tient maintenant compte de la largeur de l'écran (`routeEndpoints`, testé).
- **Mise en forme** : les nouveaux composants (`components/dashboard/`) utilisent des classes Tailwind ; leur dossier est ajouté à `content` dans `tailwind.config.js` (sans cela, rien ne s'affichait mis en forme) et les tests lisent les styles calculés.
- **Textes d'aide** : le guide « Rapports et tableaux de bord » (fr, en, es) dit où trouver le résumé général sur ordinateur.
- Tests : Vitest `route-data.test.ts` (4) ; Playwright `accueil-bureau.spec.ts` (7) et un test de mise en forme de l'accueil dans `secteur.spec.ts` ; le test existant « tableau de bord général : le bloc métier » ouvre d'abord « Vue générale » sur ordinateur (changement de comportement attendu : ce bloc n'est plus sur l'accueil du bureau).
- **Test du cookie de session stabilisé** (`e2e/session-cookie.spec.ts`, manuel, hors CI ; aucune vérification retirée) : la vérification du ZIP l'a fait échouer une fois sur trois parce que le test se déconnectait pendant que la page finissait de charger ; `settle(page)` attend la fin des chargements (3 échecs sur 21 essais avant, 0 sur 35 après). Reste un double renouvellement rare (2 sur 35) dans `lib/cookieAuth.ts`, **non modifié** : détail dans `frontend/e2e/README.md`.
- **Test instable du serveur stabilisé** (`backend/test/unit/login-throttle.spec.ts`, aucune vérification retirée) : le service lance un ménage une fois sur cent (`Math.random() < 0.01`), ce qui ajoute une requête ; le test comptait exactement une requête et échouait donc au hasard environ une fois sur cent (vu à la vérification du ZIP ; service et test inchangés depuis le commit de base). Le test fixe maintenant le hasard ; le service n'est pas modifié.

### Inscription allégée, configuration du compte et secteurs sur l'accueil (v7)
Détail et décisions à valider : `docs/CONFIGURATION-COMPTE.md`. Aucune fonctionnalité existante n'est retirée ; les comptes existants ne sont jamais renvoyés vers l'assistant.
- **Accueil** : la couronne d'icônes du premier écran montre les **19 secteurs** (un pictogramme par édition, lien vers sa fiche sur la page Produits, nom au survol et au clavier) à la place des icônes de modules ; la section « Modules » garde ses pictogrammes.
- **Inscription réduite à l'essentiel** : email, mot de passe, conditions (ou Google + conditions). Le nom, la société, le téléphone et le secteur n'y sont plus demandés ; l'édition choisie sur le site (`?sector=`) est rappelée et reprise.
- **Assistant « Configurez votre compte » (`/setup`)**, affiché une fois après l'inscription, avant l'ERP, en trois étapes : **profil** (photo, nom et prénom, téléphone, langue, pays, devise), **société** (nom, forme juridique, identifiant fiscal, adresse, ville), **secteur** (les 19 éditions, avec recherche, et choix d'activer les modules conseillés). Reprise après rechargement, langue changée sur place, devise TND imposée en Tunisie, retour forcé vers l'assistant tant qu'il n'est pas terminé.
- **API** : `GET` et `POST /account/setup` (profil + société + secteur enregistrés **en une transaction** : une valeur refusée = rien d'écrit ; 409 si déjà terminé, y compris pour le second de deux envois simultanés ; 403 pour un membre d'équipe) ; `account.setupRequired` ; `POST /auth/register` n'exige plus que `email`, `password`, `acceptTerms` (les anciens champs restent acceptés ; un corps complet = compte déjà configuré).
- **Base** : migration additive `1797660000000-AccountSetup` (colonne `users."setupCompletedAt"`, remplie pour toutes les lignes existantes ; `down` = suppression de la colonne).
- **Correction trouvée par les tests** : l'envoi simultané de la configuration (double clic, deux onglets) aurait réussi plusieurs fois ; le test de concurrence l'a révélé (5 réponses 200 sur 5) et la correction est vérifiée.
- **Recherche d'édition** : « Entrée » dans le champ de recherche ne valide plus le formulaire qui la contient.
- Valeurs fournies : un nom, un nom de société, un secteur ou un téléphone **fournis** restent contrôlés sur `/auth/register` et `/auth/google` (vide, une lettre, inconnu ou invalide : 400, jamais ignorés en silence) ; seuls les champs **absents** deviennent facultatifs.
- Tests : `account-setup.spec.ts` (25), `social-auth.spec.ts` (3 tests d'inscription Google ajoutés), `account-setup.e2e.js` (82 contrôles, avec et sans RLS), `setup.test.ts` (33) et `orbit.test.ts` (7), Playwright `inscription-configuration.spec.ts` (8 parcours) et `inscription-edition.spec.ts` (4) ; `e2e/helpers.ts` et `fixtures.ts` passent par l'inscription minimale puis la configuration. Vérifié sur une copie neuve du dépôt : 28 suites serveur (2 192 contrôles, RLS actif), 468 tests unitaires serveur, 105 tests interface, 93 parcours navigateur + mode cookie : voir `docs/CONFIGURATION-COMPTE.md` § 8.

### Phases 2 à 8 — intégrité, sécurité, secteurs, comptabilité, interface testée, performance (v6)
Bilan complet, avec les tests réellement lancés et ce qui n'est pas fait : `docs/BILAN-PHASES-2-A-8.md`. Aucune fonctionnalité existante n'est retirée.

**Intégrité des données (phase 2)**
- Un client, fournisseur, produit, salarié, compte bancaire ou catégorie **encore utilisé** ne se supprime plus : refus 409 avec le détail (« 3 documents et 1 projet ») et la marche à suivre ; le même refus s'applique quand la base signale une clé étrangère (23503). Aucune suppression en cascade.
- **Archivage des produits** : colonne `isActive` (migration `1797390000000-ProductsArchive`, tous les produits existants restent actifs), `PATCH /products/:id/archive` et `/restore`, `GET /products?archived=true|all`, bouton « Archiver » et bascule « Voir les archivés ».
- Pagination et recherche **optionnelles** sur les listes cœur (`limit` / `offset` / `search`, plafond 200) : sans paramètre, la réponse reste exactement celle d'avant.
- Achats : la page n'appelle plus que `PATCH /purchases/:id/status` et affiche le message exact du serveur (l'ancien repli vers une route inexistante masquait l'erreur).

**Sécurité et isolation (phase 3)**
- Pipe de validation global : liste blanche des champs d'un DTO, `@StrictFields()` pour les routes sensibles, garde de structure (`__proto__`, profondeur, taille) pour les corps sans DTO ; 106 routes sur 141 à DTO, les 35 autres justifiées par écrit (`docs/SECURITE-VALIDATION.md`) et prouvées par 60 contrôles ; plus aucune requête `@Query() q: any`.
- `plainText()` : un objet ou une liste n'est plus enregistré comme « [object Object] ». Erreurs de base : 23503 → 409, entier illisible → 400 (jamais 500).
- Matrice d'isolation automatique : une société B ne lit, ne modifie ni ne supprime rien de la société A, sur chaque liste cœur.

**Secteurs (phase 4)** — 91 modules inchangés ; niveaux de maturité 1 / 2 / 3 : 56 / 4 / 31 → **24 / 22 / 45**. 14 règles métier (calculées, refusées ou dérivées par le serveur) et 22 workflows (dont 4 modules qui ont aussi une règle), chacun avec test unitaire et contrôle par l'API sous RLS (`docs/PHASE4-MODULES-SECTEURS.md`, les 24 modules laissés au niveau 1 sont justifiés un par un).

**Stock, facturation, comptabilité (phase 5)** — parcours bout en bout vérifiés au millime (`flows.e2e.js`, 97 contrôles) : journal équilibré, 411 = balance âgée clients, stock = somme des mouvements = valeur au compte 370. Défauts corrigés : le rapport de TVA omettait la TVA des ventes de caisse et des dépenses ; historique du chat IA (les 50 plus anciens au lieu des 50 plus récents) ; scénario de prévision inconnu accepté. Nouveau `GET /accounting/stock-check` (lecture seule) qui chiffre l'écart stock ↔ compte 370 par origine de mouvement. Les 7 routes `/ia/*` sont testées (57 contrôles).

**Interface (phase 6)** — 88 tests Playwright (ordinateur 1280 × 800 et Pixel 7) : parcours clients, produits, devis → facture → règlement, caisse, RH, achats (statut), écrans du secteur, 20 écrans cœur sans erreur console ni débordement horizontal. Défauts réels corrigés : boutons du bas d'écran masqués par la barre de navigation et le bouton « Guide » sur téléphone (marge de fin de page), clients et RH en cartes sur téléphone (tableau rogné), lignes de l'éditeur de devis/factures en cartes sur téléphone, liste des documents lisible sur téléphone, ombres de défilement sur les tableaux larges, mesure Vercel Analytics montée seulement sur Vercel, drapeau de langue masqué s'il ne charge pas. Test du cookie de session rendu robuste (P3-5).

**Correction — écrans du secteur (19 décembre 2026)** — le premier envoi des phases 2 à 8 contenait un défaut : le tableau de bord du métier (`/dashboard/sector`), la liste et le formulaire des modules sectoriels et le bloc « métier » du tableau de bord général s'affichaient **sans mise en forme** (tuiles en liens bleus soulignés, ni cadres ni graphiques). Ces écrans utilisent des classes Tailwind, or Tailwind n'était pas configuré dans le dépôt. Corrigé : `frontend/tailwind.config.js` (limité aux fichiers du secteur, `preflight` désactivé : aucune remise à zéro des styles du reste du site), `frontend/postcss.config.js` (mêmes navigateurs visés que Next, pour garder les préfixes déjà produits), directives `@tailwind` et règle des bordures dans `frontend/app/globals.css` ; montants au-dessus des barres abrégés (ils se chevauchaient). Nouveau test navigateur `frontend/e2e/modules/secteur.spec.ts` (3 parcours, ordinateur et téléphone) qui lit les styles calculés. Aucune dépendance ajoutée.

**Performance (phase 7)** — 21 index (migration additive et réversible `1797390100000-PerformanceIndexes`), statistiques ventes / commandes / factures et calculs de l'assistant IA faits par la base (×10 à ×60 sur 150 000 ventes), recommandations de stock du navigateur 6,9 s → 0,04 s. Les listes complètes et les pages Tableau de bord / Assistant IA chargent encore des listes entières : voir `docs/PERFORMANCE.md`.

**Préparation de la mise en production (phase 8)** — matrice complète rejouée, essai des migrations (base neuve et base avec données), checklist et retour arrière dans `docs/MISE-EN-PRODUCTION.md` § 5 et § 8.

### Inscription par édition, pages du site et audit d'inventaire (v5)
- Inscription : le client **choisit son édition d'abord** (« Inovexa ERP Commerce », « … Hôtellerie »… avec logo, slogan et modules métier), puis remplit le formulaire. Recherche dans les 19 éditions, bouton « Je ne sais pas → Polyvalent », édition présélectionnée par `?sector=<code>`, rappel de l'édition choisie (modules inclus) avec « Changer d'édition ».
- Catalogue des éditions **généré depuis le code** (`frontend/lib/editionModules.ts`, `npm run docs:editions`) : le site ne peut plus annoncer un module qui n'existe pas (test de dérive `sector-modules-editions.spec.ts`).
- Site public : page Produits (19 éditions, recherche, modules métier, mentions facturation / stock / workflow comptées dans le code, bouton d'inscription par édition), accueil (slogan et nombre de modules par édition, ordre du catalogue), page Contact (titres).
- Audit de la plateforme (phase 1, lecture seule) : `docs/AUDIT-INVENTAIRE.md` généré par `npm run docs:audit` (routes, corps de requête validés ou non, RLS mesurée sur la base, appels de l'interface sans route, maturité des modules) et `docs/AUDIT-PHASE1-RAPPORT.md` (constats classés, tests réellement exécutés, plan des phases suivantes).
- Maturité des modules : source unique `sector-modules.maturity.ts` (niveaux 1 / 2 / 3), partagée par le catalogue et l'audit, avec test.
- RLS : la table `team_invitations` (hors RLS, acceptation avant identification) est désormais documentée dans `docs/RLS.md`, et un test e2e vérifie qu'une autre société ne voit, ne renvoie et n'annule aucune invitation d'autrui.
- Tests : parcours Playwright `inscription-edition.spec.ts` (6) et helper `chooseEdition` ; la vérification des échéances sous 7 jours (`sector.e2e.js`) ne dépend plus de la date du jour.
- Audit : l'inventaire mesure aussi l'intégrité référentielle sur la base (clés étrangères déclarées / colonnes de référence) et affiche le garde de chaque contrôleur sans ressource RBAC. Rapport rédigé à la main : `docs/AUDIT-PHASE1-RAPPORT.md` (constats P1/P2/P3 avec preuves, tests réellement lancés, ce qui n'est pas fait, plan des phases 2 à 8).

### Secteurs — fonctions métier, rapprochement et alertes (v3)
- Hôtellerie : nuits et montant calculés depuis le tarif de la chambre quand ils sont laissés vides (un montant saisi n'est jamais écrasé) ; écran « Disponibilités » (du/au) dans les réservations.
- Immobilier : quittances numérotées `QUI-AAAA-NNNN`, attribuées une seule fois au passage d'un loyer à « Payé ».
- Restauration : `POST /sector/records/recipes/:id/serve` — sortie de stock des ingrédients au prorata des portions servies (rejouable, jamais de stock négatif, tout ou rien).
- Automobile : une demande de pièce « montée » sort la pièce du stock (une seule fois).
- Comptabilité : `GET /sector/reconciliation` (lecture seule) compare les enregistrements facturés aux documents (document supprimé, annulé, écart de montant HT).
- Notifications : rappel hebdomadaire des échéances à moins de 7 jours, par module, avec les mêmes droits que les retards.

### Secteurs — grossiste, BTP, textile, agroalimentaire (v4)
- Grossiste : un arrivage reçu entre en stock en unités (colis × unités par colis), au coût unitaire déduit de la valeur ; refusé si la conversion n'est pas renseignée.
- BTP : nouveaux modules « Budgets de chantier » et « Métrés et avancement » (valeur = quantité × prix unitaire) ; `GET /sector/construction/budget` compare budget approuvé, exécuté et situations par chantier, avec alerte de dépassement. Données financières : mêmes droits que les situations.
- Textile : le modèle porte une nomenclature (tissus et fournitures) avec coût de revient ; `GET /sector/records/production_orders/:id/needs` calcule les besoins matières d'un ordre (modèle × pièces) avec stock disponible et manque.
- Agroalimentaire : numéros de lot sur les apports, les lots fabriqués (origine) et les dossiers export ; `GET /sector/trace?lot=` reconstitue la chaîne dans les deux sens.

## Éditions sectorielles — autres secteurs (stock et facturation)

- **Mouvement de stock unique** (`POST …/:id/stock`) pour 5 modules : réapprovisionnement (commerce) et matières reçues (industrie) entrent au coût montant ÷ quantité ; retours clients remis en stock ; pertes de restauration et produits périmés (santé) sortent. Produit lié et quantité obligatoires, une seule fois, jamais de stock négatif, tout ou rien.
- **Facturer** étendu à 6 modules : missions et temps passés (services), interventions (énergie), commandes de production (textile), dossiers export (agroalimentaire), commandes en ligne (e-commerce).
- Correction : le motif d'un mouvement de stock est un code de 30 caractères au plus (`production`, `receipt`, `return`, `loss`) ; le détail va dans la note. Une longue référence d'ordre de fabrication faisait échouer la clôture.
- Pas encore fait : automobile (pièces montées), grossiste (arrivages en colis), nomenclatures textile, traçabilité agroalimentaire par lot, tarification des chambres, écritures comptables directes.

## Éditions sectorielles — phase 3 (hôtellerie, immobilier, BTP, restauration) et phase 4 (PDF, alertes)

- **Hôtellerie** : une chambre ne peut pas être réservée deux fois sur des nuits qui se chevauchent (le jour de départ est libre ; annulé et absent libèrent la chambre) ; `GET /sector/availability?from&to` donne les chambres libres, occupées ou en travaux.
- **Immobilier** : `POST …/leases/:id/schedule` génère les loyers à venir d'un bail (1 à 24 mois, rejouable sans doublon, limité à la fin du bail).
- **BTP** : l'avancement cumulé d'un chantier ne recule pas d'une situation à l'autre ; un n° de situation n'est utilisé qu'une fois par chantier.
- **Restauration** : les recettes ont des ingrédients (produits du stock × quantités), coût matière et coût par portion.
- **PDF** : fiche PDF de tout enregistrement (`GET …/:id/pdf`, fr/en/es), mêmes droits que la lecture (quittance de loyer, situation, réservation…).
- **Alertes** : les échéances dépassées des modules de secteur entrent dans les notifications existantes et le récapitulatif par e-mail, une alerte par module et par semaine ; le droit de les voir suit la famille de données du module (finances, RH, personnelles).
- Pas encore fait : chambres/tarifs saisonniers et facturation du séjour avec extras, métrés et budgets de chantier détaillés, quittances numérotées, ventes de plats déduisant les ingrédients du stock, les autres secteurs au niveau 3, écritures comptables directes.

## Éditions sectorielles — phase 2B/3 Industrie

- **Nomenclatures** : composants réels (produits du stock × quantité par lot), coût estimé recalculé avec le coût moyen des produits. Doublon, service, produit fini lui-même, quantité nulle ou produit étranger à la société : refusés.
- **Terminer la fabrication** (`POST …/work_orders/:id/complete`) : sort les matières au prorata de la production et des rebuts, entre le produit fini au coût de revient, passe l'ordre à « Terminé » et trace l'opération. Une seule fois ; tout ou rien (stock insuffisant → rien ne bouge). Droits : `sector:edit` + `stock:edit`.
- Le statut d'un enregistrement dont le stock a été mouvementé ne peut plus changer.
- Migration `SectorModulesManufacturing` : table `sector_record_lines` (RLS, 47 tables protégées) et colonne `stockPostedAt`.
- Tests : 357 unitaires ; e2e secteur 159 vérifications sous RLS.
- Pas encore fait : besoins matières générés depuis l'ordre, contrôle qualité lié au lot, coûts de main-d'œuvre, puis les autres secteurs (hôtellerie, BTP, immobilier, restauration), export PDF, notifications.

## Éditions sectorielles — phase 2B/4 (facturation, export, alertes)

- **Facturer** : 8 modules (situations de travaux, loyers, réservations, ordres de réparation, scolarité, abonnements, contrats de maintenance, événements) créent un **brouillon** de facture client dans Documents (ligne HT = montant du module). Aucun numéro, aucun mouvement de stock, aucune écriture comptable tant que le brouillon n'est pas validé dans Documents. Une seule facture par enregistrement (`documentId`), tracée dans l'historique. Droits : `sector:edit` + `documents:create` ; refus sans client ou sans montant.
- **Export Excel** de chaque module (`GET /sector/records/:module/export`) : mêmes filtres et mêmes droits que la liste, statuts en toutes lettres, fiches liées par leur nom, total hors statuts annulés, fr/en/es, 5 000 lignes maximum.
- **Alertes** (`GET /sector/alerts`) : retards et échéances à 7 jours par module visible, plus stock et lots du socle selon les droits ; affichées sur l'accueil du secteur.
- Migration `SectorModulesInvoice` (colonne `documentId`). Tests : 352 unitaires, 133 vérifications e2e sous RLS pour le secteur.
- Pas encore fait : mouvements de stock depuis les ordres de fabrication, écritures comptables directes, export PDF, notifications push/e-mail, modules métier avancés de niveau 3 (lignes de détail, calculs).

## Non publié — correctifs de l'audit de décembre 2026

### ⚠️ À faire au déploiement
- `RLS_ENABLED` vaut désormais `true` par défaut en production : l'API doit se connecter avec un rôle PostgreSQL ordinaire
  (`backend/scripts/db/create-app-role.sql`, `docs/RLS.md`). Avec un super-utilisateur, l'API démarre mais le signale en erreur.
- `AUTH_COOKIE` vaut désormais `true` par défaut en production. Pour que le jeton quitte le navigateur, placez l'API sur un
  sous-domaine du site et définissez `AUTH_COOKIE_DOMAIN` (`docs/SESSION-COOKIE.md`) ; `AUTH_COOKIE=false` revient à l'ancien mode.
- Node.js 24 LTS (Node 20 n'est plus maintenu depuis le 30 avril 2026) : images Docker, CI, `.nvmrc` ; `engines` accepte 22 et 24.

### Éditions par secteur
- Chaque secteur a ses modules métier et son tableau de bord (« Inovexa ERP Industrie », « Inovexa ERP Commerce »…) : 19 jeux de modules
  (ordres de fabrication, baux et loyers, subventions, chambres…), entrée « Mon métier » dans le menu, aperçu sur le tableau de bord général.
- 4 nouveaux secteurs : hôtellerie et tourisme, immobilier, énergie et environnement, associations et ONG (catalogue version 5,
  insérés automatiquement dans les bases existantes).
- Nouvelle table `sector_records` (migration `SectorModules`, protégée par RLS) et nouvelle ressource de droits `sector`.
  Voir `docs/SECTEURS.md`.

### Éditions par secteur — phase 1 : sécurité et fiabilité
- **Indicateurs fiables** : un statut annulé, refusé, perdu, absent ou retourné ne compte plus dans aucun total (mois, ouvert, réalisé).
  Les montants « réalisés » ne comptent que les opérations abouties : dons reçus (pas les promesses), remboursements effectués,
  réparations acceptées, séjours confirmés. Les enregistrements archivés sont exclus partout.
- **Droits par module et par action** : voir / créer / modifier / archiver / restaurer, avec trois familles de données sensibles
  (`sector_finance`, `sector_hr`, `sector_personal`) : loyers, scolarité, dons, subventions, situations, commissions, vacations,
  adhérents, prospects… Un module non autorisé disparaît du menu, du tableau de bord et de l'API (403). Les indicateurs du socle
  (chiffre d'affaires, créances, employés…) exigent aussi le droit de lecture du module concerné. Nouveau droit `sector:restore`.
- **Archivage et traçabilité** : plus aucune suppression définitive. « Supprimer » archive ; l'enregistrement se restaure.
  Nouvelle table `sector_record_events` (RLS) : qui a créé, modifié (avant → après), changé le statut, archivé ou restauré.
  Migration `SectorModulesTrail` (colonnes `archivedAt`, `archivedBy`).
- **Validations métier** : montants et quantités non négatifs (sauf écart de caisse et températures), taux bornés à 0–100 %,
  échéance jamais antérieure à la date de l'opération (y compris en modification partielle), unicité des n° de série, VIN,
  lots et cartes parmi les enregistrements actifs.
- 46 tables protégées par RLS.

### Éditions par secteur — phase 2 : intégration avec le cœur de l'ERP (première partie)
- **Relations réelles** : un enregistrement se rattache à une fiche client, fournisseur, produit ou employé (identifiant vérifié dans la société, droit de
  lecture exigé, jamais une fiche d'une autre société) et à un enregistrement parent d'un autre module (nomenclature → ordre de fabrication, bail → loyer,
  réservation → demande client…). 60 modules reliés, nouveau sélecteur dans le formulaire, noms affichés dans les listes, filtre `?parent=`.
  Le client ou fournisseur lié renseigne la colonne « Client » quand elle est vide. Un parent qui a des enfants actifs ne s'archive pas.
- **Workflows de statut** pour 13 modules clés (ordres de fabrication, besoins matières, contrôles qualité, réservations, situations BTP, retours, commandes web,
  ordres de réparation, subventions, dons, baux, loyers, inscriptions) : transitions permises seulement, état final non rouvrable, démarrage au premier statut.
  Correction possible avec `forceStatus` et le droit `sector:restore`, tracée dans l'historique.
- Migration `SectorModulesLinks` (5 colonnes + index sur `sector_records`, aucune donnée modifiée) ; les enregistrements existants gardent leur statut.
- Pas encore fait : écritures vers le stock, les ventes, les achats, les factures et la comptabilité (suite de la phase 2).

### Sécurité
- RLS fermée par défaut (migration `RowLevelSecurityFailClosed`) : une connexion sans société déclarée ne voit aucune ligne ;
  contexte par requête (`JwtAuthGuard`), `runInTenant` / `runAsSystem` hors requête ; contrôle au démarrage du rôle de
  connexion (super-utilisateur ou `BYPASSRLS` signalés) ; `docker-compose.yml` crée et utilise un rôle ordinaire ;
  sauvegarde et restauration compatibles (`pg_dump --enable-row-security`).
- Cookie de session : passage progressif au cookie seul quand le site et l'API partagent le domaine (en-tête
  `X-Session-Cookie`) ; un site sur un autre domaine garde son jeton et continue de fonctionner.
- Champs envoyés par le client : liste blanche globale (les champs inconnus sont retirés) et `@StrictFields()` (refus 400)
  sur l'inscription, l'équipe et le stock ; DTO pour les catégories et les achats, qui acceptaient n'importe quel champ.
  Nouvelle suite `mass-assignment.e2e.js` : elle échoue sur l'ancien code (statut, numéro de ticket, date de création forcés).
- Rapport de sécurité au démarrage : cookie de session, RLS et rôle de connexion.
- CI : tâche « Dépôt » qui refuse sauvegardes de base, `.env` et clés privées (`scripts/ci/forbidden-files.sh`).
- `docs/OPERATIONS.md` (section 4) et `SECURITY.md` : procédure en cas de fuite de secret.

### Qualité de l'interface
- `lib/token.ts`, seul accès au jeton (123 lectures directes remplacées ; une règle ESLint interdit d'y revenir) et
  `lib/api.ts`, client d'API commun.
- Cliquet de qualité (`npm run quality`) : lectures directes du jeton, appels `fetch` directs, styles en ligne et fichiers
  de plus de 1 000 lignes ne peuvent que baisser.
- Plafond d'avertissements ESLint de l'API abaissé à 456.

### Factures & devis en anglais et en espagnol
- Liste, saisie, fiche, règlements, statuts et textes communs du kit traduits (`lib/documentsText.ts`, dictionnaire typé :
  une clé oubliée ne compile pas). Les guides anglais et espagnols citent les boutons traduits ; un test vérifie qu'ils
  correspondent à l'écran.

### Tests et couverture
- Couverture unitaire mesurée sur tout `src/` (15 % : l'ancien 64 % ne comptait que les fichiers testés), seuils alignés.
- Couverture des tests de bout en bout mesurée (V8 : environ 83 % des lignes), plancher de 80 % en CI.
- Suites `cookie-upgrade` et `mass-assignment` ajoutées ; `rls` réécrite pour le mode fermé par défaut.
- Playwright en CI (tâche « Parcours dans un navigateur ») : parcours facture et nouveau parcours FR/EN/ES.

### Revue de code
- Modèle de pull request, `CODEOWNERS`, `CONTRIBUTING.md`, guide développeur réécrit (règles, pull requests, protection
  de `main`), index de la documentation réparé.

## Non publié — lot 4 de durcissement
- RLS lot 3 : `shipments` et `client_modules` protégées par `clientId` (migration `RowLevelSecurityBatch3`), 44 tables au total.
- Test navigateur du cookie de session et du rafraîchissement (`E2E_COOKIE=1`, `frontend/e2e/session-cookie.spec.ts`).
- Découpage : textes et `escapeHtml` d'`ExportButtons` ; aides pures de `erpQuery.ts` dans `erpQuery.helpers.ts` (API publique inchangée).

## Non publié — lot 2 de durcissement
- Tests : 257 tests unitaires (connexion, mot de passe oublié, réinitialisation), couverture 64 %, seuils relevés.
- RLS lot 2 : 42 tables protégées au total (documents, comptabilité, stock, caisse, banque, production + tables filles via leur mère).
- Sentry optionnel (`SENTRY_DSN`) et file de tâches pg-boss optionnelle (`JOBS_ENABLED`), avec repli sur exécution immédiate ; `MailService.sendLater`.
- Découpage : `FinanceApp.tsx` (2766 → 1800 lignes), `ExportButtons.tsx`, `documents.service.ts` (fiches client/fournisseur, plafond de crédit).
- Tests de bout en bout dans un navigateur (Playwright, `npm run e2e` dans `frontend/`) : inscription → facture → règlement → export TEIF.

## Non publié — durcissement (2)
### Sécurité
- Limiteur de tentatives partagé : table `auth_attempts` (migration `AuthAttempts`), incrément atomique, valable pour toutes les instances et après redémarrage (repli en mémoire si la base ne répond pas).
- Session par cookie HttpOnly (`AUTH_COOKIE=true`, `NEXT_PUBLIC_AUTH_COOKIE=true`), anti-CSRF par contrôle d'origine, `POST /auth/logout`. Désactivée par défaut. Voir `docs/SESSION-COOKIE.md`.
- Row-Level Security PostgreSQL : 19 tables (`products`, `categories`, `clients` + lot 1 : fournisseurs, dépôts, dépenses, employés, départements, listes de prix, budgets, rendez-vous, objectifs, projets, tâches, congés, bulletins, comptes bancaires, rapports, interactions CRM) ; `RLS_ENABLED=true`. Voir `docs/RLS.md`.
- Jetons de rafraîchissement rotatifs avec détection de réutilisation (`AUTH_REFRESH=true`, table `refresh_tokens`, `POST /auth/refresh`). Voir `docs/SESSION-COOKIE.md`.
### Qualité
- Modules squelettes `customers`, `export`, `search` supprimés ; migration `DropEmptySkeletonTables` (ne supprime une table que si elle est vide).
- Dépendances transitives (`braces`, `fill-range`, …) retirées de `dependencies`, remplacées par `overrides`.
- Plafond d'avertissements ESLint en CI (`--max-warnings`, backend 780, interface 157) : il ne doit que baisser.
### Tests
- Backend : 245 tests unitaires ; e2e : suites `cookie-session` et `rls` ajoutées ; `E2E_RLS=1` rejoue toutes les suites sous RLS avec un rôle ordinaire.

## Précédemment — durcissement
### Sécurité
- Secret 2FA chiffré en base (AES-256-GCM, `TOTP_ENCRYPTION_KEY`) ; migration `EncryptTwoFactorSecret` pour les secrets existants.
- ⚠️ `JWT_SECRET` obligatoire (≥ 32 caractères) en production : le serveur refuse de démarrer sans.
- ⚠️ `DB_SSL=true` vérifie désormais le certificat du serveur (`DB_SSL_CA` pour fournir l'autorité, `DB_SSL_INSECURE=true` pour l'ancien comportement).
- ⚠️ `NEXT_PUBLIC_API_URL` obligatoire pour construire l'interface en production ; plus d'adresse Render codée en dur.
- Dépendance `glob` corrigée (0 vulnérabilité `npm audit`). Dependabot, CodeQL, gitleaks, Trivy ajoutés.
### Qualité
- ESLint backend : 0 erreur (avertissements `any` à réduire) ; lint ajouté à la CI (backend et interface).
- Fichier parasite `document-pdf.service .ts` supprimé ; README corrigé.
### Tests
- Backend : tests du chiffrement et du SSL ; seuil de couverture dans Jest.
- Interface : Vitest (validation de formulaires, périodes de l'assistant), exécuté en CI.
### Exploitation
- Journaux JSON en production ; image Docker de l'interface en mode « standalone » avec contrôle de santé.
