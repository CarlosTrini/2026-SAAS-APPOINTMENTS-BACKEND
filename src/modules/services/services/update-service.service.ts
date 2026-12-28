import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { ServiceResponseDto } from '../dtos/service-response.dto.js';
import type { UpdateServiceDto } from '../dtos/update-service.dto.js';
import { ServiceHeadquarterEntity } from '../entities/service-headquarter.entity.js';
import { ServiceStaffEntity } from '../entities/service-staff.entity.js';
import { ServiceEntity } from '../entities/service.entity.js';
import { ServiceCategoryRepository } from '../repositories/service-category.repository.js';
import { ServiceRepository } from '../repositories/service.repository.js';
import {
  mapServiceToResponseDto,
  validateServiceBusinessRules,
} from '../utils/service-mapper.util.js';

@Injectable()
export class UpdateServiceService {
  private readonly logger = new Logger(UpdateServiceService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly serviceRepository: ServiceRepository,
    private readonly categoryRepository: ServiceCategoryRepository,
  ) {}

  // Actualiza en transacción un servicio y sincroniza sus asignaciones en service_headquarters y service_staff.
  async execute(
    user: JwtPayload,
    serviceId: string,
    dto: UpdateServiceDto,
  ): Promise<ServiceResponseDto> {
    validateServiceBusinessRules({
      price: dto.price,
      discountPercent: dto.discountPercent,
      durationMinutes: dto.durationMinutes,
      priceOverrides: dto.priceOverrides,
    });

    const uniqueHeadquarterIds =
      dto.idHeadquarters !== undefined
        ? [...new Set(dto.idHeadquarters)]
        : undefined;
    const uniqueStaffIds =
      dto.idStaff !== undefined ? [...new Set(dto.idStaff)] : undefined;

    if (uniqueHeadquarterIds && uniqueHeadquarterIds.length > 0) {
      const validHqIds =
        await this.serviceRepository.findValidHeadquarterIdsInOrganization(
          uniqueHeadquarterIds,
          user.organizationId,
        );

      if (validHqIds.length !== uniqueHeadquarterIds.length) {
        throw new BadRequestException(
          'One or more headquarters do not belong to your organization',
        );
      }
    }

    if (uniqueStaffIds && uniqueStaffIds.length > 0) {
      const validStaffIds =
        await this.serviceRepository.findValidStaffIdsInOrganization(
          uniqueStaffIds,
          user.organizationId,
        );

      if (validStaffIds.length !== uniqueStaffIds.length) {
        throw new BadRequestException(
          'One or more staff members do not belong to your organization',
        );
      }
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const existing =
        await this.serviceRepository.findActiveByIdAndOrganization(
          serviceId,
          user.organizationId,
          manager,
        );

      if (!existing) {
        throw new NotFoundException('Service not found');
      }

      if (
        dto.name !== undefined &&
        dto.name.toLowerCase() !== existing.name.toLowerCase()
      ) {
        const nameExists = await this.serviceRepository.existsActiveByName(
          user.organizationId,
          dto.name,
          existing.id,
          manager,
        );
        if (nameExists) {
          throw new ConflictException(
            'A service with this name already exists',
          );
        }
      }

      let categoryName: string | null = existing.category?.name ?? null;
      if (dto.categoryId !== undefined) {
        if (dto.categoryId === null) {
          categoryName = null;
        } else {
          const category =
            await this.categoryRepository.findByIdAndOrganization(
              dto.categoryId,
              user.organizationId,
              manager,
            );
          if (!category) {
            throw new BadRequestException(
              'Service category does not belong to your organization',
            );
          }
          categoryName = category.name;
        }
      }

      const serviceRepo = manager.getRepository(ServiceEntity);
      const merged = serviceRepo.merge(existing, {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
        ...(dto.price !== undefined && { price: dto.price.toFixed(2) }),
        ...(dto.discountPercent !== undefined && {
          discountPercent: dto.discountPercent.toFixed(2),
        }),
        ...(dto.durationMinutes !== undefined && {
          durationMinutes: dto.durationMinutes,
        }),
        ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl }),
        ...(dto.isAvailable !== undefined && { isAvailable: dto.isAvailable }),
      });
      const savedService = await serviceRepo.save(merged);

      const currentHqs =
        await this.serviceRepository.findServiceHeadquartersByServiceIds(
          [savedService.id],
          user.organizationId,
          manager,
        );

      const targetHqIds =
        uniqueHeadquarterIds ?? currentHqs.map((hq) => hq.headquarterId);

      if (dto.priceOverrides !== undefined) {
        validateServiceBusinessRules({
          priceOverrides: dto.priceOverrides,
          allowedHeadquarterIds: targetHqIds,
        });
      }

      let finalHqs: ServiceHeadquarterEntity[];
      if (uniqueHeadquarterIds !== undefined || dto.priceOverrides !== undefined) {
        const existingOverrides = new Map<string, string | null>(
          currentHqs.map((hq) => [hq.headquarterId, hq.priceOverride]),
        );

        const shRepo = manager.getRepository(ServiceHeadquarterEntity);
        await shRepo.delete({
          organizationId: user.organizationId,
          serviceId: savedService.id,
        });

        finalHqs =
          targetHqIds.length > 0
            ? await shRepo.save(
                targetHqIds.map((headquarterId) => {
                  const priceOverride =
                    dto.priceOverrides !== undefined
                      ? dto.priceOverrides[headquarterId] !== undefined
                        ? dto.priceOverrides[headquarterId].toFixed(2)
                        : null
                      : (existingOverrides.get(headquarterId) ?? null);

                  return shRepo.create({
                    organizationId: user.organizationId,
                    serviceId: savedService.id,
                    headquarterId,
                    priceOverride,
                    isAvailable: true,
                  });
                }),
              )
            : [];
      } else {
        finalHqs = currentHqs;
      }

      let finalStaff: ServiceStaffEntity[];
      if (uniqueStaffIds !== undefined) {
        const ssRepo = manager.getRepository(ServiceStaffEntity);
        await ssRepo.delete({
          organizationId: user.organizationId,
          serviceId: savedService.id,
        });

        finalStaff =
          uniqueStaffIds.length > 0
            ? await ssRepo.save(
                uniqueStaffIds.map((staffId) =>
                  ssRepo.create({
                    organizationId: user.organizationId,
                    serviceId: savedService.id,
                    staffId,
                  }),
                ),
              )
            : [];
      } else {
        finalStaff = await this.serviceRepository.findServiceStaffByServiceIds(
          [savedService.id],
          user.organizationId,
          manager,
        );
      }

      return {
        service: savedService,
        headquarters: finalHqs,
        staff: finalStaff,
        categoryName,
      };
    });

    this.logger.log(
      `Updated service ${result.service.id} in organization ${user.organizationId}`,
    );

    return mapServiceToResponseDto(result);
  }
}
