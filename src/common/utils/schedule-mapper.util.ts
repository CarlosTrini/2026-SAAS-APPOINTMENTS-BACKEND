export const DAY_OF_WEEK_NAMES = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export type DayOfWeekName = (typeof DAY_OF_WEEK_NAMES)[number];

export interface DaySchedule {
  dayOfWeek: DayOfWeekName;
  isActive: boolean;
  startTime: string;
  endTime: string;
  breakStartTime?: string;
  breakEndTime?: string;
}

export interface ScheduleSlotRow {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

const DEFAULT_INACTIVE_START_TIME = '09:00';
const DEFAULT_INACTIVE_END_TIME = '18:00';

const DAY_NAME_TO_ISO: Record<DayOfWeekName, number> = {
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
  sunday: 7,
};

const ISO_TO_DAY_NAME: Record<number, DayOfWeekName> = {
  1: 'monday',
  2: 'tuesday',
  3: 'wednesday',
  4: 'thursday',
  5: 'friday',
  6: 'saturday',
  7: 'sunday',
};

// Convierte un nombre de día ('monday'..'sunday') a su número ISO-8601 (1..7).
export function dayNameToIso(day: DayOfWeekName): number {
  return DAY_NAME_TO_ISO[day];
}

// Convierte un número de día ISO-8601 (1..7) al nombre de día en inglés ('monday'..'sunday').
export function isoToDayName(isoDay: number): DayOfWeekName {
  const dayName = ISO_TO_DAY_NAME[isoDay];
  if (!dayName) {
    throw new RangeError(
      `Invalid ISO day of week: ${String(isoDay)}. Expected integer 1..7.`,
    );
  }
  return dayName;
}

// Normaliza una hora de UI ('HH:mm') al formato TIME de MySQL ('HH:mm:ss').
export function normalizeToDbTime(time: string): string {
  const trimmed = time.trim();
  if (/^\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00`;
  }
  throw new Error(
    `Invalid time format "${time}". Expected "HH:mm" or "HH:mm:ss".`,
  );
}

// Normaliza una hora TIME de MySQL ('HH:mm:ss') al formato corto de UI ('HH:mm').
export function normalizeToUiTime(time: string): string {
  const trimmed = time.trim();
  if (/^\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed.slice(0, 5);
  }
  if (/^\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  throw new Error(
    `Invalid time format "${time}". Expected "HH:mm" or "HH:mm:ss".`,
  );
}

// Convierte horarios semanales de UI (DaySchedule[]) a filas MySQL (1 fila continua o 2 filas si hay receso).
export function mapDaySchedulesToRows(
  schedules: readonly DaySchedule[],
): ScheduleSlotRow[] {
  const rows: ScheduleSlotRow[] = [];

  for (const schedule of schedules) {
    if (!schedule.isActive) {
      continue;
    }

    const dayOfWeek = dayNameToIso(schedule.dayOfWeek);
    const startTime = normalizeToDbTime(schedule.startTime);
    const endTime = normalizeToDbTime(schedule.endTime);

    const hasBreak =
      Boolean(schedule.breakStartTime) && Boolean(schedule.breakEndTime);

    if (hasBreak && schedule.breakStartTime && schedule.breakEndTime) {
      const breakStartTime = normalizeToDbTime(schedule.breakStartTime);
      const breakEndTime = normalizeToDbTime(schedule.breakEndTime);

      rows.push(
        { dayOfWeek, startTime, endTime: breakStartTime },
        { dayOfWeek, startTime: breakEndTime, endTime },
      );
    } else {
      rows.push({ dayOfWeek, startTime, endTime });
    }
  }

  return rows.sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) {
      return a.dayOfWeek - b.dayOfWeek;
    }
    return a.startTime.localeCompare(b.startTime);
  });
}

// Reconstruye el arreglo completo de 7 días (DaySchedule[]) a partir de las franjas horarias almacenadas en MySQL.
export function mapRowsToDaySchedules(
  rows: readonly ScheduleSlotRow[],
): DaySchedule[] {
  const groupedByDay = new Map<number, ScheduleSlotRow[]>();

  for (const row of rows) {
    const existing = groupedByDay.get(row.dayOfWeek) ?? [];
    existing.push(row);
    groupedByDay.set(row.dayOfWeek, existing);
  }

  return DAY_OF_WEEK_NAMES.map((dayName) => {
    const isoDay = dayNameToIso(dayName);
    const dayRows = groupedByDay.get(isoDay);

    if (!dayRows || dayRows.length === 0) {
      return {
        dayOfWeek: dayName,
        isActive: false,
        startTime: DEFAULT_INACTIVE_START_TIME,
        endTime: DEFAULT_INACTIVE_END_TIME,
      };
    }

    const sorted = [...dayRows].sort((a, b) =>
      normalizeToDbTime(a.startTime).localeCompare(
        normalizeToDbTime(b.startTime),
      ),
    );

    if (sorted.length === 1) {
      const [slot] = sorted;
      return {
        dayOfWeek: dayName,
        isActive: true,
        startTime: normalizeToUiTime(slot.startTime),
        endTime: normalizeToUiTime(slot.endTime),
      };
    }

    const firstSlot = sorted[0];
    const lastSlot = sorted[sorted.length - 1];

    return {
      dayOfWeek: dayName,
      isActive: true,
      startTime: normalizeToUiTime(firstSlot.startTime),
      endTime: normalizeToUiTime(lastSlot.endTime),
      breakStartTime: normalizeToUiTime(firstSlot.endTime),
      breakEndTime: normalizeToUiTime(lastSlot.startTime),
    };
  });
}
