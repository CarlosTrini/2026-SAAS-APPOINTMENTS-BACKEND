import { Injectable } from '@nestjs/common';
import { DataSource, IsNull, Repository } from 'typeorm';
import {
  SYSTEM_PERMISSIONS,
  type RoleSystem,
  type SystemPermission,
} from '@common/constants/permissions.constant.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import type { TimeOffType } from '@modules/staff/entities/staff-time-off.entity.js';
import { StaffEntity, type StaffStatus } from '@modules/staff/entities/staff.entity.js';

export interface ProfileHeadquarterItem {
  id: string;
  name: string;
}

export interface ProfileCurrentStatus {
  employmentStatus: StaffStatus;
  currentTimeOff: TimeOffType | null;
  effectiveStatus: string;
}

export interface OwnProfilePatch {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  street?: string | null;
  city?: string | null;
  state?: string | null;
  zipCode?: string | null;
  countryCode?: string | null;
  passwordHash?: string;
  emailVerifiedAt?: Date | null;
}

interface RawHeadquarterRow {
  id: string;
  name: string;
}

interface RawCurrentStatusRow {
  employmentStatus: StaffStatus;
  currentTimeOff: TimeOffType | null;
  effectiveStatus: string;
}

interface RawPermissionRow {
  code: string;
}

@Injectable()
export class ProfileRepository extends Repository<StaffEntity> {
  constructor(private readonly dataSource: DataSource) {
    super(StaffEntity, dataSource.createEntityManager());
  }

  async findActiveProfileById(
    organizationId: string,
    staffId: string,
  ): Promise<StaffEntity | null> {
    return this.findOne({
      where: {
        id: staffId,
        organizationId,
        deletedAt: IsNull(),
      },
      relations: { role: true },
    });
  }

  async findOrganizationName(organizationId: string): Promise<string | null> {
    const org = await this.dataSource.getRepository(OrganizationEntity).findOne({
      select: { id: true, name: true },
      where: {
        id: organizationId,
        deletedAt: IsNull(),
      },
    });
    return org?.name ?? null;
  }

  async findHeadquartersForProfile(
    organizationId: string,
    staffId: string,
    role: RoleSystem,
  ): Promise<ProfileHeadquarterItem[]> {
    if (role === 'owner' || role === 'administrator') {
      const hqs = await this.dataSource
        .getRepository(HeadquarterEntity)
        .find({
          select: { id: true, name: true },
          where: {
            organizationId,
            status: 'active',
            deletedAt: IsNull(),
          },
          order: { isMain: 'DESC', name: 'ASC' },
        });
      return hqs.map((hq) => ({ id: hq.id, name: hq.name }));
    }

    const rows: RawHeadquarterRow[] = await this.dataSource.query(
      `SELECT h.id, h.name
       FROM staff_headquarters sh
       INNER JOIN headquarters h
         ON h.id = sh.headquarter_id
        AND h.organization_id = sh.organization_id
        AND h.deleted_at IS NULL
       WHERE sh.organization_id = ?
         AND sh.staff_id = ?
       ORDER BY h.is_main DESC, h.name ASC`,
      [organizationId, staffId],
    );

    return rows;
  }

  async findCurrentStatus(
    organizationId: string,
    staffId: string,
  ): Promise<ProfileCurrentStatus | null> {
    const rows: RawCurrentStatusRow[] = await this.dataSource.query(
      `SELECT employment_status AS employmentStatus,
              current_time_off AS currentTimeOff,
              effective_status AS effectiveStatus
       FROM v_staff_current_status
       WHERE organization_id = ?
         AND staff_id = ?
       LIMIT 1`,
      [organizationId, staffId],
    );

    return rows[0] ?? null;
  }

  async findEffectivePermissions(
    organizationId: string,
    staffId: string,
  ): Promise<SystemPermission[]> {
    const rows: RawPermissionRow[] = await this.dataSource.query(
      `SELECT code
       FROM v_staff_effective_permissions
       WHERE organization_id = ?
         AND staff_id = ?
       ORDER BY code ASC`,
      [organizationId, staffId],
    );

    const validSet = new Set<string>(SYSTEM_PERMISSIONS);
    return rows
      .map((row) => row.code)
      .filter((code): code is SystemPermission => validSet.has(code));
  }

  async existsActiveEmailExcludingStaff(
    email: string,
    excludeStaffId: string,
  ): Promise<boolean> {
    const count = await this.createQueryBuilder('staff')
      .where('LOWER(staff.email) = LOWER(:email)', { email: email.trim() })
      .andWhere('staff.id != :excludeStaffId', { excludeStaffId })
      .andWhere('staff.deletedAt IS NULL')
      .getCount();

    return count > 0;
  }

  async updateOwnProfileFields(
    organizationId: string,
    staffId: string,
    patch: OwnProfilePatch,
  ): Promise<void> {
    const safePatch: OwnProfilePatch = {
      ...(patch.firstName !== undefined && { firstName: patch.firstName }),
      ...(patch.lastName !== undefined && { lastName: patch.lastName }),
      ...(patch.email !== undefined && { email: patch.email }),
      ...(patch.phone !== undefined && { phone: patch.phone }),
      ...(patch.emergencyContactName !== undefined && {
        emergencyContactName: patch.emergencyContactName,
      }),
      ...(patch.emergencyContactPhone !== undefined && {
        emergencyContactPhone: patch.emergencyContactPhone,
      }),
      ...(patch.street !== undefined && { street: patch.street }),
      ...(patch.city !== undefined && { city: patch.city }),
      ...(patch.state !== undefined && { state: patch.state }),
      ...(patch.zipCode !== undefined && { zipCode: patch.zipCode }),
      ...(patch.countryCode !== undefined && {
        countryCode: patch.countryCode,
      }),
      ...(patch.passwordHash !== undefined && {
        passwordHash: patch.passwordHash,
      }),
      ...(patch.emailVerifiedAt !== undefined && {
        emailVerifiedAt: patch.emailVerifiedAt,
      }),
    };

    if (Object.keys(safePatch).length === 0) {
      return;
    }

    await this.update(
      { id: staffId, organizationId, deletedAt: IsNull() },
      safePatch,
    );
  }

  async updateAvatarUrl(
    organizationId: string,
    staffId: string,
    imageUrl: string,
  ): Promise<void> {
    await this.update(
      { id: staffId, organizationId, deletedAt: IsNull() },
      { imageUrl },
    );
  }
}
