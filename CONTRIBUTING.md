# Contribuer à Inovexa ERP

1. Une branche par changement (`feat/…`, `fix/…`, `sec/…`), jamais de travail directement sur `main`.
2. Une pull request vers `main`, remplie avec le modèle proposé ; la CI doit être verte avant la fusion.
3. Fusion par « Squash and merge » : un commit par changement sur `main`, au message clair (`fix: …`, `feat: …`).

Avant d'ouvrir la pull request :

```bash
cd backend  && npm run typecheck && npm run lint && npm test
cd frontend && npx tsc --noEmit && npm run lint && npm test && npm run quality
```

Les règles du projet (DTO validés, cloisonnement par société, migrations, appels à l'API, textes en trois langues, cliquet de
qualité) et l'installation locale sont dans [docs/developer-guide.md](docs/developer-guide.md).
Une faille de sécurité ne se signale pas dans une issue publique : voir [SECURITY.md](SECURITY.md).
