import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Journal d'un enregistrement de module de secteur : qui a créé, modifié (valeur avant → après), changé le statut, archivé
 * ou restauré, et quand. Écrit dans la MÊME transaction que le changement ; jamais modifié ni supprimé par l'API.
 * Cloisonné par société (RLS : voir la migration SectorModulesTrail).
 */
@Entity('sector_record_events')
@Index('IDX_sector_events_record', ['userId', 'recordId', 'createdAt'])
export class SectorRecordEvent {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @Column()
  recordId: number;

  /** Code complet du module (« manufacturing.work_orders »). */
  @Column({ type: 'varchar', length: 60 })
  module: string;

  /** create | update | status | archive | restore */
  @Column({ type: 'varchar', length: 20 })
  action: string;

  /** Personne qui a agi (membre d'équipe ou propriétaire) et son rôle. */
  @Column({ type: 'int', nullable: true })
  actorId: number | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  actorRole: string | null;

  /** { champ: [avant, après] } pour une modification ; vide pour les autres actions. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  changes: Record<string, [unknown, unknown]>;

  @CreateDateColumn()
  createdAt: Date;
}
