import { Injectable, Logger } from '@nestjs/common';
import type { ResponseDataPaginated } from '@common/dtos/paginated-response.dto.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { buildPaginatedResponse } from '@common/utils/pagination.util.js';
import type { HeadquarterResponseDto } from '../dtos/headquarter-response.dto.js';
import type { HeadquartersQueryDto } from '../dtos/headquarters-query.dto.js';
import type { HeadquarterBusinessHourEntity } from '../entities/headquarter-business-hour.entity.js';
import { HeadquarterRepository } from '../repositories/headquarter.repository.js';
import { mapHeadquarterToResponseDto } from '../utils/headquarter-mapper.util.js';

@Injectable()
export class GetHeadquartersService {
  private readonly logger = new Logger(GetHeadquartersService.name);

  constructor(private readonly headquarterRepository: HeadquarterRepository) {}

  // Lista sedes paginadas de la organización con horarios en batch sin N+1, restringiendo por staff_headquarters a no-admin.
  async execute(
    user: JwtPayload,
    query: HeadquartersQueryDto,
  ): Promise<ResponseDataPaginated<HeadquarterResponseDto>> {
    const isOrgWideAdmin =
      user.role === 'owner' || user.role === 'administrator';

    let allowedHeadquarterIds: string[] | undefined;
    if (!isOrgWideAdmin) {
      allowedHeadquarterIds =
        await this.headquarterRepository.findAssignedHeadquarterIdsForStaff(
          user.sub,
          user.organizationId,
        );
    }

    const [headquarters, totalDocs] =
      await this.headquarterRepository.findPaginatedByOrganization({
        organizationId: user.organizationId,
        page: query.page,
        limit: query.limit,
        search: query.search,
        status: query.status,
        ids: query.ids,
        allowedHeadquarterIds,
      });

    const headquarterIds = headquarters.map((hq) => hq.id);
    const allBusinessHours =
      await this.headquarterRepository.findBusinessHoursByHeadquarterIds(
        headquarterIds,
        user.organizationId,
      );

    const hoursByHeadquarter = new Map<
      string,
      HeadquarterBusinessHourEntity[]
    >();
    for (const hour of allBusinessHours) {
      const existing = hoursByHeadquarter.get(hour.headquarterId) ?? [];
      existing.push(hour);
      hoursByHeadquarter.set(hour.headquarterId, existing);
    }

    const docs = headquarters.map((hq) =>
      mapHeadquarterToResponseDto(hq, hoursByHeadquarter.get(hq.id) ?? []),
    );

    this.logger.debug(
      `Listed ${String(docs.length)}/${String(totalDocs)} headquarters for org ${user.organizationId}`,
    );

    return buildPaginatedResponse(docs, totalDocs, query.page, query.limit);
  }
}
