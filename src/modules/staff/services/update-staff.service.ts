import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import type { RoleSystem } from '@common/constants/permissions.constant.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { mapDaySchedulesToRows } from '@common/utils/schedule-mapper.util.js';
import { validateDaySchedules } from '@modules/headquarters/utils/headquarter-mapper.util.js';
import type { StaffResponseDto } from '../dtos/staff-response.dto.js';
import type { UpdateStaffDto } from '../dtos/update-staff.dto.js';
import { StaffHeadquarterEntity } from '../entities/staff-headquarter.entity.js';
import { StaffPermissionEntity } from '../entities/staff-permission.entity.js';
import { StaffWorkingHourEntity } from '../entities/staff-working-hour.entity.js';
import { StaffEntity } from '../entities/staff.entity.js';
import { StaffRepository } from '../repositories/staff.repository.js';
import { mapStaffToResponseDto } from '../utils/staff-mapper.util.js';
import { computePermissionOverrides } from '../utils/staff-permissions-diff.util.js';

const BCRYPT_SALT_ROUNDS = 12;

@Injectable()
export class UpdateStaffService {
  private readonly logger = new Logger(UpdateStaffService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly staffRepository: StaffRepository,
  ) {}

  // Actualiza en transacción un colaborador preservando passwordHash si password viene vacío y sincronizando sedes/permisos.
  async execute(
    user: JwtPayload,
    staffId: string,
    dto: UpdateStaffDto,
  ): Promise<StaffResponseDto> {
    if (dto.schedules !== undefined) {
      validateDaySchedules(dto.schedules);
    }

    let uniqueHeadquarterIds: string[] | undefined;
    if (dto.idHeadquarters !== undefined) {
      uniqueHeadquarterIds = [...new Set(dto.idHeadquarters)];
      const validHeadquarterIds =
        await this.staffRepository.findValidHeadquarterIdsInOrganization(
          uniqueHeadquarterIds,
          user.organizationId,
        );

      if (validHeadquarterIds.length !== uniqueHeadquarterIds.length) {
        throw new BadRequestException(
          'Una o más sedes no pertenecen a tu organización',
        );
      }
    }

    const newPasswordHash =
      dto.password !== undefined && dto.password.trim().length > 0
        ? await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS)
        : undefined;

    const result = await this.dataSource.transaction(async (manager) => {
      const existing = await this.staffRepository.findActiveByIdAndOrganization(
        staffId,
        user.organizationId,
        manager,
      );

      if (!existing) {
        throw new NotFoundException('Colaborador no encontrado');
      }

      if (
        dto.email !== undefined &&
        dto.email.toLowerCase() !== existing.email.toLowerCase()
      ) {
        const emailExists = await this.staffRepository.existsActiveByEmail(
          dto.email,
          existing.id,
          manager,
        );
        if (emailExists) {
          throw new ConflictException(
            'El correo electrónico ya está registrado',
          );
        }
      }

      let nextRoleId = existing.roleId;
      let nextRoleCode: RoleSystem =
        (existing.role?.code as RoleSystem | undefined) ?? 'employee';

      if (dto.role !== undefined && dto.role !== nextRoleCode) {
        const roleEntity = await this.staffRepository.findSystemRoleByCode(
          dto.role,
          manager,
        );
        if (!roleEntity) {
          throw new InternalServerErrorException(
            'El rol del sistema no está configurado',
          );
        }
        nextRoleId = roleEntity.id;
        nextRoleCode = dto.role;
      }

      const staffRepo = manager.getRepository(StaffEntity);
      const merged = staffRepo.merge(existing, {
        roleId: nextRoleId,
        ...(dto.name !== undefined && { firstName: dto.name }),
        ...(dto.lastName !== undefined && { lastName: dto.lastName }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(newPasswordHash !== undefined && { passwordHash: newPasswordHash }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.jobPosition !== undefined && { jobPosition: dto.jobPosition }),
        ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.emergencyContactName !== undefined && {
          emergencyContactName: dto.emergencyContactName,
        }),
        ...(dto.emergencyContactPhone !== undefined && {
          emergencyContactPhone: dto.emergencyContactPhone,
        }),
        ...(dto.street !== undefined && { street: dto.street }),
        ...(dto.city !== undefined && { city: dto.city }),
        ...(dto.state !== undefined && { state: dto.state }),
        ...(dto.zipCode !== undefined && { zipCode: dto.zipCode }),
        ...(dto.countryCode !== undefined && { countryCode: dto.countryCode }),
        ...(dto.hiredAt !== undefined && {
          hiredAt: dto.hiredAt ? dto.hiredAt.slice(0, 10) : null,
        }),
        ...(dto.terminatedAt !== undefined && {
          terminatedAt: dto.terminatedAt ? dto.terminatedAt.slice(0, 10) : null,
        }),
      });
      const savedStaff = await staffRepo.save(merged);

      const staffHqRepo = manager.getRepository(StaffHeadquarterEntity);
      let finalHeadquarterIds: string[];

      if (uniqueHeadquarterIds !== undefined) {
        const existingHours =
          dto.schedules === undefined
            ? await this.staffRepository.findWorkingHoursByStaffIds(
                [savedStaff.id],
                user.organizationId,
                manager,
              )
            : [];

        await staffHqRepo.delete({
          organizationId: user.organizationId,
          staffId: savedStaff.id,
        });

        await staffHqRepo.save(
          uniqueHeadquarterIds.map((headquarterId) =>
            staffHqRepo.create({
              organizationId: user.organizationId,
              staffId: savedStaff.id,
              headquarterId,
            }),
          ),
        );
        finalHeadquarterIds = uniqueHeadquarterIds;

        if (dto.schedules === undefined && existingHours.length > 0) {
          const hoursRepo = manager.getRepository(StaffWorkingHourEntity);
          const uniqueSlots = new Map<
            string,
            { dayOfWeek: number; startTime: string; endTime: string }
          >();
          for (const h of existingHours) {
            const key = `${String(h.dayOfWeek)}|${h.startTime}|${h.endTime}`;
            if (!uniqueSlots.has(key)) {
              uniqueSlots.set(key, {
                dayOfWeek: h.dayOfWeek,
                startTime: h.startTime,
                endTime: h.endTime,
              });
            }
          }
          const recreated: StaffWorkingHourEntity[] = [];
          for (const headquarterId of finalHeadquarterIds) {
            for (const slot of uniqueSlots.values()) {
              recreated.push(
                hoursRepo.create({
                  organizationId: user.organizationId,
                  staffId: savedStaff.id,
                  headquarterId,
                  dayOfWeek: slot.dayOfWeek,
                  startTime: slot.startTime,
                  endTime: slot.endTime,
                }),
              );
            }
          }
          await hoursRepo.save(recreated);
        }
      } else {
        const currentLinks = await this.staffRepository.findHeadquartersByStaffIds(
          [savedStaff.id],
          user.organizationId,
          manager,
        );
        finalHeadquarterIds = currentLinks.map((link) => link.headquarterId);
      }

      let finalWorkingHours: StaffWorkingHourEntity[];
      if (dto.schedules !== undefined) {
        const hoursRepo = manager.getRepository(StaffWorkingHourEntity);
        await hoursRepo.delete({
          organizationId: user.organizationId,
          staffId: savedStaff.id,
        });

        const scheduleRows = mapDaySchedulesToRows(dto.schedules);
        if (scheduleRows.length > 0 && finalHeadquarterIds.length > 0) {
          const entities: StaffWorkingHourEntity[] = [];
          for (const headquarterId of finalHeadquarterIds) {
            for (const slot of scheduleRows) {
              entities.push(
                hoursRepo.create({
                  organizationId: user.organizationId,
                  staffId: savedStaff.id,
                  headquarterId,
                  dayOfWeek: slot.dayOfWeek,
                  startTime: slot.startTime,
                  endTime: slot.endTime,
                }),
              );
            }
          }
          finalWorkingHours = await hoursRepo.save(entities);
        } else {
          finalWorkingHours = [];
        }
      } else {
        finalWorkingHours =
          await this.staffRepository.findWorkingHoursByStaffIds(
            [savedStaff.id],
            user.organizationId,
            manager,
          );
      }

      if (dto.permissions !== undefined) {
        const rolePermissions =
          await this.staffRepository.findRolePermissionCodes(
            nextRoleId,
            manager,
          );
        const overrides = computePermissionOverrides(
          rolePermissions,
          dto.permissions,
        );

        const staffPermRepo = manager.getRepository(StaffPermissionEntity);
        await staffPermRepo.delete({
          organizationId: user.organizationId,
          staffId: savedStaff.id,
        });

        if (overrides.length > 0) {
          const catalog =
            await this.staffRepository.findPermissionCatalogMap(manager);
          const overrideEntities = overrides
            .map((item) => {
              const permissionId = catalog.get(item.permission);
              if (permissionId === undefined) {
                return null;
              }
              return staffPermRepo.create({
                organizationId: user.organizationId,
                staffId: savedStaff.id,
                permissionId,
                isGranted: item.isGranted,
              });
            })
            .filter(
              (entity): entity is StaffPermissionEntity => entity !== null,
            );

          if (overrideEntities.length > 0) {
            await staffPermRepo.save(overrideEntities);
          }
        }
      }

      const [effectivePerms, currentStatuses] = await Promise.all([
        this.staffRepository.findEffectivePermissionsByStaffIds(
          [savedStaff.id],
          user.organizationId,
          manager,
        ),
        this.staffRepository.findCurrentStatusesByStaffIds(
          [savedStaff.id],
          user.organizationId,
          manager,
        ),
      ]);

      const statusInfo = currentStatuses[0];

      return {
        staff: savedStaff,
        role: nextRoleCode,
        idHeadquarters: finalHeadquarterIds,
        permissions:
          dto.permissions !== undefined
            ? [...new Set(dto.permissions)].sort()
            : effectivePerms.map((row) => row.code),
        workingHours: finalWorkingHours,
        effectiveStatus: statusInfo?.effectiveStatus ?? savedStaff.status,
        currentTimeOff: statusInfo?.currentTimeOff ?? null,
      };
    });

    this.logger.log(
      `Updated staff ${result.staff.id} in organization ${user.organizationId}`,
    );

    return mapStaffToResponseDto(result);
  }
}
