import { Entity, Index, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('orders')
@Index('IDX_orders_user_date', ['userId', 'createdAt', 'id'])
@Index('IDX_orders_user_client', ['userId', 'clientId'])
@Index('IDX_orders_user_product', ['userId', 'productId'])
export class Order {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  // Colonnes de l'ancienne entité supprimée (liens ajoutés en base par scripts/correction.sql) :
  // conservées pour que la synchronisation ne les supprime pas.
  @Column({ nullable: true })
  clientId: number;

  @Column({ nullable: true })
  productId: number;

  @Column({ nullable: true })
  clientName: string;

  @Column({ nullable: true })
  productName: string;

  @Column({ default: 1 })
  quantity: number;

  @Column({ default: 0, type: 'decimal', precision: 10, scale: 2 })
  unitPrice: number;

  @Column({ default: 0, type: 'decimal', precision: 10, scale: 2 })
  total: number;

  @Column({ default: 'pending' })
  status: string;

  /** Document commercial créé à partir de la commande (devis, bon de livraison ou facture). */
  @Column({ type: 'int', nullable: true })
  documentId: number | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
