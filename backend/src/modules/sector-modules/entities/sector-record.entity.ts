import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numericTransformer } from '../../../common/column-transformers';

/**
 * Un enregistrement d'un module métier de secteur (ordre de fabrication, bail, subvention…).
 * Une seule table sert tous les modules : `module` est le code complet (« manufacturing.work_orders »), et la définition du
 * module (sector-modules.defs.ts) dit quels champs, statuts et indicateurs il a. Cloisonnée par société comme les autres
 * tables (RLS : voir la migration SectorModules et docs/RLS.md).
 */
@Entity('sector_records')
@Index('IDX_sector_records_scope', ['userId', 'module', 'status'])
@Index('IDX_sector_records_created', ['userId', 'module', 'createdAt'])
@Index('IDX_sector_records_parent', ['userId', 'parentId'])
export class SectorRecord {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @Column({ type: 'varchar', length: 60 })
  module: string;

  /** Référence lisible et continue par module et par année (OF-2026-00012). */
  @Column({ type: 'varchar', length: 40 })
  reference: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  /** Client, fournisseur, chauffeur, bailleur… selon le module. */
  @Column({ type: 'varchar', length: 160, nullable: true })
  party: string | null;

  @Column({ type: 'varchar', length: 30 })
  status: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numericTransformer })
  amount: number;

  @Column({ type: 'numeric', precision: 14, scale: 3, default: 0, transformer: numericTransformer })
  quantity: number;

  @Column({ type: 'date', nullable: true })
  recordDate: string | null;

  @Column({ type: 'date', nullable: true })
  dueDate: string | null;

  /** Fiches du cœur de l'ERP auxquelles l'enregistrement se rattache (vérifiées dans la société à l'enregistrement). */
  @Column({ type: 'int', nullable: true })
  clientId: number | null;

  @Column({ type: 'int', nullable: true })
  supplierId: number | null;

  @Column({ type: 'int', nullable: true })
  productId: number | null;

  @Column({ type: 'int', nullable: true })
  employeeId: number | null;

  /** Enregistrement parent, d'un autre module du même secteur (ordre de fabrication → nomenclature, loyer → bail…). */
  @Column({ type: 'int', nullable: true })
  parentId: number | null;

  /** Date à laquelle le stock a été mouvementé (clôture d'un ordre de fabrication) : on ne le fait qu'une fois. */
  @Column({ type: 'timestamptz', nullable: true })
  stockPostedAt: Date | null;

  /** Brouillon de facture créé depuis cet enregistrement (module Documents) : on ne facture pas deux fois. */
  @Column({ type: 'int', nullable: true })
  documentId: number | null;

  /** Champs propres au module, validés d'après sa définition. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  data: Record<string, unknown>;

  /**
   * Archivage : un enregistrement n'est JAMAIS supprimé par l'API. « Supprimer » l'archive (il quitte les listes, les totaux et
   * les indicateurs), et il peut être restauré. Voir sector_record_events pour l'historique.
   */
  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  archivedBy: number | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
