import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import type { DashboardRepository } from '@modules/dashboard/repositories/dashboard.repository.js';
import { GetDashboardSummaryService } from '@modules/dashboard/services/get-dashboard-summary.service.js';
import {
  calculatePercentageChange,
  computeStaffWorkingToday,
  resolveDashboardDateRange,
} from '@modules/dashboard/utils/dashboard-date.util.js';

const OWNER_USER: JwtPayload = {
  sub: 'staff-owner-1',
  organizationId: 'org-uuid-1',
  role: 'owner',
  email: 'owner@clinica.com',
};

const HQ_UUID_1 = '11111111-1111-4111-8111-111111111111';
const HQ_UUID_2 = '22222222-2222-4222-8222-222222222222';

describe('Dashboard Module (unit)', () => {
  describe('resolveDashboardDateRange', () => {
    // 2026-04-22 is a Wednesday (ISO day 3)
    const fixedNow = new Date('2026-04-22T15:00:00.000Z');

    it('resolves today, week (Monday..Sunday), month, and year presets with equal-length previous periods', () => {
      const todayRange = resolveDashboardDateRange({
        preset: 'today',
        timezone: 'UTC',
        now: fixedNow,
      });
      expect(todayRange.startDate).toBe('2026-04-22');
      expect(todayRange.endDate).toBe('2026-04-22');
      expect(todayRange.previousStartDate).toBe('2026-04-21');
      expect(todayRange.previousEndDate).toBe('2026-04-21');
      expect(todayRange.isoDayOfWeek).toBe(3);

      const weekRange = resolveDashboardDateRange({
        preset: 'week',
        timezone: 'UTC',
        now: fixedNow,
      });
      expect(weekRange.startDate).toBe('2026-04-20');
      expect(weekRange.endDate).toBe('2026-04-26');
      expect(weekRange.previousStartDate).toBe('2026-04-13');
      expect(weekRange.previousEndDate).toBe('2026-04-19');

      const monthRange = resolveDashboardDateRange({
        preset: 'month',
        timezone: 'UTC',
        now: fixedNow,
      });
      expect(monthRange.startDate).toBe('2026-04-01');
      expect(monthRange.endDate).toBe('2026-04-30');
      // April has 30 days => previous 30-day span ends 2026-03-31, starts 2026-03-02
      expect(monthRange.previousStartDate).toBe('2026-03-02');
      expect(monthRange.previousEndDate).toBe('2026-03-31');

      const yearRange = resolveDashboardDateRange({
        preset: 'year',
        timezone: 'UTC',
        now: fixedNow,
      });
      expect(yearRange.startDate).toBe('2026-01-01');
      expect(yearRange.endDate).toBe('2026-12-31');
      expect(yearRange.previousStartDate).toBe('2025-01-01');
      expect(yearRange.previousEndDate).toBe('2025-12-31');
    });

    it('resolves valid custom range and rejects missing dates or endDate < startDate with BadRequestException (400)', () => {
      const custom = resolveDashboardDateRange({
        preset: 'custom',
        startDate: '2026-04-10',
        endDate: '2026-04-14',
        timezone: 'UTC',
        now: fixedNow,
      });
      expect(custom.startDate).toBe('2026-04-10');
      expect(custom.endDate).toBe('2026-04-14');
      expect(custom.previousStartDate).toBe('2026-04-05');
      expect(custom.previousEndDate).toBe('2026-04-09');

      expect(() =>
        resolveDashboardDateRange({
          preset: 'custom',
          timezone: 'UTC',
          now: fixedNow,
        }),
      ).toThrow(BadRequestException);

      expect(() =>
        resolveDashboardDateRange({
          preset: 'custom',
          startDate: '2026-04-15',
          endDate: '2026-04-10',
          timezone: 'UTC',
          now: fixedNow,
        }),
      ).toThrow(BadRequestException);
    });
  });

  describe('calculatePercentageChange', () => {
    it('handles previous = 0 safely without NaN/Infinity and computes positive/negative variation', () => {
      const zeroToZero = calculatePercentageChange(0, 0);
      const zeroToPos = calculatePercentageChange(500, 0);
      const zeroToNeg = calculatePercentageChange(-200, 0);

      expect(zeroToZero).toBe(0);
      expect(zeroToPos).toBe(100);
      expect(zeroToNeg).toBe(-100);
      expect(Number.isFinite(zeroToZero)).toBe(true);
      expect(Number.isFinite(zeroToPos)).toBe(true);
      expect(Number.isFinite(zeroToNeg)).toBe(true);

      expect(calculatePercentageChange(150, 100)).toBe(50);
      expect(calculatePercentageChange(75, 100)).toBe(-25);
    });
  });

  describe('computeStaffWorkingToday', () => {
    it('deduplicates scheduledStaffIds and excludes staff with active time off', () => {
      const workingCount = computeStaffWorkingToday(
        ['staff-1', 'staff-1', 'staff-2', 'staff-3', 'staff-4'],
        ['staff-2', 'staff-4', 'staff-99'],
      );
      expect(workingCount).toBe(2);
    });
  });

  describe('GetDashboardSummaryService', () => {
    const buildRepoMock = () => ({
      getOrganizationAndAccessibleHeadquarters: vi.fn().mockResolvedValue({
        defaultCurrency: 'MXN',
        defaultTimezone: 'America/Mexico_City',
        headquarters: [
          { id: HQ_UUID_1, name: 'Sede Norte', timezone: 'America/Mexico_City' },
          { id: HQ_UUID_2, name: 'Sede Sur', timezone: 'America/Mexico_City' },
        ],
      }),
      getRevenueInDayRange: vi
        .fn()
        .mockResolvedValueOnce(15000)
        .mockResolvedValueOnce(10000),
      getIncomeSummary: vi.fn().mockResolvedValue({
        today: 1200,
        week: 5400,
        month: 15000,
        year: 85000,
      }),
      getRevenueByDaySeries: vi
        .fn()
        .mockResolvedValue([{ date: '2026-04-20', netRevenue: 1200 }]),
      getAppointmentsKpiAndSeries: vi.fn().mockResolvedValue({
        totalAppointments: 20,
        completedAppointments: 16,
        noShowAppointments: 2,
        appointmentsByDay: [
          { date: '2026-04-20', total: 5, completed: 4, noShow: 1 },
        ],
      }),
      getTopServices: vi.fn().mockResolvedValue([
        {
          idService: 'svc-1',
          serviceName: 'Limpieza Dental',
          bookingsCount: 12,
          revenue: 9600,
        },
      ]),
      getHeadquarterComparison: vi.fn().mockResolvedValue([
        {
          idHeadquarter: HQ_UUID_1,
          headquarterName: 'Sede Norte',
          appointmentsCount: 12,
          netRevenue: 9000,
        },
        {
          idHeadquarter: HQ_UUID_2,
          headquarterName: 'Sede Sur',
          appointmentsCount: 8,
          netRevenue: 6000,
        },
      ]),
      getNewClientsCount: vi.fn().mockResolvedValue(9),
      getStaffWorkingTodayIds: vi.fn().mockResolvedValue({
        scheduledStaffIds: ['staff-1', 'staff-2', 'staff-2', 'staff-3'],
        timeOffStaffIds: ['staff-3'],
      }),
      getUpcomingAppointments: vi.fn().mockResolvedValue([
        {
          id: 'apt-1',
          startAt: '2026-04-25T16:00:00.000Z',
          endAt: '2026-04-25T17:00:00.000Z',
          status: 'confirmed',
          clientName: 'Sofía Ramírez',
          staffName: 'Dr. Carlos',
          headquarterName: 'Sede Norte',
          serviceName: 'Limpieza Dental',
        },
      ]),
    });

    it('throws 404 NotFoundException when requested idHeadquarter is not in accessible headquarters', async () => {
      const repoMock = buildRepoMock();
      const service = new GetDashboardSummaryService(
        repoMock as unknown as DashboardRepository,
      );

      await expect(
        service.execute(OWNER_USER, {
          preset: 'month',
          idHeadquarter: '99999999-9999-4999-8999-999999999999',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(repoMock.getRevenueInDayRange).not.toHaveBeenCalled();
    });

    it('returns full dashboard summary with KPIs, incomeSummary, multi-HQ charts, and upcomingAppointments', async () => {
      const repoMock = buildRepoMock();
      const service = new GetDashboardSummaryService(
        repoMock as unknown as DashboardRepository,
      );

      const result = await service.execute(OWNER_USER, { preset: 'month' });

      expect(result.period.preset).toBe('month');
      expect(result.kpis).toEqual({
        netRevenue: 15000,
        previousNetRevenue: 10000,
        revenueChangePercent: 50,
        totalAppointments: 20,
        completedAppointments: 16,
        noShowAppointments: 2,
        completionRate: 80,
        noShowRate: 10,
        newClients: 9,
        staffWorkingToday: 2,
      });
      expect(result.incomeSummary).toEqual({
        currency: 'MXN',
        today: 1200,
        week: 5400,
        month: 15000,
        year: 85000,
      });
      expect(result.charts.headquarterComparison).toHaveLength(2);
      expect(result.upcomingAppointments).toHaveLength(1);
    });
  });
});
