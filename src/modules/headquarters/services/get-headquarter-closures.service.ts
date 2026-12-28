import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { HeadquarterClosureResponseDto } from '../dtos/headquarter-closure-response.dto.js';
import { HeadquarterClosureRepository } from '../repositories/headquarter-closure.repository.js';
import { HeadquarterRepository } from '../repositories/headquarter.repository.js';
import { mapHeadquarterClosureToResponseDto } from '../utils/headquarter-mapper.util.js';

@Injectable()
export class GetHeadquarterClosuresService {
  private readonly logger = new Logger(GetHeadquarterClosuresService.name);

  constructor(
    private readonly headquarterRepository: HeadquarterRepository,
    private readonly closureRepository: HeadquarterClosureRepository,
  ) {}

  // Valida acceso a la sede y devuelve sus cierres excepcionales ordenados cronológicamente.
  async execute(
    user: JwtPayload,
    headquarterId: string,
  ): Promise<HeadquarterClosureResponseDto[]> {
    const headquarter =
      await this.headquarterRepository.findActiveByIdAndOrganization(
        headquarterId,
        user.organizationId,
      );

    if (!headquarter) {
      throw new NotFoundException('Headquarter not found');
    }

    const isOrgWideAdmin =
      user.role === 'owner' || user.role === 'administrator';

    if (!isOrgWideAdmin) {
      const isAssigned =
        await this.headquarterRepository.isHeadquarterAssignedToStaff(
          user.sub,
          headquarterId,
          user.organizationId,
        );

      if (!isAssigned) {
        throw new NotFoundException('Headquarter not found');
      }
    }

    const closures = await this.closureRepository.findByHeadquarter(
      headquarter.id,
      user.organizationId,
    );

    this.logger.debug(
      `Loaded ${String(closures.length)} closures for headquarter ${headquarter.id}`,
    );

    return closures.map(mapHeadquarterClosureToResponseDto);
  }
}
