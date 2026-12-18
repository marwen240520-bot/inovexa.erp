import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Archivage des produits (phase 2 — intégrité des données).
 *
 * Un produit déjà utilisé (documents, stock, achats…) ne peut plus être supprimé : on l'ARCHIVE. La colonne est ajoutée avec la
 * valeur « vrai » : tous les produits existants restent actifs, rien ne change tant que personne n'archive. SQL idempotent
 * (rejouable) et additif : aucune donnée n'est modifiée ni supprimée.
 */
export class ProductsArchive1797390000000 implements MigrationInterface {
  name = 'ProductsArchive1797390000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "isActive" boolean NOT NULL DEFAULT true`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN IF EXISTS "isActive"`);
  }
}
