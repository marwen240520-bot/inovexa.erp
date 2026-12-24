# Version téléphone : toutes les pages (v9)

Ce que voit un client qui ouvre Inovexa ERP sur un **téléphone** (écran de 767 px de large ou moins), ce qui a changé, comment c'est vérifié et ce qui reste à
valider. Rien d'existant n'est retiré : mêmes pages, mêmes adresses, mêmes données, mêmes droits ; aucune migration. **L'ordinateur et la tablette
(768 px et plus) ne changent pas** : toutes les règles ci-dessous sont sous `@media (max-width: 767px)` et un test le vérifie (§ 5).

## 1. Constat : audit automatique des 120 pages

Chaque page a été ouverte sur un Pixel 7 (412 px de large), mesurée dans le navigateur (débordements, tailles de texte, de champs et de zones à toucher,
tableaux, commandes recouvertes) et photographiée en pleine page. Le même audit a été rejoué après les corrections, sur les mêmes données.

| Mesure (nombre de pages touchées sur 120) | Avant | Après |
|---|---|---|
| Texte de moins de 11 px | 107 | **0** |
| Champ de saisie de moins de 16 px (Safari sur iPhone zoome la page au toucher) | 70 | **0** |
| Zone à toucher de moins de 28 px | 49 | **1** (l'interrupteur de « Guides », voir ci-dessous) |
| Zone à toucher de moins de 36 px | 99 | **16** |
| Tableau plus large que l'écran (défilement latéral) | 27 | **0** |
| Page plus large que l'écran | 0 | 0 |
| Erreur de console ou requête en échec | 0 | 0 |

**Ce qui reste sous 36 px** (16 pages, 64 zones en tout) n'a pas été agrandi : les pastilles de statut et interrupteurs de 28 à 30 px de haut, les cases à cocher seules (28 px), les boutons-icônes de 34 px (modifier, supprimer) des listes Achats, Clients, Fournisseurs, Produits, Stock et Ventes, et le mot « Blog » du pied de page du site (32 × 36 px). Tout dépasse 24 px, le minimum du critère WCAG 2.2 « taille de la cible » (2.5.8, niveau AA). Le seul élément sous 28 px est l'interrupteur de la page « Guides » : son dessin fait 40 × 22 px, mais l'audit mesure le dessin, pas la zone à toucher, qui fait 52 × 40 px grâce à un élément invisible. Si l'objectif devient 36 px partout, c'est le prochain chantier (décision 3 du § 4).

(La mesure des commandes recouvertes par la barre du bas a été corrigée en cours de route — le défilement doux du site faisait mesurer le haut de la page —
et n'est pas comparable avant/après : sur la version finale, aucune commande n'est recouverte en bas de page.)

## 2. Ce qui a changé

### 2.1 Une couche commune plutôt que 120 retouches
Les écrans portent leurs styles en ligne (plus de 3 500 `style={{…}}`, `fontSize: isMobile ? 9 : 11`…) et les défauts relevés sont **les mêmes partout**. Ils sont
donc réglés une fois, dans `frontend/app/mobile.css`, chargé après `globals.css` et `theme-remap.css` (`app/layout.tsx`). Les règles passent devant un style en
ligne avec des sélecteurs d'attribut et `!important` ; une classe `m-tap` existe pour un lien isolé qui tient lieu de bouton.

| Règle (téléphone seulement) | Valeur |
|---|---|
| Texte | jamais sous **11 px** (les styles en ligne de 6 à 10,5 px passent à 11 px) |
| Champs de saisie, listes déroulantes, zones de texte | **16 px** de police (plus de zoom automatique d'iPhone), **44 px** de haut au moins ; les pastilles de statut Achats et RH (une liste déroulante à 10 px en ligne) suivent la même règle |
| Cases à cocher et boutons radio | **24 px**, **28 px** quand elles sont seules (sélection d'une ligne, case des conditions) ; avec une étiquette autour, l'étiquette fait 36 px de haut au moins et se touche aussi |
| Boutons | **36 px** au moins (hauteur et largeur) ; les interrupteurs gardent leur dessin de 40 × 22 px, avec une zone à toucher élargie à 52 × 40 px par un élément invisible |
| Liens isolés (lien de marque et pied de page du site, « Mot de passe oublié ? », « Renseigner → », « Voir le guide ») et case « Se souvenir de moi » de la connexion | **36 px** de haut ; un lien au milieu d'une phrase n'est jamais touché |
| Fin de page | marge basse de **168 px** (plus la zone de sécurité de l'appareil) : ni la barre du bas, ni les boutons flottants « Guide » et assistant IA ne cachent le dernier contenu |
| Hauteur de page | `100dvh` : la barre d'adresse du navigateur mobile ne rogne plus la page |
| Largeur minimale en ligne d'un tableau (`TableWrap` : 560 px) | ignorée sur téléphone |

Quelques correctifs de source là où une règle commune ne suffisait pas : badge « IA » de l'assistant flottant (10 → 11 px), suffixe « ERP » du logo du site (plancher de
11 px, qui n'agit qu'au-dessous de 600 px de large : au-dessus, le texte dépasse déjà 12 px), libellés de la barre du bas limités à deux lignes, liens isolés de
l'accueil du métier et de l'administration.

### 2.2 Tableaux : une carte par ligne
Un tableau de **trois colonnes ou plus** qui **ne tient pas** dans l'écran (et dont l'en-tête n'a pas de bouton, lien ou champ : un en-tête à tri reste un
tableau) devient une pile de cartes, sans que l'écran ait à changer. `components/ui/ResponsiveTables.tsx`, monté une fois dans `app/layout.tsx`, pose sur le
tableau `data-stacked`, sur chaque cellule son rôle (`data-m` : case de sélection, titre, donnée, actions, ligne seule) et le nom de sa colonne (`data-label`) ;
les règles de décision sont dans `lib/responsiveTable.ts` (20 tests) et l'affichage dans `app/mobile.css`.

- Carte : **case à cocher et titre en haut** (la première cellule lisible), une ligne « nom de colonne : valeur » par cellule, **boutons d'action en bas**.
- L'en-tête reste dans la page pour les lecteurs d'écran (`role="columnheader"`) ; seule la case « tout sélectionner » qui porte un nom reste visible.
- L'enveloppe (carte, zone qui défile) qui ne contient **que** le tableau perd son cadre : pas de carte dans une carte. Une enveloppe qui porte aussi un titre ou une
  pagination garde le sien.
- Un tableau de deux colonnes reste un tableau (il tient). Une page qui veut garder un vrai tableau (matrice, calendrier) écrit `data-stack="off"` sur le `<table>`
  ou sur un de ses parents.
- Sur ordinateur et tablette, le composant ne fait rien (il n'observe même pas la page). Si une fenêtre d'ordinateur est rétrécie puis élargie, les
  attributs posés restent mais sans effet : les règles sont sous `@media`.

### 2.3 Barre du bas et menu « Plus »
- Les cinq entrées de la barre du bas gardent leur place ; leurs libellés passent sur **deux lignes au plus** (le menu de l'administrateur en avait trois).
- Le tiroir « Plus » montre ses rubriques comme des **boutons fermés** (`aria-expanded`, `aria-controls`, 44 px de haut) : elles sont **toutes fermées à chaque ouverture**
  du tiroir ; celle qui contient la page ouverte porte un point. On ferme le tiroir par le bouton « Fermer ». Voir aussi `docs/ACCUEIL-BUREAU.md` pour la barre latérale
  de l'ordinateur (même règle : aucune rubrique ne s'ouvre seule).

### 2.4 Assistant de configuration et page « Modules et secteur »
Ces deux écrans partagent un sélecteur de modules (`components/modules/ModulePicker.tsx`), rubriques **fermées à l'arrivée** ; détail dans `docs/CONFIGURATION-COMPTE.md`.
Sur téléphone, les en-têtes de rubrique et les cases font 44 px de haut au moins, les trois raccourcis 36 px, et la page ne défile pas de côté.

## 3. Ce qui ne change pas
- **Ordinateur et tablette (≥ 768 px)** : aucune règle ne s'y applique.
- Les écrans qui ont déjà leur propre mise en page téléphone (par exemple les produits) : la couche commune ne les touche que pour la taille des textes, champs et zones
  à toucher, et pour les tableaux qui débordaient.
- Aucune donnée, aucun droit, aucune route modifiés par ce chantier ; la seule évolution de l'API est le champ facultatif `enabledModules` de `POST /account/setup`
  (étape « Modules » de l'assistant ; `docs/SAAS-API.md`).

## 4. Décisions à valider
1. **Tableaux en cartes** : sur téléphone, les tableaux à trois colonnes ou plus qui débordaient sont maintenant des cartes (le défilement latéral disparaît). Un écran
   qui préfère garder son tableau écrit `data-stack="off"`.
2. **Marge basse de 168 px** en fin de page : un peu de vide sous le dernier contenu, en échange de commandes jamais recouvertes. La valeur est dans `app/mobile.css`
   et dans `app/dashboard/layout.tsx` (à changer aux deux endroits).
3. **Cases à cocher de 24 px** (28 px seules) et **interrupteurs de 40 × 22 px** : le minimum WCAG 2.2 (critère 2.5.8, 24 px) est respecté ; les porter à 36 px
   demanderait de refaire le dessin de ces commandes.
4. **Aucune rubrique ne s'ouvre seule**, même celle de la page ouverte (barre latérale de l'ordinateur et tiroir « Plus » du téléphone) : elle est signalée par un point.

## 5. Vérifications
- **Playwright `e2e/modules/mobile-pages.spec.ts`** (projet « mobile », Pixel 7) : *les 120 pages* — site public, écrans d'accès, assistant de configuration, toutes les pages
  d'une société Commerce (jeu de données réel : produits, clients, factures…), les écrans d'une société Hôtellerie, et, quand `E2E_PSQL` est donné (commande SQL qui lit
  son entrée standard, ex. `E2E_PSQL='su postgres -c "psql -p 5433 -d erp_navigateur -q"'`), l'administration de la plateforme et le transporteur. Pour chaque page : aucune
  page plus large que l'écran, aucun élément qui dépasse, aucun texte sous 11 px, aucun champ sous 16 px, aucune zone à toucher sous 24 px (hors interrupteurs), aucun tableau
  plus large que l'écran, aucune commande recouverte en bas de page, zoom non interdit, console et réseau sans erreur. Chaque mesure attend d'abord la fin des animations d'entrée (`settleAnimations`). La v15 y ajoute la page « Secteurs », une fiche secteur et la page 404 du site public (123 pages).
- **Tableau de bord unique (v10)** : un test de plus dans `mobile-pages.spec.ts` ouvre la page d'une société qui a ouvert les 19 modules, déplie tous les blocs (79 indicateurs) et applique les mêmes contrôles (aucun débordement, texte ≥ 11 px, champs ≥ 16 px, zones à toucher ≥ 24 px, aucune commande recouverte) ; l'ancienne adresse `/dashboard/sector` remplace l'ancien tableau de bord du secteur dans la liste des pages. Le tableau compte donc toujours 120 pages, plus 3 tests (cartes, tableau de bord unique, contrôle des mesures). **v11** : ce test dessine aussi les 25 graphiques de chaque carte (mêmes contrôles : aucun débordement, texte ≥ 11 px, zones à toucher ≥ 24 px) et `accueil-graphiques.spec.ts` tourne sur téléphone (7 tests : valeurs exactes, couleurs, lisibilité, états). Il n'y a plus de grille « Vos modules » ni de rubrique « Votre métier » dans le tiroir « Plus ». Détail : [TABLEAU-DE-BORD.md](TABLEAU-DE-BORD.md).
- **Tableau de bord (v12)** : la barre du haut reste collée en haut de l'écran ; sa liste de pastilles défile de côté (la pastille courante se recentre), le bouton « Actualiser » se réduit à son icône (nom accessible conservé), l'heure de lecture est masquée sous 640 px ; une carte par ligne, aucun défilement de côté de la page (`overflow-x: clip` tant que le tableau de bord est affiché) ; zones à toucher des pastilles ≥ 36 px. Contrôlé par `e2e/modules/accueil-presentation.spec.ts` (projet `mobile`) et par le test du tableau de bord complet de `mobile-pages.spec.ts`.
- **Forme des cartes (ventes)** : chaque valeur porte le nom de la colonne de son en-tête, les noms de colonnes ne s'affichent plus en en-tête, la carte tient dans l'écran,
  pas de carte dans une carte.
- **Contrôle des mesures** : des défauts sont injectés dans la page de connexion (bloc de 900 px, texte de 8 px, champ de 12 px, bouton de 16 px, tableau de 700 px) et le
  test exige que les mesures les voient. Il a révélé un angle mort de la première version : sur un téléphone, une page trop large *élargit la fenêtre* (le navigateur
  dézoome), et `window.innerWidth` suivait alors le contenu ; les mesures partent maintenant de la largeur de l'écran configuré.
- **Ordinateur inchangé** (`e2e/modules/tableaux-ordinateur.spec.ts`, projet « bureau », 1280 px) : à 1280 px aucun tableau n'est transformé (`display: table`) ;
  si l'on rétrécit la fenêtre à 390 px les tableaux passent en cartes sans défilement latéral ; si on l'élargit, ils sont rendus comme avant.
- **Vitest** : `responsive-table.test.ts` (20), `module-picker.test.ts` (17), `setup.test.ts` (44, étape « Modules » comprise).
- **Playwright** : `inscription-configuration.spec.ts` (étape « Modules » sur ordinateur et sur téléphone), `accueil-bureau.spec.ts` (rubriques fermées, tiroir « Plus »).
- **Audit manuel** : un audit complet (captures en pleine page des 120 pages) a été relu à l'œil avant et après ; les outils de l'audit (`e2e/audit/`) ne sont pas livrés,
  `e2e/mobile-checks.ts` et `mobile-pages.spec.ts` les remplacent.

## 6. Limites connues
- Les mesures disent ce qui se **mesure** (tailles, débordements, recouvrements) ; elles ne jugent pas l'esthétique. Un test navigateur sur de vrais appareils (iPhone avec
  Safari, Android avec barre d'adresse repliable) n'a pas été fait ici : seul Chrome émulant un Pixel 7 l'a été.
- Un tableau dont l'en-tête porte un bouton de tri n'est pas mis en cartes ; il reste dans sa zone qui défile (aucun n'est plus large que l'écran sur les 120 pages
  contrôlées).
- Une page ajoutée plus tard doit être ajoutée à la liste des pages de `mobile-pages.spec.ts` ; sans cela, elle n'est pas mesurée.

## 7. Vérification du ZIP
Le ZIP a été appliqué sur un export neuf du commit de base (`6ef2334`), puis vérifié de bout en bout : installation, serveur, interface, navigateur, session par cookie.
- **Serveur** : `tsc` sans erreur ; lint 444 avertissements (le plafond, pas un de plus) ; Jest 33 suites, 473 tests ; build ; tests e2e avec RLS actif : 28 suites, aucun échec. Les chiffres portent sur l'ensemble cumulé du ZIP (phases précédentes comprises).
- **Interface** : `tsc` sans erreur ; lint 156 avertissements (plafond : 157) ; Vitest 11 fichiers, 157 tests ; build.
- **Navigateur** (Chrome, build de production, RLS actif) : `parcours` 15 réussis, 1 ignoré (le test du cookie, qui exige sa propre pile) ; `bureau` + `mobile` : 212 réussis, 10 ignorés (chaque test propre à un format d'écran s'ignore sur l'autre : 2 « téléphone » sur le bureau, 8 « ordinateur » sur le téléphone, dont celui de l'édition Hôtellerie) ; mode cookie : 3 essais sur 3 réussis.
- `npm run quality` reste **rouge** sur les styles en ligne : 3565 pour une référence de 3548. Il l'est déjà au commit de base (3559) ; depuis le ZIP précédent, cette livraison en ajoute 2 : le libellé et le chevron du bouton de rubrique du tiroir « Plus » (`components/Sidebar.tsx`). À passer en classes si l'on veut que la dette cesse d'augmenter.

Deux passages complets ont été nécessaires. Le premier n'a fait échouer qu'un test sur 222 : « Tableaux en cartes » (ventes). Les lignes du tableau des ventes glissent depuis la gauche pendant 0,3 s (animation de
l'écran, inchangée) et le test mesurait la première carte en route, à -7 px au lieu de sa place : un défaut du **test**, pas de l'écran. Rejoué seul, il échouait 9 fois sur 22. Les mesures attendent maintenant la
fin des animations d'entrée (`settleAnimations`, `e2e/mobile-checks.ts`) ; il a réussi 8 fois sur 8, puis le second passage complet a tout réussi.
