import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { ClientHistoryAttachmentEntity } from '@modules/clients/entities/client-history-attachment.entity.js';
import { ClientHistoryEntity } from '@modules/clients/entities/client-history.entity.js';
import { ClientTagEntity } from '@modules/clients/entities/client-tag.entity.js';
import { ClientEntity } from '@modules/clients/entities/client.entity.js';
import { TagEntity } from '@modules/clients/entities/tag.entity.js';
import type { ClientHistoryRepository } from '@modules/clients/repositories/client-history.repository.js';
import type { ClientRepository } from '@modules/clients/repositories/client.repository.js';
import { TagRepository } from '@modules/clients/repositories/tag.repository.js';
import { CreateClientHistoryService } from '@modules/clients/services/create-client-history.service.js';
import { CreateClientService } from '@modules/clients/services/create-client.service.js';
import { DeleteClientService } from '@modules/clients/services/delete-client.service.js';
import {
  normalizeTagNames,
  validateBirthDate,
} from '@modules/clients/utils/client-mapper.util.js';

const OWNER_USER: JwtPayload = {
  sub: 'staff-owner-1',
  organizationId: 'org-uuid-1',
  role: 'owner',
  email: 'owner@clinica.com',
};

const HQ_UUID_1 = '11111111-1111-4111-8111-111111111111';
const CLIENT_UUID_1 = '66666666-6666-4666-8666-666666666666';

const buildClientEntity = (
  overrides: Partial<ClientEntity> = {},
): ClientEntity =>
  Object.assign(new ClientEntity(), {
    id: CLIENT_UUID_1,
    organizationId: 'org-uuid-1',
    preferredHeadquarterId: HQ_UUID_1,
    firstName: 'Sofía',
    lastName: 'Ramírez',
    email: 'sofia@correo.com',
    phone: '+525512345678',
    whatsapp: null,
    birthDate: '1992-05-14',
    notes: null,
    status: 'active',
    createdAt: new Date('2026-04-01T10:00:00.000Z'),
    updatedAt: new Date('2026-04-01T10:00:00.000Z'),
    deletedAt: null,
    ...overrides,
  });

describe('Clients Module (unit)', () => {
  describe('normalizeTagNames & TagRepository.upsertTagsForOrganization', () => {
    it('deduplicates tag names case-insensitively and trims whitespace', () => {
      expect(normalizeTagNames(['VIP', 'vip', '  VIP  ', '', '  ', 'Frecuente'])).toEqual([
        'VIP',
        'Frecuente',
      ]);
    });

    it('isolates tag lookup and creation by organizationId without duplicating existing tags', async () => {
      const dummyDataSource = {
        createEntityManager: vi.fn().mockReturnValue({}),
      } as unknown as DataSource;
      const tagRepoInstance = new TagRepository(dummyDataSource);

      const qb = {
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getMany: vi.fn(),
      };
      const fakeInnerRepo = {
        createQueryBuilder: vi.fn().mockReturnValue(qb),
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entities: Array<Record<string, unknown>>) =>
          Promise.resolve(
            entities.map((entity, idx) =>
              Object.assign(new TagEntity(), entity, {
                id: `tag-created-${String(idx + 1)}`,
              }),
            ),
          ),
        ),
      };
      const fakeManager = {
        getRepository: vi.fn().mockReturnValue(fakeInnerRepo),
      } as unknown as EntityManager;

      // Org 1 already has "VIP"
      qb.getMany.mockResolvedValueOnce([
        Object.assign(new TagEntity(), {
          id: 'tag-org1-vip',
          organizationId: 'org-1',
          name: 'VIP',
          color: null,
        }),
      ]);

      const org1Tags = await tagRepoInstance.upsertTagsForOrganization(
        'org-1',
        ['VIP', 'vip', '  VIP  '],
        fakeManager,
      );

      expect(qb.where).toHaveBeenCalledWith(
        'tag.organizationId = :organizationId',
        { organizationId: 'org-1' },
      );
      expect(fakeInnerRepo.save).not.toHaveBeenCalled();
      expect(org1Tags).toHaveLength(1);
      expect(org1Tags[0].id).toBe('tag-org1-vip');

      // Org 2 does NOT have "VIP" yet => creates isolated tag for org-2
      qb.getMany.mockResolvedValueOnce([]);
      const org2Tags = await tagRepoInstance.upsertTagsForOrganization(
        'org-2',
        ['VIP', 'vip'],
        fakeManager,
      );

      expect(qb.where).toHaveBeenCalledWith(
        'tag.organizationId = :organizationId',
        { organizationId: 'org-2' },
      );
      expect(fakeInnerRepo.save).toHaveBeenCalledWith([
        {
          organizationId: 'org-2',
          name: 'VIP',
          color: null,
        },
      ]);
      expect(org2Tags).toHaveLength(1);
      expect(org2Tags[0].organizationId).toBe('org-2');
    });
  });

  describe('CreateClientService', () => {
    const buildHarness = () => {
      const clientRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entity: Record<string, unknown>) =>
          Promise.resolve(
            Object.assign(buildClientEntity(), entity, {
              id: 'client-new-1',
              createdAt: new Date('2026-04-20T10:00:00.000Z'),
              updatedAt: new Date('2026-04-20T10:00:00.000Z'),
            }),
          ),
        ),
      };
      const clientTagRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entities: unknown[]) => Promise.resolve(entities)),
      };

      const repoMap = new Map<unknown, unknown>([
        [ClientEntity, clientRepo],
        [ClientTagEntity, clientTagRepo],
      ]);
      const mockManager = {
        getRepository: vi.fn((entity: unknown) => repoMap.get(entity)),
      } as unknown as EntityManager;

      const dataSource = {
        transaction: vi.fn(
          (callback: (manager: EntityManager) => Promise<unknown>) =>
            callback(mockManager),
        ),
      };

      const clientRepository = {
        existsActiveByEmail: vi.fn().mockResolvedValue(false),
        headquarterBelongsToOrganization: vi.fn().mockResolvedValue(true),
      };

      const tagRepository = {
        upsertTagsForOrganization: vi.fn().mockResolvedValue([
          Object.assign(new TagEntity(), {
            id: 'tag-1',
            organizationId: 'org-uuid-1',
            name: 'VIP',
            color: null,
          }),
        ]),
      };

      const service = new CreateClientService(
        dataSource as unknown as DataSource,
        clientRepository as unknown as ClientRepository,
        tagRepository as unknown as TagRepository,
      );

      return {
        service,
        dataSource,
        clientRepository,
        tagRepository,
        clientTagRepo,
      };
    };

    it('rejects invalid birthDate (1900-01-01 and 1990-02-30) with BadRequestException and accepts 1992-05-14', async () => {
      const { service, dataSource } = buildHarness();

      expect(() => validateBirthDate('1992-05-14')).not.toThrow();

      await expect(
        service.execute(OWNER_USER, {
          name: 'Sofía',
          lastName: 'Ramírez',
          phone: '+525512345678',
          birthDate: '1900-01-01',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.execute(OWNER_USER, {
          name: 'Sofía',
          lastName: 'Ramírez',
          phone: '+525512345678',
          birthDate: '1990-02-30',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('creates client, upserts tags, and links client_tags inside a transaction', async () => {
      const { service, tagRepository, clientTagRepo } = buildHarness();

      const result = await service.execute(OWNER_USER, {
        name: 'Sofía',
        lastName: 'Ramírez',
        email: 'sofia@correo.com',
        phone: '+525512345678',
        birthDate: '1992-05-14',
        idHeadquarter: HQ_UUID_1,
        tags: ['VIP', 'vip'],
      });

      expect(tagRepository.upsertTagsForOrganization).toHaveBeenCalledWith(
        'org-uuid-1',
        ['VIP', 'vip'],
        expect.anything(),
      );
      expect(clientTagRepo.save).toHaveBeenCalledWith([
        {
          organizationId: 'org-uuid-1',
          clientId: 'client-new-1',
          tagId: 'tag-1',
        },
      ]);
      expect(result.id).toBe('client-new-1');
      expect(result.tags).toEqual(['VIP']);
      expect(result.birthDate).toBe('1992-05-14');
    });

    it('throws ConflictException (409) on duplicate email and BadRequestException (400) on cross-tenant idHeadquarter', async () => {
      const { service, clientRepository } = buildHarness();

      clientRepository.existsActiveByEmail.mockResolvedValueOnce(true);
      await expect(
        service.execute(OWNER_USER, {
          name: 'Sofía',
          lastName: 'Ramírez',
          email: 'dup@correo.com',
          phone: '+525512345678',
        }),
      ).rejects.toThrow(ConflictException);

      clientRepository.headquarterBelongsToOrganization.mockResolvedValueOnce(
        false,
      );
      await expect(
        service.execute(OWNER_USER, {
          name: 'Sofía',
          lastName: 'Ramírez',
          phone: '+525512345678',
          idHeadquarter: HQ_UUID_1,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('CreateClientHistoryService', () => {
    it('creates client_history and client_history_attachments in transaction and throws 404 for cross-tenant client', async () => {
      const historyRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entity: Record<string, unknown>) =>
          Promise.resolve(
            Object.assign(new ClientHistoryEntity(), entity, {
              id: 'hist-new-1',
              createdAt: new Date('2026-04-20T10:00:00.000Z'),
              updatedAt: new Date('2026-04-20T10:00:00.000Z'),
            }),
          ),
        ),
      };
      const attRepo = {
        create: vi.fn((data: Record<string, unknown>) => ({ ...data })),
        save: vi.fn((entities: Array<Record<string, unknown>>) =>
          Promise.resolve(
            entities.map((entity, idx) =>
              Object.assign(new ClientHistoryAttachmentEntity(), entity, {
                id: `att-${String(idx + 1)}`,
                createdAt: new Date('2026-04-20T10:00:00.000Z'),
              }),
            ),
          ),
        ),
      };

      const repoMap = new Map<unknown, unknown>([
        [ClientHistoryEntity, historyRepo],
        [ClientHistoryAttachmentEntity, attRepo],
      ]);
      const mockManager = {
        getRepository: vi.fn((entity: unknown) => repoMap.get(entity)),
      } as unknown as EntityManager;

      const dataSource = {
        transaction: vi.fn(
          (callback: (manager: EntityManager) => Promise<unknown>) =>
            callback(mockManager),
        ),
      };

      const clientRepository = {
        findActiveByIdAndOrganization: vi.fn(),
      };
      const historyRepository = {
        headquarterBelongsToOrganization: vi.fn().mockResolvedValue(true),
        staffBelongsToOrganization: vi.fn().mockResolvedValue(true),
        findStaffNamesByIds: vi
          .fn()
          .mockResolvedValue(new Map([[OWNER_USER.sub, 'Ana García']])),
      };

      const service = new CreateClientHistoryService(
        dataSource as unknown as DataSource,
        clientRepository as unknown as ClientRepository,
        historyRepository as unknown as ClientHistoryRepository,
      );

      // Happy path with attachments
      clientRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(
        buildClientEntity(),
      );

      const result = await service.execute(OWNER_USER, CLIENT_UUID_1, {
        idHeadquarter: HQ_UUID_1,
        title: 'Valoración inicial',
        description: 'Sin caries visibles',
        attachments: [
          {
            fileUrl: 'https://cdn.clinica.com/rx1.jpg',
            mimeType: 'image/jpeg',
            caption: 'Radiografía panorámica',
            sortOrder: 0,
          },
        ],
      });

      expect(attRepo.save).toHaveBeenCalledWith([
        {
          organizationId: 'org-uuid-1',
          clientHistoryId: 'hist-new-1',
          fileUrl: 'https://cdn.clinica.com/rx1.jpg',
          mimeType: 'image/jpeg',
          caption: 'Radiografía panorámica',
          sortOrder: 0,
        },
      ]);
      expect(result.staffName).toBe('Ana García');
      expect(result.attachments).toEqual([
        {
          id: 'att-1',
          fileUrl: 'https://cdn.clinica.com/rx1.jpg',
          mimeType: 'image/jpeg',
          caption: 'Radiografía panorámica',
          sortOrder: 0,
          createdAt: '2026-04-20T10:00:00.000Z',
        },
      ]);

      // Cross-tenant client => 404
      clientRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(null);
      await expect(
        service.execute(OWNER_USER, 'client-other-org', {
          idHeadquarter: HQ_UUID_1,
          title: 'Intento',
          description: 'Cross-tenant',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('DeleteClientService', () => {
    it('soft-deletes client in same organization and throws 404 cross-tenant', async () => {
      const clientRepository = {
        findActiveByIdAndOrganization: vi.fn(),
        softDeleteByIdAndOrganization: vi.fn().mockResolvedValue(undefined),
      };
      const service = new DeleteClientService(
        clientRepository as unknown as ClientRepository,
      );

      clientRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(
        buildClientEntity(),
      );
      await service.execute(OWNER_USER, CLIENT_UUID_1);
      expect(
        clientRepository.softDeleteByIdAndOrganization,
      ).toHaveBeenCalledWith(CLIENT_UUID_1, 'org-uuid-1');

      clientRepository.findActiveByIdAndOrganization.mockResolvedValueOnce(null);
      await expect(
        service.execute(OWNER_USER, 'client-other-org'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
