import {
  DAY_OF_WEEK_NAMES,
  type DaySchedule,
  type ScheduleSlotRow,
  dayNameToIso,
  isoToDayName,
  mapDaySchedulesToRows,
  mapRowsToDaySchedules,
  normalizeToDbTime,
  normalizeToUiTime,
} from '@common/utils/schedule-mapper.util.js';

describe('schedule-mapper.util', () => {
  describe('dayNameToIso / isoToDayName', () => {
    it('maps monday..sunday to ISO 1..7 and back', () => {
      DAY_OF_WEEK_NAMES.forEach((dayName, index) => {
        const isoDay = index + 1;
        expect(dayNameToIso(dayName)).toBe(isoDay);
        expect(isoToDayName(isoDay)).toBe(dayName);
      });
    });

    it('throws RangeError for invalid ISO day numbers', () => {
      expect(() => isoToDayName(0)).toThrow(RangeError);
      expect(() => isoToDayName(8)).toThrow(RangeError);
      expect(() => isoToDayName(-1)).toThrow(RangeError);
    });
  });

  describe('normalizeToDbTime / normalizeToUiTime', () => {
    it('normalizes HH:mm to HH:mm:ss and keeps valid HH:mm:ss', () => {
      expect(normalizeToDbTime('09:00')).toBe('09:00:00');
      expect(normalizeToDbTime(' 18:30 ')).toBe('18:30:00');
      expect(normalizeToDbTime('09:15:30')).toBe('09:15:30');
    });

    it('normalizes HH:mm:ss to HH:mm and keeps valid HH:mm', () => {
      expect(normalizeToUiTime('09:00:00')).toBe('09:00');
      expect(normalizeToUiTime(' 18:30:45 ')).toBe('18:30');
      expect(normalizeToUiTime('14:00')).toBe('14:00');
    });

    it('throws Error on invalid time formats', () => {
      expect(() => normalizeToDbTime('9:00')).toThrow('Invalid time format');
      expect(() => normalizeToDbTime('invalid')).toThrow('Invalid time format');
      expect(() => normalizeToUiTime('9:00')).toThrow('Invalid time format');
      expect(() => normalizeToUiTime('25:00:00:00')).toThrow(
        'Invalid time format',
      );
    });
  });

  describe('mapDaySchedulesToRows', () => {
    it('maps continuous shifts to 1 row per active day with HH:mm:ss times', () => {
      const schedules: DaySchedule[] = [
        {
          dayOfWeek: 'monday',
          isActive: true,
          startTime: '09:00',
          endTime: '18:00',
        },
        {
          dayOfWeek: 'friday',
          isActive: true,
          startTime: '08:30:00',
          endTime: '17:00:00',
        },
      ];

      const rows = mapDaySchedulesToRows(schedules);

      expect(rows).toEqual([
        { dayOfWeek: 1, startTime: '09:00:00', endTime: '18:00:00' },
        { dayOfWeek: 5, startTime: '08:30:00', endTime: '17:00:00' },
      ]);
    });

    it('maps split shifts with breakStartTime/breakEndTime into 2 ordered rows', () => {
      const schedules: DaySchedule[] = [
        {
          dayOfWeek: 'tuesday',
          isActive: true,
          startTime: '09:00',
          endTime: '18:00',
          breakStartTime: '13:00',
          breakEndTime: '14:00',
        },
      ];

      const rows = mapDaySchedulesToRows(schedules);

      expect(rows).toEqual([
        { dayOfWeek: 2, startTime: '09:00:00', endTime: '13:00:00' },
        { dayOfWeek: 2, startTime: '14:00:00', endTime: '18:00:00' },
      ]);
    });

    it('produces 0 rows for inactive days and sorts active days by ISO day', () => {
      const schedules: DaySchedule[] = [
        {
          dayOfWeek: 'sunday',
          isActive: false,
          startTime: '09:00',
          endTime: '18:00',
        },
        {
          dayOfWeek: 'wednesday',
          isActive: true,
          startTime: '10:00',
          endTime: '19:00',
        },
        {
          dayOfWeek: 'monday',
          isActive: true,
          startTime: '08:00',
          endTime: '16:00',
        },
      ];

      const rows = mapDaySchedulesToRows(schedules);

      expect(rows).toEqual([
        { dayOfWeek: 1, startTime: '08:00:00', endTime: '16:00:00' },
        { dayOfWeek: 3, startTime: '10:00:00', endTime: '19:00:00' },
      ]);
    });

    it('treats partial break definition (missing breakEndTime) as a continuous shift', () => {
      const schedules: DaySchedule[] = [
        {
          dayOfWeek: 'thursday',
          isActive: true,
          startTime: '09:00',
          endTime: '18:00',
          breakStartTime: '13:00',
        },
      ];

      expect(mapDaySchedulesToRows(schedules)).toEqual([
        { dayOfWeek: 4, startTime: '09:00:00', endTime: '18:00:00' },
      ]);
    });
  });

  describe('mapRowsToDaySchedules', () => {
    it('reconstructs all 7 days (monday..sunday) marking missing days as inactive', () => {
      const schedules = mapRowsToDaySchedules([]);

      expect(schedules).toHaveLength(7);
      expect(schedules.map((s) => s.dayOfWeek)).toEqual([...DAY_OF_WEEK_NAMES]);
      for (const day of schedules) {
        expect(day.isActive).toBe(false);
        expect(day.startTime).toBe('09:00');
        expect(day.endTime).toBe('18:00');
        expect(day.breakStartTime).toBeUndefined();
        expect(day.breakEndTime).toBeUndefined();
      }
    });

    it('reconstructs continuous and split shifts even when DB rows arrive unordered', () => {
      const rows: ScheduleSlotRow[] = [
        // Split shift on Wednesday (unordered: afternoon before morning)
        { dayOfWeek: 3, startTime: '14:30:00', endTime: '19:00:00' },
        { dayOfWeek: 3, startTime: '09:00:00', endTime: '13:00:00' },
        // Continuous shift on Monday
        { dayOfWeek: 1, startTime: '08:00:00', endTime: '17:00:00' },
        // Continuous shift on Sunday with HH:mm format
        { dayOfWeek: 7, startTime: '10:00', endTime: '14:00' },
      ];

      const schedules = mapRowsToDaySchedules(rows);

      expect(schedules).toHaveLength(7);
      expect(schedules[0]).toEqual({
        dayOfWeek: 'monday',
        isActive: true,
        startTime: '08:00',
        endTime: '17:00',
      });
      expect(schedules[1]).toEqual({
        dayOfWeek: 'tuesday',
        isActive: false,
        startTime: '09:00',
        endTime: '18:00',
      });
      expect(schedules[2]).toEqual({
        dayOfWeek: 'wednesday',
        isActive: true,
        startTime: '09:00',
        endTime: '19:00',
        breakStartTime: '13:00',
        breakEndTime: '14:30',
      });
      expect(schedules[6]).toEqual({
        dayOfWeek: 'sunday',
        isActive: true,
        startTime: '10:00',
        endTime: '14:00',
      });
    });

    it('preserves full week round-trip from UI schedules to DB rows and back', () => {
      const original: DaySchedule[] = [
        {
          dayOfWeek: 'monday',
          isActive: true,
          startTime: '09:00',
          endTime: '18:00',
          breakStartTime: '13:00',
          breakEndTime: '14:00',
        },
        {
          dayOfWeek: 'tuesday',
          isActive: true,
          startTime: '09:00',
          endTime: '17:00',
        },
        {
          dayOfWeek: 'wednesday',
          isActive: false,
          startTime: '09:00',
          endTime: '18:00',
        },
        {
          dayOfWeek: 'thursday',
          isActive: true,
          startTime: '08:30',
          endTime: '18:30',
          breakStartTime: '12:30',
          breakEndTime: '13:30',
        },
        {
          dayOfWeek: 'friday',
          isActive: true,
          startTime: '09:00',
          endTime: '15:00',
        },
        {
          dayOfWeek: 'saturday',
          isActive: false,
          startTime: '09:00',
          endTime: '18:00',
        },
        {
          dayOfWeek: 'sunday',
          isActive: false,
          startTime: '09:00',
          endTime: '18:00',
        },
      ];

      const rows = mapDaySchedulesToRows(original);
      const reconstructed = mapRowsToDaySchedules(rows);

      expect(reconstructed).toEqual(original);
    });
  });
});
