import { Injectable } from '@nestjs/common';
import {
  DataSource,
  type EntityManager,
  IsNull,
  Repository,
} from 'typeorm';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { ClientEntity, type ClientStatus } from '../entities/client.entity.js';

export interface FindPaginatedClientsParams {
  organizationId: string;
  page: number;
  limit: number;
  search?: string;
  status?: ClientStatus;
  tag?: string;
  idHeadquarter?: string;
}

export interface ClientTagNameRow {
  clientId: string;
  tagName: string;
}

export interface ClientStatsRow {
  clientId: string;
  completedCount: number;
  noShowCount: number;
  lastVisitAt: Date | string | null;
  nextAppointmentAt: Date | string | null;
}

interface RawClientTagNameRow {
  clientId: string;
  tagName: string;
}

interface RawClientStatsRow {
  clientId: string;
  completedCount: string | number;
  noShowCount: string | number;
  lastVisitAt: Date | string | null;
  nextAppointmentAt: Date | string | null;
}

@Injectable()
export class ClientRepository extends Repository<ClientEntity> {
  constructor(private readonly dataSource: DataSource) {
    super(ClientEntity, dataSource.createEntityManager());
  }

  async findPaginatedByOrganization(
    params: FindPaginatedClientsParams,
  ): Promise<[ClientEntity[], number]> {
    const {
      organizationId,
      page,
      limit,
      search,
      status,
      tag,
      idHeadquarter,
    } = params;

    const qb = this.createQueryBuilder('client')
      .where('client.organizationId = :organizationId', { organizationId })
      .andWhere('client.deletedAt IS NULL');

    if (status) {
      qb.andWhere('client.status = :status', { status });
    }

    if (idHeadquarter) {
      qb.andWhere('client.preferredHeadquarterId = :idHeadquarter', {
        idHeadquarter,
      });
    }

    if (search && search.length > 0) {
      qb.andWhere(
        '(client.firstName LIKE :search OR client.lastName LIKE :search OR client.email LIKE :search OR client.phone LIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (tag && tag.trim().length > 0) {
      qb.andWhere(
        `EXISTS (
          SELECT 1
          FROM client_tags ct
          INNER JOIN tags t
            ON t.id = ct.tag_id
           AND t.organization_id = ct.organization_id
          WHERE ct.client_id = client.id
            AND ct.organization_id = :organizationId
            AND LOWER(t.name) = LOWER(:tagName)
        )`,
        { tagName: tag.trim() },
      );
    }

    qb.orderBy('client.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    return qb.getManyAndCount();
  }

  async findActiveByIdAndOrganization(
    id: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<ClientEntity | null> {
    const repo = manager ? manager.getRepository(ClientEntity) : this;
    return repo.findOne({
      where: {
        id,
        organizationId,
        deletedAt: IsNull(),
      },
    });
  }

  async existsActiveByEmail(
    organizationId: string,
    email: string,
    excludeClientId?: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const repo = manager ? manager.getRepository(ClientEntity) : this;
    const qb = repo
      .createQueryBuilder('client')
      .where('client.organizationId = :organizationId', { organizationId })
      .andWhere('LOWER(client.email) = LOWER(:email)', { email: email.trim() })
      .andWhere('client.deletedAt IS NULL');

    if (excludeClientId) {
      qb.andWhere('client.id != :excludeClientId', { excludeClientId });
    }

    return (await qb.getCount()) > 0;
  }

  async headquarterBelongsToOrganization(
    headquarterId: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<boolean> {
    const repo = (manager ?? this.dataSource).getRepository(HeadquarterEntity);
    const count = await repo.count({
      where: {
        id: headquarterId,
        organizationId,
        deletedAt: IsNull(),
      },
    });
    return count > 0;
  }

  async findTagNamesByClientIds(
    clientIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<ClientTagNameRow[]> {
    if (clientIds.length === 0) {
      return [];
    }

    const placeholders = clientIds.map(() => '?').join(', ');
    const executor = manager ?? this.dataSource;
    const rows: RawClientTagNameRow[] = await executor.query(
      `SELECT ct.client_id AS clientId,
              t.name AS tagName
       FROM client_tags ct
       INNER JOIN tags t
         ON t.id = ct.tag_id
        AND t.organization_id = ct.organization_id
       WHERE ct.organization_id = ?
         AND ct.client_id IN (${placeholders})
       ORDER BY t.name ASC`,
      [organizationId, ...clientIds],
    );

    return rows;
  }

  async findStatsByClientIds(
    clientIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<ClientStatsRow[]> {
    if (clientIds.length === 0) {
      return [];
    }

    const placeholders = clientIds.map(() => '?').join(', ');
    const executor = manager ?? this.dataSource;
    const rows: RawClientStatsRow[] = await executor.query(
      `SELECT client_id AS clientId,
              completed_count AS completedCount,
              no_show_count AS noShowCount,
              last_visit_at AS lastVisitAt,
              next_appointment_at AS nextAppointmentAt
       FROM v_client_stats
       WHERE organization_id = ?
         AND client_id IN (${placeholders})`,
      [organizationId, ...clientIds],
    );

    return rows.map((row) => ({
      clientId: row.clientId,
      completedCount: Number(row.completedCount ?? 0),
      noShowCount: Number(row.noShowCount ?? 0),
      lastVisitAt: row.lastVisitAt,
      nextAppointmentAt: row.nextAppointmentAt,
    }));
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
