import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { CreateHeadquarterClosureDto } from '../dtos/create-headquarter-closure.dto.js';
import type { HeadquarterClosureResponseDto } from '../dtos/headquarter-closure-response.dto.js';
import { HeadquarterClosureRepository } from '../repositories/headquarter-closure.repository.js';
import { HeadquarterRepository } from '../repositories/headquarter.repository.js';
import { mapHeadquarterClosureToResponseDto } from '../utils/headquarter-mapper.util.js';

@Injectable()
export class CreateHeadquarterClosureService {
  private readonly logger = new Logger(CreateHeadquarterClosureService.name);

  constructor(
    private readonly headquarterRepository: HeadquarterRepository,
    private readonly closureRepository: HeadquarterClosureRepository,
  ) {}

  // Valida rango endsAt > startsAt y acceso a la sede antes de registrar un cierre excepcional.
  async execute(
    user: JwtPayload,
    headquarterId: string,
    dto: CreateHeadquarterClosureDto,
  ): Promise<HeadquarterClosureResponseDto> {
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

    const headquarter =
      await this.headquarterRepository.findActiveByIdAndOrganization(
        headquarterId,
        user.organizationId,
      );

    if (!headquarter) {
      throw new NotFoundException('Sede no encontrada');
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
        throw new NotFoundException('Sede no encontrada');
      }
    }

    const closure = await this.closureRepository.createClosure({
      organizationId: user.organizationId,
      headquarterId: headquarter.id,
      startsAt,
      endsAt,
      reason: dto.reason ?? null,
    });

    this.logger.log(
      `Created closure ${closure.id} for headquarter ${headquarter.id}`,
    );

    return mapHeadquarterClosureToResponseDto(closure);
  }
}
