import { Injectable, Logger } from '@nestjs/common';
import type { ResponseDataPaginated } from '@common/dtos/paginated-response.dto.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { buildPaginatedResponse } from '@common/utils/pagination.util.js';
import type { ClientResponseDto } from '../dtos/client-response.dto.js';
import type { ClientsQueryDto } from '../dtos/clients-query.dto.js';
import {
  ClientRepository,
  type ClientStatsRow,
} from '../repositories/client.repository.js';
import { mapClientToResponseDto } from '../utils/client-mapper.util.js';

@Injectable()
export class GetClientsPaginatedService {
  private readonly logger = new Logger(GetClientsPaginatedService.name);

  constructor(private readonly clientRepository: ClientRepository) {}

  // Lista clientes paginados enriquecidos en batch con sus etiquetas CRM y estadísticas de v_client_stats.
  async execute(
    user: JwtPayload,
    query: ClientsQueryDto,
  ): Promise<ResponseDataPaginated<ClientResponseDto>> {
    const [clients, totalDocs] =
      await this.clientRepository.findPaginatedByOrganization({
        organizationId: user.organizationId,
        page: query.page,
        limit: query.limit,
        search: query.search,
        status: query.status,
        tag: query.tag,
        idHeadquarter: query.idHeadquarter,
      });

    const clientIds = clients.map((client) => client.id);
    const [tagRows, statsRows] = await Promise.all([
      this.clientRepository.findTagNamesByClientIds(
        clientIds,
        user.organizationId,
      ),
      this.clientRepository.findStatsByClientIds(
        clientIds,
        user.organizationId,
      ),
    ]);

    const tagsByClient = new Map<string, string[]>();
    for (const row of tagRows) {
      const list = tagsByClient.get(row.clientId) ?? [];
      list.push(row.tagName);
      tagsByClient.set(row.clientId, list);
    }

    const statsByClient = new Map<string, ClientStatsRow>();
    for (const row of statsRows) {
      statsByClient.set(row.clientId, row);
    }

    const docs = clients.map((client) =>
      mapClientToResponseDto({
        client,
        tags: tagsByClient.get(client.id) ?? [],
        stats: statsByClient.get(client.id),
      }),
    );

    this.logger.debug(
      `Listed ${String(docs.length)}/${String(totalDocs)} clients for org ${user.organizationId}`,
    );

    return buildPaginatedResponse(docs, totalDocs, query.page, query.limit);
  }
}
