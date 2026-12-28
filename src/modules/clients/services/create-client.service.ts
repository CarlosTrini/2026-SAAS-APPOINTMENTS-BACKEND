import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { ClientResponseDto } from '../dtos/client-response.dto.js';
import type { CreateClientDto } from '../dtos/create-client.dto.js';
import { ClientTagEntity } from '../entities/client-tag.entity.js';
import { ClientEntity } from '../entities/client.entity.js';
import { ClientRepository } from '../repositories/client.repository.js';
import { TagRepository } from '../repositories/tag.repository.js';
import {
  mapClientToResponseDto,
  validateBirthDate,
} from '../utils/client-mapper.util.js';

@Injectable()
export class CreateClientService {
  private readonly logger = new Logger(CreateClientService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly clientRepository: ClientRepository,
    private readonly tagRepository: TagRepository,
  ) {}

  // Valida birthDate, unicidad de email y sede antes de crear en transacción el cliente y sus etiquetas CRM.
  async execute(
    user: JwtPayload,
    dto: CreateClientDto,
  ): Promise<ClientResponseDto> {
    validateBirthDate(dto.birthDate);

    const result = await this.dataSource.transaction(async (manager) => {
      if (dto.email) {
        const emailExists = await this.clientRepository.existsActiveByEmail(
          user.organizationId,
          dto.email,
          undefined,
          manager,
        );
        if (emailExists) {
          throw new ConflictException(
            'A client with this email already exists in your organization',
          );
        }
      }

      if (dto.idHeadquarter) {
        const hqValid =
          await this.clientRepository.headquarterBelongsToOrganization(
            dto.idHeadquarter,
            user.organizationId,
            manager,
          );
        if (!hqValid) {
          throw new BadRequestException(
            'Preferred headquarter does not belong to your organization',
          );
        }
      }

      const clientRepo = manager.getRepository(ClientEntity);
      const created = clientRepo.create({
        organizationId: user.organizationId,
        preferredHeadquarterId: dto.idHeadquarter ?? null,
        firstName: dto.name,
        lastName: dto.lastName,
        email: dto.email ?? null,
        phone: dto.phone,
        whatsapp: dto.whatsapp ?? null,
        birthDate: dto.birthDate ?? null,
        notes: dto.notes ?? null,
        status: dto.status ?? 'active',
      });
      const savedClient = await clientRepo.save(created);

      let tagNames: string[] = [];
      if (dto.tags && dto.tags.length > 0) {
        const tags = await this.tagRepository.upsertTagsForOrganization(
          user.organizationId,
          dto.tags,
          manager,
        );

        if (tags.length > 0) {
          const clientTagRepo = manager.getRepository(ClientTagEntity);
          await clientTagRepo.save(
            tags.map((tag) =>
              clientTagRepo.create({
                organizationId: user.organizationId,
                clientId: savedClient.id,
                tagId: tag.id,
              }),
            ),
          );
          tagNames = tags.map((tag) => tag.name).sort();
        }
      }

      return { client: savedClient, tags: tagNames };
    });

    this.logger.log(
      `Created client ${result.client.id} in organization ${user.organizationId}`,
    );

    return mapClientToResponseDto({
      client: result.client,
      tags: result.tags,
    });
  }
}
