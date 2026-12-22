# Accueil sur ordinateur et barre latérale repliée (v8, mise à jour v9 : plus aucune rubrique ne s'ouvre seule)

Ce que voit un client qui ouvre `/dashboard`, et ce qui a changé. Rien d'existant n'est retiré : le tableau de bord général reste à un clic,
les pages des modules et leurs adresses sont inchangées, aucune donnée ni migration n'est touchée.

## Ce qui a changé

### 1. Barre latérale : toutes les rubriques sont repliées
- Au chargement, les rubriques du menu (Votre métier, Commercial, Approvisionnement, Stock & livraison, Finance & RH, Pilotage, Compte) sont **toutes fermées**
  (avant : Commercial, Approvisionnement et Stock & livraison s'ouvraient d'elles-mêmes).
- **v9 : même la rubrique de la page ouverte reste fermée.** (En v8 elle s'ouvrait toute seule.) Pour ne pas perdre le repère « où suis-je ? », sa
  fermeture laisse un **petit point** à côté du titre et l'en-tête porte `aria-current="true"` (annoncé aux lecteurs d'écran) ; ouvrir la rubrique à la main
  allume la page courante comme avant (`aria-current="page"` sur le lien) et retire le point. Rien dans le code n'ouvre plus une rubrique seul
  (l'effet d'ouverture automatique de `components/Sidebar.tsx` est supprimé).
- Ce que la personne ouvre ou ferme **à la main est gardé pendant la navigation dans l'application** ; un rechargement complet remet tout à l'état initial (fermé).
- On ouvre et ferme une rubrique à la main (bouton de la rubrique, accessible au clavier : `aria-expanded`, `aria-controls`).
- **Téléphone : le tiroir « Plus »** suit la même règle. Ses rubriques sont des boutons (`aria-expanded`, 44 px de haut au moins) **fermés à chaque ouverture du
  tiroir** ; la rubrique qui contient la page ouverte porte aussi le point. Les entrées de la barre du bas (les quatre premières) ne changent pas.
- Une rubrique repliée est **masquée** (`visibility: hidden`) : ses liens ne reçoivent plus le focus du clavier et ne sont pas lus par les lecteurs d'écran.
- La **visite guidée** ouvre elle-même la rubrique de chaque entrée qu'elle présente (Ventes, Stock, Finance, Guides et aide, et l'assistant IA quand son
  bouton flottant est masqué) : ce mécanisme existait déjà, il est maintenant utilisé pour Ventes et Stock aussi (test ci-dessous).

### 2. Accueil sur ordinateur (largeur ≥ 1024 px) : les modules, puis le tableau de bord du métier
Pour les comptes clients (propriétaire et équipe), l'accueil affiche dans cet ordre :
1. le bandeau habituel (salutation, recherche, cloche, guide de démarrage) ;
2. un bouton à deux positions **Accueil | Vue générale** ;
3. **« Vos modules »** : une grille d'icônes, une carte par rubrique du menu ;
4. le **tableau de bord du métier en entier** (celui de `/dashboard/sector` : indicateurs, graphiques, échéances dépassées, dernières saisies), avec le lien
   « Modules et alertes du métier → ».

Règles de la grille :
- **Mêmes modules que la barre latérale**, dans le même ordre, avec les mêmes libellés et les mêmes droits : un module désactivé pour la société, ou retiré
  par le métier choisi, n'apparaît ni dans le menu ni dans la grille (une seule source : `clientSections()` dans `components/Sidebar.tsx`, aussi utilisée
  par le menu). Les libellés viennent de la même fonction que le menu (`navLabel`) : « Rendez-vous » et « Projets » prennent le nom du métier quand le secteur en a un (« Réservations » au restaurant, « Chantiers » dans le bâtiment), et la tuile « Votre métier » porte le nom du secteur (« Hôtellerie » pour l'édition Hôtellerie).
- La rubrique **Votre métier** porte le **pictogramme du secteur** de la société (le même que sur la page d'accueil du site et dans l'assistant de configuration).
- Un clic ouvre la page du module ; au survol, au clavier (focus) et au toucher, les données de la page sont préchargées comme dans le menu.
- Le tableau de bord du métier passe en **pleine forme** sur l'accueil (il n'affichait que les indicateurs en aperçu).

### 3. « Vue générale » : l'ancien tableau de bord, à un clic
Le bouton **Vue générale** (en anglais « Overview », en espagnol « Resumen ») affiche l'ancien accueil sans rien en retirer : indicateurs, graphiques,
produits et clients principaux, actions rapides, activités récentes, avec l'aperçu du métier. **Accueil** revient à la grille.
Le choix n'est pas mémorisé : un rechargement ramène à l'accueil.

### 4. Ce qui ne change pas
- **Téléphone et tablette (< 1024 px)** : le tableau de bord général reste l'accueil, sans grille ni bouton (la barre du bas et le menu « Plus » existent déjà).
- **Administrateur de la plateforme et transporteur** : leurs pages d'accueil actuelles.
- Les 19 éditions, les 91 modules du métier, les droits, le multi-société (RLS) : inchangés.

## Chargement des données
L'accueil du bureau **ne lit plus** les sept listes du tableau de bord général (ventes, achats, clients, produits, factures, commandes, employés) : elles ne
sont demandées que si l'on ouvre « Vue générale » (et, comme avant, sur téléphone et tablette). Deux endroits en tenaient compte :
- `app/dashboard/page.tsx` : la lecture est déclenchée par un effet qui ne s'exécute que si l'accueil n'est pas celui du bureau ;
- `lib/routeData.ts` : le préchargement lancé au démarrage de l'application (`AppBoot`) ne demande plus ces listes quand la fenêtre fait au moins 1024 px
  (`routeEndpoints(path, largeur)`, testé). C'est un test navigateur qui a révélé ce second endroit : sept requêtes partaient encore.

## Mise en forme (Tailwind)
Les composants `components/dashboard/ModuleLauncher.tsx` et `HomeViewSwitch.tsx` sont écrits avec des classes Tailwind, qui ne sont générées que pour les fichiers listés
dans `content` de `tailwind.config.js` : le dossier `components/dashboard/` y est ajouté. Sans cela, la grille s'affiche « brute » (liens bleus soulignés, pas de cadre)
tout en passant le typage, la compilation et les contrôles de structure. Les tests lisent donc les styles **calculés** (cadre et coins arrondis des rubriques, grille,
boîte du pictogramme de 44 px et pictogramme de 22 px, aucun lien à l'apparence brute, bouton « Accueil | Vue générale » plein sur la position choisie).
Le tableau de bord est affiché à 90 % (propriété CSS `zoom`) : les tests comparent des tailles CSS, pas des rectangles à l'écran.

## Décisions à valider
1. ~~Rubriques fermées, sauf celle de la page ouverte~~ — **résolu en v9** sur votre demande (« tous les groupes initialisés fermés ») : plus aucune rubrique ne s'ouvre seule, la page courante est signalée par un point. Dites-le si vous préférez revenir à l'ouverture automatique de la rubrique courante.
2. **Seuil du bureau : 1024 px.** Une tablette en largeur 768–1023 px garde le tableau de bord général.
3. **L'ancien tableau de bord est conservé** derrière « Vue générale » (pour ne supprimer aucune fonctionnalité). Si vous préférez le retirer du bureau,
   c'est une suppression à faire explicitement.
4. **Les modules propres au secteur** (ex. Réservations, Chambres) ne sont pas des tuiles de la grille : on y accède par la tuile du secteur
   (`/dashboard/sector`), par les cartes du tableau de bord du métier et par la barre latérale. Les afficher comme tuiles demande un pictogramme par module
   (91 modules) : possible, mais c'est un lot à part.
5. **Le choix « Accueil / Vue générale » n'est pas mémorisé.**

## Tests
- Vitest `tests/route-data.test.ts` (4) : lectures préchargées selon la largeur de l'écran.
- Playwright `e2e/modules/accueil-bureau.spec.ts` (7 ; 6 sur le bureau, 1 sur le téléphone ; mise en forme comprise) :
  rubriques fermées au chargement et ouverture à la main ; visite guidée qui ouvre Ventes, Stock, Finance et Guides ; grille identique au menu (adresses, libellés,
  ordre, rubriques) puis tableau de bord du métier en entier ; clic sur une tuile ; aucune lecture du tableau général sur l'accueil du bureau, puis « Vue générale »
  qui les demande et affiche l'ancien tableau, et retour ; édition Hôtellerie (noms du métier, pictogramme du secteur) ; téléphone inchangé.
- Playwright `e2e/modules/secteur.spec.ts` : un test ajouté (accueil du bureau de l'édition Hôtellerie : chiffres lus à l'écran, tuile mise en forme, grille au-dessus du tableau de bord du métier) et **un test existant adapté** : « tableau de bord général : le bloc métier est mis en forme » ouvre d'abord « Vue générale » sur ordinateur, puisque ce bloc n'est plus sur l'accueil du bureau ; sur téléphone il est inchangé.
- Playwright `e2e/session-cookie.spec.ts` (test existant, manuel, hors CI) : **stabilisé, aucune vérification retirée**. La vérification du ZIP sur un export neuf l'a fait échouer une fois sur trois :
  le test se déconnectait pendant que la page finissait de charger (indicateurs du métier, guide), la page recevait un 401 et se redirigeait vers la connexion en pleine évaluation.
  C'est une course du test lui-même (il se déconnecte sans attendre la fin des chargements), qui existait avant cette livraison : le code de la session n'est pas touché ; sa fréquence
  n'a pas été mesurée sur la version précédente, donc on ne sait pas si le nouvel accueil l'a rendue plus ou moins probable. `settle(page)` attend la fin des chargements :
  3 échecs sur 21 essais avant, 0 sur 35 après. Reste un cas rare **dans du code non modifié** : un double renouvellement à l'étape « cinq requêtes en même temps » (2 sur 35) ; détail et correction possible dans `frontend/e2e/README.md`, section « Mode cookie ».

## Vérification du ZIP
Le ZIP a été appliqué sur un export neuf du commit de base (`6ef2334`), puis vérifié de bout en bout : installation, serveur, interface, navigateur.
- **Serveur** : `tsc` sans erreur ; lint 444 avertissements (le plafond, pas un de plus) ; Jest 33 suites, 468 tests ; build ; tests e2e avec RLS actif : 28 suites, aucun échec. Les chiffres portent sur l'ensemble cumulé du ZIP (phases précédentes comprises) ; ce changement d'accueil ne touche aucun fichier du serveur (seul un test du serveur est stabilisé, voir plus bas).
- **Interface** : `tsc` sans erreur ; lint 157 avertissements (le plafond) ; Vitest 9 fichiers, 109 tests ; build.
- **Navigateur** (Chrome, build de production, RLS actif) : `parcours` 14 réussis, 1 ignoré (le test du cookie, qui exige sa propre pile) ; `bureau` + `mobile` : 87 réussis, 8 ignorés (chaque test propre à un format d'écran s'ignore sur l'autre : 6 « ordinateur » sur le téléphone, 1 « téléphone » sur le bureau, 1 test de l'édition Hôtellerie sur le téléphone) ; mode cookie : 3 essais sur 3 réussis.
- `npm run quality` reste **rouge** sur les styles en ligne (3563 pour une référence de 3548) : c'est déjà le cas au commit de base ; cette livraison n'en ajoute aucun (les nouveaux composants utilisent Tailwind).

Deux passages complets ont été nécessaires : chacun a fait échouer un test instable qui n'a rien à voir avec l'accueil.
1. **Test du cookie de session** (1er passage) : course du test, décrite plus haut ; stabilisé, puis passage complet refait.
2. **`backend/test/unit/login-throttle.spec.ts`** (2e passage : 467 réussis sur 468) : le service lance un ménage une fois sur cent (`Math.random() < 0.01`), qui ajoute une requête DELETE ; le test comptait exactement une requête, donc échouait au hasard environ une fois sur cent. Service et test sont inchangés depuis le commit de base. Le test fixe maintenant le hasard (le service n'est pas touché) ; preuve du mécanisme faite à part (avec un hasard à 0,001 : INSERT puis DELETE) ; suite Jest relancée 3 fois sur l'export : 468 sur 468 à chaque fois, `tsc` sans erreur, lint à 444. Les étapes navigateur n'ont pas été refaites après cette dernière correction : elle ne porte que sur un fichier de test du serveur.

## Ce qui n'est pas vérifié
- Les tests tournent sur Chromium (Chrome) ; Firefox et Safari ne sont pas essayés.
- Largeurs d'écran : seule la largeur 1280 px est essayée pour le bureau (la grille passe à la ligne selon la place disponible, sans réglage par largeur).
- La grille n'a pas de test de lecteur d'écran : elle utilise un `<nav>` titré, des listes et des liens natifs.
