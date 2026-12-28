import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';

@Entity({ name: 'staff_headquarters' })
@Index('idx_staff_hq_headquarter', ['headquarterId'])
export class StaffHeadquarterEntity {
  @PrimaryColumn({ name: 'staff_id', type: 'char', length: 36 })
  staffId: string;

  @PrimaryColumn({ name: 'headquarter_id', type: 'char', length: 36 })
  headquarterId: string;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;
}
