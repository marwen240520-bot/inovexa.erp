import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Invitation d'un collaborateur dans l'équipe d'une société.
 *
 * Le compte du collaborateur n'existe PAS tant que l'invitation n'est pas acceptée : c'est la personne invitée qui choisit
 * son mot de passe, après avoir ouvert le lien reçu par email — ce qui prouve au passage que l'adresse est bien la sienne.
 * Le lien contient un jeton aléatoire de 32 octets ; seule son empreinte SHA-256 est gardée ici (`tokenHash`). Le jeton
 * lui-même n'est jamais enregistré ni renvoyé par l'API : une copie de la base ne permet d'accepter aucune invitation.
 *
 * États (calculés, voir invitationStatus) : en attente · expirée (`expiresAt` passé) · acceptée (`acceptedAt`) · annulée (`revokedAt`).
 */
@Entity('team_invitations')
@Index('IDX_team_invitations_owner', ['ownerId', 'createdAt'])
export class TeamInvitation {
  @PrimaryGeneratedColumn()
  id: number;

  /** La société qui invite : identifiant du compte propriétaire (users.id). */
  @Column({ type: 'int' })
  ownerId: number;

  /** Adresse invitée, toujours en minuscules. */
  @Index('IDX_team_invitations_email')
  @Column({ type: 'varchar', length: 190 })
  email: string;

  /** Nom affiché (lettres, espaces, apostrophes, traits d'union et points : il est imprimé dans l'email). */
  @Column({ type: 'varchar', length: 80 })
  name: string;

  /** Rôle d'équipe attribué à l'acceptation (manager, sales, accountant, storekeeper, viewer) — jamais propriétaire ni administrateur. */
  @Column({ type: 'varchar', length: 20 })
  role: string;

  /** Droits ajoutés ou retirés au rôle, copiés sur le compte à l'acceptation. */
  @Column({ type: 'jsonb', nullable: true })
  extraPermissions: string[] | null;

  /** Empreinte SHA-256 (hexadécimal) du jeton du lien. Renvoyer l'invitation la remplace : l'ancien lien ne vaut plus rien. */
  @Index('UQ_team_invitations_token', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  tokenHash: string;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  /** Personne qui a invité (users.id). */
  @Column({ type: 'int' })
  invitedBy: number;

  @Column({ type: 'timestamptz', nullable: true })
  acceptedAt: Date | null;

  /** Compte créé par l'acceptation (users.id). */
  @Column({ type: 'int', nullable: true })
  acceptedUserId: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  /** Nombre de renvois (0 = envoyée une seule fois). */
  @Column({ type: 'int', default: 0 })
  resendCount: number;

  @Column({ type: 'timestamptz' })
  lastSentAt: Date;

  /** Date de chaque envoi (création puis renvois), au format ISO : sert à la limite quotidienne d'envois de la société. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  sendLog: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

export type InvitationStatus = 'pending' | 'expired' | 'accepted' | 'revoked';

export function invitationStatus(inv: Pick<TeamInvitation, 'acceptedAt' | 'revokedAt' | 'expiresAt'>, now = new Date()): InvitationStatus {
  if (inv.acceptedAt) return 'accepted';
  if (inv.revokedAt) return 'revoked';
  return new Date(inv.expiresAt).getTime() > now.getTime() ? 'pending' : 'expired';
}
