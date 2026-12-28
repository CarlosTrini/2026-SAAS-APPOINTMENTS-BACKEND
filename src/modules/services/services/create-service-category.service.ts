import { ConflictException, Injectable, Logger } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { CreateServiceCategoryDto } from '../dtos/create-service-category.dto.js';
import type { ServiceCategoryResponseDto } from '../dtos/service-category-response.dto.js';
import { ServiceCategoryRepository } from '../repositories/service-category.repository.js';
import { mapServiceCategoryToResponseDto } from '../utils/service-mapper.util.js';

@Injectable()
export class CreateServiceCategoryService {
  private readonly logger = new Logger(CreateServiceCategoryService.name);

  constructor(
    private readonly categoryRepository: ServiceCategoryRepository,
  ) {}

  // Crea una categoría de servicio validando que su nombre no esté duplicado dentro de la organización.
  async execute(
    user: JwtPayload,
    dto: CreateServiceCategoryDto,
  ): Promise<ServiceCategoryResponseDto> {
    const exists = await this.categoryRepository.existsByNameInOrganization(
      user.organizationId,
      dto.name,
    );

    if (exists) {
      throw new ConflictException(
        'Ya existe una categoría de servicio con este nombre',
      );
    }

    const created = await this.categoryRepository.createCategory({
      organizationId: user.organizationId,
      name: dto.name,
      sortOrder: dto.sortOrder ?? 0,
    });

    this.logger.log(
      `Created service category ${created.id} in organization ${user.organizationId}`,
    );

    return mapServiceCategoryToResponseDto(created);
  }
}
