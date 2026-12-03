#!/usr/bin/env bash
# Refuse les fichiers qui ne doivent jamais entrer dans le dépôt : copies de base de données, fichiers d'environnement,
# clés privées, comptes d'administration en clair, rapports de session.
#
# Le .gitignore les écarte déjà, mais pas un « git add -f » ni un fichier déposé depuis l'interface web de GitHub :
# c'est ainsi que des sauvegardes de la base et un compte administrateur sont arrivés dans l'historique. Ce contrôle
# tourne dans la CI à chaque push et sur chaque pull request.
#
# Usage : bash scripts/ci/forbidden-files.sh          (fichiers suivis par git dans la copie de travail)
#         bash scripts/ci/forbidden-files.sh <fichier>…  (liste explicite, ex. depuis un hook pre-commit)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

# Motifs interdits (expressions régulières étendues, sur le chemin complet).
FORBIDDEN='(\.(sql|sql\.gz|dump|db|sqlite|sqlite3|backup|bak|pem|key|p12|pfx|jks|keystore)$)|((^|/)\.env($|\.))|((^|/)admin-register\.json$)|((^|/)RAPPORT-[^/]*\.md$)|((^|/)id_(rsa|ed25519|ecdsa)$)'
# Exceptions voulues (une par ligne, chemin exact). Chacune doit aussi être autorisée dans le .gitignore.
ALLOWED='^(\.env\.example|backend/scripts/db/create-app-role\.sql)$'

if [ "$#" -gt 0 ]; then files=$(printf '%s\n' "$@"); else files=$(git ls-files); fi
bad=$(printf '%s\n' "$files" | grep -E "$FORBIDDEN" | grep -Ev "$ALLOWED" || true)

if [ -n "$bad" ]; then
  echo "❌ Fichiers interdits dans le dépôt :"
  printf '%s\n' "$bad" | sed 's/^/   /'
  echo
  echo "Retirez-les (git rm --cached <fichier>) et changez tout secret qu'ils contiennent : un fichier poussé reste"
  echo "lisible dans l'historique. Procédure : SECURITY.md, « Un secret a été poussé dans le dépôt »."
  exit 1
fi
echo "✅ Aucun fichier interdit ($(printf '%s\n' "$files" | grep -c . || true) fichiers vérifiés)."
