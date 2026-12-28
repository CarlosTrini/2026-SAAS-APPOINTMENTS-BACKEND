import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { CreateServiceDto } from '../dtos/create-service.dto.js';
import type { ServiceResponseDto } from '../dtos/service-response.dto.js';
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
export class CreateServiceService {
  private readonly logger = new Logger(CreateServiceService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly serviceRepository: ServiceRepository,
    private readonly categoryRepository: ServiceCategoryRepository,
  ) {}

  // Valida reglas de precio/duración y relaciones de la org antes de crear servicio, sedes y staff en transacción.
  async execute(
    user: JwtPayload,
    dto: CreateServiceDto,
  ): Promise<ServiceResponseDto> {
    const uniqueHeadquarterIds = [...new Set(dto.idHeadquarters ?? [])];
    const uniqueStaffIds = [...new Set(dto.idStaff ?? [])];

    validateServiceBusinessRules({
      price: dto.price,
      discountPercent: dto.discountPercent ?? 0,
      durationMinutes: dto.durationMinutes,
      priceOverrides: dto.priceOverrides,
      allowedHeadquarterIds: uniqueHeadquarterIds,
    });

    if (uniqueHeadquarterIds.length > 0) {
      const validHqIds =
        await this.serviceRepository.findValidHeadquarterIdsInOrganization(
          uniqueHeadquarterIds,
          user.organizationId,
        );

      if (validHqIds.length !== uniqueHeadquarterIds.length) {
        throw new BadRequestException(
          'Una o más sedes no pertenecen a tu organización',
        );
      }
    }

    if (uniqueStaffIds.length > 0) {
      const validStaffIds =
        await this.serviceRepository.findValidStaffIdsInOrganization(
          uniqueStaffIds,
          user.organizationId,
        );

      if (validStaffIds.length !== uniqueStaffIds.length) {
        throw new BadRequestException(
          'Uno o más colaboradores no pertenecen a tu organización',
        );
      }
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const nameExists = await this.serviceRepository.existsActiveByName(
        user.organizationId,
        dto.name,
        undefined,
        manager,
      );
      if (nameExists) {
        throw new ConflictException(
          'Ya existe un servicio con este nombre',
        );
      }

      let categoryName: string | null = null;
      if (dto.categoryId) {
        const category =
          await this.categoryRepository.findByIdAndOrganization(
            dto.categoryId,
            user.organizationId,
            manager,
          );
        if (!category) {
          throw new BadRequestException(
            'La categoría de servicio no pertenece a tu organización',
          );
        }
        categoryName = category.name;
      }

      const serviceRepo = manager.getRepository(ServiceEntity);
      const created = serviceRepo.create({
        organizationId: user.organizationId,
        categoryId: dto.categoryId ?? null,
        name: dto.name,
        description: dto.description ?? null,
        price: dto.price.toFixed(2),
        discountPercent: (dto.discountPercent ?? 0).toFixed(2),
        durationMinutes: dto.durationMinutes,
        imageUrl: dto.imageUrl ?? null,
        isAvailable: dto.isAvailable ?? true,
      });
      const savedService = await serviceRepo.save(created);

      let savedHqs: ServiceHeadquarterEntity[] = [];
      if (uniqueHeadquarterIds.length > 0) {
        const shRepo = manager.getRepository(ServiceHeadquarterEntity);
        const hqEntities = uniqueHeadquarterIds.map((headquarterId) => {
          const override = dto.priceOverrides?.[headquarterId];
          return shRepo.create({
            organizationId: user.organizationId,
            serviceId: savedService.id,
            headquarterId,
            priceOverride:
              override !== undefined ? override.toFixed(2) : null,
            isAvailable: true,
          });
        });
        savedHqs = await shRepo.save(hqEntities);
      }

      let savedStaff: ServiceStaffEntity[] = [];
      if (uniqueStaffIds.length > 0) {
        const ssRepo = manager.getRepository(ServiceStaffEntity);
        savedStaff = await ssRepo.save(
          uniqueStaffIds.map((staffId) =>
            ssRepo.create({
              organizationId: user.organizationId,
              serviceId: savedService.id,
              staffId,
            }),
          ),
        );
      }

      return {
        service: savedService,
        headquarters: savedHqs,
        staff: savedStaff,
        categoryName,
      };
    });

    this.logger.log(
      `Created service ${result.service.id} in organization ${user.organizationId}`,
    );

    return mapServiceToResponseDto(result);
  }
}
