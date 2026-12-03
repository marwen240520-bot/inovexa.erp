## Ce qui change

<!-- En deux ou trois phrases : le problème, la solution, ce que l'utilisateur voit de différent. -->

## Comment vérifier

<!-- Les étapes pour constater le changement (écran, route, commande), et ce qu'on doit observer. -->

## Liste de contrôle

Cochez ce qui s'applique ; supprimez les lignes sans objet.

**Sécurité et données**
- [ ] Chaque corps de requête est un DTO validé (aucun `@Body() body: any`) ; un DTO qui touche à un rôle, un statut, un
      montant ou un propriétaire porte `@StrictFields()`.
- [ ] Toute lecture ou écriture est limitée à la société de l'utilisateur ; une tâche hors requête HTTP (cron, file, CLI)
      passe par `runInTenant(id, …)` ou `runAsSystem(…)`.
- [ ] Une nouvelle table de données d'une société a sa politique RLS dans une migration (`docs/RLS.md`).
- [ ] Aucun secret, `.env`, sauvegarde de base ni donnée réelle de client dans le commit.

**Base de données**
- [ ] Une entité modifiée a sa migration (`npm run migration:generate -- NomDeLaMigration`), réversible (`down`).

**Interface**
- [ ] Les appels à l'API passent par `api()` (`lib/api.ts`) et le jeton par `lib/token.ts`.
- [ ] Les textes visibles existent en français, anglais et espagnol.
- [ ] Captures d'écran jointes (avant / après) pour un changement visible.

**Tests**
- [ ] Tests ajoutés ou mis à jour : unitaires, de bout en bout (`backend/test/e2e`) ou navigateur (`frontend/e2e`).
- [ ] La CI est verte (le cliquet de qualité de l'interface ne peut que baisser).

## Risques et retour arrière

<!-- Ce qui pourrait casser en production, et comment revenir en arrière (revert, migration down, variable à remettre). -->
