# Row-Level Security (RLS) — cloisonnement par société dans PostgreSQL

## Pourquoi
L'isolation entre sociétés repose d'abord sur le code : chaque requête filtre sur `userId`. Un seul oubli dans l'un des ~40 modules
et une société verrait les données d'une autre. Avec RLS, **la base elle-même** refuse : même un `SELECT * FROM clients` sans
`WHERE` ne renvoie que les lignes de la société de la requête.

## Comment ça marche
1. Chaque requête HTTP ouvre son propre contexte (`tenantRequestScope`, dans `main.ts`) à « toutes les sociétés » : les routes
   publiques (connexion, inscription, site) en ont besoin.
2. Dès que `JwtAuthGuard` a authentifié un **client** ou un **membre d'équipe**, le contexte est **restreint à sa société**
   (`scopeRequestTo`), avant les autres gardes et le contrôleur. Administrateurs de la plateforme et transporteurs gardent
   « toutes les sociétés » (leurs routes sont protégées par leurs propres gardes).
3. À chaque connexion prise dans le pool, l'API pose `app.user_id` (`common/security/tenant-context.ts`, un seul aller-retour
   quand la valeur change sur cette connexion). Le crochet est installé **avant** l'initialisation de la base : les migrations
   du démarrage en profitent.
4. Les 47 tables protégées ont (dont `sector_records`, `sector_record_events` et `sector_record_lines`, les modules métier par secteur et leur historique) une politique `tenant_isolation` : `USING / WITH CHECK (app_tenant_matches("userId"))`.

### Les trois cas de `app.user_id` (refus par défaut)
| Valeur | Qui la pose | Ce que la base montre |
|---|---|---|
| `'<id>'` | requête d'un client ou d'un membre d'équipe, `runInTenant(id, …)` | uniquement les lignes de cette société |
| `'*'` | routes publiques, administrateurs, transporteurs, migrations, `runAsSystem(…)`, outils (`PGOPTIONS`) | toutes les lignes |
| rien | **personne n'a déclaré pour qui il travaille** | **aucune ligne**, aucune écriture acceptée |

Le dernier cas est volontaire : un code qui tourne hors requête (minuterie, tâche de fond, nouveau point d'entrée) sans contexte
échoue de façon visible au lieu de voir toutes les sociétés. Pour un tel code :
```ts
await runInTenant(societeId, () => this.service.travail(societeId)); // une société
await runAsSystem(() => this.maintenance());                         // toutes : réservé aux tâches de la plateforme
```
RLS coupé (`RLS_ENABLED=false`) : l'API pose toujours `'*'` — exactement le comportement d'avant, quel que soit le rôle de la base.

## Activation : par défaut en production
- `NODE_ENV=production` sans `RLS_ENABLED` → **actif**. `RLS_ENABLED=false` le coupe (retour arrière d'urgence).
- Ailleurs (développement, tests) → inactif sauf `RLS_ENABLED=true`.

### Condition indispensable : un rôle de base ORDINAIRE
PostgreSQL n'applique **jamais** les politiques à un super-utilisateur ni à un rôle `BYPASSRLS`. Au démarrage, l'API vérifie et écrit :
- ✅ `Cloisonnement par société (Row-Level Security) actif et appliqué par la base : rôle « … », 47 tables protégées.`
- 🔴 `RLS_ENABLED est actif mais le rôle « … » est super-utilisateur ou BYPASSRLS : PostgreSQL IGNORE les politiques.`
  (aussi dans le rapport de sécurité : contrôle `rlsRole`, en erreur en production).

Vérification manuelle : `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;` → les deux doivent être `f`.

### Passer l'API sur un rôle ordinaire (base existante : Railway, serveur à vous…)
Chez Railway, le compte fourni (`postgres`) est super-utilisateur. Une seule fois, connecté en super-utilisateur sur la base de l'ERP :
```bash
psql "postgres://postgres:MOTDEPASSE@HÔTE:PORT/railway" -v app_user=inovexa_app -v app_pw='un-mot-de-passe-long' \
     -f backend/scripts/db/create-app-role.sql
```
Le script crée le rôle (ni SUPERUSER, ni BYPASSRLS) et lui transfère la propriété du schéma et de tout son contenu (tables,
séquences, types, fonctions) : l'API applique elle-même les migrations, elle doit pouvoir modifier ses tables. Aucune donnée n'est
touchée. Ensuite :
1. remplacer `DATABASE_URL` de l'API par `postgres://inovexa_app:un-mot-de-passe-long@HÔTE:PORT/railway` ;
2. redéployer et lire la ligne ✅ ci-dessus dans le journal ;
3. garder l'adresse du super-utilisateur pour l'administration (sauvegardes, maintenance) — jamais pour l'API.

Render, Neon, Supabase fournissent en général déjà un rôle ordinaire : vérifier avec la requête ci-dessus.

### Docker Compose
Le `docker-compose.yml` crée deux comptes : le super-utilisateur (`POSTGRES_USER`, administration) et le rôle ordinaire de l'API
(`APP_DB_USER`, propriétaire de la base `APP_DB_NAME`) via `backend/scripts/db/docker-init-app-role.sh`.

**Volume existant** (créé avant cette version, le script d'initialisation ne s'exécute pas) :
```bash
# remplacer inovexa (POSTGRES_USER) et le mot de passe (APP_DB_PASSWORD du fichier .env) par vos valeurs
docker compose exec -T postgres psql -U inovexa -d inovexa_erp -v app_user=inovexa_app -v app_pw='MOT-DE-PASSE-APP' \
  -f /dev/stdin < backend/scripts/db/create-app-role.sql
```
puis `docker compose up -d` (l'API utilise désormais `APP_DB_USER`).

## Outils : pg_dump, psql, migrations en ligne de commande
Un outil connecté avec le rôle ordinaire travaille pour toutes les sociétés : il le déclare à l'ouverture de la connexion.
- `backend/scripts/ops/backup.sh`, `restore.sh`, `verify-restore.sh` : le font déjà (`PGOPTIONS="-c app.user_id=*"`, et
  `pg_dump --enable-row-security`). Avant cette version, `pg_dump` **échouait** avec un rôle ordinaire
  (« query would be affected by row-level security policy »).
- `npm run migration:run` / `migration:revert` et `create-admin` : déjà fait (paramètre de démarrage `-c app.user_id=*`).
- `psql` à la main : `PGOPTIONS="-c app.user_id=*" psql "$DATABASE_URL"` — sinon les tables protégées paraissent vides.

## Tables protégées (47)
- Pilote : `products`, `categories`, `clients`.
- Lot 1 : `suppliers`, `warehouses`, `expenses`, `employees`, `departments`, `price_lists`, `budgets`, `appointments`, `objectives`, `projects`, `project_tasks`, `leave_requests`, `payslips`, `bank_accounts`, `saved_reports`, `crm_interactions`.
- Lot 2 : `documents`, `payments`, `number_sequences`, `invoices`, `sales`, `purchases`, `orders`, `accounts`, `journal_entries`, `journal_lines`, `bank_statement_lines`, `cash_sessions`, `stock_levels`, `stock_lots`, `stock_movements`, `stock_counts`, `production_orders`, `ia_chats`, `companies`, plus les tables sans colonne `userId` (`document_lines`, `document_installments`, `stock_count_lines`, `price_list_items`) protégées par leur table mère (`EXISTS` sur la mère, elle-même filtrée).
- Lot 3 : `shipments` et `client_modules`, via leur colonne `clientId`.
- Modules par secteur : `sector_records`, `sector_record_events` (historique, écrit dans la même transaction) et `sector_record_lines` (composants des nomenclatures).
- Exclues volontairement : `audit_logs`, `notifications`, `support_messages`, `subscription_payments`, `paddle_subscriptions`, `refresh_tokens`, `auth_attempts`, `transporteurs`, `users`, `team_invitations` (accès entre sociétés ou avant identification), et les tables sans société (plans, secteurs, réglages de plateforme).
- `team_invitations` (colonne `ownerId`) : l'acceptation d'une invitation se fait AVANT toute identification, par recherche du jeton (seule son empreinte SHA-256 est stockée) ; la table doit donc rester lisible sans société. L'isolation tient au code : liste, renvoi et annulation filtrent sur `ownerId`, et `team-invitations.e2e.js` vérifie qu'une autre société ne voit, ne renvoie et n'annule rien (404, jeton inchangé). Une politique RLS dédiée (société OU jeton) reste une amélioration possible (voir `docs/AUDIT-PHASE1-RAPPORT.md`).
- Le test `rls.e2e.js` lit le catalogue PostgreSQL : toute nouvelle table protégée est vérifiée automatiquement.

## Étendre à d'autres tables
Une table à la fois, dans une **nouvelle** migration (ne jamais modifier une migration déjà appliquée) : `ENABLE` + `FORCE ROW LEVEL
SECURITY` + politique `tenant_isolation` qui appelle `app_tenant_matches(...)`, puis lancer **toute** la suite avec RLS :
`E2E_RLS=1 E2E_ADMIN_URL=… npm run test:e2e` (l'API tourne alors avec un rôle ordinaire `rls_app`). La CI le fait à chaque push.

## Retour arrière
- Immédiat : `RLS_ENABLED=false` puis redémarrage — l'API pose `'*'` partout, comme avant.
- Règle « refus par défaut » elle-même : `npm run migration:revert` (migration `RowLevelSecurityFailClosed`) rétablit l'ancienne
  fonction (aucune société définie = tout permis).

## Limites connues
- Administrateurs de la plateforme et transporteurs : non cloisonnés (ils travaillent par construction sur plusieurs sociétés).
- Les routes publiques travaillent en « toutes les sociétés » : elles ne doivent jamais renvoyer de données d'une société.
- Coût : un `set_config` par changement de contexte sur une connexion.
- Déploiement de cette version sur une base où l'API utilisait déjà un rôle ordinaire : pendant la bascule (quelques secondes),
  l'ANCIENNE instance encore en service ne pose pas de contexte et ne voit plus les tables protégées. Déployer en heure creuse.

## Tests
- `test/unit/tenant-context.spec.ts` : activation par défaut, refus par défaut, contexte de requête, restriction par le garde,
  pose sur la connexion, idempotence, erreur, pilote incompatible.
- `test/e2e/rls.e2e.js` : l'API tourne avec un rôle sans droit spécial ; la base refuse SELECT/INSERT/UPDATE/DELETE entre sociétés ;
  sans contexte : 0 ligne ; `*` : tout ; un déclencheur prouve que la société de chaque vraie requête arrive dans la base ;
  40 requêtes simultanées sans fuite.
- `E2E_RLS=1` rejoue toutes les autres suites sous RLS, et échoue si le journal de l'API contient une erreur de politique RLS.
