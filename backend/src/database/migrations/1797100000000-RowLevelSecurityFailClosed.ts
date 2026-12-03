import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Row-Level Security — REFUS PAR DÉFAUT.
 *
 * Avant : une connexion sans société définie (`app.user_id` vide ou jamais posé) voyait TOUTES les lignes des 44 tables protégées.
 * Un code qui tournait hors du contexte d'une requête (tâche de fond, minuterie, nouveau point d'entrée) contournait donc
 * le cloisonnement sans que personne ne le remarque.
 *
 * Maintenant, toutes les politiques `tenant_isolation` (elles passent par `app_tenant_matches`) suivent trois cas :
 *   - '<id>' : seules les lignes de cette société ;
 *   - '*'    : toutes les lignes — contexte système DÉCLARÉ par l'API (routes publiques, administrateurs, transporteurs,
 *              migrations, RLS coupé) ou par un outil (PGOPTIONS="-c app.user_id=*" pour pg_dump, psql…) ;
 *   - rien   : AUCUNE ligne visible, aucune écriture acceptée.
 *
 * Sans effet pour un super-utilisateur ou un rôle BYPASSRLS (PostgreSQL ne leur applique jamais les politiques).
 * L'API de cette version pose toujours la valeur : '*' quand RLS_ENABLED=false, donc aucun changement de comportement dans ce cas.
 *
 * « down » rétablit l'ancienne règle (aucune société définie = tout permis).
 */
export class RowLevelSecurityFailClosed1797100000000 implements MigrationInterface {
  name = 'RowLevelSecurityFailClosed1797100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION app_tenant_matches(row_user_id integer) RETURNS boolean
      LANGUAGE sql STABLE AS $$
        SELECT CASE coalesce(current_setting('app.user_id', true), '')
          WHEN '*' THEN true
          WHEN '' THEN false
          ELSE row_user_id = current_setting('app.user_id', true)::integer
        END
      $$`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION app_tenant_matches(row_user_id integer) RETURNS boolean
      LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('app.user_id', true), '') IS NULL
            OR row_user_id = nullif(current_setting('app.user_id', true), '')::integer
      $$`);
  }
}
