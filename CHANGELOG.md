# Journal des modifications

## Non publié — lot 4 de durcissement
- RLS lot 3 : `shipments` et `client_modules` protégées par `clientId` (migration `RowLevelSecurityBatch3`), 44 tables au total.
- Test navigateur du cookie de session et du rafraîchissement (`E2E_COOKIE=1`, `frontend/e2e/session-cookie.spec.ts`).
- Découpage : textes et `escapeHtml` d'`ExportButtons` ; aides pures de `erpQuery.ts` dans `erpQuery.helpers.ts` (API publique inchangée).

## Non publié — lot 2 de durcissement
- Tests : 257 tests unitaires (connexion, mot de passe oublié, réinitialisation), couverture 64 %, seuils relevés.
- RLS lot 2 : 42 tables protégées au total (documents, comptabilité, stock, caisse, banque, production + tables filles via leur mère).
- Sentry optionnel (`SENTRY_DSN`) et file de tâches pg-boss optionnelle (`JOBS_ENABLED`), avec repli sur exécution immédiate ; `MailService.sendLater`.
- Découpage : `FinanceApp.tsx` (2766 → 1800 lignes), `ExportButtons.tsx`, `documents.service.ts` (fiches client/fournisseur, plafond de crédit).
- Tests de bout en bout dans un navigateur (Playwright, `npm run e2e` dans `frontend/`) : inscription → facture → règlement → export TEIF.

## Non publié — durcissement (2)
### Sécurité
- Limiteur de tentatives partagé : table `auth_attempts` (migration `AuthAttempts`), incrément atomique, valable pour toutes les instances et après redémarrage (repli en mémoire si la base ne répond pas).
- Session par cookie HttpOnly (`AUTH_COOKIE=true`, `NEXT_PUBLIC_AUTH_COOKIE=true`), anti-CSRF par contrôle d'origine, `POST /auth/logout`. Désactivée par défaut. Voir `docs/SESSION-COOKIE.md`.
- Row-Level Security PostgreSQL : 19 tables (`products`, `categories`, `clients` + lot 1 : fournisseurs, dépôts, dépenses, employés, départements, listes de prix, budgets, rendez-vous, objectifs, projets, tâches, congés, bulletins, comptes bancaires, rapports, interactions CRM) ; `RLS_ENABLED=true`. Voir `docs/RLS.md`.
- Jetons de rafraîchissement rotatifs avec détection de réutilisation (`AUTH_REFRESH=true`, table `refresh_tokens`, `POST /auth/refresh`). Voir `docs/SESSION-COOKIE.md`.
### Qualité
- Modules squelettes `customers`, `export`, `search` supprimés ; migration `DropEmptySkeletonTables` (ne supprime une table que si elle est vide).
- Dépendances transitives (`braces`, `fill-range`, …) retirées de `dependencies`, remplacées par `overrides`.
- Plafond d'avertissements ESLint en CI (`--max-warnings`, backend 780, interface 157) : il ne doit que baisser.
### Tests
- Backend : 245 tests unitaires ; e2e : suites `cookie-session` et `rls` ajoutées ; `E2E_RLS=1` rejoue toutes les suites sous RLS avec un rôle ordinaire.

## Précédemment — durcissement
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
