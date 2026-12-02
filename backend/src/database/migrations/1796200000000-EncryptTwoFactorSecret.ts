import { MigrationInterface, QueryRunner } from 'typeorm';
import { encryptSecret, isEncrypted } from '../../common/security/secret-box';

/**
 * Chiffre les secrets de double authentification (TOTP) déjà enregistrés en clair.
 *  - la colonne passe de 80 à 255 caractères (le secret chiffré est plus long) ;
 *  - chaque secret en clair est chiffré (AES-256-GCM, clé TOTP_ENCRYPTION_KEY ou JWT_SECRET) ;
 *  - idempotente : une valeur déjà chiffrée (préfixe « enc:v1: ») n'est pas touchée.
 * « down » ne déchiffre pas (la clé n'est pas toujours disponible) : il garde la colonne élargie — c'est sans danger.
 */
export class EncryptTwoFactorSecret1796200000000 implements MigrationInterface {
  name = 'EncryptTwoFactorSecret1796200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "twoFactorSecret" TYPE character varying(255)`);
    const rows: Array<{ id: number; twoFactorSecret: string }> = await queryRunner.query(`SELECT "id", "twoFactorSecret" FROM "users" WHERE "twoFactorSecret" IS NOT NULL AND "twoFactorSecret" <> ''`);
    for (const row of rows) {
      if (isEncrypted(row.twoFactorSecret)) continue;
      await queryRunner.query(`UPDATE "users" SET "twoFactorSecret" = $1 WHERE "id" = $2`, [encryptSecret(row.twoFactorSecret), row.id]);
    }
  }

  public async down(): Promise<void> {
    // Volontairement vide : ne pas déchiffrer ni rétrécir la colonne (perte de données possible).
  }
}
