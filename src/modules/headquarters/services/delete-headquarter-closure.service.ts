import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { HeadquarterClosureRepository } from '../repositories/headquarter-closure.repository.js';
import { HeadquarterRepository } from '../repositories/headquarter.repository.js';

@Injectable()
export class DeleteHeadquarterClosureService {
  private readonly logger = new Logger(DeleteHeadquarterClosureService.name);

  constructor(
    private readonly headquarterRepository: HeadquarterRepository,
    private readonly closureRepository: HeadquarterClosureRepository,
  ) {}

  // Valida acceso a la sede y elimina un cierre excepcional existente perteneciente a la organización.
  async execute(
    user: JwtPayload,
    headquarterId: string,
    closureId: string,
  ): Promise<void> {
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

    const deleted = await this.closureRepository.deleteByIdAndHeadquarter(
      closureId,
      headquarter.id,
      user.organizationId,
    );

    if (!deleted) {
      throw new NotFoundException('Headquarter closure not found');
    }

    this.logger.log(
      `Deleted closure ${closureId} for headquarter ${headquarter.id}`,
    );
  }
}
