-- Rôle ORDINAIRE pour l'API sur une base EXISTANTE (Railway, Render, Neon, serveur à vous…) — Row-Level Security.
--
-- Pourquoi : PostgreSQL n'applique JAMAIS le cloisonnement par société à un super-utilisateur ni à un rôle BYPASSRLS.
-- Si le rapport de sécurité du démarrage affiche « [rlsRole] Le rôle de connexion de l'API est super-utilisateur… »,
-- lancez ce script UNE fois, connecté en super-utilisateur SUR LA BASE DE L'ERP :
--
--   psql "postgres://SUPERUTILISATEUR:MOTDEPASSE@HÔTE:PORT/BASE" -v app_user=inovexa_app -v app_pw='un-mot-de-passe-long' \
--        -f backend/scripts/db/create-app-role.sql
--
-- puis remplacez DATABASE_URL de l'API par postgres://inovexa_app:un-mot-de-passe-long@HÔTE:PORT/BASE et redéployez.
-- Le journal doit afficher : « Cloisonnement par société (Row-Level Security) actif et appliqué par la base ».
--
-- Ce que fait le script (sans toucher aux données) :
--   1. crée le rôle s'il n'existe pas (ni SUPERUSER, ni BYPASSRLS, ni CREATEDB, ni CREATEROLE) ;
--   2. lui donne la propriété du schéma public et de TOUT ce qu'il contient (tables, séquences, types, fonctions) :
--      l'API applique elle-même les migrations au démarrage, elle doit pouvoir modifier ses tables ;
--   3. idem pour le schéma « pgboss » s'il existe (file de tâches, JOBS_ENABLED=true).
-- Les tables protégées sont en FORCE ROW LEVEL SECURITY : leur nouveau propriétaire y est soumis.
-- Le super-utilisateur reste disponible pour l'administration (sauvegardes, maintenance).

\set ON_ERROR_STOP on

SELECT format('CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE', :'app_user', :'app_pw')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user') \gexec

-- Un rôle existant garde son mot de passe mais perd tout privilège qui ferait passer outre le cloisonnement.
SELECT format('ALTER ROLE %I NOSUPERUSER NOBYPASSRLS', :'app_user') \gexec
SELECT format('GRANT CONNECT, TEMPORARY ON DATABASE %I TO %I', current_database(), :'app_user') \gexec

SELECT format('ALTER SCHEMA %I OWNER TO %I', n.nspname, :'app_user')
  FROM pg_namespace n WHERE n.nspname IN ('public', 'pgboss') \gexec

-- Tables (leurs séquences SERIAL / IDENTITY suivent automatiquement), vues.
SELECT format('ALTER TABLE %I.%I OWNER TO %I', n.nspname, c.relname, :'app_user')
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname IN ('public', 'pgboss') AND c.relkind IN ('r', 'p', 'v', 'm', 'f') \gexec

-- Séquences indépendantes (non rattachées à une colonne).
SELECT format('ALTER SEQUENCE %I.%I OWNER TO %I', n.nspname, c.relname, :'app_user')
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname IN ('public', 'pgboss') AND c.relkind = 'S'
   AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype IN ('a', 'i')) \gexec

-- Types énumérés (colonnes « enum » de TypeORM) et fonctions (dont app_tenant_matches).
SELECT format('ALTER TYPE %I.%I OWNER TO %I', n.nspname, t.typname, :'app_user')
  FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
 WHERE n.nspname IN ('public', 'pgboss') AND t.typtype IN ('e', 'd') \gexec
SELECT format('ALTER FUNCTION %s OWNER TO %I', p.oid::regprocedure, :'app_user')
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname IN ('public', 'pgboss') AND p.prokind = 'f' \gexec

-- Vérification : les deux colonnes doivent valoir f.
SELECT rolname AS role, rolsuper AS super_utilisateur, rolbypassrls AS passe_outre_rls FROM pg_roles WHERE rolname = :'app_user';
