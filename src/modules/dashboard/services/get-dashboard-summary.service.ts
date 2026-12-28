import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { DashboardSummaryQueryDto } from '../dtos/dashboard-summary-query.dto.js';
import type { DashboardSummaryResponseDto } from '../dtos/dashboard-summary-response.dto.js';
import { DashboardRepository } from '../repositories/dashboard.repository.js';
import {
  calculatePercentageChange,
  calculateRatePercent,
  computeStaffWorkingToday,
  resolveDashboardDateRange,
} from '../utils/dashboard-date.util.js';

@Injectable()
export class GetDashboardSummaryService {
  private readonly logger = new Logger(GetDashboardSummaryService.name);

  constructor(private readonly dashboardRepository: DashboardRepository) {}

  // Consolida en paralelo KPIs, ingresos por periodo, gráficas y agenda próxima respetando sede y zona horaria.
  async execute(
    user: JwtPayload,
    query: DashboardSummaryQueryDto,
  ): Promise<DashboardSummaryResponseDto> {
    const context =
      await this.dashboardRepository.getOrganizationAndAccessibleHeadquarters(
        user.organizationId,
        user.sub,
        user.role,
      );

    let selectedHeadquarterIds: string[];
    let timezone = context.defaultTimezone;

    if (query.idHeadquarter) {
      const targetHq = context.headquarters.find(
        (hq) => hq.id === query.idHeadquarter,
      );

      if (!targetHq) {
        throw new NotFoundException('Headquarter not found');
      }

      selectedHeadquarterIds = [targetHq.id];
      timezone = targetHq.timezone || context.defaultTimezone;
    } else {
      selectedHeadquarterIds = context.headquarters.map((hq) => hq.id);
    }

    const now = new Date();
    const range = resolveDashboardDateRange({
      preset: query.preset,
      startDate: query.startDate,
      endDate: query.endDate,
      timezone,
      now,
    });

    const isFilteredByHeadquarter =
      Boolean(query.idHeadquarter) ||
      (user.role !== 'owner' && user.role !== 'administrator');

    const [
      netRevenue,
      previousNetRevenue,
      incomeSummaryValues,
      revenueByDay,
      appointmentsAgg,
      topServices,
      headquarterComparison,
      newClients,
      staffWorkingIds,
      upcomingAppointments,
    ] = await Promise.all([
      this.dashboardRepository.getRevenueInDayRange(
        user.organizationId,
        selectedHeadquarterIds,
        range.startDate,
        range.endDate,
      ),
      this.dashboardRepository.getRevenueInDayRange(
        user.organizationId,
        selectedHeadquarterIds,
        range.previousStartDate,
        range.previousEndDate,
      ),
      this.dashboardRepository.getIncomeSummary(
        user.organizationId,
        selectedHeadquarterIds,
        range.incomeRanges,
      ),
      this.dashboardRepository.getRevenueByDaySeries(
        user.organizationId,
        selectedHeadquarterIds,
        range.startDate,
        range.endDate,
      ),
      this.dashboardRepository.getAppointmentsKpiAndSeries(
        user.organizationId,
        selectedHeadquarterIds,
        range.startUtc,
        range.endUtc,
      ),
      this.dashboardRepository.getTopServices(
        user.organizationId,
        selectedHeadquarterIds,
        range.startUtc,
        range.endUtc,
      ),
      this.dashboardRepository.getHeadquarterComparison(
        user.organizationId,
        selectedHeadquarterIds,
        range.startDate,
        range.endDate,
        range.startUtc,
        range.endUtc,
      ),
      this.dashboardRepository.getNewClientsCount(
        user.organizationId,
        selectedHeadquarterIds,
        range.startUtc,
        range.endUtc,
        isFilteredByHeadquarter,
      ),
      this.dashboardRepository.getStaffWorkingTodayIds(
        user.organizationId,
        selectedHeadquarterIds,
        range.isoDayOfWeek,
        now,
      ),
      this.dashboardRepository.getUpcomingAppointments(
        user.organizationId,
        selectedHeadquarterIds,
        now,
      ),
    ]);

    const revenueChangePercent = calculatePercentageChange(
      netRevenue,
      previousNetRevenue,
    );
    const completionRate = calculateRatePercent(
      appointmentsAgg.completedAppointments,
      appointmentsAgg.totalAppointments,
    );
    const noShowRate = calculateRatePercent(
      appointmentsAgg.noShowAppointments,
      appointmentsAgg.totalAppointments,
    );
    const staffWorkingToday = computeStaffWorkingToday(
      staffWorkingIds.scheduledStaffIds,
      staffWorkingIds.timeOffStaffIds,
    );

    this.logger.debug(
      `Computed dashboard summary for org ${user.organizationId} (preset=${range.preset}, hqs=${String(selectedHeadquarterIds.length)})`,
    );

    return {
      period: {
        preset: range.preset,
        timezone: range.timezone,
        startDate: range.startDate,
        endDate: range.endDate,
        previousStartDate: range.previousStartDate,
        previousEndDate: range.previousEndDate,
      },
      kpis: {
        netRevenue,
        previousNetRevenue,
        revenueChangePercent,
        totalAppointments: appointmentsAgg.totalAppointments,
        completedAppointments: appointmentsAgg.completedAppointments,
        noShowAppointments: appointmentsAgg.noShowAppointments,
        completionRate,
        noShowRate,
        newClients,
        staffWorkingToday,
      },
      incomeSummary: {
        currency: context.defaultCurrency,
        today: incomeSummaryValues.today,
        week: incomeSummaryValues.week,
        month: incomeSummaryValues.month,
        year: incomeSummaryValues.year,
      },
      charts: {
        appointmentsByDay: appointmentsAgg.appointmentsByDay,
        revenueByDay,
        topServices,
        headquarterComparison,
      },
      upcomingAppointments,
    };
  }
}
