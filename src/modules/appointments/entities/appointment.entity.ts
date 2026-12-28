import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
  'rescheduled',
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_SOURCES = [
  'admin',
  'web',
  'whatsapp',
  'phone',
  'walk_in',
] as const;

export type AppointmentSource = (typeof APPOINTMENT_SOURCES)[number];

@Entity({ name: 'appointments' })
@Index('idx_appointments_org_start', ['organizationId', 'startAt'])
@Index('idx_appointments_hq_start', ['headquarterId', 'startAt'])
@Index('idx_appointments_staff_start', ['staffId', 'startAt', 'endAt'])
@Index('idx_appointments_client_start', ['clientId', 'startAt'])
@Index('idx_appointments_org_status', ['organizationId', 'status'])
export class AppointmentEntity {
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

  @Column({
    name: 'status',
    type: 'enum',
    enum: APPOINTMENT_STATUSES,
    default: 'pending',
  })
  status: AppointmentStatus;

  @Column({
    name: 'source',
    type: 'enum',
    enum: APPOINTMENT_SOURCES,
    default: 'admin',
  })
  source: AppointmentSource;

  @Column({ name: 'start_at', type: 'datetime' })
  startAt: Date;

  @Column({ name: 'end_at', type: 'datetime', nullable: true })
  endAt: Date | null;

  @Column({ name: 'currency', type: 'char', length: 3, default: 'MXN' })
  currency: string;

  @Column({
    name: 'discount_percent',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: '0.00',
  })
  discountPercent: string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @Column({
    name: 'cancellation_reason',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  cancellationReason: string | null;

  @Column({ name: 'cancelled_at', type: 'datetime', nullable: true })
  cancelledAt: Date | null;

  @Column({
    name: 'rescheduled_from_id',
    type: 'char',
    length: 36,
    nullable: true,
  })
  rescheduledFromId: string | null;

  @Column({ name: 'reminder_sent_at', type: 'datetime', nullable: true })
  reminderSentAt: Date | null;

  @Column({
    name: 'created_by_staff_id',
    type: 'char',
    length: 36,
    nullable: true,
  })
  createdByStaffId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;
}
