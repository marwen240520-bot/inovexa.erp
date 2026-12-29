import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Langue des documents PDF : companies.documentLanguage (fr, en ou es). Elle décide des libellés imprimés sur les devis, factures,
 * bons et avoirs (voir modules/documents/pdf-labels.ts) ; chaque téléchargement peut en choisir une autre avec ?lang=.
 *
 * Migration ADDITIVE : une colonne nouvelle, « fr » par défaut — les sociétés qui existent déjà continuent d'imprimer leurs
 * documents exactement comme avant. Aucune donnée n'est modifiée ; la table « companies » garde ses politiques par société (la
 * colonne ajoutée n'y change rien). Idempotente ; « down » retire uniquement la colonne ajoutée.
 */
export class DocumentLanguage1797700000000 implements MigrationInterface {
  name = 'DocumentLanguage1797700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "documentLanguage" character varying(2) NOT NULL DEFAULT 'fr'`);
    await queryRunner.query(`ALTER TABLE "companies" DROP CONSTRAINT IF EXISTS "CHK_companies_documentLanguage"`);
    await queryRunner.query(`ALTER TABLE "companies" ADD CONSTRAINT "CHK_companies_documentLanguage" CHECK ("documentLanguage" IN ('fr', 'en', 'es'))`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" DROP CONSTRAINT IF EXISTS "CHK_companies_documentLanguage"`);
    await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "documentLanguage"`);
  }
}
