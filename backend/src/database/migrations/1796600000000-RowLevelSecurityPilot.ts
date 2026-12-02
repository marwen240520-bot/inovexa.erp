import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Row-Level Security — tables pilotes : « products », « categories », « clients ».
 *
 * Chaque table reçoit une politique « tenant_isolation » : une ligne n'est visible et modifiable que si son « userId » (la
 * société) est celui défini par l'API dans `app.user_id` pour la requête en cours (voir common/security/tenant-context.ts).
 *  - Aucune société définie (RLS_ENABLED absent, migrations, scripts, administrateurs, transporteurs) : TOUT est permis — le
 *    comportement d'avant. Appliquer cette migration ne change donc rien tant que RLS_ENABLED=true n'est pas activé.
 *  - FORCE ROW LEVEL SECURITY : le propriétaire des tables est lui aussi soumis aux politiques (un super-utilisateur ne l'est
 *    jamais — voir docs/RLS.md).
 *
 * Pour étendre à une autre table : ajouter son nom à PROTECTED ci-dessous dans une NOUVELLE migration (ne pas modifier celle-ci),
 * puis lancer toute la suite e2e avec RLS_ENABLED=true.
 *
 * « down » retire les politiques et désactive la protection de ces trois tables.
 */
const PROTECTED = ['products', 'categories', 'clients'];

export class RowLevelSecurityPilot1796600000000 implements MigrationInterface {
  name = 'RowLevelSecurityPilot1796600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // vrai si aucune société n'est définie pour la session, ou si la ligne appartient à la société définie
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION app_tenant_matches(row_user_id integer) RETURNS boolean
      LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('app.user_id', true), '') IS NULL
            OR row_user_id = nullif(current_setting('app.user_id', true), '')::integer
      $$`);
    for (const table of PROTECTED) {
      await queryRunner.query(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
      await queryRunner.query(`ALTER TABLE "${table}" FORCE ROW LEVEL SECURITY`);
      await queryRunner.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "${table}"`);
      await queryRunner.query(`CREATE POLICY "tenant_isolation" ON "${table}" USING (app_tenant_matches("userId")) WITH CHECK (app_tenant_matches("userId"))`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of PROTECTED) {
      await queryRunner.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "${table}"`);
      await queryRunner.query(`ALTER TABLE "${table}" NO FORCE ROW LEVEL SECURITY`);
      await queryRunner.query(`ALTER TABLE "${table}" DISABLE ROW LEVEL SECURITY`);
    }
    await queryRunner.query(`DROP FUNCTION IF EXISTS app_tenant_matches(integer)`);
  }
}
