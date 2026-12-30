# Dépendances : état, exceptions et marche à suivre

Relevé du **30 décembre 2026**, sur le commit de la **v18.4**. Les chiffres viennent de `npm audit` (la base d'avis de npm à cette date), lancé sur un export neuf du commit après `npm ci` ; les commandes sont en fin de document. Ce qui n'a pas été mesuré n'est pas écrit. Les avis changent chaque semaine : refaites les mesures (§ 6) avant de vous fier à ce relevé.

## 1. État mesuré

| Périmètre | Avant la v18.4 | Après la v18.4 |
|---|---|---|
| Serveur, production (la commande de la CI) | 2 hautes (`unzipper`, `exceljs`), 3 moyennes (`cron-parser`, `pg-boss`, `minimatch`) | **0 haute**, 2 moyennes (`cron-parser`, `pg-boss`) |
| Serveur, tout compris (outils de développement inclus) | les mêmes 5 paquets | les mêmes 2 paquets |
| Interface, production (la commande de la CI) | 0 | **0** |
| Interface, tout compris | 3 critiques (`cross-spawn`, `tinypool`, `vitest`), 2 moyennes (`@vitest/mocker`, `minimatch`) | **0** |

(« Moyenne » = `moderate` dans `npm audit`.) La CI (`.github/workflows/security.yml`, tâche « Dépendances (npm audit, niveau high) ») lance `npm audit --omit=dev --audit-level=high` pour le serveur puis pour l'interface : elle échoue dès qu'une faille **haute ou critique** se trouve dans ce que l'application embarque en production. Avant la v18.4, le serveur la faisait échouer ; après, la commande sort sans erreur sur un export neuf.

## 2. Ce que la v18.4 corrige

Aucune ligne de code de l'application ne change. Bougent : `backend/package.json` (section `overrides`), `frontend/package.json` (la version de `vitest`), les deux `package-lock.json`, et deux fichiers ajoutés (ce document et un test).

- **`unzipper` : GHSA-2756-j7rr-9464, haute** (« Zip Slip » : écriture arbitraire de fichier par contournement de la validation du chemin ; versions ≤ 0.12.4). `exceljs` 4.4.0 demande `unzipper` 0.10 ; le serveur force la **0.12.5** (`overrides › exceljs › unzipper`). L'alerte sur `exceljs` n'existait que par `unzipper` : elle disparaît avec lui. Inovexa n'écrit que des classeurs Excel (exports) et n'en lit jamais : le test `dependency-exceptions.spec.ts` interdit tout appel de lecture (`.xlsx.load`, `.xlsx.read`, `stream.xlsx`, `WorkbookReader`). Compatibilité tout de même vérifiée : écriture de 2 001 lignes, relecture complète (2 001 lignes), puis lecture en flux avec `unzipper` 0.12.5 (une feuille, 2 001 lignes).
- **`minimatch` 11 : GHSA-p9q2-3w37-w9wr (moyenne, versions 11.0.0 à 11.0.24) et GHSA-3924-r96c-gp9w (basse, versions 11.0.6 à 11.0.9).** Le plancher est **11.0.25** sur cinq overrides (`typeorm › glob`, `@nestjs/cli › glob`, `@typescript-eslint/typescript-estree`, `eslint`, `@eslint/config-array`) ; le verrou résout aujourd'hui la 11.0.31. Les autres lignes de `minimatch` (3.x, 5.x…) ne sont visées par aucun de ces avis.
- **Interface : `vitest` 3.2.7 → 4.1.12** (outil de test, `devDependencies`). Corrige `tinypool` (deux avis critiques : GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr) et `@vitest/mocker` (GHSA-82fw-gwwq-j7x9, corrigé en 4.1.11 ; GHSA-qxg6-89mg-rqv8, corrigé en **4.1.12**, d'où ce plancher). Dans le même verrou : `cross-spawn` 7.0.6 → 7.1.2 (un avis critique et deux hauts, tous sous Windows) et `minimatch` 11.0.8 → 11.0.31. Les 541 tests de l'interface passent sous `vitest` 4.1.12 sans changement.
- **Le site publié ne change pas** : le build de production de l'interface, construit au même emplacement avant et après, donne les mêmes **225 fichiers statiques, aux mêmes empreintes SHA-256** ; deux constructions du commit d'avant donnent aussi le même résultat, donc la comparaison est fiable. Dans le verrou de l'interface, un seul paquet hors développement change de version : `source-map-js` 1.2.2 → 1.3.0 (le `postcss` des outils de développement le demande en `^1.3.0`, et le verrou n'en garde qu'une copie, partagée avec le `postcss` de `next`) ; la construction produit les mêmes fichiers.
- **Effet de bord utile** : l'ancienne chaîne d'`unzipper` 0.10 disparaît du verrou du serveur : 80 entrées retirées, 6 ajoutées, soit 481 → 405 paquets hors développement. Moins de paquets installés, moins de surface à surveiller.

## 3. Ce qui n'est pas corrigé, et pourquoi

Une alerte non corrigée n'est acceptable que si l'on dit pourquoi elle n'est pas atteinte, ce qui bloque la correction et ce qui ferait changer d'avis. Il en reste une, côté serveur.

### 3.1 `cron-parser`, embarqué par `pg-boss` (moyenne) : GHSA-r9w7-75q6-r884

- **L'alerte**, d'après `npm audit` : « Unbounded cron field expansion causes heap exhaustion (DoS) in `CronExpressionParser.parse()` », c'est-à-dire qu'analyser une expression cron peut épuiser la mémoire. Versions visées : `cron-parser` jusqu'à 5.10.0. `pg-boss` 10.4.2 demande `cron-parser` ^4.9.0 (la 4.9.0 est installée). Le texte complet de l'avis n'a pas pu être consulté : ce qui suit raisonne sur le chemin d'appel dans le code, pas sur la condition d'exploitation décrite par l'avis.
- **Pourquoi on la juge non atteinte** (lecture du code de `pg-boss` 10.4.2 et d'Inovexa, gardée par le test cité plus bas) :
  - dans `pg-boss`, `cron-parser` n'est appelé qu'à deux endroits de `src/timekeeper.js` : `shouldSendIt` (ligne 155), qui relit chaque ligne déjà enregistrée dans la table `pgboss.schedule`, et `schedule()` (ligne 174), qui valide l'expression d'une nouvelle planification ;
  - la seule façon d'écrire dans cette table est `schedule()` (son `INSERT`, dans `src/plans.js`) ; Inovexa n'appelle **jamais** `schedule` ni `unschedule`, n'écrit jamais dans le schéma `pgboss`, et `common/jobs/job-queue.service.ts` n'utilise que `start`, `stop`, `createQueue`, `work`, `send` et `on` ;
  - la table reste donc vide : `start` lance bien le chronomètre de `pg-boss`, mais il n'a aucune ligne à analyser, et aucune expression cron saisie par un utilisateur n'existe dans l'application ;
  - de plus, `pg-boss` ne démarre que si `JOBS_ENABLED=true` (`.env.example`).
- **Pourquoi pas de correction** : `npm audit` ne propose que `pg-boss` **12.43.0** (« correction disponible », marquée changement de version majeure), soit deux versions majeures au-dessus de la 10.4.2. Passer à `pg-boss` 12 est un chantier à part, à essayer sur une branche avec les tests de la file de tâches, pas un correctif de dépendance. Les différences d'API entre la 10 et la 12 n'ont pas été étudiées.
- **Garde-fou** : `backend/test/unit/dependency-exceptions.spec.ts` échoue si `pg-boss` est importé ailleurs que dans la file de tâches, si un code appelle `.schedule(` ou `.unschedule(`, si la file utilise une autre méthode de `pg-boss` que celles citées, si un code ou une migration écrit dans le schéma `pgboss`, ou si la version déclarée de `pg-boss` n'est plus en 10.x. Si ce test rougit, l'exception n'est plus vraie : lisez cette section avant de le contourner.
- **Ce qui ferait changer d'avis** : toute fonction qui laisse un utilisateur (ou un fichier importé) fournir une expression cron, ou tout code qui appelle `schedule`. Il faudrait alors passer à une version corrigée de `pg-boss` avant de livrer cette fonction.

## 4. Les demandes Dependabot ouvertes

Relevé du 30 décembre 2026 : **16 demandes ouvertes**. « Jobs non verts » = résultat de la CI **sur la branche de la demande telle qu'elle est aujourd'hui** (elle date d'avant la v18.4 : Dependabot la rejouera quand il la remettra à jour, et il faudra alors relire le résultat). Un rouge à cette date ne dit pas à lui seul que la mise à jour casse quelque chose.

| N° | Mise à jour | Jobs non verts | Marche à suivre |
|---|---|---|---|
| 2 | `upload-artifact` 4 → 7 | aucun | **Avec la n° 5**, le même jour : `backup.yml` (« Sauvegarde de la base ») dépose une sauvegarde chiffrée avec l'un et la reprend avec l'autre ; `ci.yml` utilise aussi `upload-artifact`. Après la fusion, lancer « Sauvegarde de la base » à la main (déclenchement manuel) pour prouver que dépôt et reprise fonctionnent ensemble. La lecture d'un dépôt de la version 7 par la version 8 n'a pas été vérifiée : c'est ce que cette exécution prouve. |
| 5 | `download-artifact` 4 → 8 | aucun | Voir n° 2. |
| 7 | `checkout` 4 → 7 | aucun | Seule, après lecture des notes de version : `checkout` est dans tous les workflows, une régression se verrait partout. |
| 6 | `setup-node` 4 → 6 | aucun | Idem. Les workflows demandent `node-version: 24` : vérifier dans le journal de la CI qu'il est toujours accepté. |
| 4 | `codeql-action` (`init`, `analyze`) 3 → 4 | aucun | Idem ; relire le résultat de l'analyse CodeQL (`security.yml`). |
| 3 | image Docker `node` 24-alpine → 26-alpine | API ; audits (serveur en échec, interface annulée) | **Ne pas fusionner telle quelle** : `engines` autorise Node `22.x \|\| 24.x` (serveur et interface), pas 26. Passer à Node 26 est une décision de version : `engines`, la CI (`node-version: 24`) et les `Dockerfile` ensemble. |
| 22 | Interface, groupe « mineures et correctifs » (7 : `next` 16.4.6 → 16.5.3, `chart.js`, `@playwright/test`, `@types/react`, `autoprefixer`, `eslint-config-next`, `postcss`) | audit du serveur | Attendu : la branche ne touche pas au serveur, et son audit du serveur échoue pour la raison que corrige la v18.4. Commenter `@dependabot rebase` après la v18.4, attendre une CI **toute verte**, puis lancer en local les séries `bureau` et `mobile` de Playwright (`frontend/e2e/README.md`) : `next` est le framework. |
| 21 | Serveur, groupe « mineures et correctifs » (11, dont `class-validator` 0.14 → 0.15, `reflect-metadata` 0.1 → 0.2, `pdfkit` 0.20 → 0.21, `@nestjs/throttler`, `eslint`, `typescript-eslint`, `prettier`) | API ; audit du serveur ; audit de l'interface (annulé) | **À traiter à part** : en version 0.x, une mise à jour « mineure » peut changer le comportement (règle de SemVer), et un outil de lint à jour peut changer le nombre d'avertissements alors que le plafond est **exactement 444**. Ne fusionner que si lint, tests unitaires et e2e sont verts ; sinon scinder le groupe. |
| 15, 16, 17 | `@nestjs/core` 11.2.9 → 12.6.3, `@nestjs/serve-static` 5.0.5 → 12.1.1, `@nestjs/schematics` 11.1.0 → 12.0.17 | API ; images Docker | **Un seul chantier, sur une branche d'essai.** D'après leurs `peerDependencies` dans le registre npm : `@nestjs/core` 12 et `@nestjs/serve-static` 12 demandent `@nestjs/common` ^12 (toute la famille `@nestjs/*` change donc de version majeure ensemble), et `@nestjs/schematics` 12 demande **`typescript` ^6**. Ne fusionner aucune des trois seule. |
| 14 | `typescript` 5.9.3 → 7.0.2 (serveur) | API ; images Docker ; Playwright | **Chantier à part, et incompatible avec la n° 17** : `@nestjs/schematics` 12 demande TypeScript ^6, cette demande installe la 7. Pas avant d'avoir une branche d'essai verte (compilateur, `ts-jest`, `typescript-eslint`, `nest build`). |
| 12 | `tailwindcss` 3.4.19 → 4.3.5 (interface) | aucun | Les vérifications ne regardent pas le rendu : **comparer les captures** (bureau, téléphone, thème sombre) avant de fusionner, et suivre le guide de migration de Tailwind 4 pour la configuration. |
| 11 | `vitest` 3.2.7 → 5.1.2 (interface) | aucun | **Moins urgente** : la v18.4 met déjà `vitest` en 4.1.12 et corrige les alertes. Dependabot recalculera la demande sur cette base (4.1.12 → 5.1.2) : une version majeure de plus, à traiter après les actions GitHub, en relançant `npx vitest run` (541 tests) et `npm run build`. |
| 10 | `eslint` 9.39.5 → 10.17.0 (interface) | API ; audits | **Chantier à part** : vérifier que `eslint-config-next` accepte ESLint 10 ; le plafond d'avertissements de l'interface est de 157 (154 aujourd'hui). |
| 9 | `@types/node` 20.19.43 → 26.6.11 (interface) | aucun | **Ne pas fusionner** : les types de Node 26 laisseraient écrire du code qui n'existe pas sous Node 22 et 24 (`engines`). Commenter `@dependabot ignore this major version`. |

Ordre conseillé : les actions GitHub (n° 2 et 5 ensemble, puis 7, 6, 4), puis le groupe de l'interface (n° 22) après sa mise à jour, puis le groupe du serveur (n° 21) à part, puis `vitest` (n° 11), et seulement en dernier les chantiers de version majeure (NestJS avec TypeScript, Tailwind, ESLint). **La configuration `.github/dependabot.yml` n'a pas été modifiée** : elle regroupe déjà les mineures et les correctifs.

## 5. Marche à suivre pour fusionner une demande

1. Ouvrir la demande sur GitHub et attendre des vérifications **toutes vertes**. Si la branche est ancienne ou en conflit : commenter `@dependabot rebase`.
2. Lire « Files changed » : un verrou seul est un changement de version à l'identique ; un `package.json` modifié change la plage acceptée.
3. Les versions majeures, une par une, jamais le même jour que d'autres : si quelque chose casse, la cause doit être évidente.
4. Après la fusion, sur votre machine : `git pull origin main`, puis `npm ci` dans `backend` et dans `frontend`, puis les commandes du § 6.

## 6. Refaire les mesures

```powershell
# Ce que fait la CI (production seulement) : doit finir sans erreur
cd backend;  npm audit --omit=dev --audit-level=high
cd ..\frontend; npm audit --omit=dev --audit-level=high

# Tout, outils de développement compris (informatif)
cd ..\backend;  npm audit
cd ..\frontend; npm audit

# Contrôles qui doivent rester verts après une mise à jour
cd ..\backend;  npm run lint; npx jest; npm run build
cd ..\frontend; npm run lint; npx vitest run; npm run build
```

Le plafond de `npm run lint` du serveur est **444** avertissements (exactement) et celui de l'interface **157** : une mise à jour d'outil de lint qui en ajoute fait échouer la tâche, à lire comme un signal et non comme une panne.
