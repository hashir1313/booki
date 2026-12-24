import { formatMinutesOfDay } from "./format";

export interface TimeInterval {
  startTime: Date;
  endTime: Date;
}

export interface AvailableSlot {
  startTime: string;
  endTime: string;
  label: string;
  minuteOfShift: number;
  isAvailable: boolean;
  isPast: boolean;
  isBlocked: boolean;
  maxDurationMinutes: number;
  availableDurations: number[];
}

export interface GenerateSlotsInput {
  businessDate: string; // YYYY-MM-DD
  openMinute: number; // e.g. 720 (12:00 PM)
  closeMinute: number; // e.g. 1560 (02:00 AM next day)
  slotIntervalMinutes: number; // 60 or 30
  timezone: string; // IANA timezone e.g. Asia/Karachi
  now: Date;
  activeBookings: TimeInterval[];
  blockedSlots: TimeInterval[];
  maxDurationMinutesCap?: number; // default 240 (4 hours)
  allowCurrentInProgressSlot?: boolean; // true for admin walk-ins
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function getZonedParts(date: Date, timezone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number(part.value);
    }
  }

  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDateParts(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Converts a shop businessDate (YYYY-MM-DD) + minutesFromMidnight (can exceed 1440
 * for late-night shifts past midnight) into an exact UTC Date using Intl timezone rules.
 */
export function localDateTimeToUtc(
  businessDate: string,
  minutesFromMidnight: number,
  timezone: string
): Date {
  const dayOffset = Math.floor(minutesFromMidnight / 1440);
  const wrappedMinutes = ((minutesFromMidnight % 1440) + 1440) % 1440;
  const targetDateStr = addDaysToDateString(businessDate, dayOffset);
  const [year, month, day] = targetDateStr.split("-").map(Number);
  const hour = Math.floor(wrappedMinutes / 60);
  const minute = wrappedMinutes % 60;

  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  // Two iterations resolve exact offset even across DST boundaries
  let guessMs = targetAsUtcMs;
  for (let i = 0; i < 2; i++) {
    const zoned = getZonedParts(new Date(guessMs), timezone);
    const zonedAsUtcMs = Date.UTC(
      zoned.year,
      zoned.month - 1,
      zoned.day,
      zoned.hour,
      zoned.minute,
      zoned.second,
      0
    );
    const diffMs = targetAsUtcMs - zonedAsUtcMs;
    guessMs += diffMs;
    if (diffMs === 0) break;
  }

  return new Date(guessMs);
}

/**
 * Computes the active shop business_date (YYYY-MM-DD) for a given instant.
 * If the shop stays open past midnight (closeMinute > 1440) and current local time
 * is before (closeMinute - 1440), it belongs to yesterday's business shift.
 */
export function getCurrentBusinessDate(
  now: Date,
  openMinute: number,
  closeMinute: number,
  timezone: string
): string {
  const parts = getZonedParts(now, timezone);
  const todayStr = formatDateParts(parts.year, parts.month, parts.day);
  const minuteOfDay = parts.hour * 60 + parts.minute;

  if (closeMinute > 1440) {
    const spilloverClose = closeMinute - 1440;
    if (minuteOfDay < spilloverClose && minuteOfDay < openMinute) {
      return addDaysToDateString(todayStr, -1);
    }
  }

  return todayStr;
}

export function getBusinessWindowUtc(
  businessDate: string,
  openMinute: number,
  closeMinute: number,
  timezone: string
): { windowStart: Date; windowEnd: Date } {
  return {
    windowStart: localDateTimeToUtc(businessDate, openMinute, timezone),
    windowEnd: localDateTimeToUtc(businessDate, closeMinute, timezone),
  };
}

export function getBusinessDateRange(
  todayBusinessDate: string,
  daysCount: number
): string[] {
  const dates: string[] = [];
  for (let i = 0; i < daysCount; i++) {
    dates.push(addDaysToDateString(todayBusinessDate, i));
  }
  return dates;
}

export function intervalsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date
): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

export function generateSlots(input: GenerateSlotsInput): AvailableSlot[] {
  const {
    businessDate,
    openMinute,
    closeMinute,
    slotIntervalMinutes,
    timezone,
    now,
    activeBookings,
    blockedSlots,
    maxDurationMinutesCap = 240,
    allowCurrentInProgressSlot = false,
  } = input;

  const slots: AvailableSlot[] = [];
  const step = Math.max(15, slotIntervalMinutes);
  const durationStep = slotIntervalMinutes >= 60 ? 60 : slotIntervalMinutes;

  for (let m = openMinute; m + step <= closeMinute; m += step) {
    const slotStart = localDateTimeToUtc(businessDate, m, timezone);
    const slotEnd = localDateTimeToUtc(businessDate, m + step, timezone);

    const isPast = allowCurrentInProgressSlot
      ? slotEnd.getTime() <= now.getTime()
      : slotStart.getTime() <= now.getTime();

    const isBooked = activeBookings.some((b) =>
      intervalsOverlap(slotStart, slotEnd, b.startTime, b.endTime)
    );
    const isBlocked = blockedSlots.some((b) =>
      intervalsOverlap(slotStart, slotEnd, b.startTime, b.endTime)
    );

    const isAvailable = !isPast && !isBooked && !isBlocked;

    let maxDurationMinutes = 0;
    const availableDurations: number[] = [];

    if (isAvailable) {
      const remainingMinutes = Math.min(
        closeMinute - m,
        maxDurationMinutesCap
      );
      for (
        let dur = durationStep;
        dur <= remainingMinutes;
        dur += durationStep
      ) {
        const candidateEnd = localDateTimeToUtc(
          businessDate,
          m + dur,
          timezone
        );
        const clashesBooking = activeBookings.some((b) =>
          intervalsOverlap(slotStart, candidateEnd, b.startTime, b.endTime)
        );
        const clashesBlock = blockedSlots.some((b) =>
          intervalsOverlap(slotStart, candidateEnd, b.startTime, b.endTime)
        );
        if (clashesBooking || clashesBlock) {
          break;
        }
        maxDurationMinutes = dur;
        // Standard public booking durations: 1h, 2h, 3h, 4h (plus 30m increments if interval is 30)
        if (dur <= 120 || dur % 60 === 0) {
          availableDurations.push(dur);
        }
      }
    }

    slots.push({
      startTime: slotStart.toISOString(),
      endTime: slotEnd.toISOString(),
      label: formatMinutesOfDay(m),
      minuteOfShift: m,
      isAvailable: isAvailable && availableDurations.length > 0,
      isPast,
      isBlocked,
      maxDurationMinutes,
      availableDurations,
    });
  }

  return slots;
}

export function findNextAvailableSlot(
  slots: AvailableSlot[]
): AvailableSlot | null {
  return slots.find((s) => s.isAvailable) ?? null;
}

export function isValidBusinessDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}
