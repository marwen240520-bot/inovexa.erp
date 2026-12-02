# Politique de sécurité

## Signaler une vulnérabilité
Écrivez à **security@inovexa-erp.com** (ou ouvrez un « Security advisory » privé sur GitHub). Ne publiez pas la faille avant correction.
Accusé de réception sous 72 h ; correctif des failles critiques visé sous 14 jours.

## Ce qui est en place
- Mots de passe : bcrypt ; sessions révocables (`tokenVersion`) ; 2FA TOTP dont le secret est **chiffré en base** (AES-256-GCM).
- Limitation des tentatives de connexion, limitation de débit globale, taille des requêtes bornée sans session.
- En-têtes Helmet, CSP à nonce côté interface, CORS restreint, uploads filtrés par type.
- CI : CodeQL, gitleaks, `npm audit` (high), Trivy sur les images, Dependabot.
- Sauvegardes chiffrées quotidiennes, restauration de contrôle automatique.

## Variables sensibles
`JWT_SECRET` (≥ 32 caractères, obligatoire en production — le serveur refuse de démarrer sinon), `TOTP_ENCRYPTION_KEY`, `DATABASE_URL`,
`SMTP_PASS`, `BACKUP_PASSPHRASE`. Voir `docs/OPERATIONS.md` pour la rotation.
