import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, Repository } from 'typeorm';
import { TagEntity } from '../entities/tag.entity.js';
import { normalizeTagNames } from '../utils/client-mapper.util.js';

@Injectable()
export class TagRepository extends Repository<TagEntity> {
  constructor(dataSource: DataSource) {
    super(TagEntity, dataSource.createEntityManager());
  }

  async findAllByOrganization(organizationId: string): Promise<TagEntity[]> {
    return this.find({
      where: { organizationId },
      order: { name: 'ASC' },
    });
  }

  async upsertTagsForOrganization(
    organizationId: string,
    rawNames: readonly string[],
    manager?: EntityManager,
  ): Promise<TagEntity[]> {
    const normalizedNames = normalizeTagNames(rawNames);
    if (normalizedNames.length === 0) {
      return [];
    }

    const repo = manager ? manager.getRepository(TagEntity) : this;

    const existing = await repo
      .createQueryBuilder('tag')
      .where('tag.organizationId = :organizationId', { organizationId })
      .andWhere('LOWER(tag.name) IN (:...lowerNames)', {
        lowerNames: normalizedNames.map((name) => name.toLowerCase()),
      })
      .getMany();

    const existingByLower = new Map<string, TagEntity>(
      existing.map((tag) => [tag.name.toLowerCase(), tag]),
    );

    const missingEntities = normalizedNames
      .filter((name) => !existingByLower.has(name.toLowerCase()))
      .map((name) =>
        repo.create({
          organizationId,
          name,
          color: null,
        }),
      );

    const created =
      missingEntities.length > 0 ? await repo.save(missingEntities) : [];

    for (const tag of created) {
      existingByLower.set(tag.name.toLowerCase(), tag);
    }

    return normalizedNames
      .map((name) => existingByLower.get(name.toLowerCase()))
      .filter((tag): tag is TagEntity => tag !== undefined);
  }
}
