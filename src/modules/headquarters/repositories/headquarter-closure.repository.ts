import { Injectable } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { HeadquarterClosureEntity } from '../entities/headquarter-closure.entity.js';

@Injectable()
export class HeadquarterClosureRepository extends Repository<HeadquarterClosureEntity> {
  constructor(dataSource: DataSource) {
    super(HeadquarterClosureEntity, dataSource.createEntityManager());
  }

  async findByHeadquarter(
    headquarterId: string,
    organizationId: string,
  ): Promise<HeadquarterClosureEntity[]> {
    return this.find({
      where: {
        headquarterId,
        organizationId,
      },
      order: {
        startsAt: 'ASC',
      },
    });
  }

  async findByIdAndHeadquarter(
    id: string,
    headquarterId: string,
    organizationId: string,
  ): Promise<HeadquarterClosureEntity | null> {
    return this.findOne({
      where: {
        id,
        headquarterId,
        organizationId,
      },
    });
  }

  async createClosure(data: {
    organizationId: string;
    headquarterId: string;
    startsAt: Date;
    endsAt: Date;
    reason: string | null;
  }): Promise<HeadquarterClosureEntity> {
    const entity = this.create(data);
    return this.save(entity);
  }

  async deleteByIdAndHeadquarter(
    id: string,
    headquarterId: string,
    organizationId: string,
  ): Promise<boolean> {
    const result = await this.delete({
      id,
      headquarterId,
      organizationId,
    });
    return (result.affected ?? 0) > 0;
  }
}
