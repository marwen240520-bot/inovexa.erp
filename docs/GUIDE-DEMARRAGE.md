# Guide « Bien démarrer avec Inovexa ERP » 100 % dynamique (v13)

La carte « Bien démarrer avec Inovexa ERP » du tableau de bord (propriétaire du compte) ne montre plus une liste fixe d'étapes : le serveur la **compose d'après ce que
la société a réellement ouvert**. Au plus **six tâches** :

1. d'abord celles des **modules ERP ouverts** (premier client, premier produit, premier devis, première vente, premier achat…) ;
2. si les modules ouverts ne suffisent pas à faire six tâches, la liste est **complétée par les modules du métier** (le « premier enregistrement » de chaque module du
   secteur de la société) ;
3. si **aucun module ERP n'est ouvert**, la liste est faite de la fiche de la société et des modules du métier.

Une tâche se coche **toute seule** dès que la donnée existe. Ce document décrit les règles, l'API, l'interface, les tests et les décisions à valider.
Aucune migration, aucune table ni donnée touchée : l'état de chaque personne reste dans `users.onboarding` (jsonb), comme avant.

## Les trois cas (sociétés de démonstration, édition Commerce)

| Cas | Modules ERP ouverts | Tâches affichées | `source` |
|---|---|---|---|
| **Tous** | les 19 modules | Fiche société · Premier client · Premier produit · Premier devis · Première vente · Premier achat | `modules` |
| **En partie** | Clients, Stock, RH | Fiche société · Premier client · Premier mouvement de stock · Premier employé · Promotions et remises · Fidélité clients | `mixed` |
| **Aucun** | aucun | Fiche société · Promotions et remises · Fidélité clients · Retours et échanges · Réassort · Écarts de caisse | `sector` |

Images relues à l'œil (ordinateur 1 366 px et téléphone 412 px) : voir le message de livraison de la v13 (`1-tous-modules`, `2-modules-partiels`, `3-aucun-module`).

## Règles de choix (`backend/src/modules/onboarding/onboarding-tasks.ts`)

Règles **pures** (aucun accès à la base), testées une par une. La liste ne dépend que des modules ouverts et du secteur : elle est **stable** d'un affichage à l'autre.

1. Toute tâche candidate a un **rang** ; on trie par rang et on garde les six premières (`CHECKLIST_SIZE = 6`).
2. **Fiche société** (rang 10) : toujours candidate (réglage du compte, jamais fermé) — c'est la première tâche de tout le monde, car ses mentions figurent sur toutes les factures.
3. **Tâche d'un module ERP** : candidate tant que l'un de ses modules est ouvert (`isModuleEnabled` : une société sans réglage de modules a tout ouvert ; la Caisse suit les
   Ventes ou les Achats tant qu'elle n'est pas réglée à part).
4. **Tâche d'un module du métier** : une par module du jeu de modules du secteur (19 secteurs, 3 à 7 modules chacun), rang 500 + position dans le jeu de modules : elles viennent
   **après** toutes les tâches des modules ERP.
5. **Photo de profil** (rang 900) : dernier recours, seulement si la liste n'atteint pas six tâches (le secteur polyvalent « autre », qui n'a que trois modules, sans module ERP ouvert :
   fiche société, trois modules du métier, photo = 5 tâches).
6. Une tâche **faite reste dans la liste** (« 4 sur 6 terminées »), pour que la progression ne recule jamais ; ouvrir ou fermer un module, ou changer de secteur, **recompose la liste
   au prochain affichage** — ce qui était déjà fait ou passé le reste.

### Les tâches des modules ERP, dans l'ordre

| Rang | Clé | Module ouvert | Tâche faite quand… |
|---:|---|---|---|
| 10 | `company` | (toujours) | raison sociale, identifiant fiscal et adresse renseignés (inchangé) |
| 20 | `client` | Clients | un client existe (inchangé) |
| 30 | `product` | Produits | un produit existe (inchangé) |
| 40 | `document` | Factures & devis | une pièce (devis, facture…) existe (inchangé) |
| 50 | `sale` | Ventes ou Caisse | une vente existe (inchangé) |
| 60 | `purchase` | Achats | un achat existe |
| 65 | `supplier` | Fournisseurs | un fournisseur existe |
| 70 | `stock` | Stock | un mouvement **manuel** (ajustement, perte, casse, trouvé, inventaire, production, transfert) ou un comptage existe — **les mouvements automatiques** (stock initial, vente, achat) **ne comptent pas** : le module Stock doit avoir servi |
| 80 | `finance` | Finance | une dépense existe |
| 90 | `hr` | RH | un employé existe |
| 100 | `ai` | Assistant IA | une conversation existe (inchangé) |
| 110 | `order` | Commandes | une commande existe |
| 120 | `appointment` | Rendez-vous | un rendez-vous existe |
| 130 | `project` | Projets | un projet existe |
| 140 | `shipment` | Logistique | un envoi existe |
| 150 | `objective` | Objectifs | un objectif existe |
| 160 | `report` | Rapports | un rapport **enregistré** existe |
| 170 | `category` | Catégories | une catégorie existe |
| 900 | `avatar` | (toujours, en dernier recours) | une photo de profil est téléversée (inchangé) |

Le module **Analyses** n'a pas de tâche : il ne fait que lire. Les rangs sont dans **un seul tableau** (`TASKS`) : changer l'ordre ou la place d'une tâche, c'est changer un nombre.

### Les tâches des modules du métier

Clé `sector:<clé du module>` (ex. `sector:promotions`). **Faite** dès qu'un enregistrement existe dans ce module — **archivé ou non** (rien n'est effacé : archiver ne défait pas la tâche).
Une seule requête pour tous les modules du métier de la liste (`sector_records`, filtrée sur la société). Le serveur envoie le nom du module et d'un enregistrement dans les trois
langues ; l'écran les insère dans un modèle (« {nom} : créez votre premier enregistrement »). Page ouverte : `/dashboard/sector/<clé du module>` ; pas de guide pas à pas.

## API

- `GET /onboarding?lang=fr&v=2` et `PATCH /onboarding?lang=fr&v=2` : liste dynamique. **Sans `v` (ou avec toute autre valeur que `2`), rien ne change** : la liste d'origine (jusqu'à
  six étapes : photo, société, client, produit, devis ou première vente, assistant IA) — de sorte qu'un ancien site, un onglet resté ouvert ou un test existant continuent de fonctionner.
- Forme de la réponse (`checklist`, propriétaire seulement ; un membre d'équipe reçoit `checklist: null`) :

```json
{ "hidden": false, "source": "mixed", "done": 2, "total": 6, "completed": false,
  "steps": [
    { "key": "company", "kind": "setup",  "module": null,        "done": true,  "manual": false },
    { "key": "client",  "kind": "module", "module": "clients",   "done": true,  "manual": false },
    { "key": "sector:promotions", "kind": "sector", "module": "promotions", "done": false, "manual": false,
      "label": { "fr": "Promotions et remises", "en": "Promotions and discounts", "es": "Promociones y descuentos" },
      "one":   { "fr": "promotion", "en": "promotion", "es": "promoción" } } ] }
```

  `source` : `modules` (que des tâches de modules ERP), `mixed` (modules ERP + métier), `sector` (aucun module ERP : fiche société + métier). Les réglages (`company`, `avatar`) ne comptent pas
  pour choisir la source. Le code complet du module du métier (`<secteur>.<clé>`) n'est pas exposé.
- `PATCH` : `check` / `uncheck` (passer / reprendre une tâche) acceptent une clé de tâche ERP ou `sector:<module>`. Une clé `sector:<module>` de la bonne forme mais qui n'est **pas** dans le jeu de
  modules de la société (`sector:pirate`, ou le module d'un autre secteur comme `sector:work_orders`, propre à l'industrie) est refusée en **400** (« Cette tâche n’existe pas pour votre secteur d’activité. »). Une clé qui n'a pas la
  forme d'une clé de tâche (`pirate`, `sector:`, `sector:Bookings`) est écartée comme avant : si le corps ne contient rien d'autre de valable, **400** « Rien à modifier. ».
- **Compatibilité des états** : `users.onboarding.reached` (tâches vues faites une fois, qui le restent) et `checked` (passées à la main) acceptent les deux familles de clés : passer de la
  liste d'origine à la liste dynamique, et inversement, ne fait rien perdre. Plafond de 200 clés gardées par liste (les clés possibles sont bien moins nombreuses).
- **Sécurité multi-société** : chaque constat est une requête SQL **filtrée sur la société** (`"userId" = $1`, `"clientId"` pour les envois) en plus du RLS ; le guide est réservé au propriétaire.
  La base est interrogée seulement pour les tâches encore ouvertes (ni vues faites, ni passées).

## Interface (`frontend/`)

- `lib/onboardingTasks.ts` (règles pures, testées) : clés, **page et guide** de chaque tâche, **textes** dans la langue de l'écran, phrase sous le titre selon la `source`.
- `components/onboarding/GettingStarted.tsx` : affiche toute tâche que l'écran sait écrire et ouvrir ; **une clé inconnue** (serveur plus récent que l'écran) est **ignorée** — les autres
  s'affichent et la progression ne compte que les tâches affichées. Un **ancien serveur** (liste d'origine, sans `source`) s'affiche comme avant, avec la phrase d'origine.
  Le bouton « Voir le guide » n'existe que pour une tâche qui en a un (pas pour un module du métier).
- `lib/onboarding.ts` : demande `v=2` à chaque lecture et enregistrement (`CHECKLIST_VERSION`).
- `lib/onboardingTexts.ts` : 12 nouvelles tâches, modèle des modules du métier et 3 phrases de source, en **français, anglais et espagnol**.
- Mêmes comportements qu'avant : ouvrir une tâche, « Passer cette étape » / « Reprendre cette étape », réduire ou masquer la carte, retour sur la visite guidée.

### Défaut de mise en page trouvé et corrigé en chemin (v12 → v13)

À **1 280 px** de large, avec **beaucoup de modules ouverts** (barre du haut très large), le contenu du tableau de bord dépassait d'environ 28 px sur le bord droit : la carte « Bien démarrer »,
le bouton de profil et « Actualiser » étaient **coupés**. Cause : depuis la v12, `.ix-home-shell` coupe en `overflow-x: clip` (pour que la barre du haut reste collée), et un élément de ligne
flexible qui coupe en `clip` n'a **pas** une taille minimale nulle (contrairement à `hidden`) : il ne pouvait plus rétrécir sous la largeur de son contenu. Correctif : `min-width: 0` dans
`app/globals.css`. La page ne défilait pas de côté, donc les contrôles de la v12 (largeur du document) ne le voyaient pas ; les nouveaux tests vérifient maintenant le bord droit de la carte, de la
barre du haut et de « Actualiser ».

## Tests

| Où | Fichier | Ce qui est contrôlé |
|---|---|---|
| Jest | `backend/test/unit/onboarding-tasks.spec.ts` | catalogue (chaque clé une fois, rangs uniques, chaque module sélectionnable couvert sauf Analyses, requête SQL de chaque tâche filtrée sur la société, stock sans mouvements automatiques) ; sélection (tous / partiel / aucun, secteur `other`, secteur inconnu, Caisse, chacun des 19 secteurs, stabilité, taille) ; `source` ; reprise des états ; clés ; l'ancienne liste inchangée |
| e2e RLS | `backend/test/e2e/onboarding-tasks.e2e.js` | ancienne liste inchangée quel que soit `v` (aucun, 1, 3, 0, abc, 02, 2.0, vide) ; liste « tous » ; **chacune des 17 tâches de modules ERP**, module ouvert seul (à faire, puis faite après une vraie création par l'API ; la vente est essayée par la page Ventes puis par la Caisse : 18 cas) ; stock : ni ouverture, ni vente, ni achat ne coche — un ajustement oui ; modules du métier (3 langues, premier enregistrement, archivé = toujours fait) ; passer / reprendre ; 400 sur les clés invalides ; secteur `other` ; état partagé avec l'ancienne liste ; masquer / réafficher ; **isolation entre sociétés** ; membre d'équipe (`checklist: null`) ; sans jeton (401) |
| Vitest | `frontend/tests/onboarding-tasks.test.ts` | clés (mêmes listes et même forme de clé que le serveur, lues dans son code), page et guide de chaque tâche, textes dans les trois langues (aucun vide, aucune accolade restante, mêmes clés partout), modèle des modules du métier (`$&`, langue manquante, nom manquant, clé piégée `constructor`/`__proto__`), phrases de source |
| Playwright | `frontend/e2e/modules/guide-demarrage.spec.ts` (**bureau et téléphone**) | les trois cas (ordre, états, source, phrase, pages, guides), la liste qui suit les modules, les trois langues, « Passer » / « Reprendre » (mémorisé par le serveur, `v=2` envoyé), tâche cochée toute seule après création réelle et qui le reste, **ancien serveur** (réponse sans `v=2`), **serveur plus récent** (tâche inconnue ignorée), bouton qui ouvre la bonne page ; carte dans l'écran, titres non coupés, bouton assez haut pour le doigt |

## Décisions à valider

1. **Lecture de la demande** : « 6 tâches des modules ouverts ; sinon, les tâches des modules du métier ; 100 % dynamique ». Choix : jamais plus de six ; sans module ERP ouvert, la liste vient du métier.
2. **Liste complétée par le métier quand les modules ouverts ne font pas six tâches** (cas « en partie ») : l'autre lecture possible était de n'afficher que les tâches des modules ouverts, même s'il y en a trois.
   Une constante (`CHECKLIST_SIZE`) et l'ordre des rangs (`TASKS`) suffisent à changer d'avis.
3. **La fiche de la société est toujours la première tâche**, et **la photo de profil n'est plus qu'un dernier recours** (elle ne figure plus dans la liste dès que six autres tâches existent).
4. **Ordre des tâches des modules ERP** (tableau ci-dessus) : cœur commercial d'abord (client, produit, devis, vente, achat), puis fournisseurs, stock, finance, RH, IA, puis les modules plus rares.
5. **Le module Analyses n'a pas de tâche** ; **le stock** n'est « fait » que par un mouvement manuel ou un comptage ; **le rapport** par un rapport enregistré.
6. **Une tâche faite le reste** même si la donnée est supprimée ensuite (la progression ne recule pas) ; **une tâche du métier est faite aussi par un enregistrement archivé**.
7. **Pas de réordonnancement selon le secteur** : le choix et l'ordre des tâches ERP ne dépendent que des modules ouverts (on pourrait, plus tard, remonter les tâches propres à un secteur).
8. **Texte des tâches du métier générique** (« {nom} : créez votre premier enregistrement ») : il évite les accords fautifs (premier / première, un / une) pour tous les noms de modules du métier, dans trois langues.
9. **Opt-in `v=2`** plutôt qu'un remplacement : on peut déployer le site avant ou après l'API, rien ne casse.

## Hors périmètre, non modifié

- Les astuces de page, la visite guidée et les messages de bienvenue (inchangés).
- Les anciens tests de l'ancienne liste (`onboarding.e2e.js`, `onboarding.spec.ts`) : ils passent tels quels.

## Vérification du ZIP (v13)
Le ZIP cumulatif a été appliqué sur un **export neuf du commit de base** (`6ef2334`, 1 093 fichiers, aucun fichier interdit) puis vérifié de bout en bout ; les chiffres portent sur l'ensemble cumulé (phases précédentes comprises).
- **Serveur** : `tsc` sans erreur ; lint 444 avertissements (le plafond, pas un de plus) ; Jest **36 suites, 559 tests** (dont les 31 de `onboarding-tasks.spec.ts`) ; build ; e2e avec RLS actif **30 suites, 2 489 contrôles, aucun échec** (dont les 114 de `onboarding-tasks.e2e.js` et les 43 de `onboarding.e2e.js`, la liste d'origine).
- **Interface** : `tsc` sans erreur ; lint 154 avertissements (plafond 157) ; Vitest **15 fichiers, 279 tests** (dont les 20 de `onboarding-tasks.test.ts`) ; `npm run quality` **vert** (styles en ligne 3 473 : la carte n'en ajoute aucun ; appels `fetch` directs 135) ; build.
- **Navigateur** (Chrome, build de production, RLS actif) : `parcours` 15 réussis, 1 ignoré (le test du cookie, qui exige sa propre pile) ; `bureau` + `mobile` **290 réussis**, 11 ignorés (chaque test propre à un format d'écran s'ignore sur l'autre), dont les **11 tests de `guide-demarrage.spec.ts` sur ordinateur et les 11 sur téléphone** ; mode cookie : 3 essais sur 3 réussis.
- **Regard sur les captures** : trois sociétés Commerce de démonstration (tous les modules ; Clients + Stock + RH ; aucun module), sur ordinateur (1 366 px) et sur téléphone (412 px, émulation Pixel 7) : six images relues, aucune erreur dans la console ni sur le réseau, aucun débordement. Le seul défaut de mise en page, à 1 280 px (voir plus haut), a été trouvé par un test et corrigé avant la vérification.

## Ce qui n'est pas vérifié
- Les tests tournent sur Chromium ; Firefox et Safari ne sont pas essayés.
- Le style de la carte n'a pas changé depuis la v12 (seuls ses attributs de test et sa logique ont changé) : le thème sombre n'a pas été photographié de nouveau pour cette version.
- La liste n'est pas essayée sur les données d'une société réelle en production : les constats par table sont contrôlés sur des sociétés d'essai (RLS actif) ; le temps de la requête de constat n'est pas mesuré sur une très grosse société (au plus une requête pour les tâches fixes, une sous-requête `EXISTS` par tâche encore ouverte, et une pour les modules du métier, un `SELECT DISTINCT` sur `sector_records` limité aux modules de la liste).
- Les phrases en espagnol et en anglais des douze nouvelles tâches sont contrôlées en présence et en forme (aucune vide, aucune accolade restante), pas relues par une personne de langue maternelle.
