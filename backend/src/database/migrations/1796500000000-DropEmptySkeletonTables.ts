import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Suppression des tables des modules squelettes « customers », « export » et « search » (supprimés du code : jamais utilisés
 * par l'interface, sans lien avec une société). Chaque table n'est supprimée QUE SI elle est vide : si l'une contient des
 * lignes, elle est conservée (un avertissement est écrit) et rien n'est perdu.
 *
 * « down » recrée les tables vides, telles qu'elles étaient dans la migration de base.
 */
export class DropEmptySkeletonTables1796500000000 implements MigrationInterface {
  name = 'DropEmptySkeletonTables1796500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['customers', 'export', 'search']) {
      await queryRunner.query(`
        DO $$
        BEGIN
          IF to_regclass('public."${table}"') IS NOT NULL THEN
            IF NOT EXISTS (SELECT 1 FROM "${table}" LIMIT 1) THEN
              DROP TABLE "${table}";
            ELSE
              RAISE WARNING 'Table "${table}" conservée : elle contient des données.';
            END IF;
          END IF;
        END $$;
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['customers', 'export', 'search']) {
      await queryRunner.query(
        `CREATE TABLE IF NOT EXISTS "${table}" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_${table}_skeleton" PRIMARY KEY ("id"))`,
      );
    }
  }
}
