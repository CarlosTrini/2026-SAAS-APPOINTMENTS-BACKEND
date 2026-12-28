import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { ClientHistoryRepository } from '../repositories/client-history.repository.js';
import { ClientRepository } from '../repositories/client.repository.js';

@Injectable()
export class DeleteClientHistoryService {
  private readonly logger = new Logger(DeleteClientHistoryService.name);

  constructor(
    private readonly clientRepository: ClientRepository,
    private readonly historyRepository: ClientHistoryRepository,
  ) {}

  // Verifica pertenencia del cliente y elimina físicamente un registro de expediente (adjuntos se borran en cascada).
  async execute(
    user: JwtPayload,
    clientId: string,
    historyId: string,
  ): Promise<void> {
    const client = await this.clientRepository.findActiveByIdAndOrganization(
      clientId,
      user.organizationId,
    );

    if (!client) {
      throw new NotFoundException('Cliente no encontrado');
    }

    const deleted = await this.historyRepository.deleteByIdAndClient(
      historyId,
      client.id,
      user.organizationId,
    );

    if (!deleted) {
      throw new NotFoundException('Registro de expediente no encontrado');
    }

    this.logger.log(
      `Deleted history record ${historyId} for client ${client.id}`,
    );
  }
}
