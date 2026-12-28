import { Injectable } from '@nestjs/common';
import {
  DataSource,
  type EntityManager,
  In,
  IsNull,
  Not,
  Repository,
} from 'typeorm';
import { HeadquarterBusinessHourEntity } from '../entities/headquarter-business-hour.entity.js';
import {
  HeadquarterEntity,
  type HeadquarterStatus,
} from '../entities/headquarter.entity.js';

export interface FindPaginatedHeadquartersParams {
  organizationId: string;
  page: number;
  limit: number;
  search?: string;
  status?: HeadquarterStatus;
  ids?: string[];
  allowedHeadquarterIds?: string[];
}

interface StaffHeadquarterIdRow {
  headquarterId: string;
}

@Injectable()
export class HeadquarterRepository extends Repository<HeadquarterEntity> {
  constructor(private readonly dataSource: DataSource) {
    super(HeadquarterEntity, dataSource.createEntityManager());
  }

  async findPaginatedByOrganization(
    params: FindPaginatedHeadquartersParams,
  ): Promise<[HeadquarterEntity[], number]> {
    const {
      organizationId,
      page,
      limit,
      search,
      status,
      ids,
      allowedHeadquarterIds,
    } = params;

    if (allowedHeadquarterIds && allowedHeadquarterIds.length === 0) {
      return [[], 0];
    }

    if (ids && ids.length === 0) {
      return [[], 0];
    }

    const qb = this.createQueryBuilder('hq')
      .where('hq.organizationId = :organizationId', { organizationId })
      .andWhere('hq.deletedAt IS NULL');

    if (allowedHeadquarterIds) {
      qb.andWhere('hq.id IN (:...allowedHeadquarterIds)', {
        allowedHeadquarterIds,
      });
    }

    if (ids) {
      qb.andWhere('hq.id IN (:...ids)', { ids });
    }

    if (status) {
      qb.andWhere('hq.status = :status', { status });
    }

    if (search && search.length > 0) {
      qb.andWhere(
        '(hq.name LIKE :search OR hq.city LIKE :search OR hq.state LIKE :search OR hq.street LIKE :search)',
        { search: `%${search}%` },
      );
    }

    qb.orderBy('hq.isMain', 'DESC')
      .addOrderBy('hq.createdAt', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    return qb.getManyAndCount();
  }

  async findActiveByIdAndOrganization(
    id: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<HeadquarterEntity | null> {
    const repo = manager ? manager.getRepository(HeadquarterEntity) : this;
    return repo.findOne({
      where: {
        id,
        organizationId,
        deletedAt: IsNull(),
      },
    });
  }

  async findAssignedHeadquarterIdsForStaff(
    staffId: string,
    organizationId: string,
  ): Promise<string[]> {
    const rows: StaffHeadquarterIdRow[] = await this.dataSource.query(
      `SELECT sh.headquarter_id AS headquarterId
       FROM staff_headquarters sh
       INNER JOIN headquarters h
         ON h.id = sh.headquarter_id
        AND h.organization_id = sh.organization_id
        AND h.deleted_at IS NULL
       WHERE sh.staff_id = ?
         AND sh.organization_id = ?`,
      [staffId, organizationId],
    );

    return rows.map((row) => row.headquarterId);
  }

  async isHeadquarterAssignedToStaff(
    staffId: string,
    headquarterId: string,
    organizationId: string,
  ): Promise<boolean> {
    const rows: StaffHeadquarterIdRow[] = await this.dataSource.query(
      `SELECT sh.headquarter_id AS headquarterId
       FROM staff_headquarters sh
       WHERE sh.staff_id = ?
         AND sh.headquarter_id = ?
         AND sh.organization_id = ?
       LIMIT 1`,
      [staffId, headquarterId, organizationId],
    );

    return rows.length > 0;
  }

  async findBusinessHoursByHeadquarterIds(
    headquarterIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<HeadquarterBusinessHourEntity[]> {
    if (headquarterIds.length === 0) {
      return [];
    }

    const repo = (manager ?? this.dataSource).getRepository(
      HeadquarterBusinessHourEntity,
    );

    return repo.find({
      where: {
        organizationId,
        headquarterId: In(headquarterIds),
      },
      order: {
        dayOfWeek: 'ASC',
        startTime: 'ASC',
      },
    });
  }

  async countActiveHeadquartersByOrganization(
    organizationId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const repo = manager ? manager.getRepository(HeadquarterEntity) : this;
    return repo.count({
      where: {
        organizationId,
        status: 'active',
        deletedAt: IsNull(),
      },
    });
  }

  async existsActiveBySlug(
    organizationId: string,
    slug: string,
    excludeId?: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const repo = manager ? manager.getRepository(HeadquarterEntity) : this;
    const qb = repo
      .createQueryBuilder('hq')
      .where('hq.organizationId = :organizationId', { organizationId })
      .andWhere('hq.slug = :slug', { slug })
      .andWhere('hq.deletedAt IS NULL');

    if (excludeId) {
      qb.andWhere('hq.id != :excludeId', { excludeId });
    }

    const count = await qb.getCount();
    return count > 0;
  }

  async unsetMainForOrganization(
    organizationId: string,
    excludeId?: string,
    manager?: EntityManager,
  ): Promise<void> {
    const repo = manager ? manager.getRepository(HeadquarterEntity) : this;
    await repo.update(
      {
        organizationId,
        isMain: true,
        deletedAt: IsNull(),
        ...(excludeId ? { id: Not(excludeId) } : {}),
      },
      { isMain: false },
    );
  }

  async softDeleteByIdAndOrganization(
    id: string,
    organizationId: string,
  ): Promise<void> {
    await this.update(
      { id, organizationId, deletedAt: IsNull() },
      { deletedAt: new Date() },
    );
  }
}
