# Politique de sécurité

## Signaler une vulnérabilité
Écrivez à **security@inovexa-erp.com** (ou ouvrez un « Security advisory » privé sur GitHub). Ne publiez pas la faille avant correction.
Accusé de réception sous 72 h ; correctif des failles critiques visé sous 14 jours.

## Ce qui est en place
- Mots de passe : bcrypt ; sessions révocables (`tokenVersion`) ; 2FA TOTP dont le secret est **chiffré en base** (AES-256-GCM).
- Limitation des tentatives de connexion, limitation de débit globale, taille des requêtes bornée sans session.
- En-têtes Helmet, CSP à nonce côté interface, CORS restreint, uploads filtrés par type.
- Cloisonnement par société appliqué par PostgreSQL (Row-Level Security), actif par défaut en production et fermé par
  défaut : une connexion sans société déclarée ne voit aucune ligne. Il exige un rôle PostgreSQL ordinaire ; l'API signale
  au démarrage un rôle super-utilisateur (`docs/RLS.md`).
- Session par cookie HttpOnly active par défaut en production ; le jeton quitte le navigateur dès que l'API partage le
  domaine du site (`AUTH_COOKIE_DOMAIN`, `docs/SESSION-COOKIE.md`).
- Champs envoyés par le client filtrés par liste blanche (DTO) : un champ inconnu est retiré, ou refusé (400) sur les DTO
  marqués `@StrictFields()`.
- CI : CodeQL, gitleaks (historique complet), `npm audit` (high), Trivy sur les images, Dependabot, et refus des fichiers
  interdits — sauvegardes de base, `.env`, clés privées (`scripts/ci/forbidden-files.sh`).
- Sauvegardes chiffrées quotidiennes, restauration de contrôle automatique.

## Variables sensibles
`JWT_SECRET` (≥ 32 caractères, obligatoire en production — le serveur refuse de démarrer sinon), `TOTP_ENCRYPTION_KEY`, `DATABASE_URL`,
`SMTP_PASS`, `BACKUP_PASSPHRASE`. Voir `docs/OPERATIONS.md` pour la rotation.

## Un secret a été poussé dans le dépôt
Considérez-le comme compromis, même s'il a été supprimé depuis : changez-le d'abord, nettoyez l'historique ensuite.
Procédure complète : `docs/OPERATIONS.md`, section 4.
