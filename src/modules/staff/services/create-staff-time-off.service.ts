import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { CreateStaffTimeOffDto } from '../dtos/create-staff-time-off.dto.js';
import type { StaffTimeOffResponseDto } from '../dtos/staff-time-off-response.dto.js';
import { StaffTimeOffRepository } from '../repositories/staff-time-off.repository.js';
import { StaffRepository } from '../repositories/staff.repository.js';
import { mapStaffTimeOffToResponseDto } from '../utils/staff-mapper.util.js';

@Injectable()
export class CreateStaffTimeOffService {
  private readonly logger = new Logger(CreateStaffTimeOffService.name);

  constructor(
    private readonly staffRepository: StaffRepository,
    private readonly timeOffRepository: StaffTimeOffRepository,
  ) {}

  // Valida endsAt > startsAt y registra una ausencia temporal aprobada por el usuario autenticado.
  async execute(
    user: JwtPayload,
    staffId: string,
    dto: CreateStaffTimeOffDto,
  ): Promise<StaffTimeOffResponseDto> {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);

    if (
      Number.isNaN(startsAt.getTime()) ||
      Number.isNaN(endsAt.getTime()) ||
      endsAt <= startsAt
    ) {
      throw new BadRequestException(
        'La fecha de fin debe ser posterior a la fecha de inicio',
      );
    }

    const staff = await this.staffRepository.findActiveByIdAndOrganization(
      staffId,
      user.organizationId,
    );

    if (!staff) {
      throw new NotFoundException('Colaborador no encontrado');
    }

    const created = await this.timeOffRepository.createTimeOff({
      organizationId: user.organizationId,
      staffId: staff.id,
      type: dto.type,
      startsAt,
      endsAt,
      reason: dto.reason ?? null,
      approvedByStaffId: user.sub,
    });

    this.logger.log(
      `Created time-off ${created.id} (${created.type}) for staff ${staff.id}`,
    );

    return mapStaffTimeOffToResponseDto(created);
  }
}
