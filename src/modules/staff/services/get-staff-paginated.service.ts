import { Injectable, Logger } from '@nestjs/common';
import type {
  RoleSystem,
  SystemPermission,
} from '@common/constants/permissions.constant.js';
import type { ResponseDataPaginated } from '@common/dtos/paginated-response.dto.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { buildPaginatedResponse } from '@common/utils/pagination.util.js';
import type { StaffQueryDto } from '../dtos/staff-query.dto.js';
import type { StaffResponseDto } from '../dtos/staff-response.dto.js';
import type { StaffWorkingHourEntity } from '../entities/staff-working-hour.entity.js';
import {
  type StaffCurrentStatusRow,
  StaffRepository,
} from '../repositories/staff.repository.js';
import { mapStaffToResponseDto } from '../utils/staff-mapper.util.js';

@Injectable()
export class GetStaffPaginatedService {
  private readonly logger = new Logger(GetStaffPaginatedService.name);

  constructor(private readonly staffRepository: StaffRepository) {}

  // Lista colaboradores paginados enriquecidos en batch con sedes, horarios, permisos efectivos y estado actual.
  async execute(
    user: JwtPayload,
    query: StaffQueryDto,
  ): Promise<ResponseDataPaginated<StaffResponseDto>> {
    const isOrgWideAdmin =
      user.role === 'owner' || user.role === 'administrator';

    let allowedHeadquarterIds: string[] | undefined;
    if (!isOrgWideAdmin) {
      allowedHeadquarterIds =
        await this.staffRepository.findAssignedHeadquarterIdsForStaff(
          user.sub,
          user.organizationId,
        );

      if (
        query.idHeadquarter &&
        !allowedHeadquarterIds.includes(query.idHeadquarter)
      ) {
        return buildPaginatedResponse([], 0, query.page, query.limit);
      }
    }

    const [staffList, totalDocs] =
      await this.staffRepository.findPaginatedByOrganization({
        organizationId: user.organizationId,
        page: query.page,
        limit: query.limit,
        search: query.search,
        idHeadquarter: query.idHeadquarter,
        role: query.role,
        status: query.status,
        allowedHeadquarterIds,
      });

    const staffIds = staffList.map((s) => s.id);
    const [hqLinks, workingHours, effectivePerms, currentStatuses] =
      await Promise.all([
        this.staffRepository.findHeadquartersByStaffIds(
          staffIds,
          user.organizationId,
        ),
        this.staffRepository.findWorkingHoursByStaffIds(
          staffIds,
          user.organizationId,
        ),
        this.staffRepository.findEffectivePermissionsByStaffIds(
          staffIds,
          user.organizationId,
        ),
        this.staffRepository.findCurrentStatusesByStaffIds(
          staffIds,
          user.organizationId,
        ),
      ]);

    const hqsByStaff = new Map<string, string[]>();
    for (const link of hqLinks) {
      const list = hqsByStaff.get(link.staffId) ?? [];
      list.push(link.headquarterId);
      hqsByStaff.set(link.staffId, list);
    }

    const hoursByStaff = new Map<string, StaffWorkingHourEntity[]>();
    for (const hour of workingHours) {
      const list = hoursByStaff.get(hour.staffId) ?? [];
      list.push(hour);
      hoursByStaff.set(hour.staffId, list);
    }

    const permsByStaff = new Map<string, SystemPermission[]>();
    for (const row of effectivePerms) {
      const list = permsByStaff.get(row.staffId) ?? [];
      list.push(row.code);
      permsByStaff.set(row.staffId, list);
    }

    const statusByStaff = new Map<string, StaffCurrentStatusRow>();
    for (const row of currentStatuses) {
      statusByStaff.set(row.staffId, row);
    }

    const docs = staffList.map((staff) => {
      const statusInfo = statusByStaff.get(staff.id);
      return mapStaffToResponseDto({
        staff,
        role: (staff.role?.code as RoleSystem | undefined) ?? 'employee',
        idHeadquarters: hqsByStaff.get(staff.id) ?? [],
        permissions: permsByStaff.get(staff.id) ?? [],
        workingHours: hoursByStaff.get(staff.id) ?? [],
        effectiveStatus: statusInfo?.effectiveStatus ?? staff.status,
        currentTimeOff: statusInfo?.currentTimeOff ?? null,
      });
    });

    this.logger.debug(
      `Listed ${String(docs.length)}/${String(totalDocs)} staff members for org ${user.organizationId}`,
    );

    return buildPaginatedResponse(docs, totalDocs, query.page, query.limit);
  }
}
