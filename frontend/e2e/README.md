# Tests de bout en bout (Playwright)

1. Démarrer PostgreSQL et l'API (`npm run start:dev` dans `backend/`, avec `.env` prêt).
2. Démarrer le site (`npm run dev` ou `npm run build && npm start` dans `frontend/`).
3. `npx playwright install chromium` (une fois), puis `npm run e2e`.

Variables : `E2E_BASE_URL`, `E2E_API_URL`, `E2E_CHROME_PATH` (utiliser un Chrome déjà installé).

Parcours : `parcours-facture.spec.ts` (inscription → facture → règlement → export TEIF) et `langues-factures.spec.ts`
(le module Factures & devis s'affiche en français, anglais et espagnol, sans libellé français oublié). La CI les lance à
chaque envoi (tâche « Parcours dans un navigateur »), sur une base neuve. Aides communes : `helpers.ts`.
Si le site exige la vérification de l'email à l'inscription, désactivez-la dans les réglages de la plateforme pour ce test.

## Mode cookie de session
`E2E_COOKIE=1 npx playwright test session-cookie` : vérifie les cookies HttpOnly, le rafraîchissement automatique unique et la déconnexion. Le serveur doit tourner avec `AUTH_COOKIE=true AUTH_REFRESH=true` (et `NEXT_PUBLIC_AUTH_COOKIE`/`NEXT_PUBLIC_AUTH_REFRESH`). L'inscription est limitée à 20 par 10 minutes et par IP : au-delà, HTTP 429.
