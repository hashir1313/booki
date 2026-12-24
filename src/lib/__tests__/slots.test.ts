import { describe, expect, test } from "bun:test";
import {
  localDateTimeToUtc,
  getCurrentBusinessDate,
  getBusinessWindowUtc,
  intervalsOverlap,
  generateSlots,
  addDaysToDateString,
  getBusinessDateRange,
} from "../slots";

describe("slots engine — timezone & midnight safety", () => {
  const TZ = "Asia/Karachi"; // UTC+5, no DST

  test("localDateTimeToUtc converts normal and post-midnight shop times to exact UTC", () => {
    // 2026-12-24 12:00 Asia/Karachi = 2026-12-24T07:00:00.000Z
    const noon = localDateTimeToUtc("2026-12-24", 720, TZ);
    expect(noon.toISOString()).toBe("2026-12-24T07:00:00.000Z");

    // 2026-12-24 + 1560 mins (26:00 = Dec 25 02:00 AM Karachi) = 2026-12-24T21:00:00.000Z
    const twoAmNextDay = localDateTimeToUtc("2026-12-24", 1560, TZ);
    expect(twoAmNextDay.toISOString()).toBe("2026-12-24T21:00:00.000Z");
  });

  test("localDateTimeToUtc handles DST timezones accurately", () => {
    // America/New_York in winter (EST, UTC-5): 2026-01-15 12:00 = 17:00Z
    expect(
      localDateTimeToUtc("2026-01-15", 720, "America/New_York").toISOString()
    ).toBe("2026-01-15T17:00:00.000Z");

    // America/New_York in summer (EDT, UTC-4): 2026-07-15 12:00 = 16:00Z
    expect(
      localDateTimeToUtc("2026-07-15", 720, "America/New_York").toISOString()
    ).toBe("2026-07-15T16:00:00.000Z");
  });

  test("getCurrentBusinessDate attributes post-midnight open hours to previous business date", () => {
    // Shop open 12:00 PM (720) to 02:00 AM (1560)
    // Dec 25 01:15 AM Karachi = Dec 24 20:15Z -> still belongs to 2026-12-24 shift!
    const lateNight = new Date("2026-12-24T20:15:00.000Z");
    expect(getCurrentBusinessDate(lateNight, 720, 1560, TZ)).toBe("2026-12-24");

    // Dec 25 02:00 AM Karachi = Dec 24 21:00Z -> past close, now 2026-12-25
    const afterClose = new Date("2026-12-24T21:00:00.000Z");
    expect(getCurrentBusinessDate(afterClose, 720, 1560, TZ)).toBe(
      "2026-12-25"
    );

    // Dec 24 14:00 Karachi = Dec 24 09:00Z -> 2026-12-24
    const afternoon = new Date("2026-12-24T09:00:00.000Z");
    expect(getCurrentBusinessDate(afternoon, 720, 1560, TZ)).toBe("2026-12-24");
  });

  test("intervalsOverlap uses half-open [start, end) boundaries", () => {
    const t18 = new Date("2026-12-24T13:00:00.000Z");
    const t19 = new Date("2026-12-24T14:00:00.000Z");
    const t20 = new Date("2026-12-24T15:00:00.000Z");
    const t1830 = new Date("2026-12-24T13:30:00.000Z");

    // Adjacent 18:00-19:00 and 19:00-20:00 do NOT overlap
    expect(intervalsOverlap(t18, t19, t19, t20)).toBe(false);
    expect(intervalsOverlap(t19, t20, t18, t19)).toBe(false);

    // Overlapping 18:00-19:00 and 18:30-20:00 DO overlap
    expect(intervalsOverlap(t18, t19, t1830, t20)).toBe(true);
    expect(intervalsOverlap(t18, t20, t1830, t19)).toBe(true);
  });

  test("generateSlots produces 14 hourly slots for 12:00 PM - 02:00 AM shift and caps durations at conflicts & closing", () => {
    const businessDate = "2026-12-24";
    // "now" is 10:00 AM Karachi (before opening), so no slots are past
    const now = localDateTimeToUtc(businessDate, 600, TZ);

    // Existing booking at 8:00 PM - 9:00 PM (1200..1260)
    const booked8to9 = {
      startTime: localDateTimeToUtc(businessDate, 1200, TZ),
      endTime: localDateTimeToUtc(businessDate, 1260, TZ),
    };

    // Blocked maintenance at 4:00 PM - 5:00 PM (960..1020)
    const blocked4to5 = {
      startTime: localDateTimeToUtc(businessDate, 960, TZ),
      endTime: localDateTimeToUtc(businessDate, 1020, TZ),
    };

    const slots = generateSlots({
      businessDate,
      openMinute: 720,
      closeMinute: 1560,
      slotIntervalMinutes: 60,
      timezone: TZ,
      now,
      activeBookings: [booked8to9],
      blockedSlots: [blocked4to5],
    });

    expect(slots).toHaveLength(14);
    expect(slots[0].label).toBe("12:00 PM");
    expect(slots[13].label).toBe("1:00 AM");

    // 7:00 PM (1140): 8:00 PM is booked, so maxDurationMinutes = 60, only [60] allowed
    const slot7pm = slots.find((s) => s.minuteOfShift === 1140)!;
    expect(slot7pm.isAvailable).toBe(true);
    expect(slot7pm.availableDurations).toEqual([60]);

    // 8:00 PM (1200): booked -> unavailable
    const slot8pm = slots.find((s) => s.minuteOfShift === 1200)!;
    expect(slot8pm.isAvailable).toBe(false);
    expect(slot8pm.isBlocked).toBe(false);
    expect(slot8pm.availableDurations).toEqual([]);

    // 9:00 PM (1260): adjacent after 8-9 booking -> available up to 4 hours
    const slot9pm = slots.find((s) => s.minuteOfShift === 1260)!;
    expect(slot9pm.isAvailable).toBe(true);
    expect(slot9pm.availableDurations).toEqual([60, 120, 180, 240]);

    // 4:00 PM (960): blocked -> unavailable & isBlocked = true
    const slot4pm = slots.find((s) => s.minuteOfShift === 960)!;
    expect(slot4pm.isAvailable).toBe(false);
    expect(slot4pm.isBlocked).toBe(true);

    // 1:00 AM (1500): closing is 2:00 AM -> only [60] allowed
    const slot1am = slots.find((s) => s.minuteOfShift === 1500)!;
    expect(slot1am.isAvailable).toBe(true);
    expect(slot1am.availableDurations).toEqual([60]);

    // 12:00 AM (1440): closing is 2:00 AM -> [60, 120] allowed
    const slot12am = slots.find((s) => s.minuteOfShift === 1440)!;
    expect(slot12am.isAvailable).toBe(true);
    expect(slot12am.availableDurations).toEqual([60, 120]);
  });

  test("generateSlots marks past slots unavailable for public but allows current slot for walk-ins", () => {
    const businessDate = "2026-12-24";
    // "now" is 1:15 PM Karachi (795) -> 12:00 PM is past, 1:00 PM is in-progress, 2:00 PM is future
    const now = localDateTimeToUtc(businessDate, 795, TZ);

    const publicSlots = generateSlots({
      businessDate,
      openMinute: 720,
      closeMinute: 960, // 12 PM - 4 PM
      slotIntervalMinutes: 60,
      timezone: TZ,
      now,
      activeBookings: [],
      blockedSlots: [],
    });

    expect(publicSlots[0].isPast).toBe(true); // 12 PM
    expect(publicSlots[0].isAvailable).toBe(false);
    expect(publicSlots[1].isPast).toBe(true); // 1 PM already started 15 min ago
    expect(publicSlots[1].isAvailable).toBe(false);
    expect(publicSlots[2].isPast).toBe(false); // 2 PM
    expect(publicSlots[2].isAvailable).toBe(true);

    const walkInSlots = generateSlots({
      businessDate,
      openMinute: 720,
      closeMinute: 960,
      slotIntervalMinutes: 60,
      timezone: TZ,
      now,
      activeBookings: [],
      blockedSlots: [],
      allowCurrentInProgressSlot: true,
    });

    expect(walkInSlots[0].isPast).toBe(true); // 12 PM ended at 1 PM
    expect(walkInSlots[1].isPast).toBe(false); // 1 PM ends at 2 PM (> 1:15 PM)
    expect(walkInSlots[1].isAvailable).toBe(true);
  });

  test("getBusinessWindowUtc and date helpers work cleanly across month/year boundaries", () => {
    expect(addDaysToDateString("2026-12-30", 3)).toBe("2027-01-02");
    expect(getBusinessDateRange("2026-12-30", 4)).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);

    const { windowStart, windowEnd } = getBusinessWindowUtc(
      "2026-12-24",
      720,
      1560,
      TZ
    );
    expect(windowEnd.getTime() - windowStart.getTime()).toBe(14 * 60 * 60 * 1000);
  });
});
