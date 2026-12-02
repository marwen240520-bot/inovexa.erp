# Journal des modifications

## Non publié — durcissement
### Sécurité
- Secret 2FA chiffré en base (AES-256-GCM, `TOTP_ENCRYPTION_KEY`) ; migration `EncryptTwoFactorSecret` pour les secrets existants.
- ⚠️ `JWT_SECRET` obligatoire (≥ 32 caractères) en production : le serveur refuse de démarrer sans.
- ⚠️ `DB_SSL=true` vérifie désormais le certificat du serveur (`DB_SSL_CA` pour fournir l'autorité, `DB_SSL_INSECURE=true` pour l'ancien comportement).
- ⚠️ `NEXT_PUBLIC_API_URL` obligatoire pour construire l'interface en production ; plus d'adresse Render codée en dur.
- Dépendance `glob` corrigée (0 vulnérabilité `npm audit`). Dependabot, CodeQL, gitleaks, Trivy ajoutés.
### Qualité
- ESLint backend : 0 erreur (avertissements `any` à réduire) ; lint ajouté à la CI (backend et interface).
- Fichier parasite `document-pdf.service .ts` supprimé ; README corrigé.
### Tests
- Backend : tests du chiffrement et du SSL ; seuil de couverture dans Jest.
- Interface : Vitest (validation de formulaires, périodes de l'assistant), exécuté en CI.
### Exploitation
- Journaux JSON en production ; image Docker de l'interface en mode « standalone » avec contrôle de santé.
