import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type HeadquarterStatus = 'active' | 'inactive' | 'maintenance';

@Entity({ name: 'headquarters' })
@Index('idx_headquarters_org_status', ['organizationId', 'status'])
export class HeadquarterEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;

  @Column({ name: 'name', type: 'varchar', length: 120 })
  name: string;

  @Column({ name: 'slug', type: 'varchar', length: 120 })
  slug: string;

  @Column({ name: 'is_main', type: 'boolean', default: false })
  isMain: boolean;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ['active', 'inactive', 'maintenance'],
    default: 'active',
  })
  status: HeadquarterStatus;

  @Column({
    name: 'timezone',
    type: 'varchar',
    length: 64,
    default: 'America/Mexico_City',
  })
  timezone: string;

  @Column({ name: 'email', type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ name: 'phone', type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  @Column({ name: 'whatsapp', type: 'varchar', length: 30, nullable: true })
  whatsapp: string | null;

  @Column({ name: 'image_url', type: 'varchar', length: 500, nullable: true })
  imageUrl: string | null;

  @Column({ name: 'street', type: 'varchar', length: 150 })
  street: string;

  @Column({ name: 'ext_number', type: 'varchar', length: 20, nullable: true })
  extNumber: string | null;

  @Column({ name: 'int_number', type: 'varchar', length: 20, nullable: true })
  intNumber: string | null;

  @Column({
    name: 'neighborhood',
    type: 'varchar',
    length: 120,
    nullable: true,
  })
  neighborhood: string | null;

  @Column({ name: 'city', type: 'varchar', length: 100 })
  city: string;

  @Column({ name: 'state', type: 'varchar', length: 100 })
  state: string;

  @Column({ name: 'zip_code', type: 'varchar', length: 20 })
  zipCode: string;

  @Column({ name: 'country_code', type: 'char', length: 2, default: 'MX' })
  countryCode: string;

  @Column({
    name: 'latitude',
    type: 'decimal',
    precision: 9,
    scale: 6,
    nullable: true,
  })
  latitude: string | null;

  @Column({
    name: 'longitude',
    type: 'decimal',
    precision: 9,
    scale: 6,
    nullable: true,
  })
  longitude: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deletedAt: Date | null;
}
