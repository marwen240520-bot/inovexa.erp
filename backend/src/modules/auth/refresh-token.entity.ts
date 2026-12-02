import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Jeton de rafraîchissement (opaque, gardé dans un cookie HttpOnly). Seule son empreinte SHA-256 est stockée.
 * Chaque jeton ne sert qu'UNE fois : il est remplacé par un nouveau de la même « famille ». Si un jeton déjà utilisé est
 * présenté de nouveau (vol probable), toute la famille est révoquée. Voir RefreshTokenService.
 */
@Entity('refresh_tokens')
@Index('UQ_refresh_tokens_hash', ['tokenHash'], { unique: true })
@Index('IDX_refresh_tokens_family', ['familyId'])
@Index('IDX_refresh_tokens_user', ['userId'])
export class RefreshToken {
  @PrimaryGeneratedColumn()
  id: number;

  /** Personne connectée (membre d'équipe ou propriétaire) : users.id, comme le « userId » du jeton d'accès. */
  @Column({ type: 'int' })
  userId: number;

  @Column({ type: 'varchar', length: 36 })
  familyId: string;

  @Column({ type: 'varchar', length: 64 })
  tokenHash: string;

  /** users.tokenVersion au moment de l'émission : un changement de mot de passe ou « se déconnecter partout » invalide le jeton. */
  @Column({ type: 'int', default: 0 })
  tokenVersion: number;

  /** Début de la famille : la session ne peut pas être prolongée au-delà de REFRESH_ABSOLUTE_DAYS. */
  @Column({ type: 'timestamptz' })
  familyStartedAt: Date;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
