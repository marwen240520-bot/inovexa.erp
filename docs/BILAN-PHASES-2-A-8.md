# Bilan final — phases 2 à 8

Rédigé le 18 décembre 2026, corrigé le 19 décembre 2026 (voir l'encadré ci-dessous). Base de comparaison : commit `6ef2334` de `marwen240520-bot/inovexa.erp`. Ce bilan fait suite au rapport de phase 1 ([AUDIT-PHASE1-RAPPORT.md](AUDIT-PHASE1-RAPPORT.md)) dont il reprend les constats P2-1 à P3-5.

**Rien n'a été committé, poussé ni déployé par l'assistant. Aucune migration n'a été exécutée sur une base de production.** Tous les essais ont eu lieu sur des bases PostgreSQL locales jetables ou sur des copies de la base de développement.

> **Correction du 19 décembre 2026 — à lire en premier.** Le premier envoi de ce bilan et de son ZIP (`Inovexa-phases-2-a-8-final.zip`) contenait un défaut que mes contrôles n'avaient pas vu : les **écrans du secteur** — tableau de bord du métier (`/dashboard/sector`), liste et formulaire des modules, et le bloc « métier » du **tableau de bord général**, visible dans toute société — s'affichaient **sans mise en forme** (tuiles en liens bleus soulignés, ni cadres ni graphiques). Cause : ces écrans sont écrits avec des classes Tailwind, or Tailwind n'était pas configuré dans le dépôt (le paquet est déclaré, mais il n'existait ni `tailwind.config.js`, ni `postcss.config.js`, ni directive `@tailwind`). Le typage, la compilation, le lint et les tests de l'API ne peuvent pas le voir ; je l'ai découvert en prenant une vraie capture d'écran pour répondre à votre demande d'une image du tableau de bord. J'avais déclaré la phase 6 « faite » alors que ces écrans n'avaient **jamais été ouverts dans un navigateur** : mes tests ne couvraient que les écrans du cœur. Le bilan précédent ne le disait pas ; c'était une erreur de ma part.
>
> **Corrigé dans `Inovexa-phases-2-a-8-final-v2.zip`, à utiliser à la place du précédent.** (1) Tailwind est configuré **uniquement pour les fichiers du secteur** : `frontend/tailwind.config.js` (la liste `content` ne couvre que `app/dashboard/sector/` et `components/erp/Sector*`, `preflight` désactivé : aucune remise à zéro des styles du reste du site), `frontend/postcss.config.js` (Tailwind puis autoprefixer, avec les mêmes navigateurs visés que Next pour conserver les préfixes existants comme `-webkit-backdrop-filter`) et, dans `frontend/app/globals.css`, les deux directives `@tailwind` et une règle pour les bordures (sans `preflight`, la classe `border` ne trace rien). (2) Les montants au-dessus des barres des graphiques sont abrégés (ils se chevauchaient). (3) Nouveau test navigateur `frontend/e2e/modules/secteur.spec.ts` : 3 parcours sur ordinateur et sur téléphone, qui lisent les styles calculés et les chiffres affichés. Aucune dépendance n'est ajoutée.
>
> **Preuves.** *Le test voit le défaut* (essais sur ordinateur) : sans la configuration, les 3 parcours échouent (« la tuile est soulignée comme un lien brut ») ; en la remettant mais sans la règle des bordures, 2 échouent (« la tuile n'a pas de cadre ») ; avec la correction, tout réussit. *Le reste du site n'a pas bougé* : (a) feuille de style comparée règle par règle avec un build sans Tailwind : dans la feuille globale, 110 règles ajoutées par Tailwind et les 275 règles d'origine conservées dans le même ordre, sauf 3 règles `flex: 1 1` devenues `flex: 1` (2 autres dans deux petites feuilles du site public ; équivalent pour les navigateurs visés) et la position des 14 règles de polices de `next/font`, qui varie d'un build à l'autre (début ou fin du fichier ; sans effet) ; (b) aucune des 110 classes générées n'est utilisée par le code d'un autre écran ; (c) mêmes pages, mêmes données, même API, avant / après : sur 36 captures (9 pages publiques, 21 écrans sur ordinateur, 6 sur téléphone), 28 sont **identiques au pixel près**, 5 changent comme voulu (les écrans du secteur et le bloc « métier » du tableau de bord) et 3 ne diffèrent que par l'heure affichée ou l'animation de la pastille « Guide » (0,05 à 0,16 % des pixels) ; (d) suite Playwright complète rejouée sur le build final, puis sur le build d'un export neuf du ZIP : **88 tests, 87 réussis, 1 ignoré** les deux fois.
>
> **Ce qui reste sans test navigateur** : les fenêtres propres à certaines éditions (nomenclatures, fin de fabrication, besoins en matières, métrés et budgets BTP, traçabilité des lots, service des plats) n'ont jamais été ouvertes dans un navigateur ; leurs règles sont testées par l'API, pas leur écran (§ 7, point 12).

> **Suite (19 décembre 2026) :** l'inscription allégée, l'assistant de configuration du compte et les icônes de secteurs de l'accueil sont décrits, avec leurs essais, dans [CONFIGURATION-COMPTE.md](CONFIGURATION-COMPTE.md). Ils sont dans le ZIP `Inovexa-phases-2-a-8-final-v3.zip` ; les chiffres de ce bilan datent de la v2.

> **Suite (22 décembre 2026) :** le tableau de bord général et celui du secteur sont fusionnés en **une seule page** (`/dashboard`), avec au moins un indicateur par page de chaque module ouvert ; la page `/dashboard/sector` redirige vers son bloc « métier » (`/dashboard#metier`), les pages des modules du métier (`/dashboard/sector/<module>`) restent. Description, 79 indicateurs, mesures et essais : [TABLEAU-DE-BORD.md](TABLEAU-DE-BORD.md) ; ZIP `Inovexa-phases-2-a-8-final-v6.zip`. **Ce bilan date de la v2 et n'est pas réécrit** : là où il cite la page `/dashboard/sector`, et là où il mesure le tableau de bord à ≈ 4 s et 114 Mo pour 150 000 ventes (§ 1 phase 7, § 7 point 1, § 10 point 2), il décrit l'ancienne page ; la nouvelle lit 33 Ko en 1,4 s sur la même société (mesure du 22 décembre). Les listes complètes et l'Assistant IA ne sont pas concernés par cette suite.

Ce rapport sépare ce qui a été **mesuré** (commande réellement lancée, résultat relevé), ce qui a été **lu** (code relu) et ce qui n'est **pas vérifié**. Un document de conception n'est jamais pris pour une preuve : chaque chiffre vient d'une commande ou d'un script du dépôt.

## 0. L'essentiel

Le ZIP `Inovexa-phases-2-a-8-final-v2.zip` est **cumulatif** : il contient tout ce qui diffère du commit `6ef2334`, donc les livraisons précédentes (éditions sectorielles, v3 à v5) **et** les phases 2 à 8. L'appliquer sur votre copie du dépôt la met à l'état final ; `git add -A` n'affichera que les différences réelles. Il contient **244 fichiers** (115 modifiés, 129 nouveaux). **Aucune dépendance n'est ajoutée** : aucun `package-lock.json` ne change, `frontend/package.json` non plus ; `backend/package.json` ne gagne que trois scripts de génération de documents (`docs:catalogue`, `docs:editions`, `docs:audit`) et son plafond de lint passe de 456 à 444.

| Phase | Statut | Preuve principale |
|---|---|---|
| 2 — Intégrité du cœur ERP | **Faite** (critère rempli) ; aucune clé étrangère ajoutée en base (§ 7, point 2) | `integrity.e2e.js` : 105 contrôles |
| 3 — Sécurité et isolation | **Faite** | 106 routes sur 141 à DTO, les 35 autres justifiées et prouvées (60 contrôles) ; matrice d'isolation 14 contrôles, matrice de validation 100 |
| 4 — Secteurs et 91 modules | **Faite** pour le périmètre retenu : 24 modules restent volontairement au niveau 1 (§ 7, point 7) | niveaux 1 / 2 / 3 : 56 / 4 / 31 → 24 / 22 / 45 ; `sector-rules.e2e.js` : 165 contrôles |
| 5 — Stock, facturation, comptabilité | **Faite**, avec deux limites (§ 7, points 5 et 6) | `flows.e2e.js` : 97 contrôles ; `ia-routes.e2e.js` : 57 |
| 6 — Interface testée | **Faite après la correction du 19/12** (écrans du secteur non mis en forme dans le premier envoi, voir l'encadré) ; limites : § 7, points 8 et 12 | Playwright : 88 tests, 87 réussis, 1 ignoré (voulu) |
| 7 — Performance | **Partielle** : faite côté serveur ; les écrans qui chargent des listes entières ne sont pas réécrits (§ 7, point 1) | 21 index, statistiques ×10 à ×60 ; `stats-sql.e2e.js` : 24 contrôles |
| 8 — Tests globaux et mise en production | **Faite**, sauf l'essai sur une copie de **vos** données (§ 7, point 3) | e2e serveur : 27 suites / 2 110 contrôles ; 7 migrations montées et redescendues ; ZIP revérifié sur un export neuf |

**Pourquoi la phase 7 n'est pas déclarée terminée.** Le critère fixé en phase 1 était « temps avant / après chiffrés, seuils fixés ensemble ». Les temps avant / après sont chiffrés ; **les seuils n'ont pas été fixés avec vous** (§ 10 en propose) et trois familles d'écrans (tableau de bord, Assistant IA, listes complètes) restent à ≈ 4 s sur 150 000 ventes. Les réécrire change ce que l'écran calcule : cela se décide avec vous, pas à votre place.

**Ce qui demande votre attention avant une mise en production** (détail au § 9) :
1. Les migrations s'appliquent **au démarrage de l'API** ; `PerformanceIndexes` bloque brièvement les écritures pendant la construction des index (≈ 2 s sur 5,6 millions de lignes en essai).
2. Ne jamais lancer `migration:revert` en production sur les migrations des modules sectoriels : leur retour **supprime les fiches** de ces modules (§ 5). Le retour arrière normal est de redéployer l'API précédente.
3. Un client d'API qui envoie des champs inconnus à une route sensible reçoit désormais 400 (§ 8).
4. L'essai des migrations doit être refait sur une **copie de vos vraies données** avant la production.
5. Les décisions du § 10.

## 1. État initial → état final

Les chiffres « initial » viennent du rapport de phase 1 ; les chiffres « final » du même script d'audit (`npm run docs:audit`, régénéré sur le code livré) ou des commandes de test du § 6.

| Mesure | Phase 1 (initial) | Final |
|---|---|---|
| Contrôleurs / routes HTTP | 45 / 377 | 45 / **380** (+3 : archiver et restaurer un produit, contrôle stock ↔ compte 370) |
| Entités / tables / migrations | 54 / 66 / 32 | 54 / 66 / **34** (+2 : `ProductsArchive`, `PerformanceIndexes`) |
| Tables sous RLS forcée | 47 | 47 (aucune nouvelle table hors RLS ; les 3 tables sectorielles étaient déjà couvertes) |
| Routes à corps non validé par DTO (sur 141) | 64 | **35**, chacune justifiée par écrit et prouvée |
| Requêtes `@Query() q: any` | 16 | **0** |
| Listes à pagination / recherche optionnelles | 0 | **9** (clients, fournisseurs, produits, ventes, achats, commandes, salariés, projets, dépenses) |
| Index ajoutés | — | **21** |
| Maturité des 91 modules (niveaux 1 / 2 / 3) | 56 / 4 / 31 | **24 / 22 / 45** |
| Tests unitaires serveur (jest) | 29 suites / 381 tests | **32 suites / 440 tests** |
| Tests e2e serveur (RLS actif) | 19 suites / 1 488 contrôles | **27 suites / 2 110 contrôles** |
| Tests unitaires interface (vitest) | 5 fichiers / 58 tests | **6 fichiers / 65 tests** |
| Tests navigateur (Playwright) | 9 tests | **88 tests** (87 réussis, 1 ignoré) |
| Plafond d'avertissements du lint (serveur / interface) | 456 / 157 | **444** / 157 (le serveur baisse de 12) |

Les nombres de « cas écrits » de `docs/AUDIT-INVENTAIRE.md` (jest 379, Playwright 28) sont un décompte statique du code source ; les nombres ci-dessus sont ceux que les outils **exécutent** (un cas écrit en boucle ou répété sur deux écrans compte plusieurs fois).

## 2. Les phases, une à une

### Phase 2 — Intégrité du cœur ERP

**Constats traités** : P2-1 (refus de suppression, pas de clés étrangères), P2-2, P2-4 (côté API), P3-1.

- **Garde d'usage** (`backend/src/common/integrity/usage.ts`). Avant de supprimer un client, un fournisseur, un produit, un salarié, un compte bancaire ou une catégorie, le serveur compte tout ce qui le référence — client : documents, écritures, interactions CRM, factures de l'ancien module, commandes, projets, rendez-vous, fiches métier ; produit : lignes de document, ventes, achats, commandes, ordres de fabrication, lots, inventaires, listes de prix, mouvements de stock, fiches métier ; salarié : bulletins de paie, congés, fiches métier ; compte bancaire : règlements, lignes de relevé ; catégorie : produits. S'il reste des références : **409** avec le détail chiffré et la marche à suivre (« … utilisé par 3 documents et 1 projet. Archivez-le plutôt… »). Jamais de suppression en cascade. Le même refus est renvoyé quand la base signale elle-même une violation de clé étrangère (code 23503).
- **Archivage des produits** : colonne `products."isActive"` (migration `ProductsArchive`, tous les produits existants restent actifs), `PATCH /products/:id/archive` et `/restore`, `GET /products?archived=true|all`, bouton « Archiver » et bascule « Voir les archivés » sur la page Produits. Clients, fournisseurs et salariés avaient déjà un statut actif / inactif.
- **Pagination et recherche optionnelles** sur 9 listes : `limit` (1 à 200), `offset`, `search` (100 caractères au plus). **Sans paramètre, la réponse est exactement celle d'avant** (un tableau) ; avec `limit`, c'est l'enveloppe `{ total, limit, offset, items }`.
- **Achats (P3-1)** : la page n'appelle plus que `PATCH /purchases/:id/status` et affiche le message exact du serveur (l'ancien repli vers une route inexistante masquait l'erreur).

**Preuves** : `integrity.e2e.js` (105 contrôles : refus 409 chiffré pour chacun des 6 types, suppression redevenue possible dès que plus rien ne référence la fiche, archivage et restauration, listes inchangées sans paramètre, enveloppe avec `limit`, isolation entre deux sociétés, et **chaque requête de comptage valide sur le vrai schéma** — une colonne mal écrite casserait la suppression). Côté navigateur : suppression refusée d'un client et d'un produit déjà utilisés, archivage puis restauration d'un produit (`clients.spec.ts`, `produits.spec.ts`).

**Pas fait** : les **clés étrangères en base** (§ 7, point 2). Le schéma garde 3 clés étrangères ; l'intégrité repose sur le code applicatif. Une suppression faite par un autre chemin (SQL direct, script d'administration) n'est pas protégée.

### Phase 3 — Sécurité, validation et isolation

**Constats traités** : P2-3, P2-6 (sans suppression), isolation entre sociétés.

- **Pipe de validation global** (`common/validation.ts`) : liste blanche des champs d'un DTO ; `@StrictFields()` (champ inconnu → 400) sur les routes sensibles ; garde de structure pour les corps sans DTO (clés `__proto__` / `constructor` / `prototype`, profondeur, taille).
- **29 routes converties en DTO** (64 → 35 sans DTO) et **16 requêtes `@Query() q: any` → 0**. Les 35 routes restantes sont validées par leur service avec une liste de champs **fermée** ; chacune est justifiée dans `docs/SECURITE-VALIDATION.md` et prouvée par `exceptions-validation.e2e.js` (60 contrôles).
- `plainText()` : un objet ou une liste n'est plus enregistré comme « [object Object] ». Erreurs de base : 23503 → 409, entier illisible → 400 (jamais 500).
- **Quatre défauts réels trouvés et corrigés** (`docs/SECURITE-VALIDATION.md` § 5) : `PUT /company` acceptait n'importe quel type pour ses champs, le plan comptable et le barème de paie (un objet pouvait être enregistré dans l'adresse, un barème illisible pouvait casser la paie) — il est typé par `UpdateCompanyDto` et ne modifie plus `payrollSettings` (la route `PUT /hr/payroll/settings` le valide) ; un statut d'expédition envoyé en liste était enregistré tel quel (`{"delivered"}`) et sortait de tous les filtres ; un objectif libre à valeur actuelle illisible remettait sa progression à zéro sans le dire (maintenant 400) ; des objets reçus à la place d'un texte (agenda, projets, logistique, secteurs, transporteurs) étaient enregistrés sous la forme `[object Object]`.
- **Matrice d'isolation automatique** (`isolation-matrix.e2e.js`) : une société B ne lit, ne modifie ni ne supprime rien de la société A, sur chaque liste cœur (66 listes, 84 tentatives).
- **P2-6** : l'API d'administration héritée (11 routes sans écran) est **conservée** — aucune suppression sans votre accord ; ses corps sont maintenant validés par DTO.

**Preuves** : `validation-matrix.e2e.js` (100), `exceptions-validation.e2e.js` (60), `isolation-matrix.e2e.js` (14), plus les suites existantes `rls` (87), `isolation` (16), `mass-assignment` (16), `security` (107), toutes rejouées : 0 échec.

**Pas vérifié** : l'absence de preuve n'est pas une preuve d'absence — aucun test d'intrusion externe n'a été fait, seulement des sondes automatiques écrites pour ce chantier.

### Phase 4 — Secteurs et modules métier

**Constats traités** : P3-2.

- Les **91 modules / 19 secteurs** sont inchangés ; la maturité passe de 56 / 4 / 31 à **24 / 22 / 45** (niveau 1 = suivi structuré, niveau 2 = + workflow, niveau 3 = règle ou calcul exécuté par le serveur).
- **14 règles métier** (calculées, refusées ou dérivées par le serveur) et **22 workflows** (dont 4 modules qui ont aussi une règle) : `sector-modules.rules.ts` et les définitions par secteur. Chacun a un test unitaire et un contrôle par l'API sous RLS.
- Les 24 modules laissés au niveau 1 sont **justifiés un par un** dans `docs/PHASE4-MODULES-SECTEURS.md` : une règle inventée sans votre métier serait pire qu'un suivi simple.
- Le catalogue des éditions (`docs/CATALOGUE-SECTEURS.md`, `frontend/lib/editionModules.ts`) est régénéré depuis le code ; un test de dérive empêche le site d'annoncer un module qui n'existe pas.

**Preuves** : `sector-rules.e2e.js` (165 contrôles), `sector.e2e.js` (230), jest `sector-modules-rules` et `sector-modules-maturity`.

### Phase 5 — Stock, facturation, comptabilité

- Parcours bout en bout vérifiés **au millime** (`flows.e2e.js`, 97 contrôles) : journal équilibré, compte 411 = balance âgée des clients, stock = somme des mouvements = valeur au compte 370.
- **Trois défauts corrigés** : le rapport de TVA omettait la TVA des ventes de caisse et des dépenses ; l'historique du chat IA renvoyait les 50 plus anciens messages au lieu des 50 plus récents ; un scénario de prévision inconnu était accepté.
- Nouveau `GET /accounting/stock-check` (lecture seule) : chiffre l'écart entre le stock et le compte 370, par origine de mouvement.
- Les 7 routes `/ia/*` sont testées (`ia-routes.e2e.js`, 57 contrôles).

**Limites** (§ 7, points 5 et 6) : les mouvements de stock qui ne viennent pas d'un document ne sont pas écrits en comptabilité (décision comptable à prendre) ; `stock-check` n'a pas d'écran.

### Phase 6 — Interface testée dans un vrai navigateur

- **88 tests Playwright** sur trois projets : `parcours` (inscription par édition, facture, langues des factures, session par cookie), `bureau` (1280 × 800) et `mobile` (Pixel 7). Parcours couverts : clients, produits (dont archivage), devis → facture → règlement, caisse, RH, achats (statut), **écrans du secteur** (`secteur.spec.ts`, ajouté le 19/12 : tableau de bord du métier, bloc « métier » du tableau de bord général, réservations — liste, formulaire avec client lié, disponibilités des chambres) et 20 écrans du cœur sans erreur console ni débordement horizontal. Le garde de test (`guard.expect` avant l'action) échoue sur toute erreur console, réponse 4xx / 5xx ou requête échouée non annoncée.
- **Défauts réels trouvés par ces tests et corrigés** : boutons du bas d'écran masqués par la barre de navigation et le bouton « Guide » sur téléphone ; clients et RH rognés sur téléphone (maintenant en cartes) ; lignes de l'éditeur de devis / facture illisibles sur téléphone (cartes) ; liste des documents trop large sur téléphone (colonnes Date, Échéance et Reste dû masquées, date sous le numéro) ; ombres de défilement sur les tableaux larges ; mesure Vercel Analytics bloquée hors Vercel (montée seulement sur Vercel ou avec `ENABLE_VERCEL_ANALYTICS=1`) ; drapeau de langue qui reste cassé s'il ne charge pas (masqué).
- **Écrans du secteur (correction du 19/12).** Trouvés **sans mise en forme** en prenant une capture d'écran, pas par les tests : Tailwind n'était pas configuré (voir l'encadré en tête). Une fois la configuration posée, un second défaut est apparu : sans `preflight`, la classe `border` ne trace aucun trait (style « none » par défaut) ; troisième retouche : montants des barres qui se chevauchaient. `secteur.spec.ts` verrouille ces trois points (il échoue si l'on retire la configuration ou la règle des bordures).
- **P3-5** : le test du cookie de session est robuste (réussi 3 fois de suite sur une pile en mode cookie, et il **échoue** quand on coupe le rafraîchissement du cookie — témoin négatif).
- 83 captures (ordinateur et téléphone) ont été **regardées une par une** pendant le travail ; elles ne sont pas livrées (`test-results/` est effacé à chaque lancement).

**Limite** (§ 7, point 8) : sur téléphone, les tableaux des pages secondaires (achats, ventes, commandes, liste des fournisseurs, journal comptable, lignes du détail d'un devis ou d'une facture) défilent encore horizontalement, avec une ombre qui l'indique.

### Phase 7 — Performance

Détail complet, méthode et limites : [PERFORMANCE.md](PERFORMANCE.md). Banc d'essai : base de 5,6 millions de lignes (150 000 ventes pour la plus grosse société), 61 appels mesurés avant / après.

- **21 index** (`PerformanceIndexes`, additive et réversible) : les écrans paginés et les recherches gagnent ×2 à ×5 sans ralentir les listes complètes.
- **Statistiques faites par la base** (ventes, commandes, factures, calculs de l'assistant IA) au lieu de charger les listes : ×10 à ×60 sur 150 000 ventes. Recommandations de stock du navigateur : 6,9 s → 0,04 s.
- `stats-sql.e2e.js` (24 contrôles) : l'ancien calcul recomposé à partir des listes **égale** la nouvelle statistique SQL, y compris aux bornes du calendrier et pour une société vide.

**Pas fait** (§ 7, point 1) : les listes complètes, le tableau de bord et l'Assistant IA chargent encore des listes entières (≈ 4 s et 114 à 124 Mo pour 150 000 ventes ; 0,4 à 0,6 s pour une société « moyenne » de 15 000 ventes). **Changements de comportement dus à cette phase** (§ 8) : sommes décimales faites en SQL, semaine / mois de l'assistant IA sur un serveur qui n'est pas en UTC, totaux des listes paginées de clients et fournisseurs.

### Phase 8 — Tests globaux, documentation, préparation de la mise en production

- Matrice complète rejouée sur le code final : § 6.
- **Essai des 7 migrations** (jamais sur la production) : § 5.
- `docs/AUDIT-INVENTAIRE.md` régénéré ; `CHANGELOG.md` (entrée v6) ; ce bilan ; `docs/MISE-EN-PRODUCTION.md` mis à jour (§ 5 : les 7 migrations ; § 8 : checklist des phases 2 à 8).
- **Vérification du ZIP sur un export neuf** du commit de base (aucun autre fichier de mon poste) : § 6.

## 3. Suivi des constats de la phase 1

| # | Constat | Où on en est | Preuve |
|---|---|---|---|
| P2-1 | Clés étrangères quasi absentes | **En partie.** Suppression refusée (409 chiffré) pour 6 types de fiches, jamais de cascade. **Aucune clé étrangère ajoutée** : elle demande un comptage des orphelins sur une copie de vos données (§ 7, point 2). | `integrity` (105) |
| P2-2 | Produits non archivables | **Traité** | `integrity`, `produits.spec.ts` |
| P2-3 | Saisie non validée (64 routes, 16 requêtes libres) | **Traité** : 64 → 35 routes, toutes justifiées et testées ; 16 → 0 | `exceptions-validation` (60), `validation-matrix` (100) |
| P2-4 | Pas de pagination ni de recherche côté serveur | **En partie** : 9 listes ont l'option (réponse inchangée sans paramètre). Caisse, logistique, rapports, équipe et IA n'en ont pas, et la plupart des écrans ne s'en servent pas encore (§ 7, point 1). | `integrity`, `PERFORMANCE.md` |
| P2-5 | Assistant IA non vérifié | **En partie** : 7 routes `/ia/*` testées, 3 défauts corrigés. Le **chat** (`app/api/ai/chat`) n'est pas testé (clé de modèle requise) ; l'écran IA calcule toujours dans le navigateur (sauf les recommandations de stock, accélérées). | `ia-routes` (57), vitest |
| P2-6 | API d'administration héritée | **Conservée** (aucune suppression sans votre accord) ; corps validés par DTO | `exceptions-validation`, `saas` (301) |
| P3-1 | Achats : repli vers une route inexistante | **Corrigé** | `achats-statut.spec.ts` (5 tests) |
| P3-2 | 56 modules sectoriels au niveau 1 | **Traité** pour ceux qui le méritaient : 56 → 24 | `sector-rules` (165) |
| P3-3 | Peu de tests sur recherche globale, achats, IA | **En partie** : achats et IA couverts ; la recherche globale n'a pas de test renforcé | — |
| P3-4 | Clé de société = `userId` | **Inchangé**, documenté dans `docs/RLS.md` | — |
| P3-5 | Test cookie fragile, analytique Vercel bloquée en dev | **Traité** | `session-cookie.spec.ts` (3 réussites + témoin négatif) |

## 4. Fichiers livrés

Le ZIP contient **244 fichiers** (115 modifiés par rapport au commit de base, 129 nouveaux). Par rapport à la livraison précédente (`Inovexa-complet-v5.zip`, 113 fichiers) : 99 fichiers sont identiques, 14 ont changé et 131 sont nouveaux. Si vous avez déjà appliqué v5, `git status` ne montrera donc que ces 145 fichiers (plus vos propres changements).

**Par rapport au premier envoi des phases 2 à 8** (`Inovexa-phases-2-a-8-final.zip`, 240 fichiers) : 233 fichiers sont identiques octet pour octet, 7 ont changé et 4 sont nouveaux, **aucun fichier du serveur** (`backend/`) ne diffère. Si vous aviez déjà appliqué le premier envoi, `git status` ne montrera donc que ces 11 fichiers : modifiés `CHANGELOG.md`, `docs/BILAN-PHASES-2-A-8.md`, `docs/MISE-EN-PRODUCTION.md`, `frontend/components/erp/SectorDashboard.tsx`, `frontend/e2e/README.md`, `frontend/e2e/fixtures.ts`, `frontend/playwright.config.ts` ; nouveaux `frontend/app/globals.css`, `frontend/e2e/modules/secteur.spec.ts`, `frontend/postcss.config.js`, `frontend/tailwind.config.js`.

| Zone | Modifiés | Nouveaux | Total |
|---|--:|--:|--:|
| Serveur — code (`backend/src`) | 68 | 43 | 111 |
| Serveur — tests jest et e2e (`backend/test`) | 4 | 24 | 28 |
| Serveur — scripts (générateurs de documents, mesure de performance) | 0 | 5 | 5 |
| Serveur — configuration (`package.json`) | 1 | 0 | 1 |
| Interface — pages (`frontend/app`) | 17 | 2 | 19 |
| Interface — composants (`frontend/components`) | 10 | 8 | 18 |
| Interface — bibliothèques (`frontend/lib`) | 1 | 5 | 6 |
| Interface — contenus du site (`frontend/content`) | 6 | 0 | 6 |
| Interface — logos des éditions (`frontend/public`) | 0 | 19 | 19 |
| Interface — tests navigateur (`frontend/e2e`) | 4 | 10 | 14 |
| Interface — tests unitaires (`frontend/tests`) | 0 | 2 | 2 |
| Interface — configuration (Playwright, Tailwind, PostCSS) | 1 | 2 | 3 |
| Documentation (`docs`, `CHANGELOG.md`) | 3 | 9 | 12 |
| **Total** | **115** | **129** | **244** |

La **liste complète** est en annexe A. Aucun fichier n'est supprimé ni renommé : le ZIP n'a donc besoin d'aucun `git rm`. Fichiers qui comptent le plus, par phase :

| Phase | Fichiers principaux |
|---|---|
| 2 | `backend/src/common/integrity/usage.ts`, `common/pagination.ts`, `database/migrations/1797390000000-ProductsArchive.ts`, `modules/products/*`, `frontend/app/dashboard/products/page.tsx`, `frontend/app/dashboard/purchases/page.tsx` |
| 3 | `common/validation.ts`, `common/dto.ts`, `common/import-dtos.ts`, `common/query-dtos.ts`, `common/plain-text.ts`, un `*.dto.ts` par module touché, `docs/SECURITE-VALIDATION.md` |
| 4 | `modules/sector-modules/*` (règles, workflows, définitions par secteur, maturité), 5 migrations `SectorModules*`, `docs/PHASE4-MODULES-SECTEURS.md`, `docs/CATALOGUE-SECTEURS.md` |
| 5 | `modules/accounting/accounting-reports.service.ts`, `modules/ia/*`, `docs/INTEGRATION-STOCK-COMPTA.md` |
| 6 | `frontend/e2e/**` (dont `modules/secteur.spec.ts`), `frontend/playwright.config.ts`, `frontend/tailwind.config.js`, `frontend/postcss.config.js`, `frontend/app/globals.css` (correction du 19/12), `frontend/components/erp/SectorDashboard.tsx`, `frontend/components/erp/{kit,DocumentEditor}.tsx`, `frontend/lib/scrollShadow.ts`, pages clients, RH, documents, achats, ventes, commandes, fournisseurs |
| 7 | `database/migrations/1797390100000-PerformanceIndexes.ts`, services `sales` / `orders` / `invoices` / `ia`, `frontend/lib/aiRecommendations.ts`, `docs/PERFORMANCE.md` |
| 8 | `CHANGELOG.md`, `docs/BILAN-PHASES-2-A-8.md`, `docs/MISE-EN-PRODUCTION.md`, `docs/AUDIT-INVENTAIRE.md` |

## 5. Migrations

Sept migrations ne sont pas dans le commit de base `6ef2334` (qui en compte 27) : les 5 migrations des modules sectoriels, livrées avec les éditions sectorielles avant la phase 1 (32 migrations à l'audit de la phase 1), et les 2 des phases 2 et 7 (34 au final). Toutes sont **additives** (nouvelles tables, colonnes facultatives ou avec valeur par défaut, index) : aucune donnée existante n'est modifiée ni supprimée à la montée.

| Migration | Contenu | Effet du `down` (`migration:revert`) |
|---|---|---|
| `1797342737570-SectorModules` | Table `sector_records` (fiches des modules métier), RLS forcée, 2 index | **Supprime la table et toutes les fiches** |
| `1797344162546-SectorModulesTrail` | Table `sector_record_events` (qui a créé, modifié, archivé), RLS ; colonnes `archivedAt`, `archivedBy` | **Supprime l'historique** et ces 2 colonnes |
| `1797344904126-SectorModulesLinks` | Colonnes `clientId`, `supplierId`, `productId`, `employeeId`, `parentId` et un index | Supprime ces colonnes (les liens) |
| `1797345618921-SectorModulesInvoice` | Colonne `documentId` (facture brouillon créée depuis un module) | Supprime la colonne |
| `1797346244696-SectorModulesManufacturing` | Table `sector_record_lines` (RLS), colonne `stockPostedAt` | **Supprime les lignes** |
| `1797390000000-ProductsArchive` | Colonne `products."isActive"` `NOT NULL DEFAULT true` | Supprime la colonne : **l'information « archivé » est perdue** |
| `1797390100000-PerformanceIndexes` | 21 index (ventes, achats, commandes, produits, clients…) | Supprime les 21 index (sans perte de données) |

**Essais réalisés** (script `mig-trial`, journaux conservés ; jamais sur une base de production) :

| Essai | Résultat |
|---|---|
| A. Base **neuve** : tout monter, tout redescendre, tout remonter | 34 migrations, 66 tables, 159 index ; les **7 `down` réussissent** (27 migrations, `products.isActive` et les 3 tables sectorielles disparaissent) ; remontée : 34 / 66 / 159 ; le contrôle de dérive répond « déjà à jour » |
| B. **Copie de la base de recette navigateur** (739 lignes : 6 sociétés, 25 produits, 17 documents, 48 écritures, 45 mouvements de stock), `down` ×7 puis `up` ×7 | 63 tables **identiques ligne pour ligne en nombre**, 0 écart ; 25 produits sur 25 actifs après la remontée ; dérive « déjà à jour » |
| C1. **Copie de la base de développement** (18 sociétés, 1 433 produits, 3 431 documents, 3 180 ventes, 2 fiches de module sectoriel), `down` ×2 (`ProductsArchive` + `PerformanceIndexes`) puis `up` ×2 | 65 tables identiques, 1 433 produits sur 1 433 actifs, **les 2 fiches sectorielles intactes** |
| C2. Même copie, `down` ×7 puis `up` ×7 | 63 tables identiques ; **les 2 fiches de modules sectoriels et leur historique sont supprimés par le `down`** (c'est voulu et documenté) ; remontée sans erreur |

**À retenir pour la production** (détails au § 9) :
- Le **retour arrière normal** est de **redéployer l'API précédente** : l'ancien code ignore les colonnes, tables et index ajoutés, et `products.isActive` a une valeur par défaut. La base n'a pas besoin d'être restaurée.
- Ne pas faire `migration:revert` sur les migrations sectorielles ni sur `ProductsArchive` si des fiches ou des archivages ont été saisis : ils seraient perdus.
- `PerformanceIndexes` utilise `CREATE INDEX` (non concurrent) : les écritures de la table sont bloquées pendant la construction. Sur une grosse base, créez d'abord les index à la main avec `CREATE INDEX CONCURRENTLY IF NOT EXISTS` (même noms, voir `docs/PERFORMANCE.md` § 8) : la migration les reconnaît et ne les refait pas.
- Si votre base de production a déjà les 5 migrations sectorielles (livraisons précédentes), seules les 2 dernières s'appliqueront : vérifiez `SELECT name FROM schema_migrations ORDER BY id DESC LIMIT 8;`.

## 6. Tests réellement exécutés

Tous lancés sur le **code final**, base PostgreSQL 16 locale neuve, API en mode production avec **RLS actif** (rôle ordinaire, jamais superutilisateur).

| Contrôle | Commande | Résultat |
|---|---|---|
| Serveur — compilation | `npx tsc --noEmit` | 0 erreur |
| Serveur — lint | `npm run lint` | 0 erreur, 444 avertissements (plafond : 444) |
| Serveur — unitaires | `npx jest` | **32 suites, 440 tests réussis** |
| Serveur — build | `npm run build` | réussi |
| Serveur — dérive du schéma | `npm run migration:generate -- CiCheck` sur une base migrée neuve | « Le schéma est déjà à jour » |
| Serveur — e2e | `E2E_ADMIN_URL=… E2E_RLS=1 bash test/e2e/run.sh` | **27 suites, 2 110 contrôles, 0 échec** |
| Interface — compilation | `npx tsc --noEmit` | 0 erreur |
| Interface — lint | `npm run lint` | 0 erreur, 157 avertissements (plafond : 157) |
| Interface — unitaires | `npx vitest run` | **6 fichiers, 65 tests réussis** |
| Interface — build de production | `npm run build` | réussi (aussi en mode cookie) |
| Navigateur | `npx playwright test` (3 projets, Chrome réel, build de production, API en mode production, RLS actif) | **88 tests : 87 réussis, 1 ignoré** (le test cookie, qui s'ignore sans `E2E_COOKIE=1`) |
| Navigateur, mode cookie | `E2E_COOKIE=1 npx playwright test --project=parcours session-cookie` (pile dédiée) | réussi 3 fois de suite, y compris sur l'export neuf du premier envoi (pas rejoué sur le ZIP v2, voir ci-dessous) |
| Performance | `backend/scripts/perf/measure-perf.js` (61 appels) | voir `docs/PERFORMANCE.md` |

Détail des 27 suites e2e (contrôles réussis) : contact 10, cookie-session 21, cookie-upgrade 10, docs 107, erp 104, exceptions-validation 60, flows 97, ia-routes 57, integrity 105, international 101, isolation 16, isolation-matrix 14, legacy-invoices 35, links 34, mass-assignment 16, modules 100, onboarding 43, refresh-session 24, rls 87, saas 301, sector 230, sector-rules 165, security 107, stats-sql 24, team-invitations 43, validation 99, validation-matrix 100.

### Vérification du ZIP sur un export neuf

Pour que la livraison ne dépende d'aucun fichier resté sur mon poste de travail : export propre du commit `6ef2334` (`git archive`), ZIP appliqué par-dessus, puis tout ce qui change par rapport au premier envoi rejoué depuis cet export. **Serveur** : aucun fichier de `backend/` ne diffère du premier envoi (comparaison SHA-256, § 4). La vérification du premier envoi sur export neuf (`npm ci`, `tsc`, lint, jest : 32 suites et 440 tests, build, e2e avec RLS actif : 27 suites et 2 110 contrôles, 0 échec) vaut donc pour celui-ci et n'a pas été rejouée.

| Contrôle sur l'export neuf (ZIP v2) | Résultat |
|---|---|
| Export `git archive` du commit `6ef2334` + ZIP appliqué | 1 023 fichiers ; **0 différence** avec ma copie de travail (hors `node_modules`, `dist`, `.next`, `uploads`, `test-results`, `next-env.d.ts`, `*.tsbuildinfo` et trois PDF produits par les tests du serveur, tous ignorés par git) |
| `scripts/ci/forbidden-files.sh` (export transformé en dépôt, `git add -A`) | aucun fichier interdit (1 023 fichiers vérifiés) |
| Interface : `tsc --noEmit`, lint, vitest | 0 erreur ; 157 avertissements (plafond 157) ; **6 fichiers, 65 tests** |
| Interface : build de production (dossier `.next` supprimé avant) | réussi, en mode par défaut et en mode cookie |
| Feuille de style globale du build | mêmes 380 règles que dans ma copie de travail ; les 366 règles hors polices sont dans le même ordre ; les 14 règles de polices de `next/font` sont en tête de fichier dans l'export et en fin de fichier dans ma copie (sans effet ; le nom du fichier, qui porte une empreinte, diffère donc) ; les 5 autres feuilles sont identiques octet pour octet |
| Navigateur : nouveau test du secteur, sur le build de l'export | **6 réussites sur 6** (bureau et téléphone) |
| Navigateur : suite complète, sur le build de l'export | **88 tests : 87 réussis, 1 ignoré**, 0 échec |

Ce qui n'a **pas** été rejoué sur l'export du ZIP v2 : le test du cookie de session (pile dédiée, API en mode cookie) et l'essai des migrations. Aucun fichier d'authentification ni du serveur ne diffère du premier envoi, sur l'export duquel le test du cookie avait réussi 3 fois sur 3.

**Entre ce ZIP vérifié et le ZIP livré**, seul 1 fichier de documentation diffère : `docs/BILAN-PHASES-2-A-8.md` (les chiffres de cette vérification n'y figuraient pas encore). Les 243 autres fichiers du ZIP livré (tout le code et tous les tests) sont **identiques octet pour octet** à ceux qui ont été vérifiés (comparaison des sommes SHA-256 avant l'envoi).

## 7. Ce qui n'est pas fait ou pas vérifié

1. **Listes complètes, tableau de bord et Assistant IA (phase 7).** Ils chargent encore des listes entières : ≈ 4 s et 114 à 124 Mo pour 150 000 ventes (0,4 à 0,6 s pour 15 000). Corriger = réécrire ces écrans pour qu'ils utilisent l'API paginée et les points de statistiques du serveur (totaux, filtres et tris côté serveur). Je ne l'ai pas fait sans votre accord : cela change ce que ces écrans calculent.
2. **Clés étrangères en base.** Non ajoutées. Méthode proposée : compter les orphelins sur une copie de vos données, puis ajouter les clés en deux temps (`NOT VALID` puis `VALIDATE`) — migration à lancer avec votre autorisation.
3. **Essai des migrations sur une copie de VOS données.** Non fait : je n'ai pas vos données de production. Les essais du § 5 portent sur des bases jetables, la base de développement et une base de recette navigateur.
4. **Assistant IA, chat** (`frontend/app/api/ai/chat`) : non testé, il demande une clé de modèle. Les 7 routes `/ia/*` du serveur sont testées mais **aucun écran ne les appelle** (l'écran IA calcule dans le navigateur).
5. **Mouvements de stock hors documents** (ajustements, inventaires, fabrication…) : non écrits en comptabilité. `GET /accounting/stock-check` chiffre l'écart avec le compte 370 mais n'a pas d'écran. La règle comptable à appliquer se décide avec votre comptable (§ 10).
6. **Deux conventions de prix** : la caisse manipule des prix **TTC**, les documents des prix **HT**. C'est le comportement d'origine, laissé tel quel et documenté dans `docs/INTEGRATION-STOCK-COMPTA.md`.
7. **24 modules sectoriels restent au niveau 1** (suivi structuré sans règle exécutée), volontairement : chacun est justifié dans `docs/PHASE4-MODULES-SECTEURS.md`.
8. **Interface.** (a) Tableaux des pages secondaires encore défilants sur téléphone (avec ombre indicatrice). (b) Page Finance : les cartes du haut sont des **estimations** (immobilisations = 30 % de l'actif courant, dettes à long terme = 20 % du courant, impôt 25 %, capital / réserves 60 / 30 % des capitaux propres) ; la section « Chiffres réels » vient de la comptabilité. La page l'indique déjà (note `ledgerNote`) ; je n'y ai pas touché.
9. **Limites du banc d'essai navigateur.** Google Fonts est inaccessible depuis le bac à sable : le build y a utilisé des polices simulées (captures en Poppins) ; `flagcdn.com` n'est pas joignable (drapeaux masqués en cas d'échec) ; le garde de test ignore les échecs de ressources tierces ; Chrome seul (pas Firefox ni Safari) ; le test du cookie demande sa propre pile et n'est pas dans la CI par défaut ; aucun audit d'accessibilité.
10. **Aucun test sur un environnement déployé** (Vercel, Render) ni test de charge en production : tout a tourné en local.
11. **API d'administration héritée** : 11 routes sans écran conservées ; leur usage réel reste à confirmer avec vous.
12. **Écrans du secteur : ce qui n'a pas de test navigateur, et trois points d'interface à décider.** (a) Les fenêtres propres à certaines éditions — nomenclatures (éditeur), fin de fabrication, besoins en matières, métrés et budgets BTP, traçabilité des lots, service des plats — n'ont jamais été ouvertes dans un navigateur : leurs règles sont testées par l'API (`sector-rules.e2e.js`), pas leur écran. Le test navigateur couvre l'édition Hôtellerie (tableau de bord, liste, formulaire, disponibilités) ; les autres éditions utilisent les mêmes composants. (b) Le formulaire des réservations affiche deux champs « Client » : la liste de recherche d'une fiche liée, puis un champ texte. (c) Les montants des tuiles d'indicateurs s'affichent sans unité monétaire (« 20 230,000 »). Je n'ai touché ni à (b) ni à (c) : ils changent ce que voit l'utilisateur.
13. **Cliquet de qualité de l'interface (`npm run quality`, étape bloquante de la CI).** Il échoue **déjà sur le commit de base** `6ef2334` : 3 559 objets `style={{ … }}` pour une référence de 3 548 (`frontend/quality-baseline.json`). Mes modifications en ajoutent 4 nets (3 563) : l'archivage des produits (+5), les cartes de l'éditeur de devis / facture sur téléphone (+4), la liste des documents (+1), moins 6 retirés ailleurs. Je n'ai **pas** modifié la référence : l'abaisser ou la relever est une décision de politique de qualité. Soit `npm run quality -- --update` (la CI redevient verte, mais la dette est actée à 3 563), soit je remplace ces styles en ligne par des classes (il faudrait alors ajouter ces fichiers à `content` dans `tailwind.config.js`).

## 8. Changements de comportement et risques restants

**Ce qui change pour un utilisateur ou un client d'API** (aucune fonctionnalité n'est retirée) :
- Supprimer un client, fournisseur, produit, salarié, compte bancaire ou catégorie **encore utilisé** répond désormais **409** (avant : 200 et fiche orpheline, ou erreur de base).
- Les routes marquées `@StrictFields()` répondent **400** à tout champ inconnu ; les autres routes à DTO ignorent silencieusement les champs inconnus. **Une intégration externe qui envoyait des champs en trop sur une route sensible cassera.** C'est le premier endroit à regarder si une intégration échoue après la mise à jour.
- `PUT /company` n'accepte plus le barème de paie (`payrollSettings`) : utiliser `PUT /hr/payroll/settings`.
- Les modules sectoriels à workflow refusent les transitions qui ne sont pas dans le cycle réel (22 modules) ; certaines valeurs (nuits et montant d'une réservation vide, numéro de quittance, totaux) sont calculées par le serveur.
- Phase 7 : sommes décimales faites en SQL (même résultat à la décimale, vérifié par `stats-sql`), semaines / mois de l'assistant IA calculés par le serveur (identiques en UTC ; un serveur dans un autre fuseau horaire peut voir une borne de mois différente), total dépensé / acheté affiché pour les 50 lignes d'une page paginée.
- Mesure Vercel Analytics : montée seulement sur Vercel (ou avec `ENABLE_VERCEL_ANALYTICS=1`).

**Risques restants** :
- Migrations appliquées au démarrage : un démarrage de l'API sur une grosse base peut être long et dépasser le délai du contrôle de santé de l'hébergeur (§ 9, étape 4).
- Aucun test sur vos données réelles : une donnée atypique (valeurs nulles historiques, doublons) peut produire un 409 inattendu à la suppression ou un écart dans une statistique SQL.
- Intégrité référentielle encore applicative (§ 7, point 2).
- Écrans lents sur les très grosses sociétés (§ 7, point 1).

## 9. Avant une mise en production

La checklist complète, avec les variables et le retour arrière, est dans [MISE-EN-PRODUCTION.md](MISE-EN-PRODUCTION.md) § 5 (migrations) et § 8 (checklist des phases 2 à 8). En résumé :

1. **Autorisation écrite** de votre part pour toute migration en production (je n'en lance aucune).
2. **Sauvegarde vérifiée** (`npm run backup`, puis `npm run restore:check` sur une base jetable).
3. **Essai sur une copie de la production** : `pg_dump | psql` vers une base jetable, `migration:run`, `migration:generate -- CiCheck` → « déjà à jour », puis `down` ×2 et `up` ×2.
4. **Créer les index à la main** si une table dépasse quelques millions de lignes (`CREATE INDEX CONCURRENTLY`), avant le déploiement.
5. **Rôle PostgreSQL de l'API** : ni superutilisateur ni `BYPASSRLS` (sinon la RLS ne protège rien ; l'API le signale au démarrage).
6. **Variables** : `JWT_SECRET`, `FRONTEND_URL` en https, SMTP, `DATABASE_URL` de l'environnement (jamais celle de la production dans un test).
7. **Build du site avec accès à Internet** (Google Fonts) ; le bac à sable utilisait des polices simulées.
8. **Rejouer** jest, e2e (RLS actif), vitest et Playwright sur l'environnement de recette.
9. **Déployer l'API puis le site**, contrôler `GET /health` et le rapport de sécurité du démarrage ; en cas de problème, redéployer l'API précédente (la base ne se restaure pas).

## 10. Décisions qui vous reviennent

| # | Décision | Pourquoi je ne l'ai pas prise |
|---|---|---|
| 1 | Réécrire les écrans de liste, le tableau de bord et l'Assistant IA pour la pagination et les statistiques du serveur | Change ce que ces écrans calculent ; à valider écran par écran |
| 2 | Seuils de performance. Proposition à discuter : liste paginée < 250 ms, statistique serveur < 100 ms, tableau de bord et Assistant IA < 2 s. État mesuré avec 150 000 ventes : listes paginées 12 à 151 ms (respecté), statistiques serveur 15 à 72 ms (respecté), tableau de bord et Assistant IA ≈ 4 à 4,5 s (**non respecté**) | Les seuils se fixent avec vous |
| 3 | Ajouter les clés étrangères (méthode du § 7, point 2) et autoriser le comptage des orphelins sur une copie de vos données | Demande vos données et votre autorisation |
| 4 | Comptabiliser les mouvements de stock hors documents (ajustements, inventaires, fabrication) et choisir la règle | Décision comptable, à valider avec votre comptable |
| 5 | Prix de la caisse en TTC et des documents en HT : les unifier ou non | Comportement d'origine, impact sur les clients existants |
| 6 | Donner une règle métier à certains des 24 modules restés au niveau 1 | Demande votre métier |
| 7 | Garder ou retirer les 11 routes d'administration héritées | Aucune suppression sans votre accord |
| 8 | Ajouter un écran pour `stock-check` | Hors périmètre convenu |

## 11. Appliquer la livraison

À lancer **par vous**, dans PowerShell (je n'ai rien committé ni poussé). Pas de `&&` (PowerShell 5.1) ; télécharger d'abord le ZIP depuis la carte du fichier.

```powershell
cd C:\inovexa-erp
git checkout main
git status --short
Copy-Item "$env:USERPROFILE\Downloads\Inovexa-phases-2-a-8-final-v2.zip" .
Expand-Archive -Path .\Inovexa-phases-2-a-8-final-v2.zip -DestinationPath . -Force
Remove-Item .\Inovexa-phases-2-a-8-final-v2.zip
git status --short
```

Le premier `git status --short` montre ce qui est déjà modifié chez vous (par exemple une livraison précédente non committée) : le ZIP remplace ces fichiers par leur version finale, ce n'est pas un problème. Le second doit lister les fichiers du ZIP qui diffèrent de votre copie (au plus 244).

**Si vous aviez déjà appliqué, voire committé, le premier envoi** (`Inovexa-phases-2-a-8-final.zip`) : appliquez celui-ci de la même façon ; le second `git status --short` ne listera alors que les 11 fichiers du § 4 (aucun du serveur). Message de commit suggéré dans ce cas : `Correction : ecrans du secteur mis en forme (Tailwind limite au secteur) et test navigateur`.

Contrôle rapide avant de committer (aucune dépendance ne change, `npm ci` n'est utile que si `node_modules` manque) :

```powershell
cd backend
npx tsc --noEmit
npx jest
cd ..\frontend
npx tsc --noEmit
npx vitest run
cd ..
```

Commit et envoi vers `origin/main` (votre choix) :

```powershell
git add -A
git commit -m "Phases 2 a 8 : integrite, securite, secteurs, compta/stock, interface testee, performance, bilan"
git pull --rebase origin main
git push origin main
```

`git pull --rebase` est placé **après** le commit : il ne fait qu'ajouter, sous votre commit, ce que `origin/main` contiendrait en plus (rien, si vous êtes seul à pousser). S'il annonce un conflit, arrêtez-vous et envoyez-moi le message. Si `git push` est refusé malgré tout, c'est que `origin/main` a avancé entre-temps : refaites `git pull --rebase origin main`, puis le push. N'utilisez `git push --force-with-lease origin main` que si vous voulez **volontairement remplacer** le contenu de `origin/main` par votre copie : cette commande écrase les commits distants qui ne sont pas dans votre copie.

**Migrations** : elles s'appliqueront au prochain démarrage de l'API (sauf `DB_MIGRATIONS_RUN=false`). Ne déployez pas en production avant d'avoir fait le § 9.

## Annexe A — Liste complète des fichiers

`M` = modifié par rapport au commit `6ef2334`, `N` = nouveau.

```
M CHANGELOG.md
M backend/package.json
N backend/scripts/docs/audit-inventory.ts
N backend/scripts/docs/edition-modules.ts
N backend/scripts/docs/sector-catalogue.ts
N backend/scripts/perf/measure-perf.js
N backend/scripts/perf/seed-perf.js
M backend/src/app.module.ts
M backend/src/common/dto.ts
N backend/src/common/import-dtos.ts
N backend/src/common/integrity/usage.ts
N backend/src/common/pagination.ts
N backend/src/common/plain-text.ts
N backend/src/common/query-dtos.ts
M backend/src/common/validation.ts
N backend/src/database/migrations/1797342737570-SectorModules.ts
N backend/src/database/migrations/1797344162546-SectorModulesTrail.ts
N backend/src/database/migrations/1797344904126-SectorModulesLinks.ts
N backend/src/database/migrations/1797345618921-SectorModulesInvoice.ts
N backend/src/database/migrations/1797346244696-SectorModulesManufacturing.ts
N backend/src/database/migrations/1797390000000-ProductsArchive.ts
N backend/src/database/migrations/1797390100000-PerformanceIndexes.ts
M backend/src/modules/accounting/accounting-reports.service.ts
M backend/src/modules/accounting/accounting.module.ts
M backend/src/modules/accounting/entities/journal-line.entity.ts
M backend/src/modules/admin/admin.controller.ts
N backend/src/modules/admin/admin.dto.ts
M backend/src/modules/appointments/appointments.controller.ts
M backend/src/modules/appointments/appointments.service.ts
M backend/src/modules/auth/permissions.service.ts
M backend/src/modules/business-reports/business-reports.module.ts
M backend/src/modules/categories/categories.service.ts
M backend/src/modules/categories/entities/category.entity.ts
M backend/src/modules/client-modules/client-modules.controller.ts
N backend/src/modules/client-modules/client-modules.dto.ts
M backend/src/modules/clients/clients.controller.ts
M backend/src/modules/clients/clients.service.ts
M backend/src/modules/clients/entities/client.entity.ts
N backend/src/modules/company/company.dto.ts
M backend/src/modules/company/company.module.ts
M backend/src/modules/crm/crm.module.ts
M backend/src/modules/documents/documents.controller.ts
M backend/src/modules/documents/documents.dto.ts
M backend/src/modules/employees/employees.controller.ts
M backend/src/modules/employees/employees.service.ts
M backend/src/modules/employees/entities/employee.entity.ts
M backend/src/modules/finance/entities/expense.entity.ts
M backend/src/modules/finance/finance.controller.ts
M backend/src/modules/finance/finance.dto.ts
M backend/src/modules/finance/finance.service.ts
M backend/src/modules/hr/hr.module.ts
M backend/src/modules/hr/hr.service.ts
M backend/src/modules/ia/ia.controller.ts
N backend/src/modules/ia/ia.dto.ts
M backend/src/modules/ia/ia.service.ts
M backend/src/modules/invoices/entities/invoice.entity.ts
M backend/src/modules/invoices/invoices.controller.ts
N backend/src/modules/invoices/invoices.dto.ts
M backend/src/modules/invoices/invoices.service.ts
M backend/src/modules/logistics/logistics.service.ts
M backend/src/modules/notifications/notifications.module.ts
M backend/src/modules/objectives/entities/objective.entity.ts
M backend/src/modules/objectives/objectives.service.ts
M backend/src/modules/orders/entities/order.entity.ts
M backend/src/modules/orders/orders.controller.ts
M backend/src/modules/orders/orders.service.ts
M backend/src/modules/pos/pos.controller.ts
N backend/src/modules/pos/pos.dto.ts
M backend/src/modules/products/product.entity.ts
M backend/src/modules/products/products.controller.ts
M backend/src/modules/products/products.dto.ts
M backend/src/modules/products/products.service.ts
M backend/src/modules/projects/entities/project.entity.ts
M backend/src/modules/projects/projects.controller.ts
M backend/src/modules/projects/projects.service.ts
M backend/src/modules/purchases/entities/purchase.entity.ts
M backend/src/modules/purchases/purchases.controller.ts
M backend/src/modules/purchases/purchases.service.ts
M backend/src/modules/reports/reports.controller.ts
N backend/src/modules/reports/reports.dto.ts
M backend/src/modules/saas/saas-defaults.ts
M backend/src/modules/saas/saas-settings.service.ts
M backend/src/modules/saas/saas.controllers.ts
N backend/src/modules/saas/saas.dto.ts
M backend/src/modules/saas/sectors.service.ts
M backend/src/modules/sales/entities/sale.entity.ts
M backend/src/modules/sales/sales.controller.ts
M backend/src/modules/sales/sales.service.ts
N backend/src/modules/sector-modules/defs/hospitality.ts
N backend/src/modules/sector-modules/defs/industry.ts
N backend/src/modules/sector-modules/defs/services.ts
N backend/src/modules/sector-modules/defs/trade.ts
N backend/src/modules/sector-modules/entities/sector-record-event.entity.ts
N backend/src/modules/sector-modules/entities/sector-record-line.entity.ts
N backend/src/modules/sector-modules/entities/sector-record.entity.ts
N backend/src/modules/sector-modules/manufacturing.service.ts
N backend/src/modules/sector-modules/sector-modules.access.ts
N backend/src/modules/sector-modules/sector-modules.billing.ts
N backend/src/modules/sector-modules/sector-modules.controller.ts
N backend/src/modules/sector-modules/sector-modules.defs.ts
N backend/src/modules/sector-modules/sector-modules.editions.ts
N backend/src/modules/sector-modules/sector-modules.links.ts
N backend/src/modules/sector-modules/sector-modules.manufacturing.ts
N backend/src/modules/sector-modules/sector-modules.maturity.ts
N backend/src/modules/sector-modules/sector-modules.module.ts
N backend/src/modules/sector-modules/sector-modules.rules.ts
N backend/src/modules/sector-modules/sector-modules.service.ts
N backend/src/modules/sector-modules/sector-modules.stock.ts
N backend/src/modules/sector-modules/sector-modules.tools.service.ts
N backend/src/modules/sector-modules/sector-modules.tools.ts
N backend/src/modules/sector-modules/sector-modules.types.ts
M backend/src/modules/suppliers/supplier.entity.ts
M backend/src/modules/suppliers/suppliers.controller.ts
M backend/src/modules/suppliers/suppliers.service.ts
M backend/src/modules/transporteur/transporteur.service.ts
M backend/src/modules/transporteurs/transporteurs.service.ts
M backend/src/modules/users/users.controller.ts
M backend/src/modules/users/users.dto.ts
N backend/test/e2e/exceptions-validation.e2e.js
N backend/test/e2e/flows.e2e.js
N backend/test/e2e/ia-routes.e2e.js
N backend/test/e2e/integrity.e2e.js
N backend/test/e2e/isolation-matrix.e2e.js
N backend/test/e2e/matrix-vocab.js
M backend/test/e2e/modules.e2e.js
M backend/test/e2e/saas.e2e.js
N backend/test/e2e/sector-rules.e2e.js
N backend/test/e2e/sector.e2e.js
N backend/test/e2e/stats-sql.e2e.js
M backend/test/e2e/team-invitations.e2e.js
N backend/test/e2e/validation-matrix.e2e.js
N backend/test/unit/integrity-pagination.spec.ts
N backend/test/unit/phase3-dtos.spec.ts
M backend/test/unit/saas.spec.ts
N backend/test/unit/sector-helpers.ts
N backend/test/unit/sector-modules-billing.spec.ts
N backend/test/unit/sector-modules-editions.spec.ts
N backend/test/unit/sector-modules-manufacturing.spec.ts
N backend/test/unit/sector-modules-maturity.spec.ts
N backend/test/unit/sector-modules-phase1.spec.ts
N backend/test/unit/sector-modules-phase2.spec.ts
N backend/test/unit/sector-modules-phase5.spec.ts
N backend/test/unit/sector-modules-rules.spec.ts
N backend/test/unit/sector-modules-stock.spec.ts
N backend/test/unit/sector-modules-tools.spec.ts
N backend/test/unit/sector-modules.spec.ts
N docs/AUDIT-INVENTAIRE.md
N docs/AUDIT-PHASE1-RAPPORT.md
N docs/BILAN-PHASES-2-A-8.md
N docs/CATALOGUE-SECTEURS.md
N docs/INTEGRATION-STOCK-COMPTA.md
M docs/MISE-EN-PRODUCTION.md
N docs/PERFORMANCE.md
N docs/PHASE4-MODULES-SECTEURS.md
M docs/RLS.md
N docs/SECTEURS.md
N docs/SECURITE-VALIDATION.md
M frontend/app/(site)/site.css
M frontend/app/auth/register/page.tsx
M frontend/app/dashboard/accounting/AccountingApp.tsx
M frontend/app/dashboard/ai/AiApp.tsx
M frontend/app/dashboard/clients/page.tsx
M frontend/app/dashboard/documents/DocumentsList.tsx
M frontend/app/dashboard/hr/page.tsx
M frontend/app/dashboard/layout.tsx
M frontend/app/dashboard/orders/page.tsx
M frontend/app/dashboard/page.tsx
M frontend/app/dashboard/products/page.tsx
M frontend/app/dashboard/purchases/page.tsx
M frontend/app/dashboard/sales/page.tsx
N frontend/app/dashboard/sector/[module]/page.tsx
N frontend/app/dashboard/sector/page.tsx
M frontend/app/dashboard/settings/page.tsx
M frontend/app/dashboard/suppliers/page.tsx
M frontend/app/globals.css
M frontend/app/layout.tsx
M frontend/components/Sidebar.tsx
M frontend/components/auth/AuthShell.tsx
N frontend/components/auth/EditionPicker.tsx
M frontend/components/auth/authStyles.ts
M frontend/components/erp/DocumentEditor.tsx
N frontend/components/erp/SectorDashboard.tsx
N frontend/components/erp/SectorGlance.tsx
N frontend/components/erp/SectorLinkPicker.tsx
N frontend/components/erp/SectorManufacturing.tsx
M frontend/components/erp/kit.tsx
M frontend/components/home/HomePage.tsx
M frontend/components/home/homeTexts.ts
M frontend/components/site/CatalogBlocks.tsx
N frontend/components/site/EditionLogo.tsx
N frontend/components/site/EditionsBlock.tsx
M frontend/components/site/SectorIcon.tsx
M frontend/components/site/SiteBlocks.tsx
N frontend/components/site/edition-logo.css
M frontend/content/site/pages/contact.en.json
M frontend/content/site/pages/contact.es.json
M frontend/content/site/pages/contact.fr.json
M frontend/content/site/pages/products.en.json
M frontend/content/site/pages/products.es.json
M frontend/content/site/pages/products.fr.json
M frontend/e2e/README.md
N frontend/e2e/fixtures.ts
M frontend/e2e/helpers.ts
N frontend/e2e/inscription-edition.spec.ts
N frontend/e2e/modules/achats-statut.spec.ts
N frontend/e2e/modules/affichage.spec.ts
N frontend/e2e/modules/caisse.spec.ts
N frontend/e2e/modules/clients.spec.ts
N frontend/e2e/modules/devis-facture-reglement.spec.ts
N frontend/e2e/modules/produits.spec.ts
N frontend/e2e/modules/rh.spec.ts
N frontend/e2e/modules/secteur.spec.ts
M frontend/e2e/parcours-facture.spec.ts
M frontend/e2e/session-cookie.spec.ts
N frontend/lib/aiRecommendations.ts
M frontend/lib/catalog.ts
N frontend/lib/editionModules.ts
N frontend/lib/editions.ts
N frontend/lib/scrollShadow.ts
N frontend/lib/sectorModules.ts
M frontend/playwright.config.ts
N frontend/postcss.config.js
N frontend/public/images/editions/agrifood.svg
N frontend/public/images/editions/automotive.svg
N frontend/public/images/editions/beauty.svg
N frontend/public/images/editions/commerce.svg
N frontend/public/images/editions/construction.svg
N frontend/public/images/editions/ecommerce.svg
N frontend/public/images/editions/education.svg
N frontend/public/images/editions/energy.svg
N frontend/public/images/editions/healthcare.svg
N frontend/public/images/editions/hospitality.svg
N frontend/public/images/editions/logistics.svg
N frontend/public/images/editions/manufacturing.svg
N frontend/public/images/editions/nonprofit.svg
N frontend/public/images/editions/other.svg
N frontend/public/images/editions/realestate.svg
N frontend/public/images/editions/restaurant.svg
N frontend/public/images/editions/services.svg
N frontend/public/images/editions/textile.svg
N frontend/public/images/editions/wholesale.svg
N frontend/tailwind.config.js
N frontend/tests/ai-recommendations.test.ts
N frontend/tests/editions.test.ts
```
