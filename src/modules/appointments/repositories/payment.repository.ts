import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, In, Repository } from 'typeorm';
import { PaymentEntity } from '../entities/payment.entity.js';

interface RawNetPaidRow {
  netPaid: string | number | null;
}

@Injectable()
export class PaymentRepository extends Repository<PaymentEntity> {
  constructor(private readonly dataSource: DataSource) {
    super(PaymentEntity, dataSource.createEntityManager());
  }

  async findByAppointmentIds(
    appointmentIds: string[],
    organizationId: string,
    manager?: EntityManager,
  ): Promise<PaymentEntity[]> {
    if (appointmentIds.length === 0) {
      return [];
    }

    return (manager ?? this.dataSource).getRepository(PaymentEntity).find({
      where: {
        organizationId,
        appointmentId: In(appointmentIds),
      },
      order: { paidAt: 'ASC', createdAt: 'ASC' },
    });
  }

  async getNetAmountPaid(
    appointmentId: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const executor = manager ?? this.dataSource;
    const rows: RawNetPaidRow[] = await executor.query(
      `SELECT COALESCE(SUM(CASE WHEN kind = 'payment' THEN amount ELSE -amount END), 0) AS netPaid
       FROM payments
       WHERE organization_id = ?
         AND appointment_id = ?`,
      [organizationId, appointmentId],
    );

    return Math.round(Number(rows[0]?.netPaid ?? 0) * 100) / 100;
  }

  async countByAppointment(
    appointmentId: string,
    organizationId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const repo = manager ? manager.getRepository(PaymentEntity) : this;
    return repo.count({
      where: { appointmentId, organizationId },
    });
  }
}
