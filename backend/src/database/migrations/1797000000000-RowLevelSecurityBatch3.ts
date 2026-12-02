import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Row-Level Security — lot 3 : les deux tables rattachées à la société par « clientId » (et non « userId ») :
 * `shipments` (expéditions) et `client_modules` (modules activés). Même fonction app_tenant_matches que les lots précédents :
 * aucune société définie = tout est permis, donc sans effet tant que RLS_ENABLED=true n'est pas activé. Voir docs/RLS.md.
 */
const PROTECTED = ['shipments', 'client_modules'];

export class RowLevelSecurityBatch31797000000000 implements MigrationInterface {
  name = 'RowLevelSecurityBatch31797000000000';

  public async up(q: QueryRunner): Promise<void> {
    for (const t of PROTECTED) {
      await q.query(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY`);
      await q.query(`ALTER TABLE "${t}" FORCE ROW LEVEL SECURITY`);
      await q.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "${t}"`);
      await q.query(`CREATE POLICY "tenant_isolation" ON "${t}" USING (app_tenant_matches("clientId")) WITH CHECK (app_tenant_matches("clientId"))`);
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    for (const t of PROTECTED) {
      await q.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "${t}"`);
      await q.query(`ALTER TABLE "${t}" NO FORCE ROW LEVEL SECURITY`);
      await q.query(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY`);
    }
  }
}
