import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { numericTransformer } from '../../../common/column-transformers';

/**
 * Ligne de détail d'un enregistrement de module de secteur : aujourd'hui les COMPOSANTS d'une nomenclature (produit du stock
 * × quantité pour un lot). Cloisonnée par société (RLS : voir la migration SectorModulesManufacturing).
 */
@Entity('sector_record_lines')
@Index('IDX_sector_lines_record', ['userId', 'recordId'])
export class SectorRecordLine {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @Column()
  recordId: number;

  /** Produit du catalogue (pas de clé étrangère : l'existence est vérifiée dans la société à l'écriture). */
  @Column()
  productId: number;

  @Column({ type: 'numeric', precision: 14, scale: 3, transformer: numericTransformer })
  quantity: number;

  @Column({ type: 'int', default: 0 })
  position: number;
}
