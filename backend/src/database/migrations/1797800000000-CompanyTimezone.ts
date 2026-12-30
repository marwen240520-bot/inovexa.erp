import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Fuseau horaire de la société : companies.timezone (nom IANA, ex. « Africa/Tunis », « Asia/Dubai »). Il décide de la date « du jour »
 * que l'ERP pose par défaut sur une facture, un règlement, une écriture, un mouvement de stock (voir common/local-date.ts) : à Tunis,
 * entre 00:00 et 01:00, la date UTC est encore celle de la veille.
 *
 * Migration ADDITIVE : une colonne nouvelle, NULLE par défaut — « automatique » : le fuseau du pays de la société (common/timezones.ts).
 * Aucune donnée n'est modifiée et aucune société ne change de réglage ; la table « companies » garde ses politiques par société (la
 * colonne ajoutée n'y change rien). Pas de contrainte CHECK : un nom IANA ne s'exprime pas en SQL, le service le valide (Intl).
 * Idempotente ; « down » retire uniquement la colonne ajoutée.
 */
export class CompanyTimezone1797800000000 implements MigrationInterface {
  name = 'CompanyTimezone1797800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "timezone" character varying(64)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "timezone"`);
  }
}
