import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { StaffTimeOffRepository } from '../repositories/staff-time-off.repository.js';
import { StaffRepository } from '../repositories/staff.repository.js';

@Injectable()
export class DeleteStaffTimeOffService {
  private readonly logger = new Logger(DeleteStaffTimeOffService.name);

  constructor(
    private readonly staffRepository: StaffRepository,
    private readonly timeOffRepository: StaffTimeOffRepository,
  ) {}

  // Verifica pertenencia del colaborador a la organización y elimina el registro de ausencia indicado.
  async execute(
    user: JwtPayload,
    staffId: string,
    timeOffId: string,
  ): Promise<void> {
    const staff = await this.staffRepository.findActiveByIdAndOrganization(
      staffId,
      user.organizationId,
    );

    if (!staff) {
      throw new NotFoundException('Colaborador no encontrado');
    }

    const deleted = await this.timeOffRepository.deleteByIdAndStaff(
      timeOffId,
      staff.id,
      user.organizationId,
    );

    if (!deleted) {
      throw new NotFoundException('Registro de ausencia no encontrado');
    }

    this.logger.log(`Deleted time-off ${timeOffId} for staff ${staff.id}`);
  }
}
