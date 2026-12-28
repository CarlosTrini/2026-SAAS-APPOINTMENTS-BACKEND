import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'client_history' })
@Index('idx_client_history_client_date', ['clientId', 'performedAt'])
@Index('idx_client_history_org_hq_next', [
  'organizationId',
  'headquarterId',
  'nextVisitRecommendation',
])
@Index('idx_client_history_appointment', ['appointmentId'])
@Index('idx_client_history_staff', ['staffId'])
@Index('idx_client_history_service', ['serviceId'])
export class ClientHistoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;

  @Column({ name: 'headquarter_id', type: 'char', length: 36 })
  headquarterId: string;

  @Column({ name: 'client_id', type: 'char', length: 36 })
  clientId: string;

  @Column({ name: 'staff_id', type: 'char', length: 36 })
  staffId: string;

  @Column({ name: 'appointment_id', type: 'char', length: 36, nullable: true })
  appointmentId: string | null;

  @Column({ name: 'service_id', type: 'char', length: 36, nullable: true })
  serviceId: string | null;

  @Column({ name: 'title', type: 'varchar', length: 180 })
  title: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @Column({
    name: 'next_visit_recommendation',
    type: 'date',
    nullable: true,
  })
  nextVisitRecommendation: string | null;

  @Column({ name: 'performed_at', type: 'datetime' })
  performedAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;
}
