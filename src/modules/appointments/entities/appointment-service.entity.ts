import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'appointment_services' })
@Index('uq_appointment_services_apt_srv', ['appointmentId', 'serviceId'], {
  unique: true,
})
@Index('idx_appointment_services_service', ['serviceId'])
@Index('idx_appointment_services_org_apt', ['organizationId', 'appointmentId'])
export class AppointmentServiceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;

  @Column({ name: 'appointment_id', type: 'char', length: 36 })
  appointmentId: string;

  @Column({ name: 'service_id', type: 'char', length: 36 })
  serviceId: string;

  @Column({ name: 'service_name', type: 'varchar', length: 150 })
  serviceName: string;

  @Column({
    name: 'quantity',
    type: 'smallint',
    unsigned: true,
    default: 1,
  })
  quantity: number;

  @Column({ name: 'unit_price', type: 'decimal', precision: 12, scale: 2 })
  unitPrice: string;

  @Column({
    name: 'unit_duration_minutes',
    type: 'smallint',
    unsigned: true,
  })
  unitDurationMinutes: number;

  @Column({
    name: 'discount_percent',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: '0.00',
  })
  discountPercent: string;

  @Column({
    name: 'line_duration_minutes',
    type: 'int',
    unsigned: true,
    insert: false,
    update: false,
  })
  lineDurationMinutes: number;

  @Column({
    name: 'line_total',
    type: 'decimal',
    precision: 12,
    scale: 2,
    insert: false,
    update: false,
  })
  lineTotal: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;
}
