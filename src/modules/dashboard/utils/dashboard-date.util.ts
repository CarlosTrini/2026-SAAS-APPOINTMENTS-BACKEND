import { BadRequestException } from '@nestjs/common';
import type { DashboardPreset } from '../dtos/dashboard-summary-query.dto.js';

export interface DateDayRange {
  startDate: string;
  endDate: string;
}

export interface ResolvedDashboardDateRange {
  preset: DashboardPreset;
  timezone: string;
  todayDate: string;
  isoDayOfWeek: number;
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
  startUtc: Date;
  endUtc: Date;
  incomeRanges: {
    today: DateDayRange;
    week: DateDayRange;
    month: DateDayRange;
    year: DateDayRange;
  };
}

function parseYmd(ymd: string): { year: number; month: number; day: number } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    throw new BadRequestException(
      `Fecha inválida "${ymd}". Se esperaba el formato YYYY-MM-DD`,
    );
  }

  const [yStr, mStr, dStr] = ymd.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new BadRequestException(`Fecha de calendario inválida "${ymd}"`);
  }

  return { year, month, day };
}

function formatYmdFromUtcDate(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDaysToYmd(ymd: string, deltaDays: number): string {
  const { year, month, day } = parseYmd(ymd);
  const date = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatYmdFromUtcDate(date);
}

function daysBetweenInclusive(startYmd: string, endYmd: string): number {
  const s = parseYmd(startYmd);
  const e = parseYmd(endYmd);
  const startMs = Date.UTC(s.year, s.month - 1, s.day);
  const endMs = Date.UTC(e.year, e.month - 1, e.day);
  return Math.round((endMs - startMs) / 86_400_000) + 1;
}

function getSafeTimezone(timezone: string): string {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
    return timezone;
  } catch {
    return 'UTC';
  }
}

function getTodayYmdInTimezone(now: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';

  return `${year}-${month}-${day}`;
}

// Calcula los rangos de fecha del dashboard (actual, anterior e incomeSummary) respetando la zona horaria IANA.
export function resolveDashboardDateRange(params: {
  preset?: DashboardPreset;
  startDate?: string;
  endDate?: string;
  timezone: string;
  now?: Date;
}): ResolvedDashboardDateRange {
  const preset: DashboardPreset = params.preset ?? 'month';
  const safeTimezone = getSafeTimezone(params.timezone);
  const now = params.now ?? new Date();

  const todayDate = getTodayYmdInTimezone(now, safeTimezone);
  const { year, month, day } = parseYmd(todayDate);

  const utcToday = new Date(Date.UTC(year, month - 1, day));
  const rawDay = utcToday.getUTCDay();
  const isoDayOfWeek = rawDay === 0 ? 7 : rawDay;

  const weekStart = addDaysToYmd(todayDate, -(isoDayOfWeek - 1));
  const weekEnd = addDaysToYmd(weekStart, 6);

  const monthStart = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0));
  const monthEnd = formatYmdFromUtcDate(lastDayOfMonth);

  const yearStart = `${String(year).padStart(4, '0')}-01-01`;
  const yearEnd = `${String(year).padStart(4, '0')}-12-31`;

  const incomeRanges = {
    today: { startDate: todayDate, endDate: todayDate },
    week: { startDate: weekStart, endDate: weekEnd },
    month: { startDate: monthStart, endDate: monthEnd },
    year: { startDate: yearStart, endDate: yearEnd },
  };

  let startDate: string;
  let endDate: string;

  switch (preset) {
    case 'today':
      startDate = incomeRanges.today.startDate;
      endDate = incomeRanges.today.endDate;
      break;
    case 'week':
      startDate = incomeRanges.week.startDate;
      endDate = incomeRanges.week.endDate;
      break;
    case 'month':
      startDate = incomeRanges.month.startDate;
      endDate = incomeRanges.month.endDate;
      break;
    case 'year':
      startDate = incomeRanges.year.startDate;
      endDate = incomeRanges.year.endDate;
      break;
    case 'custom': {
      if (!params.startDate || !params.endDate) {
        throw new BadRequestException(
          'Las fechas startDate y endDate son obligatorias cuando el preset es custom',
        );
      }
      parseYmd(params.startDate);
      parseYmd(params.endDate);
      if (params.endDate < params.startDate) {
        throw new BadRequestException(
          'La fecha de fin debe ser mayor o igual a la fecha de inicio',
        );
      }
      startDate = params.startDate;
      endDate = params.endDate;
      break;
    }
  }

  const spanDays = daysBetweenInclusive(startDate, endDate);
  const previousEndDate = addDaysToYmd(startDate, -1);
  const previousStartDate = addDaysToYmd(startDate, -spanDays);

  return {
    preset,
    timezone: safeTimezone,
    todayDate,
    isoDayOfWeek,
    startDate,
    endDate,
    previousStartDate,
    previousEndDate,
    startUtc: new Date(`${startDate}T00:00:00.000Z`),
    endUtc: new Date(`${endDate}T23:59:59.999Z`),
    incomeRanges,
  };
}

// Calcula el porcentaje de variación entre periodo actual y anterior evitando NaN o Infinity cuando previous es 0.
export function calculatePercentageChange(
  current: number,
  previous: number,
): number {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) {
    return 0;
  }

  if (previous === 0) {
    if (current === 0) {
      return 0;
    }
    return current > 0 ? 100 : -100;
  }

  return Math.round(((current - previous) / Math.abs(previous)) * 10000) / 100;
}

// Calcula una tasa porcentual segura (0..100) devolviendo 0 si el denominador es menor o igual a 0.
export function calculateRatePercent(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return Math.round((part / total) * 10000) / 100;
}

// Cuenta el personal único programado para hoy excluyendo a quienes tienen una ausencia vigente en staff_time_off.
export function computeStaffWorkingToday(
  scheduledStaffIds: readonly string[],
  timeOffStaffIds: readonly string[],
): number {
  const offSet = new Set(timeOffStaffIds);
  const workingSet = new Set<string>();

  for (const staffId of scheduledStaffIds) {
    if (!offSet.has(staffId)) {
      workingSet.add(staffId);
    }
  }

  return workingSet.size;
}
