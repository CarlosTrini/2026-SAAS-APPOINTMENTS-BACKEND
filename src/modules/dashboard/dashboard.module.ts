import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppointmentEntity } from '@modules/appointments/entities/appointment.entity.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import { DashboardController } from './controllers/dashboard.controller.js';
import { DashboardRepository } from './repositories/dashboard.repository.js';
import { GetDashboardSummaryService } from './services/get-dashboard-summary.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AppointmentEntity,
      OrganizationEntity,
      HeadquarterEntity,
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardRepository, GetDashboardSummaryService],
  exports: [GetDashboardSummaryService],
})
export class DashboardModule {}
