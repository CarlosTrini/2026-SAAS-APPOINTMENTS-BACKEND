import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { ClientRepository } from '../repositories/client.repository.js';

@Injectable()
export class DeleteClientService {
  private readonly logger = new Logger(DeleteClientService.name);

  constructor(private readonly clientRepository: ClientRepository) {}

  // Aplica soft-delete a un cliente perteneciente a la organización del usuario autenticado.
  async execute(user: JwtPayload, clientId: string): Promise<void> {
    const existing = await this.clientRepository.findActiveByIdAndOrganization(
      clientId,
      user.organizationId,
    );

    if (!existing) {
      throw new NotFoundException('Cliente no encontrado');
    }

    await this.clientRepository.softDeleteByIdAndOrganization(
      existing.id,
      user.organizationId,
    );

    this.logger.log(
      `Soft-deleted client ${existing.id} in organization ${user.organizationId}`,
    );
  }
}
