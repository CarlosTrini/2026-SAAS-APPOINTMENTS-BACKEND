import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, IsNull, Repository } from 'typeorm';
import {
  SYSTEM_PERMISSIONS,
  type RoleSystem,
  type SystemPermission,
} from '@common/constants/permissions.constant.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import { RoleEntity } from '@modules/staff/entities/role.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';

interface PermissionRow {
  code: string;
}

interface HeadquarterIdRow {
  headquarterId: string;
}

@Injectable()
export class AuthStaffRepository extends Repository<StaffEntity> {
  constructor(private readonly dataSource: DataSource) {
    super(StaffEntity, dataSource.createEntityManager());
  }

  async findActiveByEmailWithRole(email: string): Promise<StaffEntity | null> {
    return this.createQueryBuilder('staff')
      .leftJoinAndSelect('staff.role', 'role')
      .where('LOWER(staff.email) = LOWER(:email)', { email: email.trim() })
      .andWhere('staff.deletedAt IS NULL')
      .getOne();
  }

  async findActiveById(id: string): Promise<StaffEntity | null> {
    return this.findOne({
      where: { id, deletedAt: IsNull() },
      relations: { role: true },
    });
  }

  async existsActiveByEmail(
    email: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const repo = manager ? manager.getRepository(StaffEntity) : this;
    const count = await repo
      .createQueryBuilder('staff')
      .where('LOWER(staff.email) = LOWER(:email)', { email: email.trim() })
      .andWhere('staff.deletedAt IS NULL')
      .getCount();
    return count > 0;
  }

  async updateLastSignIn(
    staffId: string,
    organizationId: string,
    signedInAt: Date,
  ): Promise<void> {
    await this.update(
      { id: staffId, organizationId, deletedAt: IsNull() },
      { lastSignInAt: signedInAt },
    );
  }

  async updatePasswordHash(
    staffId: string,
    organizationId: string,
    passwordHash: string,
  ): Promise<void> {
    await this.update(
      { id: staffId, organizationId, deletedAt: IsNull() },
      { passwordHash },
    );
  }

  async markEmailVerified(
    staffId: string,
    organizationId: string,
    verifiedAt: Date,
  ): Promise<void> {
    await this.update(
      { id: staffId, organizationId, deletedAt: IsNull() },
      { emailVerifiedAt: verifiedAt },
    );
  }

  async findEffectivePermissions(
    staffId: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<SystemPermission[]> {
    const executor = manager ?? this.dataSource;
    const rows: PermissionRow[] = await executor.query(
      'SELECT code FROM v_staff_effective_permissions WHERE staff_id = ? AND organization_id = ? ORDER BY code ASC',
      [staffId, organizationId],
    );

    const validSet = new Set<string>(SYSTEM_PERMISSIONS);
    return rows
      .map((row) => row.code)
      .filter((code): code is SystemPermission => validSet.has(code));
  }

  async findAssignedHeadquarterIds(
    staffId: string,
    organizationId: string,
  ): Promise<string[]> {
    const rows: HeadquarterIdRow[] = await this.dataSource.query(
      `SELECT sh.headquarter_id AS headquarterId
       FROM staff_headquarters sh
       INNER JOIN headquarters h
         ON h.id = sh.headquarter_id
        AND h.organization_id = sh.organization_id
        AND h.deleted_at IS NULL
       WHERE sh.staff_id = ?
         AND sh.organization_id = ?`,
      [staffId, organizationId],
    );

    return rows.map((row) => row.headquarterId);
  }

  async findActiveOrganizationHeadquarterIds(
    organizationId: string,
  ): Promise<string[]> {
    const headquarters = await this.dataSource
      .getRepository(HeadquarterEntity)
      .find({
        select: { id: true },
        where: {
          organizationId,
          status: 'active',
          deletedAt: IsNull(),
        },
      });

    return headquarters.map((hq) => hq.id);
  }

  async findActiveOrganizationById(
    organizationId: string,
  ): Promise<OrganizationEntity | null> {
    return this.dataSource.getRepository(OrganizationEntity).findOne({
      where: {
        id: organizationId,
        deletedAt: IsNull(),
      },
    });
  }

  async findSystemRoleByCode(
    code: RoleSystem,
    manager?: EntityManager,
  ): Promise<RoleEntity | null> {
    const repo = (manager ?? this.dataSource).getRepository(RoleEntity);
    return repo.findOne({
      where: {
        code,
        isSystem: true,
        organizationId: IsNull(),
      },
    });
  }

  async existsOrganizationBySlug(
    slug: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const repo = (manager ?? this.dataSource).getRepository(OrganizationEntity);
    const count = await repo.count({ where: { slug } });
    return count > 0;
  }
}
