import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Configuration initiale d'un nouveau compte : users.setupCompletedAt (timestamptz, facultatif) marque la fin de l'assistant
 * « Bienvenue » (profil, société, secteur) que l'on ouvre après l'inscription — voir modules/saas/account-setup.ts. L'inscription
 * ne demande plus que l'email, le mot de passe et l'acceptation des conditions ; le reste se renseigne dans cet assistant.
 *
 * Les comptes qui existent déjà ont donné nom, société, téléphone et secteur à l'ancienne inscription : ils sont marqués
 * « terminés » (à la date de leur création) pour que rien ne s'ouvre tout seul chez eux. Le tableau de bord continue de leur proposer
 * le guide de démarrage (photo de profil, fiche société…).
 *
 * Migration ADDITIVE : une colonne nouvelle, renseignée seulement là où elle est vide ; aucune autre donnée n'est modifiée (la table
 * « users » n'est pas soumise aux politiques par société : la mise à jour couvre toutes les lignes, y compris sous RLS).
 * Idempotente ; « down » retire uniquement la colonne ajoutée.
 */
export class AccountSetup1797660000000 implements MigrationInterface {
  name = 'AccountSetup1797660000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "setupCompletedAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`UPDATE "users" SET "setupCompletedAt" = COALESCE("createdAt", now()) WHERE "setupCompletedAt" IS NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "setupCompletedAt"`);
  }
}
