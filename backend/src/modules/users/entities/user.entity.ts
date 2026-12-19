import { Entity, Column, Index, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { encryptedColumn } from '../../../common/security/secret-box';

@Index('IDX_users_owner', ['ownerId'])
@Index('IDX_users_role_created', ['role', 'createdAt'])
@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  email: string;

  @Column()
  password: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  companyName: string;

  @Column({ nullable: true })
  phone: string;

  @Column({ default: 'client' })
  role: string;

  @Column({ nullable: true })
  avatar: string;

  @Column({ type: 'json', nullable: true, default: {} })
  modules: Record<string, boolean>;

  /** Historique : début de l'ancien abonnement (l'ERP est gratuit, plus rien ne le lit). */
  @Column({ type: 'timestamp', nullable: true })
  subscriptionStart: Date;

  /** Historique : fin de l'ancien abonnement (l'ERP est gratuit, plus rien ne le lit). */
  @Column({ type: 'timestamp', nullable: true })
  subscriptionEnd: Date;

  @Column({ default: true })
  isActive: boolean;

  // Membre d'équipe : id du compte propriétaire dont il utilise les données (null = propriétaire / administrateur).
  @Column({ type: 'int', nullable: true })
  ownerId: number | null;

  // Droits supplémentaires accordés à ce membre en plus de son rôle (ex. ['documents:validate']).
  @Column({ type: 'jsonb', nullable: true })
  extraPermissions: string[] | null;

  // Authentification à deux facteurs (TOTP).
  @Column({ type: 'varchar', length: 255, nullable: true, transformer: encryptedColumn })
  twoFactorSecret: string | null;

  @Column({ default: false })
  twoFactorEnabled: boolean;

  // Réinitialisation du mot de passe : on ne stocke que l'empreinte du lien envoyé par email.
  @Column({ type: 'varchar', length: 64, nullable: true })
  passwordResetHash: string | null;

  @Column({ type: 'timestamp', nullable: true })
  passwordResetExpires: Date | null;

  // Incrémenté pour déconnecter toutes les sessions (changement de mot de passe, « se déconnecter partout »).
  @Column({ type: 'int', default: 0 })
  tokenVersion: number;

  @Column({ type: 'timestamp', nullable: true })
  lastLoginAt: Date | null;

  // ───────────── SaaS : état du compte (valable pour le PROPRIÉTAIRE ; un membre d'équipe suit son propriétaire) ─────────────

  /**
   * ACTIVE | SUSPENDED | CANCELLED — voir modules/saas/account-access.ts. TRIAL et EXPIRED sont d'anciennes valeurs (essai
   * gratuit et abonnement, retirés) : un compte qui les porte encore est ouvert, comme ACTIVE.
   */
  @Column({ type: 'varchar', length: 12, default: 'ACTIVE' })
  accountStatus: string;

  /** Motif du dernier changement d'état (texte saisi par l'administrateur à la suspension ou à la fermeture). */
  @Column({ type: 'varchar', length: 200, nullable: true })
  statusReason: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  statusChangedAt: Date | null;

  /** Historique : ancien essai gratuit (plus rien ne le lit). */
  @Column({ type: 'timestamptz', nullable: true })
  trialStartedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  trialEndsAt: Date | null;

  /** Historique : échéance des anciens abonnements (plus rien ne la lit : rien n'expire). */
  @Column({ default: true })
  expiryEnforced: boolean;

  /** Code du secteur d'activité (table sectors). */
  @Column({ type: 'varchar', length: 40, nullable: true })
  sector: string | null;

  /** Historique : ancienne formule d'abonnement (plus rien ne la lit). */
  @Column({ type: 'varchar', length: 40, nullable: true })
  planCode: string | null;

  /** Historique : périodicité de l'ancien abonnement. */
  @Column({ type: 'varchar', length: 10, nullable: true })
  billingCycle: string | null;

  /** Historique : limite d'utilisateurs des anciennes formules (plus appliquée : utilisateurs illimités). */
  @Column({ type: 'int', nullable: true })
  userLimit: number | null;

  /** Historique : client de l'ancien prestataire de paiement. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  paddleCustomerId: string | null;

  /** self | google | admin (« apple » : ancienne valeur, la connexion avec Apple a été retirée) */
  @Column({ type: 'varchar', length: 12, default: 'admin' })
  signupSource: string;

  @Column({ type: 'timestamptz', nullable: true })
  emailVerifiedAt: Date | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  emailVerifyHash: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  emailVerifyExpires: Date | null;

  // Code de vérification à 6 chiffres envoyé par email : seule son empreinte (HMAC) est gardée, jamais le code.
  @Column({ type: 'varchar', length: 64, nullable: true })
  emailCodeHash: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  emailCodeExpires: Date | null;

  /** Essais faits sur le code en cours (le code est annulé après 5 erreurs). */
  @Column({ type: 'int', default: 0 })
  emailCodeAttempts: number;

  /** Dernier envoi d'un code : un nouvel envoi n'est possible qu'après une minute. */
  @Column({ type: 'timestamptz', nullable: true })
  emailCodeSentAt: Date | null;

  /** Langue des emails du compte (fr | en | es) : celle de l'écran au moment de l'inscription. */
  @Column({ type: 'varchar', length: 2, default: 'fr' })
  language: string;

  /** Identifiant Google (« sub » du jeton d'identité) quand le compte est relié à Google. */
  @Index('UQ_users_google_sub', { unique: true, where: '"googleSub" IS NOT NULL' })
  @Column({ type: 'varchar', length: 64, nullable: true })
  googleSub: string | null;

  /** Historique : identifiant de l'ancienne connexion avec Apple, retirée (plus rien ne le lit ni ne l'écrit). */
  @Index('UQ_users_apple_sub', { unique: true, where: '"appleSub" IS NOT NULL' })
  @Column({ type: 'varchar', length: 64, nullable: true })
  appleSub: string | null;

  /** Historique : rappels de fin d'essai et d'échéance déjà envoyés (plus aucun n'est envoyé). */
  @Column({ type: 'int', default: 0 })
  trialReminderStage: number;

  @Column({ type: 'int', default: 0 })
  renewalReminderStage: number;

  /**
   * Accueil de la personne à la première ouverture de l'ERP (visite guidée vue, guide de démarrage masqué, étapes cochées
   * à la main, astuces de page lues, messages de bienvenue déposés) — forme et règles : modules/onboarding/onboarding.ts.
   * null = jamais ouvert depuis l'arrivée de l'accueil : la visite guidée s'affiche. Les comptes ouverts avant ont été
   * marqués « déjà accueillis » par la migration Onboarding1796200000000.
   */
  @Column({ type: 'jsonb', nullable: true })
  onboarding: Record<string, any> | null;

  /**
   * Fin de la configuration initiale du compte (assistant « Bienvenue » : profil, société, secteur) — voir
   * modules/saas/account-setup.ts. null = à faire : un propriétaire inscrit avec seulement son email et son mot de passe y est
   * conduit après l'inscription ou la connexion. Les comptes ouverts avant l'arrivée de l'assistant, les comptes créés par
   * l'administrateur et les inscriptions qui fournissent déjà nom, société et secteur sont marqués terminés : rien ne s'ouvre
   * tout seul chez eux (migration AccountSetup1797660000000).
   */
  @Column({ type: 'timestamptz', nullable: true })
  setupCompletedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
