# Performance — phase 7

Ce document dit ce qui a été mesuré, ce qui a été changé, ce que cela a rapporté **et ce qui reste lent**. Les chiffres viennent de
mesures réelles faites avec les scripts du dépôt (`backend/scripts/perf/`), rejouables à l'identique (section 9). Rien n'a été
mesuré sur une base de production.

## 1. En bref

| | Avant | Après |
|---|---|---|
| Statistiques ventes / commandes / factures (société de 150 000 ventes) | 1 s · 0,2 s · 0,4 s (toutes les lignes chargées en mémoire) | 0,06–0,07 s · 0,02 s · 0,02–0,03 s (**×10 à ×15**, calculées par la base) |
| Assistant IA, côté serveur (alertes, comparaison, prévisions, export) | 0,7 à 1,3 s | 0,02 à 0,06 s (**×15 à ×60**) |
| Listes paginées de 50 lignes (Ventes, Clients, Produits…) | 33 à 169 ms | 12 à 53 ms (×1,2 à ×4 selon la liste) |
| Total du jour de la caisse | 54 ms | 4 ms (×13) |
| Calcul des recommandations de stock de la page « Assistant IA » (code du navigateur, mesuré sous Node) | 6,9 s (19 600 produits × 150 000 ventes) | 0,04 s (résultat identique, vérifié) |
| **Listes complètes** (`GET /sales` sans paramètre : 150 000 lignes, 48 Mo) | 1,9 à 2,8 s | **inchangé** (1,9 à 2,8 s) |
| **Page Tableau de bord / page Assistant IA** (7 et 12 listes complètes, 114 et 124 Mo) | 3,9 s / 4,5 s | **inchangé** (3,9 à 5,4 s) |

Ce qui est fait : 21 index (migration additive et réversible), les statistiques ventes / commandes / factures et les calculs de l'assistant IA déplacés dans la base,
1 calcul du navigateur corrigé, 2 listes (clients, fournisseurs) qui ne calculent plus les totaux de toute la société pour afficher 50 lignes.
Ce qui n'est **pas** fait : les écrans qui chargent encore des listes complètes (section 7). Je ne déclare donc pas la phase 7 terminée
au sens « toutes les pages sont rapides sur de gros volumes » : elle l'est pour le serveur, pas pour ces écrans.

## 2. Jeu de données de mesure

Base **jetable** `inovexa_perf` (jamais une base réelle), 58 comptes société, 5,6 millions de lignes, 1,1 Go, créée par
`backend/scripts/perf/seed-perf.js` (31 s). Deux sociétés sont mesurées ; les 38 autres servent de « bruit », car les anciennes tables
n'avaient aucun index sur le propriétaire : le coût d'une liste dépend alors de la taille de la table entière, pas de celle de la société.

| Table | Lignes (toutes sociétés) | Société « grande » | Société « moyenne » |
|---|--:|--:|--:|
| Ventes | 738 180 | 150 000 | 15 000 |
| Écritures comptables (lignes) | 1 470 018 | 300 000 | 30 000 |
| Mouvements de stock | 735 010 | 150 000 | 15 000 |
| Lignes de documents | 923 467 | 180 000 | 18 000 |
| Documents | 330 431 | 60 000 | 6 000 |
| Règlements | 209 387 | 40 000 | 4 000 |
| Achats | 199 178 | 40 000 | 4 000 |
| Dépenses · factures historiques · commandes | ≈ 150 000 chacune | 30 000 chacune | 3 000 |
| Clients · produits | — | 20 000 chacun | 2 000 chacun |

## 3. Méthode et limites des mesures

- Outil : `backend/scripts/perf/measure-perf.js` — **61 appels** (12 listes complètes, 8 listes paginées, 3 recherches, 2 périodes, 7 statistiques,
  7 rapports, 5 appels IA, 5 comptables, 4 documents, 5 stock, tableau de bord métier, recherche globale, caisse) plus deux « pages »
  qui lancent leurs listes en parallèle comme le navigateur (tableau de bord : 7 listes ; Assistant IA : 12 listes).
- Pour chaque appel : 1 passe de chauffe non comptée, puis 3 mesures, on garde la **médiane**. Appels séquentiels, session authentifiée,
  sécurité par société (RLS) **activée**, rôle de base de données ordinaire (`rls_app`).
- Machine : bac à sable à **2 cœurs**, PostgreSQL 16 avec ses réglages par défaut (`shared_buffers` 128 Mo). Le programme de mesure
  tourne sur la même machine que l'API et la base : **le bruit de mesure est de l'ordre de ±40 %** (même code, même base : `GET /sales`
  a pris entre 1,9 et 2,8 s selon les passages). Je ne revendique donc que les écarts bien supérieurs à ce bruit.
- Pas de test de charge (plusieurs utilisateurs en même temps) : un seul client à la fois. Pas de mesure sur le matériel de production.
- Mesures conservées : une série « avant », deux séries « après » complètes (`final-a`, `final-b`), plus un test A/B/A/B pour isoler l'effet des index (section 5).

## 4. Résultats (société « grande » : 150 000 ventes ; moyenne entre les deux séries « après »)

Temps de réponse en millisecondes ; « après » = les deux séries.

**Listes paginées de 50 lignes** (celles des écrans qui utilisent la pagination, et de l'API pour les intégrations)

| Appel | Avant | Après | Gain |
|---|--:|--:|--:|
| `/sales?limit=50` | 169 | 38 / 53 | ×3,7 |
| `/purchases?limit=50` | 49 | 22 / 20 | ×2,3 |
| `/products?limit=50` | 33 | 17 / 12 | ×2,4 |
| `/clients?limit=50` | 160 | 62 / 90 | ×2,1 |
| `/orders?limit=50` | 37 | 13 / 23 | ×2,1 |
| `/suppliers?limit=50` | 39 | 28 / 35 | ×1,2 |
| `/sales?limit=50&search=Client 12` | 208 | 107 / 151 | ×1,6 |
| `/clients?limit=50&search=Client 77` | 158 | 72 / 117 | ×1,7 |
| `/sales?period=month` | 128 | 83 / 120 | ×1,3 |
| `/pos/today` (total du jour de la caisse) | 54 | 5 / 3 | ×13 |
| `/sector/dashboard` | 231 | 183 / 156 | ×1,4 |

**Statistiques calculées par la base** (avant : toutes les lignes chargées dans Node pour être additionnées)

| Appel | Avant | Après | Gain |
|---|--:|--:|--:|
| `/sales/stats` | 992 | 58 / 72 | ×15 |
| `/orders/stats` | 195 | 15 / 25 | ×10 |
| `/invoices/stats` | 359 | 19 / 34 | ×14 |
| `/ia/alerts` | 720 | 24 / 24 | ×30 |
| `/ia/stats/compare` | 1 252 | 22 / 20 | ×60 |
| `/ia/predictions` | 979 | 28 / 39 | ×29 |
| `/ia/forecast` | 916 | 60 / 59 | ×15 |
| `/ia/export/analytics` | 1 129 | 59 / 54 | ×20 |

Société « moyenne » (15 000 ventes) : mêmes tendances, avec des gains de ×2 à ×15 sur ces appels (par exemple `/sales/stats` 138 → 13 / 8 ms,
`/sales?limit=50` 87 → 9 / 7 ms, `/ia/alerts` 76 → 10 / 6 ms).

**Appels dont le temps n'a pas changé** : toutes les listes complètes, les rapports, la comptabilité (balance, résultat, TVA,
contrôle stock/compta, journal), les documents, le stock, la recherche globale. Dans les tableaux comparatifs complets
(`node scripts/perf/measure-perf.js compare avant.json apres.json`), certains de ces appels apparaissent à ×0,6–×0,8 : c'est la
dérive de la machine entre deux séries (le test de la section 5 le montre), pas une régression.

## 5. Quelle part vient des index, quelle part des calculs en base ?

Les index n'aident que les requêtes qui filtrent par société **et** limitent le nombre de lignes lues. Test A/B/A/B : les mêmes appels
sont mesurés (médiane de 5, index présents puis absents, deux fois chacun, en alternant pour annuler la dérive de la machine ;
les index sont retirés/recréés par `migration:revert` / `migration:run`).

| Appel | Index absents (ms) | Index présents (ms) | Effet |
|---|--:|--:|---|
| `/sales?limit=50` | 167 / 177 | 36 / 33 | **×5** |
| `/clients?limit=50` | 122 / 134 | 64 / 64 | **×2** |
| `/sales?limit=50&search=Client 12` | 184 / 194 | 109 / 100 | ×1,8 |
| `/ia/alerts` (calcul déjà en base) | 36 / 43 | 28 / 25 | ×1,5 |
| `/sales` (liste complète) | 2 796 / 2 275 | 1 887 / 2 363 | aucun effet mesurable |
| `/purchases` (liste complète) | 1 006 / 1 064 | 1 255 / 891 | aucun effet mesurable |
| `/invoices` (liste complète) | 672 / 761 | 833 / 581 | aucun effet mesurable |
| `/reports/sales` | 1 918 / 1 956 | 2 006 / 1 787 | aucun effet mesurable |
| `/accounting/trial-balance` | 296 / 312 | 312 / 297 | aucun effet (non concernée) |

Conclusion : les index accélèrent les écrans paginés et les recherches (×2 à ×5), **sans ralentir** les listes complètes (le plan de la base est même plus court :
208 ms contre 330 ms pour la requête seule, voir §6) ; le gros du gain sur les statistiques et l'IA (×10 à ×60) vient du fait que la base
additionne au lieu de renvoyer 150 000 lignes à Node.

## 6. Plans d'exécution (EXPLAIN) avant / après, société « grande »

`node scripts/perf/measure-perf.js explain` (rôle ordinaire, RLS actif) :

| Requête | Avant | Après |
|---|---|---|
| Ventes : page de 50 | Seq Scan de toute la table + tri — 77 ms, 11 300 pages lues | **Index Scan Backward** `IDX_sales_user_date` — 0,2 ms, 8 pages |
| Ventes : total de la page | Seq Scan — 73 ms | **Index Only Scan** — 37 ms |
| Ventes : recherche | Seq Scan + tri — 69 ms, 11 300 pages | lecture par l'index + tri — 43 ms, 2 500 pages |
| Ventes : liste complète | Seq Scan + tri sur disque — 185 ms | Bitmap Heap Scan + tri sur disque — 203 ms (en pratique 208 contre 330 ms mesurés côte à côte) |
| Clients : page de 50 | Seq Scan + tri — 31 ms | **Index Scan Backward** — 0,12 ms |
| Produits actifs : page de 50 | Seq Scan + tri — 29 ms | **Index Scan Backward** — 0,24 ms |
| Dépenses : liste | Seq Scan + tri — 36 ms | Bitmap Heap Scan + tri — 28 ms |
| Expéditions : liste d'un client | Seq Scan — 30 ms | Seq Scan — 76 ms (même plan : cette table n'a pas de colonne société, elle est filtrée par client ; l'écart est un effet de cache, voir §7) |

## 7. Ce qui reste lent, et pourquoi (limites connues)

1. **Les listes complètes.** `GET /sales` sans paramètre renvoie les 150 000 lignes (48 Mo décompressés, 2 à 3 s). Le temps est presque
   entièrement du travail de Node (instanciation des entités puis sérialisation JSON) : la requête SQL elle-même prend 0,2 s. Aucun index n'y change rien.
2. **Les écrans qui chargent ces listes.** Le tableau de bord charge 7 listes complètes (114 Mo décompressés pour la grande société, ≈ 4 s) et la page
   Assistant IA 12 (124 Mo, ≈ 4,5 s) ; sur la société « moyenne » (15 000 ventes), 0,4 à 0,6 s. La plupart des écrans de liste n'utilisent pas la pagination
   que l'API offre (`limit`, `offset`, `search`, plafond 200 lignes). **Corriger cela = réécrire ces écrans** (totaux, filtres et tris faits
   aujourd'hui dans le navigateur sur la liste entière) avec le risque de changer ce qu'ils affichent : je ne l'ai pas fait sans accord.
   Étape suivante recommandée : écrans de liste → API paginée ; tableau de bord et Assistant IA → les points de statistiques serveur de §4.
3. `GET /reports/sales` renvoie toute la liste ; `GET /expenses`, `/invoices`, `/orders` aussi (non paginés par défaut, pour ne rien casser).
4. La liste des expéditions n'a pas de colonne société : elle n'est pas indexée par société (la requête passe par les clients de la société).
5. `/ia/alerts` compte aussi les produits archivés (comportement antérieur conservé, non lié à cette phase).
6. Pas de test de charge, pas de mesure sur le matériel de production, base de mesure sans réglage (`shared_buffers`, `work_mem`) : à refaire sur
   un environnement qui ressemble à la production avant de s'engager sur des temps.

## 8. Ce qui a été modifié

Migration `1797390100000-PerformanceIndexes` (additive, `CREATE INDEX IF NOT EXISTS`, réversible ; les mêmes index sont déclarés sur les entités,
ce que la CI vérifie) — 21 index, 81 Mo pour ce jeu de données :

| Table | Index |
|---|---|
| ventes, achats | `(userId, createdAt, id)` · `(userId, productId)` · `(posSessionId)` partiel |
| commandes | `(userId, createdAt, id)` · `(userId, clientId)` · `(userId, productId)` |
| factures historiques | `(userId, createdAt, id)` · `(userId, clientId)` |
| produits | `(userId, createdAt, id)` · `(userId, categoryId)` |
| clients, fournisseurs, employés, projets | `(userId, createdAt, id)` |
| dépenses | `(userId, date, id)` |
| catégories | `(userId)` |
| objectifs | `(userId, endDate, id)` |
| lignes d'écritures | `(userId, partyType, partyId)` partiel |

Code : `sales.service.ts`, `orders.service.ts`, `invoices.service.ts` (`getStats` : une requête d'agrégats) ; `ia.service.ts` (alertes, comparaison, prévisions,
export, mois manquants : sommes par mois faites par la base) ; `clients.service.ts`, `suppliers.service.ts` (totaux calculés seulement pour les 50 lignes affichées) ;
`frontend/lib/aiRecommendations.ts` + `AiApp.tsx` (une seule passe sur les ventes au lieu d'une par produit).

**Comportement** : mêmes formats de réponse, mêmes valeurs. Deux nuances à connaître :
- les sommes sont faites par la base en décimal exact (avant : additions de nombres flottants dans Node) ; les résultats s'accordent au centime avec l'ancien calcul sur tous les cas du test `stats-sql.e2e.js` ;
- le découpage par mois de l'IA se fait sur la date enregistrée. Il est identique à l'ancien quand le serveur tourne en UTC (cas des conteneurs) ; sur un serveur réglé sur un autre fuseau, une vente saisie dans les premières heures du 1ᵉʳ du mois peut être rattachée au mois précédent.

**Tests ajoutés** : `backend/test/e2e/stats-sql.e2e.js` (24 contrôles : ancien calcul recomposé à partir des listes = nouvelles statistiques, cas limites de calendrier, société vide,
totaux de page = totaux de liste complète, isolation entre sociétés) ; `frontend/tests/ai-recommendations.test.ts` (7 tests : équivalence avec l'ancien code recopié mot pour mot, y compris 1 000 jeux aléatoires, et borne de temps).

## 9. Mise en production et retour arrière

- La migration s'applique avec les autres (`npm run migration:run:prod`). Elle a pris ≈ 2 s sur la base de mesure (5,6 millions de lignes). `CREATE INDEX` ordinaire bloque les **écritures**
  de la table pendant la création : négligeable ici, mais sur de très grosses tables d'une base réelle, créer les index à la main en `CREATE INDEX CONCURRENTLY IF NOT EXISTS …`
  (même nom, mêmes colonnes ; voir l'en-tête de la migration) avant de lancer la migration, qui constatera qu'ils existent et ne fera rien. Vérifier ensuite qu'aucun n'est resté invalide
  (`SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;` doit ne rien renvoyer) : un index créé en « concurrently » puis interrompu doit être supprimé et recréé.
- Retour arrière : `npm run migration:revert` supprime les 21 index sans toucher aux données (vérifié : 738 180 ventes et 1 470 018 lignes d'écriture avant et après, aller-retour sur la base de mesure ; et à vide sur une base neuve, CI : « schéma déjà à jour »).
- Rien n'a été appliqué ni déployé en production par cette phase : la migration est livrée, c'est vous qui la lancez.

## 10. Rejouer les mesures (base jetable uniquement)

```bash
# 1. base jetable avec les migrations, API (RLS actif) sur le port 4110, puis les deux sociétés mesurées
BASE=http://127.0.0.1:4110 node backend/scripts/perf/measure-perf.js setup
# 2. données (refuse toute URL qui contient « prod »)
PERF_DB_URL=postgres://postgres@127.0.0.1:5433/inovexa_perf PERF_BIG_USER=<id grande> PERF_SMALL_USER=<id moyenne> node backend/scripts/perf/seed-perf.js
# 3. mesure, comparaison, plans d'exécution
BASE=http://127.0.0.1:4110 node backend/scripts/perf/measure-perf.js run --label apres --out apres.json
node backend/scripts/perf/measure-perf.js compare avant.json apres.json
PERF_DB_URL=postgres://rls_app:rls_app@127.0.0.1:5433/inovexa_perf PERF_BIG_USER=<id grande> node backend/scripts/perf/measure-perf.js explain
```

PowerShell : `$env:BASE="http://127.0.0.1:4110"; node backend\scripts\perf\measure-perf.js setup` (même principe pour les autres variables).
Pour une comparaison « avant », réappliquer l'état précédent du code et de la base ; ne pas comparer deux séries prises à des moments différents sans
test A/B (la machine dérive de ±40 %).
