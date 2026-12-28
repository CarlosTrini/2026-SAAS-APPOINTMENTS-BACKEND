import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { ClientResponseDto } from '../dtos/client-response.dto.js';
import { ClientRepository } from '../repositories/client.repository.js';
import { mapClientToResponseDto } from '../utils/client-mapper.util.js';

@Injectable()
export class GetClientByIdService {
  private readonly logger = new Logger(GetClientByIdService.name);

  constructor(private readonly clientRepository: ClientRepository) {}

  // Retorna el detalle de un cliente activo de la organización con sus etiquetas y métricas de citas.
  async execute(
    user: JwtPayload,
    clientId: string,
  ): Promise<ClientResponseDto> {
    const client = await this.clientRepository.findActiveByIdAndOrganization(
      clientId,
      user.organizationId,
    );

    if (!client) {
      throw new NotFoundException('Cliente no encontrado');
    }

    const [tagRows, statsRows] = await Promise.all([
      this.clientRepository.findTagNamesByClientIds(
        [client.id],
        user.organizationId,
      ),
      this.clientRepository.findStatsByClientIds(
        [client.id],
        user.organizationId,
      ),
    ]);

    this.logger.debug(`Loaded client detail ${client.id}`);

    return mapClientToResponseDto({
      client,
      tags: tagRows.map((row) => row.tagName),
      stats: statsRows[0],
    });
  }
}
