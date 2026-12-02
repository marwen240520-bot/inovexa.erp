import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * Compteur de tentatives (connexion, code de vérification, réinitialisation de mot de passe…), partagé entre toutes les
 * instances de l'API et conservé au redémarrage. Voir LoginThrottleService.
 *
 * `key` : « email|ip », « verify:email », « reset:email »… — `resetAt` et `blockedUntil` : millisecondes depuis 1970.
 */
@Entity('auth_attempts')
export class AuthAttempt {
  @PrimaryColumn({ type: 'varchar', length: 400 })
  key: string;

  @Column({ type: 'int', default: 0 })
  count: number;

  @Column({ type: 'bigint', default: 0 })
  resetAt: string;

  @Column({ type: 'bigint', default: 0 })
  blockedUntil: string;
}
