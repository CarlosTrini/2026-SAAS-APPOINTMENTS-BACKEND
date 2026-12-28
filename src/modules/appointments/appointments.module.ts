import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientEntity } from '@modules/clients/entities/client.entity.js';
import { HeadquarterEntity } from '@modules/headquarters/entities/headquarter.entity.js';
import { OrganizationEntity } from '@modules/organizations/entities/organization.entity.js';
import { StaffHeadquarterEntity } from '@modules/staff/entities/staff-headquarter.entity.js';
import { StaffEntity } from '@modules/staff/entities/staff.entity.js';
import { AppointmentsController } from './controllers/appointments.controller.js';
import { AppointmentServiceEntity } from './entities/appointment-service.entity.js';
import { AppointmentEntity } from './entities/appointment.entity.js';
import { PaymentEntity } from './entities/payment.entity.js';
import { AppointmentRepository } from './repositories/appointment.repository.js';
import { PaymentRepository } from './repositories/payment.repository.js';
import { CreateAppointmentService } from './services/create-appointment.service.js';
import { DeleteAppointmentService } from './services/delete-appointment.service.js';
import { GetAppointmentByIdService } from './services/get-appointment-by-id.service.js';
import { GetAppointmentMetricsService } from './services/get-appointment-metrics.service.js';
import { GetAppointmentsService } from './services/get-appointments.service.js';
import { RecordAppointmentPaymentService } from './services/record-appointment-payment.service.js';
import { UpdateAppointmentStatusService } from './services/update-appointment-status.service.js';
import { UpdateAppointmentService } from './services/update-appointment.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AppointmentEntity,
      AppointmentServiceEntity,
      PaymentEntity,
      OrganizationEntity,
      HeadquarterEntity,
      ClientEntity,
      StaffEntity,
      StaffHeadquarterEntity,
    ]),
  ],
  controllers: [AppointmentsController],
  providers: [
    AppointmentRepository,
    PaymentRepository,
    GetAppointmentsService,
    GetAppointmentMetricsService,
    GetAppointmentByIdService,
    CreateAppointmentService,
    UpdateAppointmentService,
    UpdateAppointmentStatusService,
    DeleteAppointmentService,
    RecordAppointmentPaymentService,
  ],
  exports: [
    GetAppointmentsService,
    GetAppointmentMetricsService,
    GetAppointmentByIdService,
    CreateAppointmentService,
    UpdateAppointmentService,
    UpdateAppointmentStatusService,
    DeleteAppointmentService,
    RecordAppointmentPaymentService,
  ],
})
export class AppointmentsModule {}
