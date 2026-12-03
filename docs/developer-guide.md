# Guide développeur — Inovexa ERP

## Pile

| Partie | Technologie |
|---|---|
| API | NestJS 11 (Express 5), TypeORM 0.3, PostgreSQL 16 |
| Interface | Next.js 16, React 19 |
| Exécution | Node.js 24 LTS (22 accepté) — voir `.nvmrc` |
| Tests | Jest (unitaires), suites de bout en bout sur une vraie base (`backend/test/e2e`), Vitest et Playwright (interface) |
| Hébergement | API sur Render ou Railway (`railway.json`), interface sur Vercel ; `docker-compose.yml` pour tout héberger soi-même |

## Organisation du dépôt

```text
backend/
  src/modules/<module>/      un module métier : contrôleur, service, entités, DTO
  src/common/                sécurité (RLS, cookie de session, rapport de sécurité), validation, utilitaires
  src/database/migrations/   migrations TypeORM (elles seules font foi en production)
  test/unit/                 tests unitaires (Jest)
  test/e2e/                  suites de bout en bout contre PostgreSQL (run.sh les lance une par une)
frontend/
  app/                       pages (App Router)
  components/erp/kit.tsx     composants communs des écrans ERP (Page, Card, Btn, StatusBadge…)
  lib/api.ts, lib/token.ts   appels à l'API et jeton de session : passage obligé
  public/locales/            textes FR/EN/ES ; lib/documentsText.ts pour le module Factures & devis
  e2e/                       parcours Playwright ; tests/ : tests Vitest
docs/                        exploitation, sécurité, API (index : docs/README.md)
scripts/ci/                  contrôles de la CI
```

## Installation locale

Avec Docker (base, API et interface) :

```bash
cp .env.example .env          # renseigner POSTGRES_PASSWORD, APP_DB_PASSWORD et JWT_SECRET
docker compose up -d --build
docker compose exec -e ADMIN_EMAIL=vous@exemple.tn -e ADMIN_PASSWORD='un mot de passe long' backend node dist/cli/create-admin.js
```

Sans Docker, avec un PostgreSQL 16 local :

```bash
cd backend
npm ci
# backend/.env : DATABASE_URL=postgres://utilisateur:motdepasse@localhost:5432/inovexa et JWT_SECRET (32 caractères ou plus)
npm run start:dev             # API sur http://localhost:3001, documentation Swagger sur /api/docs

cd ../frontend
npm ci
# frontend/.env.local : NEXT_PUBLIC_API_URL=http://localhost:3001
npm run dev                   # interface sur http://localhost:3000
```

En développement, TypeORM aligne le schéma sur les entités (`synchronize`). En production, ce sont les migrations, jouées
au démarrage de l'API.

## Commandes

| Où | Commande | Rôle |
|---|---|---|
| backend | `npm run typecheck` / `npm run lint` | types ; lint (plafond d'avertissements : il ne doit que baisser) |
| backend | `npm test` / `npm run test:cov` | tests unitaires ; avec le plancher de couverture |
| backend | `npm run test:e2e` | suites de bout en bout (`E2E_ADMIN_URL=postgres://…/postgres`) ; `E2E_RLS=1` les rejoue sous RLS |
| backend | `npm run test:e2e:cov` | les mêmes, avec la couverture du code réellement exécuté (`E2E_COV_MIN` pour un plancher) |
| backend | `npm run migration:generate -- NomDeLaMigration` | migration à partir des entités modifiées |
| frontend | `npx tsc --noEmit` / `npm run lint` / `npm test` | types, lint, Vitest |
| frontend | `npm run quality` | cliquet de qualité (voir plus bas) |
| frontend | `npm run e2e` | parcours Playwright (API et site démarrés, voir `frontend/e2e/README.md`) |

## Règles du projet

### Données envoyées par le client : toujours un DTO

- Chaque `@Body()` est une classe DTO décorée (`class-validator`) ; jamais `@Body() body: any`.
- Le tuyau global (`AppValidationPipe`) retire les champs inconnus. Un DTO marqué `@StrictFields()` les **refuse** (400) :
  à utiliser dès que le corps touche à un rôle, un statut, un montant, un propriétaire ou un compte.
- `stripProtected` reste une deuxième barrière, pas la première.
- Exemples : `backend/src/modules/purchases/purchases.dto.ts`, `backend/src/modules/stock/stock.dto.ts`.

### Cloisonnement par société

- Chaque requête filtre sur la société (`userId`) dans le service : c'est la première barrière.
- La seconde est PostgreSQL (Row-Level Security), fermée par défaut : une connexion sans société déclarée ne voit rien.
  Une requête HTTP authentifiée est rattachée à sa société par `JwtAuthGuard`, rien à faire.
- Hors requête HTTP (cron, file de tâches, script, démarrage) : `runInTenant(idSociété, () => …)` pour une société,
  `runAsSystem(() => …)` pour un traitement qui couvre toutes les sociétés — à justifier dans la revue.
- Une nouvelle table de données d'une société reçoit sa politique RLS dans une migration (`docs/RLS.md`).
- En production, l'API se connecte avec un rôle PostgreSQL ordinaire : un super-utilisateur ignore la RLS
  (`backend/scripts/db/create-app-role.sql`).

### Base de données

- Toute entité modifiée a sa migration, avec un `down` qui revient en arrière. La CI échoue si une entité change sans
  migration.

### Interface

- Les appels à l'API passent par `api()` de `lib/api.ts` (jeton, nouvelles tentatives, déconnexion sur 401) ;
  le jeton se lit et s'écrit uniquement par `lib/token.ts` (une règle de lint interdit `localStorage` pour le jeton).
- Les textes visibles existent en français, anglais et espagnol : `public/locales/{fr,en,es}.json` avec
  `useLanguage().t()`, ou un dictionnaire typé par module comme `lib/documentsText.ts` (une clé oubliée ne compile pas).
- Cliquet de qualité (`npm run quality`) : le nombre d'appels `fetch` directs, de styles en ligne et de fichiers de plus de
  1 000 lignes ne peut que baisser. Quand un compteur baisse, enregistrez la nouvelle référence :
  `npm run quality -- --update`, et commitez `quality-baseline.json`.

### Secrets

- Jamais de `.env`, de sauvegarde de base ni de donnée réelle de client dans le dépôt : le `.gitignore` les écarte et la
  CI refuse un commit qui en contiendrait (`scripts/ci/forbidden-files.sh`).
- Les secrets vivent dans les variables des hébergeurs (Render ou Railway, Vercel). En cas de fuite : `docs/OPERATIONS.md`,
  section 4.

## Travailler par pull request

1. Une branche par changement : `feat/…`, `fix/…`, `sec/…`.
2. Une pull request vers `main`, avec le modèle proposé (liste de contrôle sécurité, migrations, textes, tests).
3. La CI doit être verte : dépôt, API (unitaires, bout en bout, bout en bout sous RLS), interface, parcours navigateur,
   images Docker.
4. Fusion par « Squash and merge », message au format `type: résumé` (`feat`, `fix`, `perf`, `sec`, `test`, `docs`, `chore`).

### Protéger `main` (une fois, sur GitHub)

*Settings › Rules › Rulesets › New ruleset › New branch ruleset* :

- *Enforcement status* : Active ; *Target branches* : *Include default branch*.
- *Restrict deletions* et *Block force pushes*.
- *Require a pull request before merging* : 0 approbation tant que vous êtes seul (GitHub ne permet pas d'approuver sa
  propre pull request) ; 1 approbation et *Require review from Code Owners* dès qu'un deuxième développeur rejoint le
  projet (`.github/CODEOWNERS`).
- *Require status checks to pass* : les tâches « Dépôt », « API », « Interface » et « Parcours dans un navigateur » de la CI
  (elles apparaissent dans la liste après leur premier passage).
- *Bypass list* : vide. En cas d'urgence, désactivez la règle le temps de l'intervention, puis réactivez-la.

## Déploiement

- API : l'hébergeur (Render, ou Railway avec `railway.json`) construit `backend/` ; les migrations passent au démarrage.
- Interface : Vercel construit `frontend/` (`NEXT_PUBLIC_API_URL` obligatoire).
- Variables, ordre de mise en production, retour arrière : `docs/MISE-EN-PRODUCTION.md`.
