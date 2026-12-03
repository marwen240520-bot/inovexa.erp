#!/usr/bin/env bash
# Couverture des tests de bout en bout : la part du code de l'API que les 18 suites exécutent VRAIMENT (mesure V8 de Node,
# rapportée aux fichiers TypeScript grâce aux cartes de correspondance). Complète la couverture des tests unitaires (npm run test:cov).
#
#   E2E_ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres npm run test:e2e:cov
#
# c8 est lancé à la demande (npx, version figée) : il n'entre ni dans les dépendances ni dans l'image de production.
# E2E_COV_MIN=80 : échoue si la couverture des lignes passe sous ce seuil.
set -euo pipefail
cd "$(dirname "$0")/../.."
COV="$(mktemp -d)"
trap 'rm -rf "$COV"' EXIT

rm -rf dist
npx tsc -p tsconfig.build.json --sourceMap
node scripts/build/postbuild.js >/dev/null

NODE_V8_COVERAGE="$COV" NODE_OPTIONS="--require $PWD/test/e2e/coverage-exit.js" bash test/e2e/run.sh

SUMMARY="$(mktemp -d)"
npx --yes c8@10.1.3 report --temp-directory "$COV" --reporter text-summary --reporter json-summary --report-dir "$SUMMARY" \
  --all --src dist --include 'dist/**/*.js' \
  --exclude 'dist/**/*.entity.js' --exclude 'dist/database/migrations/**' --exclude 'dist/main.js' --exclude 'dist/src/**' --exclude 'dist/cli/**'
LINES="$(node -e "console.log(require('$SUMMARY/coverage-summary.json').total.lines.pct)")"
rm -rf "$SUMMARY"
echo "Couverture des tests de bout en bout : ${LINES} % des lignes de l'API."
if [ -n "${E2E_COV_MIN:-}" ] && node -e "process.exit(Number('$LINES') < Number('$E2E_COV_MIN') ? 0 : 1)"; then
  echo "✘ Sous le seuil de ${E2E_COV_MIN} %."; exit 1
fi
