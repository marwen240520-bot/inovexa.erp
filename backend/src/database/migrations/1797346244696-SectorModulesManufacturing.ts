import { MigrationInterface, QueryRunner } from 'typeorm';

/** Migration générée par scripts/db/make-migration.ts — SQL idempotent (voir l'en-tête du script). */
export class SectorModulesManufacturing1797346244696 implements MigrationInterface {
  name = 'SectorModulesManufacturing1797346244696';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "sector_record_lines" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "recordId" integer NOT NULL, "productId" integer NOT NULL, "quantity" numeric(14,3) NOT NULL, "position" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_9b6c48f609d6eb9b1cdb2e3531e" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sector_lines_record" ON "sector_record_lines" ("userId", "recordId")`);
    await queryRunner.query(`ALTER TABLE "sector_records" ADD COLUMN IF NOT EXISTS "stockPostedAt" TIMESTAMP WITH TIME ZONE`);
    // Cloisonnement par société (RLS fail-closed), comme sector_records : voir docs/RLS.md.
    await queryRunner.query(`ALTER TABLE "sector_record_lines" ENABLE ROW LEVEL SECURITY`);
    await queryRunner.query(`ALTER TABLE "sector_record_lines" FORCE ROW LEVEL SECURITY`);
    await queryRunner.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "sector_record_lines"`);
    await queryRunner.query(`CREATE POLICY "tenant_isolation" ON "sector_record_lines" USING (app_tenant_matches("userId")) WITH CHECK (app_tenant_matches("userId"))`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "sector_record_lines"`);
    await queryRunner.query(`ALTER TABLE "sector_records" DROP COLUMN "stockPostedAt"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sector_lines_record"`);
    await queryRunner.query(`DROP TABLE "sector_record_lines"`);
  }
}
