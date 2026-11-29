import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity('ia_chats')
export class IaChat {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  /**
   * Personne qui a tenu cette conversation (users.id). Une conversation avec l'assistant est PERSONNELLE : un membre ne lit
   * pas celle du propriétaire ni d'un collègue. Null = message d'avant cette colonne : seul le propriétaire le relit.
   */
  @Column({ type: 'int', nullable: true })
  actorId: number | null;

  @Column()
  role: string;

  @Column('text')
  content: string;

  @CreateDateColumn()
  createdAt: Date;
}
