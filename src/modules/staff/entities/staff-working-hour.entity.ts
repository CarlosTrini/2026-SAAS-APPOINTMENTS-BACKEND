import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'staff_working_hours' })
@Index('idx_staff_hours_staff_day', ['staffId', 'dayOfWeek', 'startTime'])
@Index('idx_staff_hours_hq_day', ['headquarterId', 'dayOfWeek'])
@Index('idx_staff_hours_assignment', [
  'organizationId',
  'staffId',
  'headquarterId',
])
export class StaffWorkingHourEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;

  @Column({ name: 'staff_id', type: 'char', length: 36 })
  staffId: string;

  @Column({ name: 'headquarter_id', type: 'char', length: 36 })
  headquarterId: string;

  @Column({ name: 'day_of_week', type: 'tinyint', unsigned: true })
  dayOfWeek: number;

  @Column({ name: 'start_time', type: 'time' })
  startTime: string;

  @Column({ name: 'end_time', type: 'time' })
  endTime: string;
}
