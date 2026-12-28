import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { mapDaySchedulesToRows } from '@common/utils/schedule-mapper.util.js';
import { validateDaySchedules } from '@modules/headquarters/utils/headquarter-mapper.util.js';
import type { CreateStaffDto } from '../dtos/create-staff.dto.js';
import type { StaffResponseDto } from '../dtos/staff-response.dto.js';
import { StaffHeadquarterEntity } from '../entities/staff-headquarter.entity.js';
import { StaffPermissionEntity } from '../entities/staff-permission.entity.js';
import { StaffWorkingHourEntity } from '../entities/staff-working-hour.entity.js';
import { StaffEntity } from '../entities/staff.entity.js';
import { StaffRepository } from '../repositories/staff.repository.js';
import { mapStaffToResponseDto } from '../utils/staff-mapper.util.js';
import { computePermissionOverrides } from '../utils/staff-permissions-diff.util.js';

const BCRYPT_SALT_ROUNDS = 12;

@Injectable()
export class CreateStaffService {
  private readonly logger = new Logger(CreateStaffService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly staffRepository: StaffRepository,
  ) {}

  // Crea en transacción un colaborador, sus sedes, horarios laborales y overrides diferenciales en staff_permissions.
  async execute(
    user: JwtPayload,
    dto: CreateStaffDto,
  ): Promise<StaffResponseDto> {
    if (dto.schedules !== undefined) {
      validateDaySchedules(dto.schedules);
    }

    const uniqueHeadquarterIds = [...new Set(dto.idHeadquarters)];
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

    const passwordHash =
      dto.password && dto.password.trim().length > 0
        ? await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS)
        : null;

    const scheduleRows = dto.schedules
      ? mapDaySchedulesToRows(dto.schedules)
      : [];

    const result = await this.dataSource.transaction(async (manager) => {
      const emailExists = await this.staffRepository.existsActiveByEmail(
        dto.email,
        undefined,
        manager,
      );
      if (emailExists) {
        throw new ConflictException(
          'El correo electrónico ya está registrado',
        );
      }

      const roleEntity = await this.staffRepository.findSystemRoleByCode(
        dto.role,
        manager,
      );
      if (!roleEntity) {
        this.logger.error(`System role "${dto.role}" not found`);
        throw new InternalServerErrorException(
          'El rol del sistema no está configurado',
        );
      }

      const staffRepo = manager.getRepository(StaffEntity);
      const createdStaff = staffRepo.create({
        organizationId: user.organizationId,
        roleId: roleEntity.id,
        firstName: dto.name,
        lastName: dto.lastName,
        email: dto.email,
        passwordHash,
        emailVerifiedAt: null,
        lastSignInAt: null,
        phone: dto.phone ?? null,
        jobPosition: dto.jobPosition ?? null,
        imageUrl: dto.imageUrl ?? null,
        status: dto.status ?? 'active',
        emergencyContactName: dto.emergencyContactName ?? null,
        emergencyContactPhone: dto.emergencyContactPhone ?? null,
        street: dto.street ?? null,
        city: dto.city ?? null,
        state: dto.state ?? null,
        zipCode: dto.zipCode ?? null,
        countryCode: dto.countryCode ?? null,
        hiredAt: dto.hiredAt ? dto.hiredAt.slice(0, 10) : null,
        terminatedAt: null,
      });
      const savedStaff = await staffRepo.save(createdStaff);

      const staffHqRepo = manager.getRepository(StaffHeadquarterEntity);
      await staffHqRepo.save(
        uniqueHeadquarterIds.map((headquarterId) =>
          staffHqRepo.create({
            organizationId: user.organizationId,
            staffId: savedStaff.id,
            headquarterId,
          }),
        ),
      );

      let savedWorkingHours: StaffWorkingHourEntity[] = [];
      if (scheduleRows.length > 0) {
        const hoursRepo = manager.getRepository(StaffWorkingHourEntity);
        const entities: StaffWorkingHourEntity[] = [];
        for (const headquarterId of uniqueHeadquarterIds) {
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
        savedWorkingHours = await hoursRepo.save(entities);
      }

      const rolePermissions = await this.staffRepository.findRolePermissionCodes(
        roleEntity.id,
        manager,
      );

      let finalPermissions = rolePermissions;
      if (dto.permissions !== undefined) {
        const overrides = computePermissionOverrides(
          rolePermissions,
          dto.permissions,
        );

        if (overrides.length > 0) {
          const catalog =
            await this.staffRepository.findPermissionCatalogMap(manager);
          const staffPermRepo = manager.getRepository(StaffPermissionEntity);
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

        finalPermissions = [...new Set(dto.permissions)].sort();
      }

      return {
        staff: savedStaff,
        workingHours: savedWorkingHours,
        permissions: finalPermissions,
      };
    });

    this.logger.log(
      `Created staff ${result.staff.id} in organization ${user.organizationId}`,
    );

    return mapStaffToResponseDto({
      staff: result.staff,
      role: dto.role,
      idHeadquarters: uniqueHeadquarterIds,
      permissions: result.permissions,
      workingHours: result.workingHours,
      effectiveStatus: result.staff.status,
      currentTimeOff: null,
    });
  }
}
