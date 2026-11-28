import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * Abonnement Paddle d'un compte : copie locale de l'état tenu par Paddle (statut, prochaine échéance, changement
 * programmé). Elle est mise à jour UNIQUEMENT par les notifications signées de Paddle (subscription.*) — voir
 * PaddleBillingService. L'accès à l'ERP, lui, reste décidé par users.subscriptionEnd : cette table sert à savoir si
 * un renouvellement automatique est en cours, à l'afficher au client et à le piloter (résiliation, pause).
 */
@Entity('paddle_subscriptions')
@Index('UQ_paddle_subscriptions_subscription', ['subscriptionId'], { unique: true })
@Index('IDX_paddle_subscriptions_user', ['userId'])
export class PaddleSubscription {
  @PrimaryGeneratedColumn()
  id: number;

  /** Compte (propriétaire) abonné. */
  @Column()
  userId: number;

  /** Identifiant Paddle de l'abonnement (sub_…). */
  @Column({ type: 'varchar', length: 40 })
  subscriptionId: string;

  /** Identifiant Paddle du client (ctm_…). */
  @Column({ type: 'varchar', length: 40, nullable: true })
  customerId: string | null;

  /** active | trialing | past_due | paused | canceled (valeurs de Paddle). */
  @Column({ type: 'varchar', length: 12, default: 'active' })
  status: string;

  @Column({ type: 'varchar', length: 40, nullable: true })
  planCode: string | null;

  /** monthly | annual */
  @Column({ type: 'varchar', length: 10, nullable: true })
  billingCycle: string | null;

  /** Prix Paddle facturé à chaque échéance (pri_…). */
  @Column({ type: 'varchar', length: 40, nullable: true })
  priceId: string | null;

  @Column({ type: 'varchar', length: 3, nullable: true })
  currency: string | null;

  /** Prochain prélèvement prévu par Paddle ; null quand l'abonnement est résilié ou en pause. */
  @Column({ type: 'timestamptz', nullable: true })
  nextBilledAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  currentPeriodStart: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  currentPeriodEnd: Date | null;

  /** Changement programmé chez Paddle : cancel | pause | resume ; null = aucun. */
  @Column({ type: 'varchar', length: 10, nullable: true })
  scheduledAction: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  scheduledAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  pausedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  canceledAt: Date | null;

  /** Date (occurred_at) de la dernière notification appliquée : une notification plus ancienne, arrivée en retard, est ignorée. */
  @Column({ type: 'timestamptz', nullable: true })
  lastEventAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

/**
 * Journal des notifications reçues d'un prestataire de paiement (Paddle). Sert d'abord à ne JAMAIS traiter deux fois le
 * même événement (index unique sur son identifiant), ensuite à comprendre ce qui s'est passé : chaque notification
 * garde son état (processed, ignored, failed) et le message d'erreur éventuel. Seules les notifications dont la
 * signature a été vérifiée y entrent.
 */
@Entity('payment_webhook_events')
@Index('UQ_payment_webhook_events_event', ['provider', 'eventId'], { unique: true })
@Index('IDX_payment_webhook_events_entity', ['entityId'])
export class PaymentWebhookEvent {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 30 })
  provider: string;

  /** Identifiant de l'événement chez le prestataire (Paddle : evt_…). */
  @Column({ type: 'varchar', length: 80 })
  eventId: string;

  /** transaction.completed, subscription.updated, adjustment.updated… */
  @Column({ type: 'varchar', length: 60 })
  eventType: string;

  /** Objet concerné (txn_…, sub_…, adj_…). */
  @Column({ type: 'varchar', length: 80, nullable: true })
  entityId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  occurredAt: Date | null;

  /** received | processing | processed | ignored | failed */
  @Column({ type: 'varchar', length: 12, default: 'received' })
  status: string;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  /** Moment où un traitement a pris l'événement en charge (un traitement interrompu est repris après deux minutes). */
  @Column({ type: 'timestamptz', nullable: true })
  claimedAt: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  error: string | null;

  /** Ce que le traitement a fait de l'événement (court résumé lisible par l'administrateur). */
  @Column({ type: 'varchar', length: 200, nullable: true })
  outcome: string | null;

  @Column({ type: 'jsonb', nullable: true })
  payload: any;

  @CreateDateColumn({ type: 'timestamptz' })
  receivedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  processedAt: Date | null;
}
