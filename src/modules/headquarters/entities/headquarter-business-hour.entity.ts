import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'headquarter_business_hours' })
@Index('idx_hq_hours_hq_day', ['headquarterId', 'dayOfWeek', 'startTime'])
@Index('idx_hq_hours_org_hq', ['organizationId', 'headquarterId'])
export class HeadquarterBusinessHourEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;

  @Column({ name: 'headquarter_id', type: 'char', length: 36 })
  headquarterId: string;

  @Column({ name: 'day_of_week', type: 'tinyint', unsigned: true })
  dayOfWeek: number;

  @Column({ name: 'start_time', type: 'time' })
  startTime: string;

  @Column({ name: 'end_time', type: 'time' })
  endTime: string;
}
