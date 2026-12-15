import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Modules métier par secteur : une seule table, `sector_records`, pour tous les modules (ordres de fabrication, baux,
 * subventions…). Les définitions des modules vivent dans le code (modules/sector-modules/defs).
 *
 * La table est cloisonnée par société dès sa création (Row-Level Security, même politique que les autres tables : voir
 * docs/RLS.md). Refus par défaut : sans société déclarée par l'API, aucune ligne n'est visible.
 */
export class SectorModules1797342737570 implements MigrationInterface {
  name = 'SectorModules1797342737570';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "sector_records" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "module" character varying(60) NOT NULL, "reference" character varying(40) NOT NULL, "title" character varying(200) NOT NULL, "party" character varying(160), "status" character varying(30) NOT NULL, "amount" numeric(14,2) NOT NULL DEFAULT '0', "quantity" numeric(14,3) NOT NULL DEFAULT '0', "recordDate" date, "dueDate" date, "data" jsonb NOT NULL DEFAULT '{}', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_c66aaee3968617f0cd47193f518" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sector_records_created" ON "sector_records" ("userId", "module", "createdAt")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sector_records_scope" ON "sector_records" ("userId", "module", "status")`);

    await queryRunner.query(`ALTER TABLE "sector_records" ENABLE ROW LEVEL SECURITY`);
    await queryRunner.query(`ALTER TABLE "sector_records" FORCE ROW LEVEL SECURITY`);
    await queryRunner.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "sector_records"`);
    await queryRunner.query(`CREATE POLICY "tenant_isolation" ON "sector_records" USING (app_tenant_matches("userId")) WITH CHECK (app_tenant_matches("userId"))`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP POLICY IF EXISTS "tenant_isolation" ON "sector_records"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sector_records_scope"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sector_records_created"`);
    await queryRunner.query(`DROP TABLE "sector_records"`);
  }
}
