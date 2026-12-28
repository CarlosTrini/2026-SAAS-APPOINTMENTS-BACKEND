import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { HeadquarterClosureEntity } from '@modules/headquarters/entities/headquarter-closure.entity.js';
import type { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import type { HeadquarterClosureRepository } from '@modules/headquarters/repositories/headquarter-closure.repository.js';
import type { HeadquarterRepository } from '@modules/headquarters/repositories/headquarter.repository.js';
import { CreateHeadquarterClosureService } from '@modules/headquarters/services/create-headquarter-closure.service.js';

describe('CreateHeadquarterClosureService (unit)', () => {
  const OWNER_USER: JwtPayload = {
    sub: 'staff-owner-1',
    organizationId: 'org-uuid-1',
    role: 'owner',
    email: 'owner@clinica.com',
  };

  let service: CreateHeadquarterClosureService;
  let headquarterRepository: {
    findActiveByIdAndOrganization: ReturnType<typeof vi.fn>;
    isHeadquarterAssignedToStaff: ReturnType<typeof vi.fn>;
  };
  let closureRepository: {
    createClosure: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    headquarterRepository = {
      findActiveByIdAndOrganization: vi.fn(),
      isHeadquarterAssignedToStaff: vi.fn(),
    };
    closureRepository = {
      createClosure: vi.fn(),
    };

    service = new CreateHeadquarterClosureService(
      headquarterRepository as unknown as HeadquarterRepository,
      closureRepository as unknown as HeadquarterClosureRepository,
    );
  });

  it('creates a closure when endsAt > startsAt and headquarter belongs to organization', async () => {
    headquarterRepository.findActiveByIdAndOrganization.mockResolvedValue({
      id: 'hq-uuid-1',
      organizationId: 'org-uuid-1',
    } as HeadquarterEntity);

    const createdClosure = {
      id: 'closure-uuid-1',
      organizationId: 'org-uuid-1',
      headquarterId: 'hq-uuid-1',
      startsAt: new Date('2026-12-25T00:00:00.000Z'),
      endsAt: new Date('2026-12-25T23:59:59.000Z'),
      reason: 'Navidad',
      createdAt: new Date('2026-04-20T10:00:00.000Z'),
      updatedAt: new Date('2026-04-20T10:00:00.000Z'),
    } as HeadquarterClosureEntity;

    closureRepository.createClosure.mockResolvedValue(createdClosure);

    const result = await service.execute(OWNER_USER, 'hq-uuid-1', {
      startsAt: '2026-12-25T00:00:00.000Z',
      endsAt: '2026-12-25T23:59:59.000Z',
      reason: 'Navidad',
    });

    expect(closureRepository.createClosure).toHaveBeenCalledWith({
      organizationId: 'org-uuid-1',
      headquarterId: 'hq-uuid-1',
      startsAt: new Date('2026-12-25T00:00:00.000Z'),
      endsAt: new Date('2026-12-25T23:59:59.000Z'),
      reason: 'Navidad',
    });
    expect(result).toEqual({
      id: 'closure-uuid-1',
      idOrganization: 'org-uuid-1',
      idHeadquarter: 'hq-uuid-1',
      startsAt: '2026-12-25T00:00:00.000Z',
      endsAt: '2026-12-25T23:59:59.000Z',
      reason: 'Navidad',
      createdAt: '2026-04-20T10:00:00.000Z',
      updatedAt: '2026-04-20T10:00:00.000Z',
    });
  });

  it('throws BadRequestException (400) when endsAt <= startsAt', async () => {
    await expect(
      service.execute(OWNER_USER, 'hq-uuid-1', {
        startsAt: '2026-12-25T12:00:00.000Z',
        endsAt: '2026-12-25T12:00:00.000Z',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.execute(OWNER_USER, 'hq-uuid-1', {
        startsAt: '2026-12-25T14:00:00.000Z',
        endsAt: '2026-12-25T10:00:00.000Z',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(closureRepository.createClosure).not.toHaveBeenCalled();
  });

  it('throws NotFoundException (404) when headquarter does not belong to user.organizationId', async () => {
    headquarterRepository.findActiveByIdAndOrganization.mockResolvedValue(null);

    await expect(
      service.execute(OWNER_USER, 'hq-other-org', {
        startsAt: '2026-12-25T00:00:00.000Z',
        endsAt: '2026-12-25T23:59:59.000Z',
      }),
    ).rejects.toThrow(NotFoundException);

    expect(
      headquarterRepository.findActiveByIdAndOrganization,
    ).toHaveBeenCalledWith('hq-other-org', 'org-uuid-1');
    expect(closureRepository.createClosure).not.toHaveBeenCalled();
  });
});
