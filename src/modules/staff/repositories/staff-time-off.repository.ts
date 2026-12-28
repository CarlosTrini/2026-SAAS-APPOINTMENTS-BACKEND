import { Injectable } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import {
  StaffTimeOffEntity,
  type TimeOffType,
} from '../entities/staff-time-off.entity.js';

@Injectable()
export class StaffTimeOffRepository extends Repository<StaffTimeOffEntity> {
  constructor(dataSource: DataSource) {
    super(StaffTimeOffEntity, dataSource.createEntityManager());
  }

  async findByStaff(
    staffId: string,
    organizationId: string,
  ): Promise<StaffTimeOffEntity[]> {
    return this.find({
      where: {
        staffId,
        organizationId,
      },
      order: {
        startsAt: 'DESC',
      },
    });
  }

  async createTimeOff(data: {
    organizationId: string;
    staffId: string;
    type: TimeOffType;
    startsAt: Date;
    endsAt: Date;
    reason: string | null;
    approvedByStaffId: string | null;
  }): Promise<StaffTimeOffEntity> {
    const entity = this.create(data);
    return this.save(entity);
  }

  async deleteByIdAndStaff(
    id: string,
    staffId: string,
    organizationId: string,
  ): Promise<boolean> {
    const result = await this.delete({
      id,
      staffId,
      organizationId,
    });
    return (result.affected ?? 0) > 0;
  }
}
