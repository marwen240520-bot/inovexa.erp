import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Paiement international par Paddle Billing (bac à sable), à côté de Flouci qui reste en place.
 *  - paddle_subscriptions : copie locale de l'abonnement Paddle d'un compte (statut, prochaine échéance, changement programmé) ;
 *  - payment_webhook_events : journal des notifications signées, avec un index unique sur l'identifiant de l'événement —
 *    c'est lui qui empêche de traiter deux fois la même notification ;
 *  - users.paddleCustomerId, plans.paddleProductId / paddlePrices, subscription_payments.providerSubscriptionRef : identifiants Paddle ;
 *  - index unique sur la transaction Paddle d'un paiement : une transaction ne peut donner qu'un paiement, donc qu'une activation.
 * Migration purement ADDITIVE (tables nouvelles, colonnes facultatives) : aucune donnée existante n'est modifiée.
 * Idempotente ; « down » retire uniquement ce que « up » a ajouté.
 */
export class PaddleBilling1796000000000 implements MigrationInterface {
  name = 'PaddleBilling1796000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "paddle_subscriptions" ("id" SERIAL NOT NULL, "userId" integer NOT NULL, "subscriptionId" character varying(40) NOT NULL, "customerId" character varying(40), "status" character varying(12) NOT NULL DEFAULT 'active', "planCode" character varying(40), "billingCycle" character varying(10), "priceId" character varying(40), "currency" character varying(3), "nextBilledAt" TIMESTAMP WITH TIME ZONE, "currentPeriodStart" TIMESTAMP WITH TIME ZONE, "currentPeriodEnd" TIMESTAMP WITH TIME ZONE, "scheduledAction" character varying(10), "scheduledAt" TIMESTAMP WITH TIME ZONE, "pausedAt" TIMESTAMP WITH TIME ZONE, "canceledAt" TIMESTAMP WITH TIME ZONE, "lastEventAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3229d6ca580d62a820d3f8ea9da" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_paddle_subscriptions_user" ON "paddle_subscriptions" ("userId")`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_paddle_subscriptions_subscription" ON "paddle_subscriptions" ("subscriptionId")`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "payment_webhook_events" ("id" SERIAL NOT NULL, "provider" character varying(30) NOT NULL, "eventId" character varying(80) NOT NULL, "eventType" character varying(60) NOT NULL, "entityId" character varying(80), "occurredAt" TIMESTAMP WITH TIME ZONE, "status" character varying(12) NOT NULL DEFAULT 'received', "attempts" integer NOT NULL DEFAULT '0', "claimedAt" TIMESTAMP WITH TIME ZONE, "error" character varying(500), "outcome" character varying(200), "payload" jsonb, "receivedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "processedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_750875e71d97974be92cee813ba" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_payment_webhook_events_entity" ON "payment_webhook_events" ("entityId")`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_payment_webhook_events_event" ON "payment_webhook_events" ("provider", "eventId")`);
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "paddleCustomerId" character varying(40)`);
    await queryRunner.query(`ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "paddleProductId" character varying(40)`);
    await queryRunner.query(`ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "paddlePrices" jsonb`);
    await queryRunner.query(`ALTER TABLE "subscription_payments" ADD COLUMN IF NOT EXISTS "providerSubscriptionRef" character varying(40)`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_subscription_payments_paddle_ref" ON "subscription_payments" ("providerRef") WHERE "provider" = 'paddle' AND "providerRef" IS NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."UQ_subscription_payments_paddle_ref"`);
    await queryRunner.query(`ALTER TABLE "subscription_payments" DROP COLUMN IF EXISTS "providerSubscriptionRef"`);
    await queryRunner.query(`ALTER TABLE "plans" DROP COLUMN IF EXISTS "paddlePrices"`);
    await queryRunner.query(`ALTER TABLE "plans" DROP COLUMN IF EXISTS "paddleProductId"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "paddleCustomerId"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."UQ_payment_webhook_events_event"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_payment_webhook_events_entity"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "payment_webhook_events"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."UQ_paddle_subscriptions_subscription"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_paddle_subscriptions_user"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "paddle_subscriptions"`);
  }
}
