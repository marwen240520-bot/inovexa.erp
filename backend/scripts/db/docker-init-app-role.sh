#!/bin/sh
# Docker Compose — exécuté UNE fois par l'image postgres, à la création du volume de données (/docker-entrypoint-initdb.d).
#
# Crée le rôle ORDINAIRE de l'API (ni super-utilisateur, ni BYPASSRLS) et la base de l'ERP dont il est propriétaire.
# PostgreSQL applique le cloisonnement par société (Row-Level Security) à ce rôle ; il l'ignorerait pour un super-utilisateur.
#
# Volume déjà créé avant ce script : voir docs/RLS.md, « Docker Compose : volume existant ».
set -eu
: "${APP_DB_USER:?APP_DB_USER manquant}"
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD manquant}"
: "${APP_DB_NAME:?APP_DB_NAME manquant}"

# Variables psql (:"…" identifiant, :'…' texte) : aucun risque d'injection quel que soit le mot de passe.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -v app_user="$APP_DB_USER" -v app_pw="$APP_DB_PASSWORD" -v app_db="$APP_DB_NAME" <<'SQL'
CREATE ROLE :"app_user" LOGIN PASSWORD :'app_pw' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE DATABASE :"app_db" OWNER :"app_user";
SQL
echo "Rôle ordinaire « $APP_DB_USER » et base « $APP_DB_NAME » créés."
