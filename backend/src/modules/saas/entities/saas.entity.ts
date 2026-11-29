import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numericTransformer } from '../../../common/column-transformers';

/**
 * Réglages de la plateforme (une seule ligne, id = 1) : modifiables par l'administrateur.
 *
 * Inovexa ERP est gratuit : les colonnes marquées « historique » servaient à l'essai gratuit, aux formules et au paiement
 * des abonnements, retirés. Elles restent dans la table (aucune donnée supprimée, aucune migration à lancer) mais plus
 * aucun code ne les lit ni ne les modifie.
 */
@Entity('platform_settings')
export class PlatformSettings {
  @PrimaryGeneratedColumn()
  id: number;

  /** Historique : durée de l'ancien essai gratuit, en heures. */
  @Column({ type: 'int', default: 72 })
  trialHours: number;

  /**
   * true = à l'inscription par email, l'ERP reste fermé tant que le code à 6 chiffres reçu par email n'est pas saisi.
   * La règle ne s'applique que si le serveur sait envoyer des emails (SMTP configuré) : sans cela, personne ne recevrait
   * son code — voir SaasSettingsService.verificationRequired().
   */
  @Column({ default: true })
  requireEmailVerification: boolean;

  /** Historique : devise des anciennes formules. */
  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  /** Historique : TVA des anciennes formules. */
  @Column({ type: 'numeric', precision: 5, scale: 2, default: 19, transformer: numericTransformer })
  vatRate: number;

  /** Historique : paiements hors ligne des anciens abonnements. */
  @Column({ default: false })
  manualPayments: boolean;

  /** Historique : instructions de paiement des anciens abonnements. */
  @Column({ type: 'text', nullable: true })
  paymentInstructions: string | null;

  /** Historique : moyens de paiement des anciens abonnements. */
  @Column({ type: 'jsonb', nullable: true })
  paymentMethods: string[] | null;

  /** Historique : lien de paiement externe des anciens abonnements. */
  @Column({ type: 'varchar', length: 300, nullable: true })
  paymentLink: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  supportEmail: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  supportPhone: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  supportWhatsapp: string | null;

  /** Historique : identité de l'éditeur imprimée sur les anciens reçus de paiement. */
  @Column({ type: 'varchar', length: 160, nullable: true })
  issuerName: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  issuerTaxId: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  issuerAddress: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  issuerRegistry: string | null;

  /** Historique : rappel avant la fin de l'ancien essai gratuit. */
  @Column({ type: 'int', default: 24 })
  trialReminderHours: number;

  /** Historique : rappel avant l'échéance d'un ancien abonnement. */
  @Column({ type: 'int', default: 7 })
  renewalReminderDays: number;

  /** Les secteurs et prestations par défaut ont déjà été créés (ne pas les recréer si on les supprime). */
  @Column({ default: false })
  defaultsSeeded: boolean;

  /** Version du contenu de départ déjà reportée dans cette base (voir CATALOG_VERSION dans saas-defaults.ts). */
  @Column({ type: 'int', default: 1 })
  catalogVersion: number;

  @UpdateDateColumn()
  updatedAt: Date;
}

/**
 * Anciens messages des clients à l'administrateur. Le formulaire « Écrire à l'administrateur » a été retiré (tout se fait
 * en ligne) : cette table n'est plus alimentée, elle est conservée pour ne perdre aucun message déjà reçu.
 *
 * (Les anciennes tables du paiement des abonnements — plans, subscription_payments, paddle_subscriptions,
 * payment_webhook_events — sont aussi conservées telles quelles en base, sans entité : l'ERP est gratuit, plus rien ne
 * les lit ni ne les modifie.)
 */
@Entity('support_messages')
@Index('IDX_support_messages_user', ['userId', 'createdAt'])
export class SupportMessage {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @Column({ type: 'int', nullable: true })
  actorId: number | null;

  @Column({ type: 'varchar', length: 160 })
  subject: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'timestamptz', nullable: true })
  readAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
