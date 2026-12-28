import { Injectable, Logger } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { TagResponseDto } from '../dtos/client-response.dto.js';
import { TagRepository } from '../repositories/tag.repository.js';
import { mapTagToResponseDto } from '../utils/client-mapper.util.js';

@Injectable()
export class GetClientTagsService {
  private readonly logger = new Logger(GetClientTagsService.name);

  constructor(private readonly tagRepository: TagRepository) {}

  // Lista todas las etiquetas CRM disponibles de la organización ordenadas alfabéticamente.
  async execute(user: JwtPayload): Promise<TagResponseDto[]> {
    const tags = await this.tagRepository.findAllByOrganization(
      user.organizationId,
    );

    this.logger.debug(
      `Loaded ${String(tags.length)} tags for org ${user.organizationId}`,
    );

    return tags.map(mapTagToResponseDto);
  }
}
