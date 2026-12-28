import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { ClientHistoryResponseDto } from '../dtos/client-history-response.dto.js';
import type { ClientHistoryAttachmentEntity } from '../entities/client-history-attachment.entity.js';
import { ClientHistoryRepository } from '../repositories/client-history.repository.js';
import { ClientRepository } from '../repositories/client.repository.js';
import { mapClientHistoryToResponseDto } from '../utils/client-mapper.util.js';

@Injectable()
export class GetClientHistoryService {
  private readonly logger = new Logger(GetClientHistoryService.name);

  constructor(
    private readonly clientRepository: ClientRepository,
    private readonly historyRepository: ClientHistoryRepository,
  ) {}

  // Lista el expediente cronológico descendente de un cliente con adjuntos y nombre del especialista en batch.
  async execute(
    user: JwtPayload,
    clientId: string,
  ): Promise<ClientHistoryResponseDto[]> {
    const client = await this.clientRepository.findActiveByIdAndOrganization(
      clientId,
      user.organizationId,
    );

    if (!client) {
      throw new NotFoundException('Cliente no encontrado');
    }

    const records = await this.historyRepository.findByClient(
      client.id,
      user.organizationId,
    );

    if (records.length === 0) {
      return [];
    }

    const historyIds = records.map((record) => record.id);
    const staffIds = records.map((record) => record.staffId);

    const [attachments, staffNameMap] = await Promise.all([
      this.historyRepository.findAttachmentsByHistoryIds(
        historyIds,
        user.organizationId,
      ),
      this.historyRepository.findStaffNamesByIds(
        staffIds,
        user.organizationId,
      ),
    ]);

    const attachmentsByHistory = new Map<
      string,
      ClientHistoryAttachmentEntity[]
    >();
    for (const att of attachments) {
      const list = attachmentsByHistory.get(att.clientHistoryId) ?? [];
      list.push(att);
      attachmentsByHistory.set(att.clientHistoryId, list);
    }

    this.logger.debug(
      `Loaded ${String(records.length)} history records for client ${client.id}`,
    );

    return records.map((history) =>
      mapClientHistoryToResponseDto({
        history,
        staffName: staffNameMap.get(history.staffId) ?? '',
        attachments: attachmentsByHistory.get(history.id) ?? [],
      }),
    );
  }
}
