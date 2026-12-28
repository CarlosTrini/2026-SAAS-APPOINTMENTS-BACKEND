import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { ClientHistoryResponseDto } from '../dtos/client-history-response.dto.js';
import type { CreateClientHistoryDto } from '../dtos/create-client-history.dto.js';
import { ClientHistoryAttachmentEntity } from '../entities/client-history-attachment.entity.js';
import { ClientHistoryEntity } from '../entities/client-history.entity.js';
import { ClientHistoryRepository } from '../repositories/client-history.repository.js';
import { ClientRepository } from '../repositories/client.repository.js';
import { mapClientHistoryToResponseDto } from '../utils/client-mapper.util.js';

@Injectable()
export class CreateClientHistoryService {
  private readonly logger = new Logger(CreateClientHistoryService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly clientRepository: ClientRepository,
    private readonly historyRepository: ClientHistoryRepository,
  ) {}

  // Valida pertenencia de cliente, sede, staff, servicio y cita antes de guardar expediente y adjuntos en transacción.
  async execute(
    user: JwtPayload,
    clientId: string,
    dto: CreateClientHistoryDto,
  ): Promise<ClientHistoryResponseDto> {
    const staffId = dto.idStaff ?? user.sub;
    const performedAt = dto.performedAt
      ? new Date(dto.performedAt)
      : new Date();

    if (Number.isNaN(performedAt.getTime())) {
      throw new BadRequestException('Invalid performedAt timestamp');
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const client = await this.clientRepository.findActiveByIdAndOrganization(
        clientId,
        user.organizationId,
        manager,
      );

      if (!client) {
        throw new NotFoundException('Client not found');
      }

      const [hqValid, staffValid] = await Promise.all([
        this.historyRepository.headquarterBelongsToOrganization(
          dto.idHeadquarter,
          user.organizationId,
          manager,
        ),
        this.historyRepository.staffBelongsToOrganization(
          staffId,
          user.organizationId,
          manager,
        ),
      ]);

      if (!hqValid) {
        throw new BadRequestException(
          'Headquarter does not belong to your organization',
        );
      }

      if (!staffValid) {
        throw new BadRequestException(
          'Staff member does not belong to your organization',
        );
      }

      if (dto.idService) {
        const serviceValid =
          await this.historyRepository.serviceBelongsToOrganization(
            dto.idService,
            user.organizationId,
            manager,
          );
        if (!serviceValid) {
          throw new BadRequestException(
            'Service does not belong to your organization',
          );
        }
      }

      if (dto.idAppointment) {
        const appointmentValid =
          await this.historyRepository.appointmentBelongsToClientInOrganization(
            dto.idAppointment,
            client.id,
            user.organizationId,
            manager,
          );
        if (!appointmentValid) {
          throw new BadRequestException(
            'Appointment does not belong to this client in your organization',
          );
        }
      }

      const historyRepo = manager.getRepository(ClientHistoryEntity);
      const createdHistory = historyRepo.create({
        organizationId: user.organizationId,
        headquarterId: dto.idHeadquarter,
        clientId: client.id,
        staffId,
        appointmentId: dto.idAppointment ?? null,
        serviceId: dto.idService ?? null,
        title: dto.title,
        description: dto.description,
        notes: dto.notes ?? null,
        nextVisitRecommendation: dto.nextVisitRecommendation ?? null,
        performedAt,
      });
      const savedHistory = await historyRepo.save(createdHistory);

      let savedAttachments: ClientHistoryAttachmentEntity[] = [];
      if (dto.attachments && dto.attachments.length > 0) {
        const attRepo = manager.getRepository(ClientHistoryAttachmentEntity);
        savedAttachments = await attRepo.save(
          dto.attachments.map((att, index) =>
            attRepo.create({
              organizationId: user.organizationId,
              clientHistoryId: savedHistory.id,
              fileUrl: att.fileUrl,
              mimeType: att.mimeType ?? null,
              caption: att.caption ?? null,
              sortOrder: att.sortOrder ?? index,
            }),
          ),
        );
      }

      const staffNames = await this.historyRepository.findStaffNamesByIds(
        [staffId],
        user.organizationId,
        manager,
      );

      return {
        history: savedHistory,
        attachments: savedAttachments,
        staffName: staffNames.get(staffId) ?? '',
      };
    });

    this.logger.log(
      `Created history record ${result.history.id} for client ${clientId}`,
    );

    return mapClientHistoryToResponseDto(result);
  }
}
