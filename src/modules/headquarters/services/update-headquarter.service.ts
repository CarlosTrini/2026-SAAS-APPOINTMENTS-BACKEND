import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { mapDaySchedulesToRows } from '@common/utils/schedule-mapper.util.js';
import type { HeadquarterResponseDto } from '../dtos/headquarter-response.dto.js';
import type { UpdateHeadquarterDto } from '../dtos/update-headquarter.dto.js';
import { HeadquarterBusinessHourEntity } from '../entities/headquarter-business-hour.entity.js';
import { HeadquarterEntity } from '../entities/headquarter.entity.js';
import { HeadquarterRepository } from '../repositories/headquarter.repository.js';
import {
  buildUniqueHeadquarterSlug,
  mapHeadquarterToResponseDto,
  slugifyHeadquarterName,
  validateDaySchedules,
} from '../utils/headquarter-mapper.util.js';

@Injectable()
export class UpdateHeadquarterService {
  private readonly logger = new Logger(UpdateHeadquarterService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly headquarterRepository: HeadquarterRepository,
  ) {}

  // Actualiza en transacción una sede, garantiza isMain único y reemplaza sus horarios semanales si se envían.
  async execute(
    user: JwtPayload,
    headquarterId: string,
    dto: UpdateHeadquarterDto,
  ): Promise<HeadquarterResponseDto> {
    if (dto.schedules !== undefined) {
      validateDaySchedules(dto.schedules);
    }

    const isOrgWideAdmin =
      user.role === 'owner' || user.role === 'administrator';

    if (!isOrgWideAdmin) {
      const isAssigned =
        await this.headquarterRepository.isHeadquarterAssignedToStaff(
          user.sub,
          headquarterId,
          user.organizationId,
        );

      if (!isAssigned) {
        throw new NotFoundException('Headquarter not found');
      }
    }

    const { headquarter, businessHours } = await this.dataSource.transaction(
      async (manager) => {
        const existing =
          await this.headquarterRepository.findActiveByIdAndOrganization(
            headquarterId,
            user.organizationId,
            manager,
          );

        if (!existing) {
          throw new NotFoundException('Headquarter not found');
        }

        let nextSlug = existing.slug;
        if (dto.name !== undefined && dto.name !== existing.name) {
          const baseSlug = slugifyHeadquarterName(dto.name);
          const slugExists =
            await this.headquarterRepository.existsActiveBySlug(
              user.organizationId,
              baseSlug,
              existing.id,
              manager,
            );
          nextSlug = slugExists
            ? buildUniqueHeadquarterSlug(baseSlug)
            : baseSlug;
        }

        if (dto.isMain === true && !existing.isMain) {
          await this.headquarterRepository.unsetMainForOrganization(
            user.organizationId,
            existing.id,
            manager,
          );
        }

        const hqRepo = manager.getRepository(HeadquarterEntity);
        const merged = hqRepo.merge(existing, {
          ...(dto.name !== undefined && { name: dto.name, slug: nextSlug }),
          ...(dto.isMain !== undefined && { isMain: dto.isMain }),
          ...(dto.status !== undefined && { status: dto.status }),
          ...(dto.timezone !== undefined && { timezone: dto.timezone }),
          ...(dto.email !== undefined && { email: dto.email }),
          ...(dto.phone !== undefined && { phone: dto.phone }),
          ...(dto.whatsapp !== undefined && { whatsapp: dto.whatsapp }),
          ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl }),
          ...(dto.street !== undefined && { street: dto.street }),
          ...(dto.extNumber !== undefined && { extNumber: dto.extNumber }),
          ...(dto.intNumber !== undefined && { intNumber: dto.intNumber }),
          ...(dto.neighborhood !== undefined && {
            neighborhood: dto.neighborhood,
          }),
          ...(dto.city !== undefined && { city: dto.city }),
          ...(dto.state !== undefined && { state: dto.state }),
          ...(dto.zipCode !== undefined && { zipCode: dto.zipCode }),
          ...(dto.countryCode !== undefined && {
            countryCode: dto.countryCode,
          }),
          ...(dto.latitude !== undefined && {
            latitude: dto.latitude !== null ? String(dto.latitude) : null,
          }),
          ...(dto.longitude !== undefined && {
            longitude: dto.longitude !== null ? String(dto.longitude) : null,
          }),
        });
        const savedHq = await hqRepo.save(merged);

        let savedHours: HeadquarterBusinessHourEntity[];
        if (dto.schedules !== undefined) {
          const hoursRepo = manager.getRepository(
            HeadquarterBusinessHourEntity,
          );
          await hoursRepo.delete({
            organizationId: user.organizationId,
            headquarterId: savedHq.id,
          });

          const scheduleRows = mapDaySchedulesToRows(dto.schedules);
          savedHours =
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
        } else {
          savedHours =
            await this.headquarterRepository.findBusinessHoursByHeadquarterIds(
              [savedHq.id],
              user.organizationId,
              manager,
            );
        }

        return { headquarter: savedHq, businessHours: savedHours };
      },
    );

    this.logger.log(
      `Updated headquarter ${headquarter.id} for organization ${user.organizationId}`,
    );

    return mapHeadquarterToResponseDto(headquarter, businessHours);
  }
}
