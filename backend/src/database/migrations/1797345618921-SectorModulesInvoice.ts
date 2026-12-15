import { MigrationInterface, QueryRunner } from 'typeorm';

/** Migration générée par scripts/db/make-migration.ts — SQL idempotent (voir l'en-tête du script). */
export class SectorModulesInvoice1797345618921 implements MigrationInterface {
  name = 'SectorModulesInvoice1797345618921';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sector_records" ADD COLUMN IF NOT EXISTS "documentId" integer`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sector_records" DROP COLUMN "documentId"`);
  }
}
