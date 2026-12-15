import { MigrationInterface, QueryRunner } from 'typeorm';

/** Migration générée par scripts/db/make-migration.ts — SQL idempotent (voir l'en-tête du script). */
export class SectorModulesTrail1797344162546 implements MigrationInterface {
  name = 'SectorModulesTrail1797344162546';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "sector_record_events" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "recordId" integer NOT NULL, "module" character varying(60) NOT NULL, "action" character varying(20) NOT NULL, "actorId" integer, "actorRole" character varying(30), "changes" jsonb NOT NULL DEFAULT '{}', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_e3084ea0f335d19a1514737d3c7" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sector_events_record" ON "sector_record_events" ("userId", "recordId", "createdAt")`);
    await queryRunner.query(`ALTER TABLE "sector_records" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "sector_records" ADD COLUMN IF NOT EXISTS "archivedBy" integer`);
    // Cloisonnement par société (RLS fail-closed), comme sector_records : voir docs/RLS.md.
    await queryRunner.query(`ALTER TABLE "sector_record_events" ENABLE ROW LEVEL SECURITY`);
    await queryRunner.query(`ALTER TABLE "sector_record_events" FORCE ROW LEVEL SECURITY`);
    await queryRunner.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "sector_record_events"`);
    await queryRunner.query(`CREATE POLICY "tenant_isolation" ON "sector_record_events" USING (app_tenant_matches("userId")) WITH CHECK (app_tenant_matches("userId"))`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "sector_record_events"`);
    await queryRunner.query(`ALTER TABLE "sector_records" DROP COLUMN "archivedBy"`);
    await queryRunner.query(`ALTER TABLE "sector_records" DROP COLUMN "archivedAt"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sector_events_record"`);
    await queryRunner.query(`DROP TABLE "sector_record_events"`);
  }
}
