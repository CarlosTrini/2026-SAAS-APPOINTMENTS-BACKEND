import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'permissions' })
@Index('uq_permissions_module_action', ['module', 'action'], { unique: true })
@Index('uq_permissions_code', ['code'], { unique: true })
export class PermissionEntity {
  @PrimaryGeneratedColumn({ name: 'id', type: 'smallint', unsigned: true })
  id: number;

  @Column({ name: 'module', type: 'varchar', length: 50 })
  module: string;

  @Column({ name: 'action', type: 'varchar', length: 50 })
  action: string;

  @Column({
    name: 'code',
    type: 'varchar',
    length: 101,
    insert: false,
    update: false,
  })
  code: string;

  @Column({ name: 'description', type: 'varchar', length: 255, nullable: true })
  description: string | null;
}
