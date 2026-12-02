# Row-Level Security (RLS) — cloisonnement par société dans PostgreSQL

## Pourquoi
Aujourd'hui, l'isolation entre sociétés repose sur une convention : chaque requête du code doit penser à filtrer sur `userId`.
Un seul oubli dans l'un des ~40 modules et une société verrait les données d'une autre. Avec RLS, **la base elle-même** refuse :
même un `SELECT * FROM clients` sans `WHERE` ne renvoie que les lignes de la société de la requête.

## Comment ça marche
1. Le jeton de la requête donne la société (`userId`). Un intercepteur (`common/security/tenant-context.ts`) la place dans un
   contexte asynchrone (`AsyncLocalStorage`) pour toute la durée de la requête.
2. À chaque connexion prise dans le pool, l'API exécute `SELECT set_config('app.user_id', '<société>', false)` (un seul aller-retour
   quand la société change sur cette connexion ; la valeur est toujours réécrite, rien ne fuit d'une requête à l'autre).
3. Les tables protégées ont une politique `tenant_isolation` : `USING / WITH CHECK (app_tenant_matches("userId"))`.
   - société définie → seules ses lignes sont visibles, modifiables, insérables ;
   - **aucune société définie** (migrations, scripts, `create-admin`, administrateurs de la plateforme, transporteurs, routes publiques)
     → tout est permis, comme avant.

Appliquer la migration ne change donc **rien** tant que `RLS_ENABLED=true` n'est pas défini.

## Tables protégées (44)
- Pilote : `products`, `categories`, `clients`.
- Lot 1 : `suppliers`, `warehouses`, `expenses`, `employees`, `departments`, `price_lists`, `budgets`, `appointments`, `objectives`, `projects`, `project_tasks`, `leave_requests`, `payslips`, `bank_accounts`, `saved_reports`, `crm_interactions`.
- Lot 2 : `documents`, `payments`, `number_sequences`, `invoices`, `sales`, `purchases`, `orders`, `accounts`, `journal_entries`, `journal_lines`, `bank_statement_lines`, `cash_sessions`, `stock_levels`, `stock_lots`, `stock_movements`, `stock_counts`, `production_orders`, `ia_chats`, `companies`, plus les tables sans colonne `userId` (`document_lines`, `document_installments`, `stock_count_lines`, `price_list_items`) protégées par leur table mère (`EXISTS` sur la mère, elle-même filtrée).
- Exclues volontairement : `audit_logs`, `notifications`, `support_messages`, `subscription_payments`, `paddle_subscriptions`, `refresh_tokens`, `auth_attempts`, `transporteurs`, `users` (accès entre sociétés ou avant identification), et les tables sans société (plans, secteurs, réglages de plateforme). `shipments` et `client_modules` sont protégées (lot 3) via leur colonne `clientId`.
- Pour la suite : voir le plan ci-dessous. Le test `rls.e2e.js` lit le catalogue PostgreSQL : toute nouvelle table protégée est vérifiée automatiquement.

## Mise en service
1. **Rôle de base ordinaire.** PostgreSQL ne fait JAMAIS respecter les politiques à un super-utilisateur ni à un rôle `BYPASSRLS`.
   Vérifiez : `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;` → les deux doivent être `f`.
   Chez la plupart des hébergeurs gérés (Render, Neon, Supabase…) le rôle fourni est ordinaire ; le propriétaire des tables est soumis
   aux politiques grâce à `FORCE ROW LEVEL SECURITY` (déjà dans la migration).
2. Déployer (la migration `RowLevelSecurityPilot` s'applique ; aucun changement de comportement).
3. Définir `RLS_ENABLED=true` côté API, redémarrer. Le journal affiche « Cloisonnement par société (Row-Level Security) actif. »
4. Surveiller : une erreur `new row violates row-level security policy` ou des listes vides inattendues signalent un code qui
   accède à une autre société (ex. une route d'administration appelée avec un compte client). Retour arrière immédiat :
   retirer `RLS_ENABLED` — les politiques redeviennent permissives.

## Étendre à d'autres tables
Une table à la fois, dans une **nouvelle** migration (ne jamais modifier `RowLevelSecurityPilot`) : copier la boucle de cette migration
avec le nom de la table, puis lancer **toute** la suite avec RLS : `E2E_RLS=1 E2E_ADMIN_URL=… npm run test:e2e`
(l'API tourne alors avec un rôle ordinaire `rls_app` et `RLS_ENABLED=true`). Ordre conseillé :
1. ~~tables simples côté société~~ — fait (lot 1) ;
2. documents et finance : `documents`, `invoices`, `payments`, `sales`, `purchases`, `orders` ;
3. comptabilité : `accounts`, `journal_entries`, `journal_lines`, `bank_accounts`, `number_sequences` (attention : compteurs légaux) ;
4. le reste (`notifications`, `audit_logs`, `ia_chats`…).
Tables **sans** `userId` (`document_lines`, `stock_count_lines`, `document_installments`, `price_list_items`)
demandent une politique par jointure sur leur table parente ou l'ajout d'une colonne : à traiter à part.

## Limites connues
- Les administrateurs de la plateforme et les transporteurs ne sont pas cloisonnés (ils travaillent par construction sur plusieurs sociétés).
  Leurs routes restent protégées par les gardes applicatifs.
- Les travaux de fond lancés hors requête n'ont pas de société : ils voient tout. Pour en cloisonner un, l'envelopper dans `runInTenant(id, …)`.
- Coût : un `set_config` par changement de société sur une connexion (mesurer avant d'activer en forte charge).

## Tests
- `test/unit/tenant-context.spec.ts` : contexte, pose sur la connexion, idempotence, erreur.
- `test/e2e/rls.e2e.js` : l'API tourne avec un rôle sans droit spécial ; la base refuse SELECT/INSERT/UPDATE/DELETE entre sociétés ;
  un déclencheur prouve que la société de chaque vraie requête arrive bien dans la base ; 40 requêtes simultanées sans fuite.
- `E2E_RLS=1` rejoue toutes les autres suites sous RLS.
