import { Injectable, Logger } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { ServiceCategoryResponseDto } from '../dtos/service-category-response.dto.js';
import { ServiceCategoryRepository } from '../repositories/service-category.repository.js';
import { mapServiceCategoryToResponseDto } from '../utils/service-mapper.util.js';

@Injectable()
export class GetServiceCategoriesService {
  private readonly logger = new Logger(GetServiceCategoriesService.name);

  constructor(
    private readonly categoryRepository: ServiceCategoryRepository,
  ) {}

  // Lista todas las categorías de servicios de la organización ordenadas por sortOrder y nombre.
  async execute(user: JwtPayload): Promise<ServiceCategoryResponseDto[]> {
    const categories = await this.categoryRepository.findAllByOrganization(
      user.organizationId,
    );

    this.logger.debug(
      `Loaded ${String(categories.length)} service categories for org ${user.organizationId}`,
    );

    return categories.map(mapServiceCategoryToResponseDto);
  }
}
