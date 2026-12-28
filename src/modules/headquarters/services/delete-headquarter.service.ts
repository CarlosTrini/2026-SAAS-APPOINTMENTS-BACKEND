import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { HeadquarterRepository } from '../repositories/headquarter.repository.js';

@Injectable()
export class DeleteHeadquarterService {
  private readonly logger = new Logger(DeleteHeadquarterService.name);

  constructor(private readonly headquarterRepository: HeadquarterRepository) {}

  // Aplica soft-delete a una sede bloqueando con 400 si es la única sede activa restante de la organización.
  async execute(user: JwtPayload, headquarterId: string): Promise<void> {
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

    if (headquarter.status === 'active') {
      const activeCount =
        await this.headquarterRepository.countActiveHeadquartersByOrganization(
          user.organizationId,
        );

      if (activeCount <= 1) {
        throw new BadRequestException(
          'Cannot delete the only active headquarter of the organization',
        );
      }
    }

    await this.headquarterRepository.softDeleteByIdAndOrganization(
      headquarter.id,
      user.organizationId,
    );

    this.logger.log(
      `Soft-deleted headquarter ${headquarter.id} for organization ${user.organizationId}`,
    );
  }
}
