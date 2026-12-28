import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationsController } from './controllers/organizations.controller.js';
import { OrganizationEntity } from './entities/organization.entity.js';
import { OrganizationRepository } from './repositories/organization.repository.js';
import { GetCurrentOrganizationService } from './services/get-current-organization.service.js';
import { UpdateCurrentOrganizationService } from './services/update-current-organization.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([OrganizationEntity])],
  controllers: [OrganizationsController],
  providers: [
    OrganizationRepository,
    GetCurrentOrganizationService,
    UpdateCurrentOrganizationService,
  ],
  exports: [GetCurrentOrganizationService, UpdateCurrentOrganizationService],
})
export class OrganizationsModule {}
