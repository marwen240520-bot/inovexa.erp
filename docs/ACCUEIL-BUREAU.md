# Barre latérale repliée et grille « Vos modules » (v8, v9) — l'accueil est devenu le tableau de bord unique (v10)

> **Mise à jour v10 (22 décembre 2026).** L'accueil décrit ici en v8 (un bouton « Accueil | Vue générale », la grille « Vos modules », puis le tableau de bord du métier) est
> **remplacé par une seule page** : `/dashboard` réunit le tableau de bord général, le tableau de bord du métier et les indicateurs de chaque module ouvert. Elle est décrite dans
> **[TABLEAU-DE-BORD.md](TABLEAU-DE-BORD.md)**. Le bouton « Vue générale » n'existe plus.
> Ce document garde ce qui n'a pas changé : la barre latérale (§ 1), la grille « Vos modules » (§ 2) et l'histoire de deux tests stabilisés lors de la vérification de la v8.

Rien d'existant n'est retiré par ces versions : les pages des modules et leurs adresses sont inchangées, aucune donnée ni migration n'est touchée.

## 1. Barre latérale : toutes les rubriques sont repliées (v8, v9)
- Au chargement, les rubriques du menu (Votre métier, Commercial, Approvisionnement, Stock & livraison, Finance & RH, Pilotage, Compte) sont **toutes fermées**
  (avant la v8 : Commercial, Approvisionnement et Stock & livraison s'ouvraient d'elles-mêmes).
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
- **v10** : l'entrée « Mon métier » du menu (le nom du secteur : « Hôtellerie », « Commerce »…) ouvre le bloc « métier » de la page unique (`/dashboard#metier`) et reste
  allumée sur les pages des modules du métier (`/dashboard/sector/<module>`) ; l'ancienne adresse `/dashboard/sector` y redirige.

## 2. Accueil sur ordinateur (largeur ≥ 1024 px) : la grille « Vos modules »
Pour les comptes clients (propriétaire et équipe), la page d'accueil de l'ordinateur affiche, après le bandeau habituel (salutation, recherche, cloche, guide de démarrage),
**« Vos modules »** : une grille d'icônes, une carte par rubrique du menu. Elle est suivie du reste de la page unique (chiffres clés, actions rapides, bloc « métier », activité,
indicateurs de chaque module ouvert : voir [TABLEAU-DE-BORD.md](TABLEAU-DE-BORD.md)).

Règles de la grille (inchangées depuis la v8) :
- **Mêmes modules que la barre latérale**, dans le même ordre, avec les mêmes libellés et les mêmes droits : un module désactivé pour la société, ou retiré
  par le métier choisi, n'apparaît ni dans le menu ni dans la grille (une seule source : `clientSections()` dans `components/Sidebar.tsx`, aussi utilisée
  par le menu). Les libellés viennent de la même fonction que le menu (`navLabel`) : « Rendez-vous » et « Projets » prennent le nom du métier quand le secteur en a un (« Réservations » au restaurant, « Chantiers » dans le bâtiment), et la tuile « Votre métier » porte le nom du secteur (« Hôtellerie » pour l'édition Hôtellerie).
- La rubrique **Votre métier** porte le **pictogramme du secteur** de la société (le même que sur la page d'accueil du site et dans l'assistant de configuration).
- Un clic ouvre la page du module ; au survol, au clavier (focus) et au toucher, les données de la page sont préchargées comme dans le menu. La tuile « Votre métier » mène au bloc « métier » de la même page.

### Ce qui ne change pas
- **Téléphone et tablette (< 1024 px)** : pas de grille de modules (la barre du bas et le menu « Plus » existent déjà) ; la page unique s'adapte à la largeur (une colonne sur téléphone).
- **Administrateur de la plateforme et transporteur** : leurs pages d'accueil actuelles (`components/dashboard/RoleHome.tsx`).
- Les 19 éditions, les 91 modules du métier, les droits, le multi-société (RLS) : inchangés.

## 3. Mise en forme (Tailwind)
Les composants de `components/dashboard/` (`ModuleLauncher.tsx` et, depuis la v10, ceux du tableau de bord unique) sont écrits avec des classes Tailwind, qui ne sont générées que pour les fichiers listés
dans `content` de `tailwind.config.js` : le dossier `components/dashboard/` y est ajouté (un seul niveau de dossier : un composant Tailwind rangé plus profond n'aurait pas de style). Sans cela, la grille s'affiche « brute » (liens bleus soulignés, pas de cadre)
tout en passant le typage, la compilation et les contrôles de structure. Les tests lisent donc les styles **calculés** (cadre et coins arrondis des rubriques, grille,
boîte du pictogramme de 44 px et pictogramme de 22 px, aucun lien à l'apparence brute).
Le tableau de bord est affiché à 90 % (propriété CSS `zoom`) : les tests comparent des tailles CSS, pas des rectangles à l'écran.

## 4. Décisions à valider
1. ~~Rubriques fermées, sauf celle de la page ouverte~~ — **résolu en v9** sur votre demande (« tous les groupes initialisés fermés ») : plus aucune rubrique ne s'ouvre seule, la page courante est signalée par un point. Dites-le si vous préférez revenir à l'ouverture automatique de la rubrique courante.
2. **Seuil du bureau : 1024 px.** Une tablette en largeur 768–1023 px n'a pas la grille « Vos modules » (elle a le menu et la barre du bas).
3. ~~L'ancien tableau de bord est conservé derrière « Vue générale »~~ — **résolu en v10** sur votre demande (fusion en une seule page ; l'ancien tableau est remplacé par `/home/overview` et `/home/activity`, voir [TABLEAU-DE-BORD.md](TABLEAU-DE-BORD.md)).
4. **Les modules propres au secteur** (ex. Réservations, Chambres) ne sont pas des tuiles de la grille : on y accède par la tuile du secteur
   (`/dashboard#metier`), par les cartes du bloc « métier » et par la barre latérale. Les afficher comme tuiles demande un pictogramme par module
   (91 modules) : possible, mais c'est un lot à part.
5. ~~Le choix « Accueil / Vue générale » n'est pas mémorisé~~ — sans objet en v10 (le bouton n'existe plus).

## 5. Tests
- Vitest `tests/route-data.test.ts` (4) : lectures préchargées au démarrage de l'accueil (le profil et `/home/overview`, plus aucune des sept listes de l'ancien tableau de bord).
- Playwright `e2e/modules/accueil-bureau.spec.ts` : rubriques fermées au chargement et ouverture à la main ; visite guidée qui ouvre Ventes, Stock, Finance et Guides ; grille identique au menu (adresses, libellés,
  ordre, rubriques) ; clic sur une tuile ; édition Hôtellerie (noms du métier, pictogramme du secteur) ; ainsi que, depuis la v10, les contrôles du tableau de bord unique
  (liste dans [TABLEAU-DE-BORD.md](TABLEAU-DE-BORD.md) § Tests).
- Playwright `e2e/modules/secteur.spec.ts` : le bloc « métier » du tableau de bord unique et les blocs des modules ouverts sont mis en forme (cadres, coins arrondis, chiffres lus à l'écran) ; l'édition Hôtellerie ; les écrans des modules du métier.
- Playwright `e2e/session-cookie.spec.ts` (test existant, manuel, hors CI) : **stabilisé en v8, aucune vérification retirée**. La vérification du ZIP l'a fait échouer une fois sur trois :
  le test se déconnectait pendant que la page finissait de charger (indicateurs du métier, guide), la page recevait un 401 et se redirigeait vers la connexion en pleine évaluation.
  C'est une course du test lui-même (il se déconnecte sans attendre la fin des chargements), qui existait avant cette livraison : le code de la session n'est pas touché ; sa fréquence
  n'a pas été mesurée sur la version précédente, donc on ne sait pas si le nouvel accueil l'a rendue plus ou moins probable. `settle(page)` attend la fin des chargements :
  3 échecs sur 21 essais avant, 0 sur 35 après. Reste un cas rare **dans du code non modifié** : un double renouvellement à l'étape « cinq requêtes en même temps » (2 sur 35) ; détail et correction possible dans `frontend/e2e/README.md`, section « Mode cookie ».
- Jest `backend/test/unit/login-throttle.spec.ts` (**stabilisé en v8, aucune vérification retirée**) : le service lance un ménage une fois sur cent (`Math.random() < 0.01`), qui ajoute une requête DELETE ; le test comptait exactement une requête,
  donc échouait au hasard environ une fois sur cent (vu à la vérification du ZIP de la v8). Service et test étaient inchangés depuis le commit de base. Le test fixe maintenant le hasard (le service n'est pas touché) ;
  preuve du mécanisme faite à part (avec un hasard à 0,001 : INSERT puis DELETE).

Les chiffres de vérification des ZIP (portes du serveur et de l'interface, Playwright) sont dans `CHANGELOG.md` (v9, v10) ; ceux de la v8 qui figuraient ici sont périmés.

## 6. Ce qui n'est pas vérifié
- Les tests tournent sur Chromium (Chrome) ; Firefox et Safari ne sont pas essayés.
- Largeurs d'écran : seule la largeur 1280 px est essayée pour le bureau (la grille passe à la ligne selon la place disponible, sans réglage par largeur).
- La grille n'a pas de test de lecteur d'écran : elle utilise un `<nav>` titré, des listes et des liens natifs.
