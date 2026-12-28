import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { ClientResponseDto } from '../dtos/client-response.dto.js';
import type { UpdateClientDto } from '../dtos/update-client.dto.js';
import { ClientTagEntity } from '../entities/client-tag.entity.js';
import { ClientEntity } from '../entities/client.entity.js';
import { ClientRepository } from '../repositories/client.repository.js';
import { TagRepository } from '../repositories/tag.repository.js';
import {
  mapClientToResponseDto,
  validateBirthDate,
} from '../utils/client-mapper.util.js';

@Injectable()
export class UpdateClientService {
  private readonly logger = new Logger(UpdateClientService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly clientRepository: ClientRepository,
    private readonly tagRepository: TagRepository,
  ) {}

  // Actualiza en transacción un cliente de la organización y sincroniza sus etiquetas mediante upsert idempotente.
  async execute(
    user: JwtPayload,
    clientId: string,
    dto: UpdateClientDto,
  ): Promise<ClientResponseDto> {
    validateBirthDate(dto.birthDate);

    const result = await this.dataSource.transaction(async (manager) => {
      const existing =
        await this.clientRepository.findActiveByIdAndOrganization(
          clientId,
          user.organizationId,
          manager,
        );

      if (!existing) {
        throw new NotFoundException('Cliente no encontrado');
      }

      if (
        dto.email !== undefined &&
        dto.email !== null &&
        dto.email.toLowerCase() !== (existing.email ?? '').toLowerCase()
      ) {
        const emailExists = await this.clientRepository.existsActiveByEmail(
          user.organizationId,
          dto.email,
          existing.id,
          manager,
        );
        if (emailExists) {
          throw new ConflictException(
            'Ya existe un cliente con este correo electrónico en tu organización',
          );
        }
      }

      if (dto.idHeadquarter !== undefined && dto.idHeadquarter !== null) {
        const hqValid =
          await this.clientRepository.headquarterBelongsToOrganization(
            dto.idHeadquarter,
            user.organizationId,
            manager,
          );
        if (!hqValid) {
          throw new BadRequestException(
            'La sede preferida no pertenece a tu organización',
          );
        }
      }

      const clientRepo = manager.getRepository(ClientEntity);
      const merged = clientRepo.merge(existing, {
        ...(dto.name !== undefined && { firstName: dto.name }),
        ...(dto.lastName !== undefined && { lastName: dto.lastName }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.whatsapp !== undefined && { whatsapp: dto.whatsapp }),
        ...(dto.birthDate !== undefined && { birthDate: dto.birthDate }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.idHeadquarter !== undefined && {
          preferredHeadquarterId: dto.idHeadquarter,
        }),
      });
      const savedClient = await clientRepo.save(merged);

      let finalTags: string[];
      if (dto.tags !== undefined) {
        const clientTagRepo = manager.getRepository(ClientTagEntity);
        await clientTagRepo.delete({
          organizationId: user.organizationId,
          clientId: savedClient.id,
        });

        if (dto.tags.length > 0) {
          const tags = await this.tagRepository.upsertTagsForOrganization(
            user.organizationId,
            dto.tags,
            manager,
          );
          if (tags.length > 0) {
            await clientTagRepo.save(
              tags.map((tag) =>
                clientTagRepo.create({
                  organizationId: user.organizationId,
                  clientId: savedClient.id,
                  tagId: tag.id,
                }),
              ),
            );
          }
          finalTags = tags.map((tag) => tag.name).sort();
        } else {
          finalTags = [];
        }
      } else {
        const currentTags = await this.clientRepository.findTagNamesByClientIds(
          [savedClient.id],
          user.organizationId,
          manager,
        );
        finalTags = currentTags.map((row) => row.tagName);
      }

      const statsRows = await this.clientRepository.findStatsByClientIds(
        [savedClient.id],
        user.organizationId,
        manager,
      );

      return {
        client: savedClient,
        tags: finalTags,
        stats: statsRows[0],
      };
    });

    this.logger.log(
      `Updated client ${result.client.id} in organization ${user.organizationId}`,
    );

    return mapClientToResponseDto(result);
  }
}
