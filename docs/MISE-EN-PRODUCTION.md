# Mise en production : environnements, variables, migrations, retour arrière

Ce document complète [OPERATIONS.md](OPERATIONS.md) (Docker, sauvegardes, secrets) et [SAAS-API.md](SAAS-API.md) (routes).
Adresse officielle du site : **https://www.inovexa-erp.com** (avec « www »). Le site est hébergé sur Vercel, l'API sur
Render, la base sur PostgreSQL. **Inovexa ERP est gratuit et 100 % en ligne** : aucun prestataire de paiement, aucune clé de
paiement, aucune notification de paiement à recevoir.

## 1. Quatre environnements, jamais mélangés

| Environnement | API | Base | Emails |
|---|---|---|---|
| Développement (poste) | `localhost:3001` | base locale | aucun (liens et codes écrits dans la console) |
| Tests automatisés | lancée par `test/e2e/run.sh` | base jetable créée puis supprimée | faux serveur SMTP local (`fakes.js`) |
| **Recette (staging)** | un service Render **séparé**, avec sa propre adresse publique | une base PostgreSQL **séparée** | boîte de test |
| Production | service Render de production | base de production | SMTP du domaine officiel |

Règles : jamais d'identifiant de production dans un test ; une base de recette ne contient pas de données de clients réels ;
les secrets (`JWT_SECRET`, SMTP) sont différents d'un environnement à l'autre.

## 2. Variables d'environnement

### 2.1 API (Render) — production et recette, avec des valeurs différentes

| Variable | Obligatoire | Rôle |
|---|---|---|
| `NODE_ENV=production` | oui | Sans elle : schéma synchronisé automatiquement, Swagger public, clé de session de développement. |
| `DATABASE_URL` | oui | Base PostgreSQL de CET environnement. `DB_SSL=true` si l'hébergeur l'impose. |
| `JWT_SECRET` | oui | 48 octets aléatoires au moins (`openssl rand -base64 48`). Différente par environnement. La changer déconnecte tout le monde. |
| `FRONTEND_URL` | oui | `https://www.inovexa-erp.com` en production (liens des emails — code, mot de passe oublié, **invitations d'équipe** —, CORS). `FRONTEND_URLS` pour d'autres origines (ex. `https://inovexa-erp.com`). |
| `API_PUBLIC_URL` | recommandé | Adresse publique https de l'API (ex. `https://api.inovexa-erp.com`). Sur Render, `RENDER_EXTERNAL_URL` sert à défaut. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | oui | Codes de vérification, mot de passe oublié, invitations d'équipe, alertes de sécurité, avis de suspension. En production, sans SMTP, une invitation d'équipe est refusée (503 `MAIL_NOT_CONFIGURED`) et le code de vérification n'est pas demandé. `SMTP_FROM` : une adresse du domaine officiel (SPF / DKIM / DMARC configurés chez le fournisseur). |
| `GOOGLE_CLIENT_ID` | non | Connexion Google. |
| `TRUST_PROXY` | non | Nombre de relais devant l'API (1 par défaut ; 2 derrière un CDN en plus). |
| `AUTH_REGISTER_LIMIT`, `AUTH_REGISTER_WINDOW_SECONDS` | non | Limite d'inscription par adresse IP : 20 par tranche de 600 secondes (10 minutes) sans réglage. À relever pour un atelier ou une formation dont tous les participants passent par la même adresse (limite de 1 à 1000, tranche de 10 à 86400 secondes). Valeur absente ou invalide : valeur par défaut. |
| `JWT_EXPIRES_IN`, `CONTACT_EMAIL`, `POS_REQUIRE_SESSION`, `ENABLE_SWAGGER`, `DB_MIGRATIONS_RUN` | non | Voir `.env.example`. |
| `BACKUP_PASSPHRASE`, `BACKUP_S3_URI`, `BACKUP_S3_ENDPOINT` | recommandé | Sauvegardes chiffrées hors serveur (OPERATIONS.md § 3). |

Les anciennes variables de paiement (`PADDLE_*`, `FLOUCI_*`, `ONLINE_PAYMENT_PROVIDER`) et `SAAS_SWEEP` ne sont plus lues :
retirez-les de Render.

### 2.2 Site (Vercel)

| Variable | Rôle |
|---|---|
| `NEXT_PUBLIC_API_URL` | Adresse publique de l'API de CET environnement. |
| `NEXT_PUBLIC_SITE_URL` | `https://www.inovexa-erp.com` (liens canoniques, hreflang, sitemap, données structurées, redirection de l'hôte jumeau). C'est aussi la valeur par défaut du code ; variable lue **au build** : la modifier demande un nouveau déploiement. |
| `SITE_HOST_REDIRECT` | Facultatif, lu **au build**. `off` désactive la redirection `inovexa-erp.com` → `www.inovexa-erp.com` faite par l'application (à utiliser si l'hébergeur la fait déjà ou la fait dans l'autre sens). |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Facultatif, lu **au build** : identifiant de mesure Google Analytics 4 (`G-…`). Absent = mesure d'audience désactivée (aucun bandeau, aucun script). Présent = bandeau de consentement sur les pages publiques ; rien ne part vers Google avant « Accepter ». Détail : `docs/ANALYTICS.md`. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `AI_RATE_LIMIT` | Assistant IA (clé **secrète**, côté serveur Vercel uniquement). |
| `NEXT_PUBLIC_DEMO_VIDEO_BASE` | Facultatif : adresse d'hébergement des vidéos de démonstration. Il suffit d'y mettre les trois fichiers `inovexa-demo-fr.mp4`, `inovexa-demo-en.mp4` et `inovexa-demo-es.mp4` (ni sous-titres, ni affiche). |

Le domaine `www.inovexa-erp.com` est le domaine principal du projet Vercel ; `inovexa-erp.com` (sans www) redirige vers lui.
Depuis la v15, l'application fait elle-même cette redirection (301, chemin et paramètres conservés, **production seulement**) : avant, les deux
adresses répondaient 200 avec le même contenu et Google voyait deux copies du site. **Les deux réglages doivent désigner le même hôte**
(sinon : boucle de redirections). Vérification après déploiement (PowerShell) :

```powershell
curl.exe -sI https://inovexa-erp.com/products
curl.exe -sI https://www.inovexa-erp.com/products
```

Le premier doit répondre `301` avec `Location: https://www.inovexa-erp.com/products` ; le second `200`. Si l'hébergeur redirige déjà dans l'autre
sens (www → sans www), renseignez `NEXT_PUBLIC_SITE_URL=https://inovexa-erp.com` (même build) ou posez `SITE_HOST_REDIRECT=off`. Détails, adresses par
langue (`/`, `/en`, `/es`) et contrôles SEO : `docs/SEO.md`.
L'adresse `*.vercel.app` n'est communiquée à aucun client. Les anciennes adresses `/pricing`, `/subscription`,
`/dashboard/billing`, `/admin/plans` et `/admin/payments` redirigent d'elles-mêmes (`frontend/next.config.js`).

## 3. Disponibilité et surveillance

1. **Contrôle de santé** : `GET /health` répond 200 quand l'API ET la base répondent, 503 sinon (sans session, aucune donnée
   de client). Il sert au `HEALTHCHECK` de `Dockerfile.backend` ; déclarez-le aussi comme « Health Check Path » sur Render.
2. **L'API ne devrait pas dormir.** Un service Render gratuit s'endort après 15 minutes sans trafic et met 30 à 60 secondes à
   se réveiller : la première personne qui se connecte attend. En production, préférez une instance **toujours allumée**
   (Render « Starter » ou plus).
3. **Surveillance** : un moniteur externe sur `GET /health` (alerte si indisponible) ; au démarrage, l'API écrit dans ses
   journaux le rapport de sécurité de sa configuration (aussi dans Administration › Réglages › Sécurité du serveur).

## 4. Recette fonctionnelle (avant chaque mise en production)

Sur le site de recette :
1. S'inscrire (email, puis Google si configuré), saisir le code reçu par email : l'ERP s'ouvre, **gratuit, sans échéance**.
2. Ouvrir « Modules et secteur » : changer de secteur, ouvrir et fermer des modules ; vérifier qu'un module fermé refuse
   l'écriture.
3. Équipe : inviter une adresse de test, ouvrir le lien reçu, créer le compte ; vérifier qu'un commercial ne peut pas
   enregistrer un règlement sans le droit `documents:pay`.
4. Administration : suspendre puis réactiver le compte de test ; le client suspendu arrive sur « Mon compte ».
5. Une page de chaque module, les factures (PDF), la caisse.

## 5. Migrations : plan et retour arrière

Les migrations s'appliquent **au démarrage de l'API** (sauf `DB_MIGRATIONS_RUN=false`). Elles sont purement additives
(nouvelles tables, colonnes facultatives, index) ; aucune donnée existante n'est modifiée :

| Migration | Contenu |
|---|---|
| `1796000000000-PaddleBilling` | Historique : tables `paddle_subscriptions`, `payment_webhook_events` et colonnes de l'ancien paiement. Conservées mais **plus lues** : l'ERP est gratuit. |
| `1796100000000-TeamInvitations` | Table `team_invitations` (invitations d'équipe par lien à usage unique). |
| `1797342737570-SectorModules` | Table `sector_records` (fiches des modules métier des éditions sectorielles), sécurité par société (RLS forcée). |
| `1797344162546-SectorModulesTrail` | Table `sector_record_events` (historique : qui a créé, modifié, archivé), RLS ; colonnes `archivedAt` et `archivedBy`. |
| `1797344904126-SectorModulesLinks` | Colonnes `clientId`, `supplierId`, `productId`, `employeeId`, `parentId` (liens vers les fiches du cœur) et un index. |
| `1797345618921-SectorModulesInvoice` | Colonne `documentId` (facture brouillon créée depuis un module). |
| `1797346244696-SectorModulesManufacturing` | Table `sector_record_lines` (lignes de fabrication, RLS) et colonne `stockPostedAt`. |
| `1797390000000-ProductsArchive` | Colonne `products."isActive"`, `NOT NULL DEFAULT true` : tous les produits existants restent actifs. |
| `1797390100000-PerformanceIndexes` | 21 index (ventes, achats, commandes, factures, produits, clients…), `CREATE INDEX IF NOT EXISTS`, idempotente. ≈ 2 s sur 5,6 millions de lignes ; bloque les écritures de chaque table pendant sa construction (voir § 8.1). |

Le passage à l'ERP gratuit ne demande **aucune migration** : les anciennes tables et colonnes du paiement restent en place,
le code ne les lit plus, et les comptes encore marqués « essai » ou « essai expiré » sont lus comme actifs.

Avant : sauvegarde complète vérifiée (`npm run backup`, puis `npm run restore:check` sur une base jetable). Vérification
préalable : appliquer les migrations sur une **copie** de la base de production (`pg_dump | psql` vers une base jetable), puis
`npm run migration:generate -- CiCheck` doit répondre « déjà à jour ».
Retour arrière : redéployer la version précédente de l'API **suffit** (les tables, colonnes et index ajoutés sont ignorés par
l'ancien code ; `products."isActive"` a une valeur par défaut). Pour retirer le schéma ajouté : `npm run migration:revert` une
fois par migration, dans l'ordre inverse. **Attention, certains retours détruisent des données saisies depuis** :
`SectorModules*` supprime les tables des modules métier **et leurs fiches** (fiches, historique, lignes de fabrication, liens),
`ProductsArchive` supprime l'information « produit archivé », `TeamInvitations` supprime les invitations en attente.
`PerformanceIndexes` ne supprime que des index. Aucun compte ni aucune donnée de gestion du cœur n'est touché. En production,
ne lancez pas `migration:revert` sans sauvegarde vérifiée et sans besoin réel : redéployer l'API précédente suffit.
Essais faits (bases jetables et copie de la base de développement, jamais la production) : `docs/BILAN-PHASES-2-A-8.md` § 5.

## 6. Ordre de déploiement et retour arrière

Version v6 (phases 2 à 8) : dérouler d'abord la checklist détaillée du § 8.

1. Sauvegarde vérifiée de la base de production ; noter le commit actuellement en production.
2. Recette : déployer la branche, dérouler le § 4.
3. Production : vérifier les variables du § 2, déployer l'**API** (les migrations s'appliquent), contrôler `GET /health` et
   le rapport de sécurité du démarrage, puis déployer le **site**.
4. Contrôles : connexion, une page de chaque module, « Mon compte », administration › Réglages.
   **Depuis la v10 (tableau de bord unique) : déployer l'API avant le site** — le site appelle deux nouvelles routes, `GET /home/overview` et `GET /home/activity` (aucune migration, aucune variable). Voir le § 9.
Retour arrière : redéployer le commit noté à l'étape 1 sur Render puis sur Vercel (les deux gardent l'historique des
déploiements) ; la base n'a pas besoin d'être restaurée. Restauration de la base seulement en cas de corruption de données.

## 7. Sauvegardes et reprise après incident

Voir OPERATIONS.md § 3 : sauvegarde quotidienne chiffrée hors serveur (workflow `backup.yml`), essai de restauration régulier
(`npm run restore:check`). Objectif conseillé : perte maximale d'un jour de données, remise en service en moins de quatre
heures (nouvelle base restaurée + redéploiement de l'API avec `DATABASE_URL` mise à jour). Les secrets (variables Render et
Vercel, SMTP) se conservent dans un gestionnaire de mots de passe, jamais dans le dépôt.

## 8. Checklist de mise en production — phases 2 à 8 (v6)

À dérouler **dans l'ordre**, d'abord sur la recette, puis sur la production. Chaque case est une action humaine : l'assistant n'a rien
appliqué, committé ni déployé, et **toute migration en production demande l'autorisation écrite du propriétaire du projet**.
Les chiffres attendus des tests sont dans `docs/BILAN-PHASES-2-A-8.md` § 6.

### 8.1 Avant de toucher à la production

- [ ] Autorisation écrite pour appliquer les migrations en production (qui, quand, quelle fenêtre de maintenance).
- [ ] Sauvegarde complète (`npm run backup`) puis essai de restauration sur une base jetable (`npm run restore:check`). Noter le commit actuellement en production.
- [ ] État des migrations : `SELECT name FROM schema_migrations ORDER BY id;` — les cinq `SectorModules*` sont-elles déjà appliquées ? Seules les migrations manquantes s'appliqueront (jusqu'à 7).
- [ ] Taille des tables : `SELECT relname, n_live_tup FROM pg_stat_user_tables ORDER BY n_live_tup DESC LIMIT 10;`. Si `sales`, `purchases`, `orders`, `invoices`, `products` ou `clients` dépassent quelques millions de lignes, **créer les 21 index avant** avec `CREATE INDEX CONCURRENTLY IF NOT EXISTS` (mêmes noms et mêmes colonnes que le tableau `INDEXES` de la migration `1797390100000-PerformanceIndexes`), puis vérifier qu'aucun n'est resté invalide : `SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;` ne doit rien renvoyer.
- [ ] Rôle de la base de l'API : ni superutilisateur ni `BYPASSRLS`, sinon la sécurité par société ne protège rien. `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;` doit répondre `f | f` (l'API le signale aussi au démarrage).

### 8.2 Essai sur une copie de la production

- [ ] `pg_dump` de la production, restauré dans une base jetable ; `DATABASE_URL=<copie> npm run migration:run:prod` ; noter la durée.
- [ ] `npm run migration:generate -- CiCheck` → « Le schéma est déjà à jour ».
- [ ] Comptes avant / après : même nombre de lignes dans chaque table existante ; `SELECT count(*) FILTER (WHERE "isActive"), count(*) FROM products;` renvoie deux nombres égaux.
- [ ] `npm run migration:revert` ×2 puis `npm run migration:run` ×2 (`ProductsArchive` et `PerformanceIndexes`) : mêmes comptes qu'avant.
- [ ] API démarrée sur la copie : `GET /health` ; connexion ; liste des produits (`?archived=true` aussi) ; suppression d'un client qui a des documents → **409** avec le détail ; `GET /accounting/stock-check`.

### 8.3 Variables et construction

- [ ] Aucune variable obligatoire n'est ajoutée par les phases 2 à 8. Facultative côté site : `ENABLE_VERCEL_ANALYTICS=1` pour garder la mesure Vercel Analytics hors de Vercel (sur Vercel, elle reste active d'elle-même).
- [ ] Variables du § 2 relues (`JWT_SECRET`, `FRONTEND_URL` en https, SMTP, `DATABASE_URL` de CET environnement).
- [ ] Construction du site **avec accès à Internet** : les polices Google sont téléchargées au build (les essais du bac à sable ont utilisé des polices simulées).
- [ ] Les écrans du secteur dépendent de `frontend/tailwind.config.js`, `frontend/postcss.config.js` et des directives `@tailwind` de `frontend/app/globals.css` : ces trois éléments doivent être dans ce qui est construit. Contrôle visuel après le build : ouvrir `/dashboard` d'une société d'essai (depuis la v10 le bloc « métier » est dans le tableau de bord unique ; `/dashboard/sector` redirige vers `/dashboard#metier`) ; les indicateurs doivent être des cartes encadrées, avec des graphiques en barres. Des liens bleus soulignés et aucun graphique signalent une feuille de style construite sans cette configuration (le test `e2e/modules/secteur.spec.ts` le détecte).

### 8.4 Tests à rejouer sur la recette

- [ ] Serveur : `npx tsc --noEmit`, `npm run lint` (plafond 444), `npx jest` (32 suites, 440 tests), `E2E_ADMIN_URL=… E2E_RLS=1 bash test/e2e/run.sh` (27 suites, 2 110 contrôles).
- [ ] Interface : `npx tsc --noEmit`, `npm run lint` (plafond 157), `npx vitest run` (6 fichiers, 65 tests), `npm run e2e` (88 tests, dont 1 ignoré).
- [ ] Test du cookie de session, sur une pile en mode cookie : `E2E_COOKIE=1 npx playwright test --project=parcours session-cookie` (procédure dans `frontend/e2e/README.md`).
- [ ] Recette fonctionnelle du § 4, plus : supprimer un client ou un produit déjà utilisé (message de refus lisible), archiver puis restaurer un produit, changer le statut d'un achat, ouvrir la liste des devis et factures et l'éditeur sur un téléphone.

### 8.5 Déploiement

1. Déployer l'**API** : les migrations s'appliquent au démarrage. Surveiller les journaux ; si l'hébergeur coupe le démarrage avant la fin des migrations (contrôle de santé trop court sur une grosse base), appliquer les migrations avant avec `DB_MIGRATIONS_RUN=false` puis `npm run migration:run:prod` depuis un poste ou une tâche dédiée.
2. Contrôler `GET /health` et le rapport de sécurité du démarrage.
3. Déployer le **site**.
4. Contrôles abrégés du § 4 : connexion, une page de chaque module, une facture PDF, la caisse.

### 8.6 Retour arrière

- API : redéployer le commit noté au § 8.1. Site : redéployer le précédent. **Ne pas restaurer la base** : l'ancien code est compatible avec le schéma plus récent.
- Ne pas lancer `migration:revert` en production sauf nécessité absolue : il détruit les fiches des modules sectoriels et l'information « produit archivé » saisies depuis la mise à jour (§ 5).
- Restauration de la base seulement en cas de corruption de données (§ 7).

### 8.7 Après le déploiement (24 heures)

- [ ] Réponses **409** à la suppression : normales (fiche encore utilisée). Réponses **400** sur les routes sensibles : une intégration externe qui envoie des champs en trop (`@StrictFields()`), à corriger côté intégration.
- [ ] Temps de réponse des listes, du tableau de bord et de l'Assistant IA sur les plus grosses sociétés : l'Assistant IA et les listes complètes chargent encore des listes entières (≈ 4 s à 150 000 ventes, `docs/PERFORMANCE.md` § 7) ; le tableau de bord ne le fait plus depuis la v10 (≈ 1,4 s à 150 000 ventes, `docs/TABLEAU-DE-BORD.md` § Performance).

## 9. Tableau de bord unique (v10) — à ajouter à la checklist du § 8

Détail : `docs/TABLEAU-DE-BORD.md`. Aucune migration, aucune variable d'environnement, aucune table touchée.

- [ ] **Ordre : l'API d'abord, puis le site.** Le site appelle `GET /home/overview`, `GET /home/charts` (v11) et `GET /home/activity`, qui n'existent qu'avec la nouvelle API. Si le site passait en ligne avant, un message d'erreur avec « Réessayer » remplacerait les indicateurs (et, pour les graphiques, un bandeau « Les graphiques n'ont pas pu être chargés » avec « Réessayer »)
  (le bloc « métier », qui lit `/sector/*`, et le reste de l'application continueraient de fonctionner). Si l'hébergeur déploie les deux à chaque envoi sur `main`, vérifier que l'API est en ligne avant d'ouvrir `/dashboard`.
- [ ] Contrôle de l'API (avec le jeton d'un compte d'essai) : `GET /home/overview` répond **200** avec une liste `kpis` ; `GET /home/charts` répond **200** avec une liste `charts` (jusqu'à 25 pour une société qui a ouvert les 19 modules, aucun graphique `unavailable`) ; sans jeton **401** ; `GET /home/activity?period=zzz` répond **400**.
- [ ] Contrôle du site, société d'essai propriétaire : `/dashboard` affiche, dans l'ordre, les chiffres clés, le bloc « métier » (cartes encadrées, graphiques), l'activité et une carte par module ouvert (deux indicateurs, **un graphique**, puis « Tous les indicateurs » qui déplie le reste) ; il n'y a **plus de grille « Vos modules »** et le menu n'a **plus de rubrique « Votre métier »** ; les pages du métier s'ouvrent depuis les cartes du bloc « métier ».
- [ ] Fermer un module dans « Modules et secteur » : sa carte, ses indicateurs et ses actions rapides disparaissent de `/dashboard` ; le rouvrir les ramène.
- [ ] `/dashboard/sector` redirige vers `/dashboard#metier` ; `/dashboard/sector/<un module du métier>` s'ouvre toujours.
- [ ] Un membre d'équipe aux droits limités (ex. magasinier) ne voit que les indicateurs des pages qu'il a le droit de lire.
- [ ] **Chiffres** : ils suivent des définitions plus strictes que l'ancien tableau de bord (annulés exclus, flux de trésorerie « encaissement », marge « avant impôt », situation nette « estimée ») ; les faire valider par votre comptable (`docs/TABLEAU-DE-BORD.md` § Règles de calcul).
- [ ] Temps de réponse sur la plus grosse société : `/home/overview` 1,1 s et `/home/charts` 0,31 s pour 150 000 ventes (page complète : 1,7 s) sur un poste de développement à deux cœurs (`node backend/scripts/perf/measure-home.js` sur une base jetable) ; à surveiller sur votre serveur.
- [ ] Contrôle du guide « Bien démarrer » (v13), compte d'essai propriétaire : `GET /onboarding?v=2` répond **200** avec `checklist.source` (`modules`, `mixed` ou `sector`) et **six étapes au plus** ; sans `?v=2`, la liste d'origine (six étapes au plus) ; sur `/dashboard`, la carte suit les modules ouverts (en fermer un recompose la liste au prochain affichage) et, sans module ERP ouvert, montre la fiche société et les modules du métier ; `PATCH /onboarding?v=2` avec `{"check":"sector:pirate"}` répond **400**.
- Tests attendus (v13, ZIP cumulatif) : serveur Jest 36 suites et 559 tests, e2e RLS 30 suites et 2 489 contrôles ; interface Vitest 15 fichiers et 279 tests ; Playwright `parcours` 15 (1 ignoré), `bureau` + `mobile` 290 (11 ignorés).
- Retour arrière : redéployer les deux versions précédentes (API puis site). La page de l'ancien tableau de bord du secteur ne revient qu'avec l'ancien site ; aucune donnée n'est concernée. Les routes `/home/*` peuvent rester en place.
- **v12 (présentation du tableau de bord)** : l'interface seule change (aucune route, aucune migration) ; le ZIP v12 contient tout ce que contenait le ZIP v11. Contrôle à l'œil sur une société qui a ouvert beaucoup de modules : la barre du haut (vue d'ensemble, métier, activité, une pastille par rubrique de modules) **reste collée en haut** quand on descend, chaque pastille mène à son bloc et se met en surbrillance en défilant ; les cartes d'une même rangée ont la même hauteur ; les deux chiffres principaux d'une carte sont sur les mêmes lignes ; le chiffre d'affaires, les achats et le résultat du mois ont leur courbe des six derniers mois. Retour arrière de la seule v12 : redéployer le site de la v11 (l'API ne change pas).
- **v13 (guide « Bien démarrer » dynamique)** : l'API et le site changent, **sans migration ni donnée touchée** ; le ZIP v13 contient tout ce que contenait le ZIP v12. **L'ordre de déploiement n'a pas d'importance** : le site demande la liste dynamique par `?v=2` ; une API plus ancienne l'ignore et renvoie la liste d'origine (le site l'affiche comme avant), et une API à jour renvoie la liste d'origine à un ancien site. Contrôle à l'œil : la carte « Bien démarrer avec Inovexa ERP » de `/dashboard` compte six tâches au plus, suit les modules ouverts, passe aux modules du métier quand aucun module ERP n'est ouvert, et ne dépasse pas du bord droit de l'écran à 1 280 px (correctif de mise en page de la v12 : `min-width: 0` sur `.ix-home-shell`). Retour arrière de la seule v13 : redéployer le site et l'API de la v12 ; aucune donnée n'est concernée (`users.onboarding` garde les mêmes champs ; l'ancienne version ignore les clés de tâche ajoutées et les efface à son prochain enregistrement : seule une tâche « passée » à la main parmi les nouvelles serait à repasser, les autres se recochent d'elles-mêmes d'après les données).
