# Feuille de route vers 10/10 — état d'avancement

## Fait
- Secret 2FA chiffré ; `JWT_SECRET` obligatoire ; SSL base vérifié ; plus d'URL codée en dur ; Dependabot / CodeQL / gitleaks / Trivy.
- Lint à 0 erreur en CI ; fichier parasite supprimé ; Vitest côté interface ; seuil de couverture ; journaux JSON ; image interface « standalone ».
- Tests : 198 unitaires backend, 27 interface ; 9 suites e2e sur PostgreSQL réel.

## À faire (par ordre de priorité) — non inclus car risqué sans environnement de recette
1. **Jeton en cookie `HttpOnly`** (+ refresh rotatif, CSRF) : touche toute la couche d'appels de l'interface (`localStorage.getItem("token")` dans ~15 fichiers). À faire en une branche dédiée avec Playwright.
2. **Row-Level Security PostgreSQL** sur `userId` : exige `SET LOCAL app.user_id` par requête ; à introduire table par table avec le test d'isolation (`isolation.e2e.js`).
3. **Limiteur de connexion partagé** (Redis ou table) : la `Map` mémoire de `auth.service.ts` est perdue au redémarrage et par instance.
4. **Réduire les `any`** (773 avertissements) : fixer un plafond en CI qui baisse chaque semaine.
5. **Découper** `FinanceApp.tsx` (2 798 lignes), `ExportButtons.tsx`, `erpQuery.ts`, pages `dashboard/*`.
6. **Playwright** : inscription → vérification → facture → règlement → export TEIF.
7. **Sentry + file de tâches** (BullMQ/pg-boss) pour PDF, emails, imports lourds.
8. **Supprimer les modules squelettes** `customers`, `search`, `export` : demande une migration qui supprime leurs tables (à valider : données existantes ?).
9. Voir `docs/CONFORMITE.md` pour les validations externes.
