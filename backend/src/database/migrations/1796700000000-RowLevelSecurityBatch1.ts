import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Row-Level Security — lot 1 : tables simples rattachées à une société par « userId » et sans compteur légal.
 * Même politique que RowLevelSecurityPilot (fonction app_tenant_matches) : aucune société définie = tout est permis, donc
 * sans effet tant que RLS_ENABLED=true n'est pas activé. Voir docs/RLS.md.
 *
 * « down » retire les politiques de ces tables uniquement.
 */
const PROTECTED = [
  'suppliers', 'warehouses', 'expenses', 'employees', 'departments', 'price_lists', 'budgets', 'appointments',
  'objectives', 'projects', 'project_tasks', 'leave_requests', 'payslips', 'bank_accounts', 'saved_reports', 'crm_interactions',
];

export class RowLevelSecurityBatch11796700000000 implements MigrationInterface {
  name = 'RowLevelSecurityBatch11796700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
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
  }
}
