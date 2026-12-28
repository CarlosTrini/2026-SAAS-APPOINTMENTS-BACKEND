import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { ServiceEntity } from '@modules/services/entities/service.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import { ClientsController } from './controllers/clients.controller.js';
import { ClientHistoryAttachmentEntity } from './entities/client-history-attachment.entity.js';
import { ClientHistoryEntity } from './entities/client-history.entity.js';
import { ClientTagEntity } from './entities/client-tag.entity.js';
import { ClientEntity } from './entities/client.entity.js';
import { TagEntity } from './entities/tag.entity.js';
import { ClientHistoryRepository } from './repositories/client-history.repository.js';
import { ClientRepository } from './repositories/client.repository.js';
import { TagRepository } from './repositories/tag.repository.js';
import { CreateClientHistoryService } from './services/create-client-history.service.js';
import { CreateClientService } from './services/create-client.service.js';
import { DeleteClientHistoryService } from './services/delete-client-history.service.js';
import { DeleteClientService } from './services/delete-client.service.js';
import { GetClientByIdService } from './services/get-client-by-id.service.js';
import { GetClientHistoryService } from './services/get-client-history.service.js';
import { GetClientTagsService } from './services/get-client-tags.service.js';
import { GetClientsPaginatedService } from './services/get-clients-paginated.service.js';
import { UpdateClientService } from './services/update-client.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ClientEntity,
      TagEntity,
      ClientTagEntity,
      ClientHistoryEntity,
      ClientHistoryAttachmentEntity,
      HeadquarterEntity,
      StaffEntity,
      ServiceEntity,
    ]),
  ],
  controllers: [ClientsController],
  providers: [
    TagRepository,
    ClientRepository,
    ClientHistoryRepository,
    GetClientTagsService,
    GetClientsPaginatedService,
    GetClientByIdService,
    CreateClientService,
    UpdateClientService,
    DeleteClientService,
    GetClientHistoryService,
    CreateClientHistoryService,
    DeleteClientHistoryService,
  ],
  exports: [
    GetClientTagsService,
    GetClientsPaginatedService,
    GetClientByIdService,
    CreateClientService,
    UpdateClientService,
    DeleteClientService,
    GetClientHistoryService,
    CreateClientHistoryService,
    DeleteClientHistoryService,
  ],
})
export class ClientsModule {}
