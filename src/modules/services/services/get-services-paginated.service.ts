import { Injectable, Logger } from '@nestjs/common';
import type { ResponseDataPaginated } from '@common/dtos/paginated-response.dto.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { buildPaginatedResponse } from '@common/utils/pagination.util.js';
import type { ServiceResponseDto } from '../dtos/service-response.dto.js';
import type { ServicesQueryDto } from '../dtos/services-query.dto.js';
import type { ServiceHeadquarterEntity } from '../entities/service-headquarter.entity.js';
import type { ServiceStaffEntity } from '../entities/service-staff.entity.js';
import { ServiceRepository } from '../repositories/service.repository.js';
import { mapServiceToResponseDto } from '../utils/service-mapper.util.js';

@Injectable()
export class GetServicesPaginatedService {
  private readonly logger = new Logger(GetServicesPaginatedService.name);

  constructor(private readonly serviceRepository: ServiceRepository) {}

  // Lista servicios paginados enriquecidos en batch con sedes, priceOverrides y especialistas asignados.
  async execute(
    user: JwtPayload,
    query: ServicesQueryDto,
  ): Promise<ResponseDataPaginated<ServiceResponseDto>> {
    const isOrgWideAdmin =
      user.role === 'owner' || user.role === 'administrator';

    let allowedHeadquarterIds: string[] | undefined;
    if (!isOrgWideAdmin) {
      allowedHeadquarterIds =
        await this.serviceRepository.findAssignedHeadquarterIdsForStaff(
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

    const [services, totalDocs] =
      await this.serviceRepository.findPaginatedByOrganization({
        organizationId: user.organizationId,
        page: query.page,
        limit: query.limit,
        search: query.search,
        idHeadquarter: query.idHeadquarter,
        categoryId: query.categoryId,
        isAvailable: query.isAvailable,
        allowedHeadquarterIds,
      });

    const serviceIds = services.map((service) => service.id);
    const [hqLinks, staffLinks] = await Promise.all([
      this.serviceRepository.findServiceHeadquartersByServiceIds(
        serviceIds,
        user.organizationId,
      ),
      this.serviceRepository.findServiceStaffByServiceIds(
        serviceIds,
        user.organizationId,
      ),
    ]);

    const hqsByService = new Map<string, ServiceHeadquarterEntity[]>();
    for (const link of hqLinks) {
      const list = hqsByService.get(link.serviceId) ?? [];
      list.push(link);
      hqsByService.set(link.serviceId, list);
    }

    const staffByService = new Map<string, ServiceStaffEntity[]>();
    for (const link of staffLinks) {
      const list = staffByService.get(link.serviceId) ?? [];
      list.push(link);
      staffByService.set(link.serviceId, list);
    }

    const docs = services.map((service) =>
      mapServiceToResponseDto({
        service,
        headquarters: hqsByService.get(service.id) ?? [],
        staff: staffByService.get(service.id) ?? [],
      }),
    );

    this.logger.debug(
      `Listed ${String(docs.length)}/${String(totalDocs)} services for org ${user.organizationId}`,
    );

    return buildPaginatedResponse(docs, totalDocs, query.page, query.limit);
  }
}
