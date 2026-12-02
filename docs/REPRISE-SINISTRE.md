# Plan de reprise après sinistre

| Objectif | Valeur visée | Moyen |
|---|---|---|
| RPO (perte de données maximale) | 24 h | Sauvegarde chiffrée quotidienne (`.github/workflows/backup.yml`) ; ramener à 1 h avec l'archivage WAL / PITR de l'hébergeur |
| RTO (délai de remise en service) | 4 h | Procédure ci-dessous, image Docker reproductible |

## Procédure
1. Constater l'incident (`/health` en 503, alertes de l'hébergeur).
2. Créer une base PostgreSQL 16 vide (ou restaurer le point dans le temps de l'hébergeur).
3. Récupérer la dernière sauvegarde (S3 ou artefact du workflow) puis : `bash backend/scripts/ops/restore.sh` (nécessite `BACKUP_PASSPHRASE`).
4. Définir `DATABASE_URL`, `JWT_SECRET`, `TOTP_ENCRYPTION_KEY` (**les mêmes qu'avant** : sinon sessions invalidées et 2FA à reconfigurer).
5. Démarrer l'API (les migrations s'appliquent seules), vérifier `/health`, puis l'interface.
6. Informer les clients ; consigner l'incident (cause, durée, données perdues).

## Test
Tous les trimestres : restauration complète sur un environnement vierge, chronométrée, avec compte rendu daté dans ce fichier.
La restauration automatique nocturne (`restore-check`) valide déjà la sauvegarde ; ce test valide **la procédure humaine**.

| Date | Durée | Résultat | Remarques |
|---|---|---|---|
| _à renseigner_ | | | |
