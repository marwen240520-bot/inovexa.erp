#!/usr/bin/env bash
# Tests de bout en bout sur une VRAIE base PostgreSQL, schéma créé uniquement par les migrations (comme en production).
#
#   E2E_ADMIN_URL=postgres://user:pass@localhost:5432/postgres npm run test:e2e
#
# Chaque suite (*.e2e.js) s'exécute sur une base neuve : la base d'essai est supprimée puis recréée avant chacune.
# Variables : E2E_ADMIN_URL (obligatoire, base « postgres » d'un compte pouvant créer des bases),
#             E2E_DB_NAME (défaut erp_e2e), E2E_PORT (défaut 4101), E2E_ONLY (facultatif : texte du nom de la suite à lancer, ex. saas).
# Les suites saas.e2e.js, modules.e2e.js, contact.e2e.js et team-invitations.e2e.js tournent avec un FAUX serveur d'emails (SMTP, port E2E_PORT+100),
# démarré par la suite elle-même : le code de vérification est testé pour de bon, sans Internet. Les autres suites tournent
# sans SMTP (comme une installation vierge). Inovexa ERP est gratuit : aucun prestataire de paiement n'intervient.
set -uo pipefail
cd "$(dirname "$0")/../.."
: "${E2E_ADMIN_URL:?Définissez E2E_ADMIN_URL (ex. postgres://postgres:postgres@localhost:5432/postgres)}"
DB="${E2E_DB_NAME:-erp_e2e}"
PORT="${E2E_PORT:-4101}"
BASE_URL="${E2E_ADMIN_URL%/*}"
export DATABASE_URL="$BASE_URL/$DB" NODE_ENV=production JWT_SECRET="e2e-secret-e2e-secret-e2e-secret-0123456789" PORT="$PORT" BASE="http://127.0.0.1:$PORT"
export FAKE_SMTP_PORT=$((PORT + 100))
LOG="$(mktemp)"
PID=""
cleanup() { [ -n "$PID" ] && kill "$PID" 2>/dev/null; psql "$E2E_ADMIN_URL" -q -c "DROP DATABASE IF EXISTS \"$DB\" WITH (FORCE)" >/dev/null 2>&1; }
trap cleanup EXIT

[ -f dist/main.js ] || npm run build >/dev/null || { echo "Échec de la compilation"; exit 1; }

failed=0
for suite in test/e2e/*.e2e.js; do
  # E2E_ONLY=saas : ne lance que les suites dont le nom contient ce texte (utile pendant le développement).
  [ -n "${E2E_ONLY:-}" ] && [[ "$(basename "$suite")" != *"$E2E_ONLY"* ]] && continue
  echo; echo "══ $(basename "$suite") ══"
  [ -n "$PID" ] && { kill "$PID" 2>/dev/null; wait "$PID" 2>/dev/null; PID=""; }
  psql "$E2E_ADMIN_URL" -q -c "DROP DATABASE IF EXISTS \"$DB\" WITH (FORCE)" -c "CREATE DATABASE \"$DB\"" >/dev/null || exit 1
  # Faux serveur d'emails, et adresses publiques de l'API et du site.
  MAIL=(SMTP_HOST=127.0.0.1 "SMTP_PORT=$FAKE_SMTP_PORT" "SMTP_FROM=Inovexa ERP <no-reply@test.tn>" "API_PUBLIC_URL=$BASE" FRONTEND_URL=http://localhost:3000)
  EXTRA=()
  case "$(basename "$suite")" in
    saas.e2e.js|modules.e2e.js|contact.e2e.js|team-invitations.e2e.js) EXTRA=("${MAIL[@]}") ;;
    cookie-session.e2e.js) EXTRA=(AUTH_COOKIE=true AUTH_TOKEN_IN_BODY=false) ;;
    cookie-upgrade.e2e.js) EXTRA=(AUTH_COOKIE_DOMAIN=.test.tn) ;;
    refresh-session.e2e.js) EXTRA=(AUTH_COOKIE=true AUTH_REFRESH=true AUTH_TOKEN_IN_BODY=false JWT_EXPIRES_IN=3s REFRESH_REUSE_GRACE_MS=1500) ;;
    register-limit.e2e.js) EXTRA=(AUTH_REGISTER_LIMIT=3 AUTH_REGISTER_WINDOW_SECONDS=10) ;;
  esac
  # Row-Level Security : migrations en super-utilisateur, puis l'API tourne avec un rôle ORDINAIRE (un super-utilisateur ignore les
  # politiques). Toujours pour rls.e2e.js ; pour toutes les suites avec E2E_RLS=1 (preuve qu'activer RLS ne casse rien).
  if [ "$(basename "$suite")" = "rls.e2e.js" ] || [ "${E2E_RLS:-}" = "1" ]; then
    DATABASE_URL="$BASE_URL/$DB" npm run migration:run:prod --silent >/dev/null 2>&1 || { echo "Migrations impossibles"; exit 1; }
    psql "$BASE_URL/$DB" -q -v ON_ERROR_STOP=1 \
      -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='rls_app') THEN CREATE ROLE rls_app LOGIN PASSWORD 'rls_app' NOSUPERUSER NOBYPASSRLS; END IF; END \$\$" \
      -c "GRANT ALL ON ALL TABLES IN SCHEMA public TO rls_app" -c "GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO rls_app" >/dev/null || exit 1
    export SUPER_DATABASE_URL="$BASE_URL/$DB" APP_DATABASE_URL="${BASE_URL/\/\/*@/\/\/rls_app:rls_app@}/$DB"
    EXTRA+=(RLS_ENABLED=true DB_MIGRATIONS_RUN=false "DATABASE_URL=$APP_DATABASE_URL")
  fi
  env ${EXTRA[@]+"${EXTRA[@]}"} node dist/main.js >"$LOG" 2>&1 &
  PID=$!
  for _ in $(seq 1 90); do
    sleep 1
    grep -q "Server running" "$LOG" && break
    kill -0 "$PID" 2>/dev/null || { echo "Le serveur s'est arrêté :"; tail -20 "$LOG"; exit 1; }
  done
  grep -q "Server running" "$LOG" || { echo "Démarrage trop long :"; tail -20 "$LOG"; exit 1; }
  node test/e2e/seed.js || exit 1
  node "$suite" || failed=1
  # Une politique RLS qui refuse une écriture de l'API = un code qui travaille hors de son contexte de société : à corriger.
  if grep -qi "row-level security policy" "$LOG"; then
    echo "  FAIL le journal de l'API contient une erreur Row-Level Security :"; grep -i -m3 "row-level security policy" "$LOG"; failed=1
  fi
done
exit $failed
