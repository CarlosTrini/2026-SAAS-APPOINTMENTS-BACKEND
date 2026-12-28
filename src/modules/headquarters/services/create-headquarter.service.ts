import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { mapDaySchedulesToRows } from '@common/utils/schedule-mapper.util.js';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';
import type { CreateHeadquarterDto } from '../dtos/create-headquarter.dto.js';
import type { HeadquarterResponseDto } from '../dtos/headquarter-response.dto.js';
import { HeadquarterBusinessHourEntity } from '../entities/headquarter-business-hour.entity.js';
import { HeadquarterEntity } from '../entities/headquarter.entity.js';
import { HeadquarterRepository } from '../repositories/headquarter.repository.js';
import {
  DEFAULT_HEADQUARTER_SCHEDULES,
  buildUniqueHeadquarterSlug,
  mapHeadquarterToResponseDto,
  slugifyHeadquarterName,
  validateDaySchedules,
} from '../utils/headquarter-mapper.util.js';

@Injectable()
export class CreateHeadquarterService {
  private readonly logger = new Logger(CreateHeadquarterService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly headquarterRepository: HeadquarterRepository,
  ) {}

  // Crea en transacción una nueva sede, sus horarios de atención y la vinculación del creador en staff_headquarters.
  async execute(
    user: JwtPayload,
    dto: CreateHeadquarterDto,
  ): Promise<HeadquarterResponseDto> {
    const schedulesToPersist = dto.schedules ?? DEFAULT_HEADQUARTER_SCHEDULES;
    validateDaySchedules(schedulesToPersist);
    const scheduleRows = mapDaySchedulesToRows(schedulesToPersist);

    const { headquarter, businessHours } = await this.dataSource.transaction(
      async (manager) => {
        const baseSlug = slugifyHeadquarterName(dto.name);
        const slugExists = await this.headquarterRepository.existsActiveBySlug(
          user.organizationId,
          baseSlug,
          undefined,
          manager,
        );
        const slug = slugExists
          ? buildUniqueHeadquarterSlug(baseSlug)
          : baseSlug;

        if (dto.isMain) {
          await this.headquarterRepository.unsetMainForOrganization(
            user.organizationId,
            undefined,
            manager,
          );
        }

        const hqRepo = manager.getRepository(HeadquarterEntity);
        const createdHq = hqRepo.create({
          organizationId: user.organizationId,
          name: dto.name,
          slug,
          isMain: dto.isMain ?? false,
          status: dto.status ?? 'active',
          timezone: dto.timezone ?? 'America/Mexico_City',
          email: dto.email ?? null,
          phone: dto.phone ?? null,
          whatsapp: dto.whatsapp ?? null,
          imageUrl: dto.imageUrl ?? null,
          street: dto.street,
          extNumber: dto.extNumber ?? null,
          intNumber: dto.intNumber ?? null,
          neighborhood: dto.neighborhood ?? null,
          city: dto.city,
          state: dto.state,
          zipCode: dto.zipCode,
          countryCode: dto.countryCode ?? 'MX',
          latitude:
            dto.latitude !== undefined && dto.latitude !== null
              ? String(dto.latitude)
              : null,
          longitude:
            dto.longitude !== undefined && dto.longitude !== null
              ? String(dto.longitude)
              : null,
        });
        const savedHq = await hqRepo.save(createdHq);

        const hoursRepo = manager.getRepository(HeadquarterBusinessHourEntity);
        const savedHours =
          scheduleRows.length > 0
            ? await hoursRepo.save(
                scheduleRows.map((slot) =>
                  hoursRepo.create({
                    organizationId: user.organizationId,
                    headquarterId: savedHq.id,
                    dayOfWeek: slot.dayOfWeek,
                    startTime: slot.startTime,
                    endTime: slot.endTime,
                  }),
                ),
              )
            : [];

        const staffHqRepo = manager.getRepository(StaffHeadquarterEntity);
        await staffHqRepo.save(
          staffHqRepo.create({
            organizationId: user.organizationId,
            staffId: user.sub,
            headquarterId: savedHq.id,
          }),
        );

        return { headquarter: savedHq, businessHours: savedHours };
      },
    );

    this.logger.log(
      `Created headquarter ${headquarter.id} for organization ${user.organizationId}`,
    );

    return mapHeadquarterToResponseDto(headquarter, businessHours);
  }
}
