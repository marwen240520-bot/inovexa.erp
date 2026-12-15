import { MigrationInterface, QueryRunner } from 'typeorm';

/** Migration générée par scripts/db/make-migration.ts — SQL idempotent (voir l'en-tête du script). */
export class SectorModulesLinks1797344904126 implements MigrationInterface {
  name = 'SectorModulesLinks1797344904126';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sector_records" ADD COLUMN IF NOT EXISTS "clientId" integer`);
    await queryRunner.query(`ALTER TABLE "sector_records" ADD COLUMN IF NOT EXISTS "supplierId" integer`);
    await queryRunner.query(`ALTER TABLE "sector_records" ADD COLUMN IF NOT EXISTS "productId" integer`);
    await queryRunner.query(`ALTER TABLE "sector_records" ADD COLUMN IF NOT EXISTS "employeeId" integer`);
    await queryRunner.query(`ALTER TABLE "sector_records" ADD COLUMN IF NOT EXISTS "parentId" integer`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sector_records_parent" ON "sector_records" ("userId", "parentId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_sector_records_parent"`);
    await queryRunner.query(`ALTER TABLE "sector_records" DROP COLUMN "parentId"`);
    await queryRunner.query(`ALTER TABLE "sector_records" DROP COLUMN "employeeId"`);
    await queryRunner.query(`ALTER TABLE "sector_records" DROP COLUMN "productId"`);
    await queryRunner.query(`ALTER TABLE "sector_records" DROP COLUMN "supplierId"`);
    await queryRunner.query(`ALTER TABLE "sector_records" DROP COLUMN "clientId"`);
  }
}
