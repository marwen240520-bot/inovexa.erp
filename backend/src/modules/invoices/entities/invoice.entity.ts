import { Entity, Column, Index, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Le numéro d'opération est unique dans une société : une société ne peut pas bloquer la numérotation d'une autre.
@Entity('invoices')
@Index('IDX_invoices_user_date', ['userId', 'createdAt', 'id'])
@Index('IDX_invoices_user_client', ['userId', 'clientId'])
@Index('UQ_invoices_user_operation', ['userId', 'operationNumber'], { unique: true })
export class Invoice {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @Column()
  operationNumber: string;

  @Column()
  reference: string;

  @Column({ default: 'debit' })
  type: string;

  @Column({ nullable: true, type: 'int' })
  clientId: number | null;

  @Column({ nullable: true, type: 'int' })
  supplierId: number | null;

  @Column({ nullable: true })
  clientName: string;

  @Column({ nullable: true })
  supplierName: string;

  @Column({ nullable: true })
  clientEmail: string;

  @Column({ nullable: true })
  clientAddress: string;

  @Column({ nullable: true })
  clientPhone: string;

  @Column({ nullable: true })
  clientSiret: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'json', nullable: true })
  items: any[];

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  subtotalHT: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  amount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 20 })
  taxRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  taxAmount: number;

  @Column({ type: 'timestamp', nullable: true })
  dueDate: Date | null;

  @Column({ default: 'Net 30' })
  paymentTerms: string;

  // Moyen de paiement : cash | card | transfer | check | draft | mobile | other
  @Column({ type: 'varchar', length: 30, nullable: true })
  paymentMethod: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ default: 'pending' })
  status: string;

  // Document commercial (module Documents) dont cette ligne est le reflet : null pour une facture saisie ici.
  @Column({ type: 'int', nullable: true })
  documentId: number | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}