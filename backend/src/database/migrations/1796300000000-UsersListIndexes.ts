import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Index de la table « users » pour les écrans d'administration (liste des comptes, vue d'ensemble) et le comptage des
 * membres d'équipe : sans eux, chaque requête lit toute la table.
 *  - IDX_users_owner     : membres d'une équipe (users.ownerId = …) et filtre « comptes propriétaires » ;
 *  - IDX_users_role_created : liste des comptes clients triée par date d'inscription.
 *
 * Migration ADDITIVE : seuls des index sont créés (aucune donnée, aucune colonne modifiée). Idempotente ; « down » ne
 * retire que ces deux index.
 */
export class UsersListIndexes1796300000000 implements MigrationInterface {
  name = 'UsersListIndexes1796300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_users_owner" ON "users" ("ownerId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_users_role_created" ON "users" ("role", "createdAt")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_users_role_created"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_users_owner"`);
  }
}
