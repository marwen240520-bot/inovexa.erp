# Tests de bout en bout (Playwright)

1. Démarrer PostgreSQL et l'API (`npm run start:dev` dans `backend/`, avec `.env` prêt).
2. Démarrer le site (`npm run dev` ou `npm run build && npm start` dans `frontend/`).
3. `npx playwright install chromium` (une fois), puis `npm run e2e`.

Variables : `E2E_BASE_URL`, `E2E_API_URL`, `E2E_CHROME_PATH` (utiliser un Chrome déjà installé).
Si le site exige la vérification de l'email à l'inscription, désactivez-la dans les réglages de la plateforme pour ce test.
