import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Invitations d'équipe par lien sécurisé, et conversation personnelle avec l'assistant.
 *  - team_invitations : une invitation par collaborateur invité (société, adresse, nom, rôle, droits ajustés, échéance,
 *    état). Le lien envoyé par email contient un jeton aléatoire dont SEULE l'empreinte SHA-256 est gardée (`tokenHash`,
 *    index unique) : la base ne permet d'accepter aucune invitation. Le compte du collaborateur n'est créé qu'à l'acceptation.
 *    `sendLog` date chaque envoi (limite quotidienne par société).
 *  - ia_chats.actorId : personne qui a tenu la conversation avec l'assistant (null pour les messages d'avant : ils ne sont
 *    relus que par le propriétaire). Un membre ne lit plus la conversation d'un collègue.
 * Migration purement ADDITIVE (une table nouvelle, une colonne facultative) : aucune donnée existante n'est modifiée.
 * Idempotente ; « down » retire uniquement ce que « up » a ajouté.
 */
export class TeamInvitations1796100000000 implements MigrationInterface {
  name = 'TeamInvitations1796100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "team_invitations" ("id" SERIAL NOT NULL, "ownerId" integer NOT NULL, "email" character varying(190) NOT NULL, "name" character varying(80) NOT NULL, "role" character varying(20) NOT NULL, "extraPermissions" jsonb, "tokenHash" character varying(64) NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "invitedBy" integer NOT NULL, "acceptedAt" TIMESTAMP WITH TIME ZONE, "acceptedUserId" integer, "revokedAt" TIMESTAMP WITH TIME ZONE, "resendCount" integer NOT NULL DEFAULT '0', "lastSentAt" TIMESTAMP WITH TIME ZONE NOT NULL, "sendLog" jsonb NOT NULL DEFAULT '[]', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c14b443d431077f89344a3fd262" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_team_invitations_email" ON "team_invitations" ("email")`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_team_invitations_token" ON "team_invitations" ("tokenHash")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_team_invitations_owner" ON "team_invitations" ("ownerId", "createdAt")`);
    await queryRunner.query(`ALTER TABLE "ia_chats" ADD COLUMN IF NOT EXISTS "actorId" integer`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "ia_chats" DROP COLUMN IF EXISTS "actorId"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_team_invitations_owner"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."UQ_team_invitations_token"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_team_invitations_email"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "team_invitations"`);
  }
}
