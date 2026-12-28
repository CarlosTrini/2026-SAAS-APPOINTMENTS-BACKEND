import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TIME_OFF_TYPES = [
  'vacation',
  'sick',
  'leave',
  'day_off',
  'training',
  'other',
] as const;

export type TimeOffType = (typeof TIME_OFF_TYPES)[number];

@Entity({ name: 'staff_time_off' })
@Index('idx_staff_time_off_staff_dates', ['staffId', 'startsAt', 'endsAt'])
@Index('idx_staff_time_off_org_staff', ['organizationId', 'staffId'])
@Index('idx_staff_time_off_approver', ['approvedByStaffId'])
export class StaffTimeOffEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;

  @Column({ name: 'staff_id', type: 'char', length: 36 })
  staffId: string;

  @Column({
    name: 'type',
    type: 'enum',
    enum: TIME_OFF_TYPES,
  })
  type: TimeOffType;

  @Column({ name: 'starts_at', type: 'datetime' })
  startsAt: Date;

  @Column({ name: 'ends_at', type: 'datetime' })
  endsAt: Date;

  @Column({ name: 'reason', type: 'varchar', length: 255, nullable: true })
  reason: string | null;

  @Column({
    name: 'approved_by_staff_id',
    type: 'char',
    length: 36,
    nullable: true,
  })
  approvedByStaffId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;
}
