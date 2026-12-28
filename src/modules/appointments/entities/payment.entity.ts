import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const PAYMENT_KINDS = ['payment', 'refund'] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];

export const PAYMENT_METHODS = ['cash', 'card', 'transfer', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = [
  'pending',
  'partial',
  'paid',
  'refunded',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

@Entity({ name: 'payments' })
@Index('idx_payments_appointment', ['appointmentId'])
@Index('idx_payments_org_paid_at', ['organizationId', 'paidAt'])
@Index('idx_payments_received_by', ['receivedByStaffId'])
export class PaymentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;

  @Column({ name: 'appointment_id', type: 'char', length: 36 })
  appointmentId: string;

  @Column({
    name: 'kind',
    type: 'enum',
    enum: PAYMENT_KINDS,
    default: 'payment',
  })
  kind: PaymentKind;

  @Column({
    name: 'method',
    type: 'enum',
    enum: PAYMENT_METHODS,
  })
  method: PaymentMethod;

  @Column({ name: 'amount', type: 'decimal', precision: 12, scale: 2 })
  amount: string;

  @Column({ name: 'currency', type: 'char', length: 3, default: 'MXN' })
  currency: string;

  @Column({ name: 'reference', type: 'varchar', length: 120, nullable: true })
  reference: string | null;

  @Column({ name: 'notes', type: 'varchar', length: 500, nullable: true })
  notes: string | null;

  @Column({ name: 'paid_at', type: 'datetime' })
  paidAt: Date;

  @Column({
    name: 'received_by_staff_id',
    type: 'char',
    length: 36,
    nullable: true,
  })
  receivedByStaffId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;
}
