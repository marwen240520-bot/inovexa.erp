import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Accueil des nouveaux clients : users.onboarding (jsonb, facultatif) garde ce que la personne a déjà vu à la première
 * ouverture de l'ERP — visite guidée, guide de démarrage, astuces de page, messages de bienvenue (voir
 * modules/onboarding/onboarding.ts).
 *
 * Les comptes qui existent déjà ont ouvert leur espace bien avant cette version : ils sont marqués « déjà accueillis »
 * (legacy) pour que rien ne s'ouvre tout seul chez eux. Ils gardent l'accès aux guides (menu « Guides et aide »), d'où ils
 * peuvent revoir la visite ou réafficher le guide de démarrage et les astuces.
 *
 * Migration ADDITIVE : une colonne nouvelle, renseignée seulement là où elle est vide ; aucune autre donnée n'est modifiée.
 * Idempotente ; « down » retire uniquement la colonne ajoutée.
 */
export class Onboarding1796200000000 implements MigrationInterface {
  name = 'Onboarding1796200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "onboarding" jsonb`);
    await queryRunner.query(
      `UPDATE "users" SET "onboarding" = jsonb_build_object('welcomeSeenAt', now(), 'messagesAt', now(), 'checklistHiddenAt', now(), 'tipsOff', true, 'legacy', true) WHERE "onboarding" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "onboarding"`);
  }
}
