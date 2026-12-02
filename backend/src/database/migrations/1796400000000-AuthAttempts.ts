import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Table « auth_attempts » : compteurs de tentatives (connexion, code de vérification, mot de passe oublié…) partagés
 * entre les instances de l'API et conservés au redémarrage (voir LoginThrottleService).
 *
 * Migration ADDITIVE : une table neuve, aucune donnée existante touchée. Idempotente ; « down » ne retire que cette table.
 */
export class AuthAttempts1796400000000 implements MigrationInterface {
  name = 'AuthAttempts1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "auth_attempts" ("key" character varying(400) NOT NULL, "count" integer NOT NULL DEFAULT '0', "resetAt" bigint NOT NULL DEFAULT '0', "blockedUntil" bigint NOT NULL DEFAULT '0', CONSTRAINT "PK_auth_attempts_key" PRIMARY KEY ("key"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "auth_attempts"`);
  }
}
