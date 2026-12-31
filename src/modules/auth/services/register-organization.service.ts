import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { mapDaySchedulesToRows } from '@common/utils/schedule-mapper.util.js';
import { HeadquarterBusinessHourEntity } from '@modules/headquarters/entities/headquarter-business-hour.entity.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';
import { StaffWorkingHourEntity } from '@modules/staff/entities/staff-working-hour.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import type { AuthRegisterResponseDto } from '../dtos/auth-response.dto.js';
import type { RegisterOrganizationDto } from '../dtos/register-organization.dto.js';
import { AuthStaffRepository } from '../repositories/auth-staff.repository.js';
import {
  DEFAULT_REGISTRATION_SCHEDULES,
  buildUniqueSlug,
  mapHeadquarterToSummaryDto,
  mapOrganizationToSummaryDto,
  mapStaffToUserSystemDto,
  slugify,
} from '../utils/auth-mapper.util.js';

const BCRYPT_SALT_ROUNDS = 12;

@Injectable()
export class RegisterOrganizationService {
  private readonly logger = new Logger(RegisterOrganizationService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly authStaffRepository: AuthStaffRepository,
    private readonly jwtService: JwtService,
  ) {}

  // Crea en transacción atómica organización, sede matriz, horarios base y propietario (owner) con su JWT.
  async execute(
    dto: RegisterOrganizationDto,
  ): Promise<AuthRegisterResponseDto> {
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);
    const defaultScheduleRows = mapDaySchedulesToRows(
      DEFAULT_REGISTRATION_SCHEDULES,
    );

    const { organization, headquarter, staff, permissions } =
      await this.dataSource.transaction(async (manager) => {
        const emailExists = await this.authStaffRepository.existsActiveByEmail(
          dto.email,
          manager,
        );

        if (emailExists) {
          throw new ConflictException(
            'El correo electrónico ya está registrado',
          );
        }

        const ownerRole = await this.authStaffRepository.findSystemRoleByCode(
          'owner',
          manager,
        );

        if (!ownerRole) {
          this.logger.error('System role "owner" was not found in database');
          throw new InternalServerErrorException(
            'El rol de propietario del sistema no está configurado',
          );
        }

        const baseOrgSlug = slugify(dto.organizationName);
        const orgSlugTaken =
          await this.authStaffRepository.existsOrganizationBySlug(
            baseOrgSlug,
            manager,
          );
        const orgSlug = orgSlugTaken
          ? buildUniqueSlug(baseOrgSlug)
          : baseOrgSlug;

        const orgRepo = manager.getRepository(OrganizationEntity);
        const createdOrg = orgRepo.create({
          name: dto.organizationName,
          slug: orgSlug,
          email: dto.organizationEmail ?? dto.email,
          phone: dto.organizationPhone ?? dto.phone,
          countryCode: dto.countryCode,
          defaultCurrency: dto.defaultCurrency,
          defaultTimezone: dto.defaultTimezone,
          status: 'trial',
        });
        const savedOrg = await orgRepo.save(createdOrg);

        const hqRepo = manager.getRepository(HeadquarterEntity);
        const createdHq = hqRepo.create({
          organizationId: savedOrg.id,
          name: dto.headquarterName,
          slug: slugify(dto.headquarterName),
          isMain: true,
          status: 'active',
          timezone: dto.defaultTimezone,
          email: dto.headquarterEmail ?? dto.email,
          phone: dto.headquarterPhone ?? dto.phone,
          street: dto.headquarterAddress,
          city: dto.headquarterCity,
          state: dto.headquarterState,
          zipCode: dto.headquarterZipCode ?? '00000',
          countryCode: dto.countryCode,
        });
        const savedHq = await hqRepo.save(createdHq);

        const hqHoursRepo = manager.getRepository(
          HeadquarterBusinessHourEntity,
        );
        const hqHourEntities = defaultScheduleRows.map((slot) =>
          hqHoursRepo.create({
            organizationId: savedOrg.id,
            headquarterId: savedHq.id,
            dayOfWeek: slot.dayOfWeek,
            startTime: slot.startTime,
            endTime: slot.endTime,
          }),
        );
        await hqHoursRepo.save(hqHourEntities);

        const now = new Date();
        const staffRepo = manager.getRepository(StaffEntity);
        const createdStaff = staffRepo.create({
          organizationId: savedOrg.id,
          roleId: ownerRole.id,
          firstName: dto.name,
          lastName: dto.lastName,
          email: dto.email,
          passwordHash,
          emailVerifiedAt: null,
          lastSignInAt: now,
          phone: dto.phone,
          jobPosition: 'Propietario',
          status: 'active',
          countryCode: dto.countryCode,
        });
        const savedStaff = await staffRepo.save(createdStaff);

        const staffHqRepo = manager.getRepository(StaffHeadquarterEntity);
        await staffHqRepo.save(
          staffHqRepo.create({
            organizationId: savedOrg.id,
            staffId: savedStaff.id,
            headquarterId: savedHq.id,
          }),
        );

        const staffHoursRepo = manager.getRepository(StaffWorkingHourEntity);
        const staffHourEntities = defaultScheduleRows.map((slot) =>
          staffHoursRepo.create({
            organizationId: savedOrg.id,
            staffId: savedStaff.id,
            headquarterId: savedHq.id,
            dayOfWeek: slot.dayOfWeek,
            startTime: slot.startTime,
            endTime: slot.endTime,
          }),
        );
        await staffHoursRepo.save(staffHourEntities);

        const effectivePermissions =
          await this.authStaffRepository.findEffectivePermissions(
            savedStaff.id,
            savedOrg.id,
            manager,
          );

        return {
          organization: savedOrg,
          headquarter: savedHq,
          staff: savedStaff,
          permissions: effectivePermissions,
        };
      });

    const payload: JwtPayload = {
      sub: staff.id,
      organizationId: organization.id,
      role: 'owner',
      email: staff.email,
    };

    const token = await this.jwtService.signAsync(payload);

    this.logger.log(
      `Registered new organization ${organization.id} with owner ${staff.id}`,
    );

    return {
      user: mapStaffToUserSystemDto({
        staff,
        role: 'owner',
        idHeadquarters: [headquarter.id],
        permissions,
        token,
      }),
      organization: mapOrganizationToSummaryDto(organization),
      headquarter: mapHeadquarterToSummaryDto(headquarter),
    };
  }
}
