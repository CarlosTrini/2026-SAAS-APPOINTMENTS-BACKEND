import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { HeadquarterResponseDto } from '../dtos/headquarter-response.dto.js';
import { HeadquarterRepository } from '../repositories/headquarter.repository.js';
import { mapHeadquarterToResponseDto } from '../utils/headquarter-mapper.util.js';

@Injectable()
export class GetHeadquarterByIdService {
  private readonly logger = new Logger(GetHeadquarterByIdService.name);

  constructor(private readonly headquarterRepository: HeadquarterRepository) {}

  // Retorna el detalle y horarios semanales de una sede validando pertenencia a la organización y acceso del usuario.
  async execute(
    user: JwtPayload,
    headquarterId: string,
  ): Promise<HeadquarterResponseDto> {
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
        this.logger.warn(
          `Staff ${user.sub} attempted to access unassigned headquarter ${headquarterId}`,
        );
        throw new NotFoundException('Headquarter not found');
      }
    }

    const businessHours =
      await this.headquarterRepository.findBusinessHoursByHeadquarterIds(
        [headquarter.id],
        user.organizationId,
      );

    return mapHeadquarterToResponseDto(headquarter, businessHours);
  }
}
