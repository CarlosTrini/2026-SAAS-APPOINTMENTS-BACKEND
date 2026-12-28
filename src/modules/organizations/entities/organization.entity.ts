import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type OrganizationStatus = 'trial' | 'active' | 'suspended' | 'cancelled';

@Entity({ name: 'organizations' })
@Index('uq_organizations_slug', ['slug'], { unique: true })
@Index('idx_organizations_status', ['status'])
export class OrganizationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'name', type: 'varchar', length: 120 })
  name: string;

  @Column({ name: 'slug', type: 'varchar', length: 120 })
  slug: string;

  @Column({ name: 'legal_name', type: 'varchar', length: 180, nullable: true })
  legalName: string | null;

  @Column({ name: 'tax_id', type: 'varchar', length: 50, nullable: true })
  taxId: string | null;

  @Column({ name: 'email', type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ name: 'phone', type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  @Column({ name: 'logo_url', type: 'varchar', length: 500, nullable: true })
  logoUrl: string | null;

  @Column({
    name: 'default_currency',
    type: 'char',
    length: 3,
    default: 'MXN',
  })
  defaultCurrency: string;

  @Column({
    name: 'default_timezone',
    type: 'varchar',
    length: 64,
    default: 'America/Mexico_City',
  })
  defaultTimezone: string;

  @Column({ name: 'country_code', type: 'char', length: 2, default: 'MX' })
  countryCode: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ['trial', 'active', 'suspended', 'cancelled'],
    default: 'trial',
  })
  status: OrganizationStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deletedAt: Date | null;
}
