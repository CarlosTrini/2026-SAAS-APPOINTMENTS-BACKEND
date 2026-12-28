import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { StaffRepository } from '../repositories/staff.repository.js';

@Injectable()
export class DeleteStaffService {
  private readonly logger = new Logger(DeleteStaffService.name);

  constructor(private readonly staffRepository: StaffRepository) {}

  // Aplica soft-delete a un colaborador de la organización bloqueando con 400 si intenta auto-eliminarse.
  async execute(user: JwtPayload, staffId: string): Promise<void> {
    if (staffId === user.sub) {
      throw new BadRequestException('No puedes eliminar tu propia cuenta');
    }

    const staff = await this.staffRepository.findActiveByIdAndOrganization(
      staffId,
      user.organizationId,
    );

    if (!staff) {
      throw new NotFoundException('Colaborador no encontrado');
    }

    await this.staffRepository.softDeleteByIdAndOrganization(
      staff.id,
      user.organizationId,
    );

    this.logger.log(
      `Soft-deleted staff ${staff.id} in organization ${user.organizationId}`,
    );
  }
}
