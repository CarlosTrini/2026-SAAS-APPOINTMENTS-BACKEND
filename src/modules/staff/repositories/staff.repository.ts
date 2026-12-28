import { Injectable } from '@nestjs/common';
import {
  DataSource,
  type EntityManager,
  In,
  IsNull,
  Repository,
} from 'typeorm';
import {
  SYSTEM_PERMISSIONS,
  type RoleSystem,
  type SystemPermission,
} from '@common/constants/permissions.constant.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { PermissionEntity } from '../entities/permission.entity.js';
import { RoleEntity } from '../entities/role.entity.js';
import { StaffHeadquarterEntity } from '../entities/staff-headquarter.entity.js';
import type { TimeOffType } from '../entities/staff-time-off.entity.js';
import { StaffWorkingHourEntity } from '../entities/staff-working-hour.entity.js';
import { StaffEntity, type StaffStatus } from '../entities/staff.entity.js';

export interface FindPaginatedStaffParams {
  organizationId: string;
  page: number;
  limit: number;
  search?: string;
  idHeadquarter?: string;
  role?: RoleSystem;
  status?: StaffStatus;
  allowedHeadquarterIds?: string[];
}

export interface StaffCurrentStatusRow {
  staffId: string;
  employmentStatus: StaffStatus;
  currentTimeOff: TimeOffType | null;
  effectiveStatus: string;
}

export interface StaffEffectivePermissionRow {
  staffId: string;
  code: SystemPermission;
}

export interface StaffMetricsRow {
  total: number;
  active: number;
  inactive: number;
  onLeave: number;
  byRole: Record<RoleSystem, number>;
}

interface RawEffectivePermissionRow {
  staffId: string;
  code: string;
}

interface RawCurrentStatusRow {
  staffId: string;
  employmentStatus: StaffStatus;
  currentTimeOff: TimeOffType | null;
  effectiveStatus: string;
}

interface RawRolePermissionCodeRow {
  code: string;
}

interface RawMetricsAggRow {
  roleCode: string;
  employmentStatus: StaffStatus;
  currentTimeOff: TimeOffType | null;
  total: string | number;
}

@Injectable()
export class StaffRepository extends Repository<StaffEntity> {
  constructor(private readonly dataSource: DataSource) {
    super(StaffEntity, dataSource.createEntityManager());
  }

  async findPaginatedByOrganization(
    params: FindPaginatedStaffParams,
  ): Promise<[StaffEntity[], number]> {
    const {
      organizationId,
      page,
      limit,
      search,
      idHeadquarter,
      role,
      status,
      allowedHeadquarterIds,
    } = params;

    if (allowedHeadquarterIds && allowedHeadquarterIds.length === 0) {
      return [[], 0];
    }

    const qb = this.createQueryBuilder('staff')
      .leftJoinAndSelect('staff.role', 'role')
      .where('staff.organizationId = :organizationId', { organizationId })
      .andWhere('staff.deletedAt IS NULL');

    if (role) {
      qb.andWhere('role.code = :role', { role });
    }

    if (status) {
      qb.andWhere('staff.status = :status', { status });
    }

    if (search && search.length > 0) {
      qb.andWhere(
        '(staff.firstName LIKE :search OR staff.lastName LIKE :search OR staff.email LIKE :search OR staff.jobPosition LIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (idHeadquarter) {
      qb.andWhere(
        `EXISTS (
          SELECT 1 FROM staff_headquarters sh
          WHERE sh.staff_id = staff.id
            AND sh.organization_id = :organizationId
            AND sh.headquarter_id = :idHeadquarter
        )`,
        { idHeadquarter },
      );
    }

    if (allowedHeadquarterIds) {
      qb.andWhere(
        `EXISTS (
          SELECT 1 FROM staff_headquarters sh_allowed
          WHERE sh_allowed.staff_id = staff.id
            AND sh_allowed.organization_id = :organizationId
            AND sh_allowed.headquarter_id IN (:...allowedHeadquarterIds)
        )`,
        { allowedHeadquarterIds },
      );
    }

    qb.orderBy('staff.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    return qb.getManyAndCount();
  }

  async findActiveByIdAndOrganization(
    id: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<StaffEntity | null> {
    const repo = manager ? manager.getRepository(StaffEntity) : this;
    return repo.findOne({
      where: {
        id,
        organizationId,
        deletedAt: IsNull(),
      },
      relations: { role: true },
    });
  }

  async existsActiveByEmail(
    email: string,
    excludeStaffId?: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const repo = manager ? manager.getRepository(StaffEntity) : this;
    const qb = repo
      .createQueryBuilder('staff')
      .where('LOWER(staff.email) = LOWER(:email)', { email: email.trim() })
      .andWhere('staff.deletedAt IS NULL');

    if (excludeStaffId) {
      qb.andWhere('staff.id != :excludeStaffId', { excludeStaffId });
    }

    return (await qb.getCount()) > 0;
  }

  async findAssignedHeadquarterIdsForStaff(
    staffId: string,
    organizationId: string,
  ): Promise<string[]> {
    const rows = await this.dataSource
      .getRepository(StaffHeadquarterEntity)
      .find({
        select: { headquarterId: true },
        where: { staffId, organizationId },
      });

    return rows.map((row) => row.headquarterId);
  }

  async findHeadquartersByStaffIds(
    staffIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<StaffHeadquarterEntity[]> {
    if (staffIds.length === 0) {
      return [];
    }

    return (manager ?? this.dataSource)
      .getRepository(StaffHeadquarterEntity)
      .find({
        where: {
          organizationId,
          staffId: In(staffIds),
        },
      });
  }

  async findWorkingHoursByStaffIds(
    staffIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<StaffWorkingHourEntity[]> {
    if (staffIds.length === 0) {
      return [];
    }

    return (manager ?? this.dataSource)
      .getRepository(StaffWorkingHourEntity)
      .find({
        where: {
          organizationId,
          staffId: In(staffIds),
        },
        order: {
          dayOfWeek: 'ASC',
          startTime: 'ASC',
        },
      });
  }

  async findEffectivePermissionsByStaffIds(
    staffIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<StaffEffectivePermissionRow[]> {
    if (staffIds.length === 0) {
      return [];
    }

    const placeholders = staffIds.map(() => '?').join(', ');
    const executor = manager ?? this.dataSource;
    const rows: RawEffectivePermissionRow[] = await executor.query(
      `SELECT staff_id AS staffId, code
       FROM v_staff_effective_permissions
       WHERE organization_id = ?
         AND staff_id IN (${placeholders})
       ORDER BY code ASC`,
      [organizationId, ...staffIds],
    );

    const validSet = new Set<string>(SYSTEM_PERMISSIONS);
    return rows
      .filter((row) => validSet.has(row.code))
      .map((row) => ({
        staffId: row.staffId,
        code: row.code as SystemPermission,
      }));
  }

  async findCurrentStatusesByStaffIds(
    staffIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<StaffCurrentStatusRow[]> {
    if (staffIds.length === 0) {
      return [];
    }

    const placeholders = staffIds.map(() => '?').join(', ');
    const executor = manager ?? this.dataSource;
    const rows: RawCurrentStatusRow[] = await executor.query(
      `SELECT staff_id AS staffId,
              employment_status AS employmentStatus,
              current_time_off AS currentTimeOff,
              effective_status AS effectiveStatus
       FROM v_staff_current_status
       WHERE organization_id = ?
         AND staff_id IN (${placeholders})`,
      [organizationId, ...staffIds],
    );

    return rows;
  }

  async findValidHeadquarterIdsInOrganization(
    headquarterIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<string[]> {
    if (headquarterIds.length === 0) {
      return [];
    }

    const uniqueIds = [...new Set(headquarterIds)];
    const rows = await (manager ?? this.dataSource)
      .getRepository(HeadquarterEntity)
      .find({
        select: { id: true },
        where: {
          id: In(uniqueIds),
          organizationId,
          deletedAt: IsNull(),
        },
      });

    return rows.map((row) => row.id);
  }

  async findSystemRoleByCode(
    code: RoleSystem,
    manager?: EntityManager,
  ): Promise<RoleEntity | null> {
    return (manager ?? this.dataSource).getRepository(RoleEntity).findOne({
      where: {
        code,
        isSystem: true,
        organizationId: IsNull(),
      },
    });
  }

  async findRolePermissionCodes(
    roleId: string,
    manager?: EntityManager,
  ): Promise<SystemPermission[]> {
    const executor = manager ?? this.dataSource;
    const rows: RawRolePermissionCodeRow[] = await executor.query(
      `SELECT p.code
       FROM role_permissions rp
       INNER JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = ?`,
      [roleId],
    );

    const validSet = new Set<string>(SYSTEM_PERMISSIONS);
    return rows
      .map((row) => row.code)
      .filter((code): code is SystemPermission => validSet.has(code));
  }

  async findPermissionCatalogMap(
    manager?: EntityManager,
  ): Promise<Map<SystemPermission, number>> {
    const rows = await (manager ?? this.dataSource)
      .getRepository(PermissionEntity)
      .find();

    const validSet = new Set<string>(SYSTEM_PERMISSIONS);
    const map = new Map<SystemPermission, number>();
    for (const row of rows) {
      if (validSet.has(row.code)) {
        map.set(row.code as SystemPermission, row.id);
      }
    }
    return map;
  }

  async getOrganizationMetrics(
    organizationId: string,
  ): Promise<StaffMetricsRow> {
    const rows: RawMetricsAggRow[] = await this.dataSource.query(
      `SELECT r.code AS roleCode,
              vcs.employment_status AS employmentStatus,
              vcs.current_time_off AS currentTimeOff,
              COUNT(*) AS total
       FROM staff s
       INNER JOIN roles r ON r.id = s.role_id
       INNER JOIN v_staff_current_status vcs
         ON vcs.staff_id = s.id
        AND vcs.organization_id = s.organization_id
       WHERE s.organization_id = ?
         AND s.deleted_at IS NULL
       GROUP BY r.code, vcs.employment_status, vcs.current_time_off`,
      [organizationId],
    );

    const byRole: Record<RoleSystem, number> = {
      owner: 0,
      administrator: 0,
      employee: 0,
      receptionist: 0,
    };

    let total = 0;
    let active = 0;
    let inactive = 0;
    let onLeave = 0;

    for (const row of rows) {
      const count = Number(row.total);
      total += count;

      if (row.roleCode in byRole) {
        byRole[row.roleCode as RoleSystem] += count;
      }

      if (row.employmentStatus === 'active') {
        if (row.currentTimeOff !== null) {
          onLeave += count;
        } else {
          active += count;
        }
      } else {
        inactive += count;
      }
    }

    return {
      total,
      active,
      inactive,
      onLeave,
      byRole,
    };
  }

  async softDeleteByIdAndOrganization(
    id: string,
    organizationId: string,
  ): Promise<void> {
    await this.update(
      { id, organizationId, deletedAt: IsNull() },
      { deletedAt: new Date() },
    );
  }
}
