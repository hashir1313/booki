import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, consoles } from "@/db/schema";
import {
  BookingError,
  cancelPublicBooking,
  createBooking,
  getConsoleAvailability,
  getShopSettings,
  lookupPublicBooking,
  updateAdminBooking,
} from "../booking-service";
import { addDaysToDateString, getCurrentBusinessDate, localDateTimeToUtc } from "../slots";

beforeAll(() => {
  if (!process.env.DATABASE_URL) {
    const envLocalPath = resolve(process.cwd(), ".env.local");
    if (existsSync(envLocalPath)) {
      const content = readFileSync(envLocalPath, "utf8");
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        if (!(key in process.env)) {
          process.env[key] = val;
        }
      }
    }
  }
});

const createdBookingIds: string[] = [];

afterAll(async () => {
  if (createdBookingIds.length > 0) {
    const db = getDb();
    await db.delete(bookings).where(inArray(bookings.id, createdBookingIds));
  }
});

describe("booking-service integration (Neon Postgres + GiST exclusion)", () => {
  test("concurrent bookings for same console & overlapping hour: exactly 1 succeeds, 1 gets 409 SLOT_CONFLICT", async () => {
    const db = getDb();
    const settings = await getShopSettings(db);
    const allConsoles = await db.select().from(consoles);
    expect(allConsoles.length).toBeGreaterThanOrEqual(3);
    const console1 = allConsoles[0];

    const now = new Date();
    const today = getCurrentBusinessDate(
      now,
      settings.openMinute,
      settings.closeMinute,
      settings.timezone
    );
    // Use 3 days in the future so it's well inside advance window and not past
    const testDate = addDaysToDateString(today, 3);
    const start6pm = localDateTimeToUtc(testDate, 1080, settings.timezone); // 6:00 PM

    const [r1, r2] = await Promise.allSettled([
      createBooking(db, {
        consoleId: console1.id,
        businessDate: testDate,
        startTime: start6pm,
        durationMinutes: 60,
        customerName: "Ali Gamer",
        customerPhone: "03009990001",
        source: "online",
        now,
      }),
      createBooking(db, {
        consoleId: console1.id,
        businessDate: testDate,
        startTime: start6pm,
        durationMinutes: 60,
        customerName: "Bilal Gamer",
        customerPhone: "03009990002",
        source: "online",
        now,
      }),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const winner = (fulfilled[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof createBooking>>>).value;
    createdBookingIds.push(winner.booking.id);

    const loserErr = (rejected[0] as PromiseRejectedResult).reason;
    expect(loserErr).toBeInstanceOf(BookingError);
    expect((loserErr as BookingError).status).toBe(409);
    expect((loserErr as BookingError).code).toBe("SLOT_CONFLICT");

    // Verify price snapshot matches console rate
    expect(winner.booking.hourlyRateSnapshot).toBe(console1.hourlyRate);
    expect(winner.booking.totalPrice).toBe(console1.hourlyRate);

    // Adjacent 7:00 PM - 8:00 PM booking on same console must succeed
    const start7pm = localDateTimeToUtc(testDate, 1140, settings.timezone);
    const adjacent = await createBooking(db, {
      consoleId: console1.id,
      businessDate: testDate,
      startTime: start7pm,
      durationMinutes: 60,
      customerName: "Zainab Player",
      customerPhone: "03009990003",
      source: "online",
      now,
    });
    createdBookingIds.push(adjacent.booking.id);

    // Extending winner (6-7 PM) by +1h must fail with 409 because Zainab has 7-8 PM
    await expect(
      updateAdminBooking(db, { id: winner.booking.id, action: "extend", now })
    ).rejects.toMatchObject({ status: 409, code: "SLOT_CONFLICT" });

    // Extending adjacent (7-8 PM) by +1h must succeed (8-9 PM is free)
    const extended = await updateAdminBooking(db, {
      id: adjacent.booking.id,
      action: "extend",
      now,
    });
    expect(extended.totalPrice).toBe(console1.hourlyRate * 2);

    // Lookup requires matching phone
    const lookedUp = await lookupPublicBooking(db, {
      code: winner.booking.bookingCode,
      phone: winner.booking.customerPhone!,
    });
    expect(lookedUp.booking.bookingCode).toBe(winner.booking.bookingCode);

    await expect(
      lookupPublicBooking(db, {
        code: winner.booking.bookingCode,
        phone: "03001112222",
      })
    ).rejects.toMatchObject({ status: 404 });

    // Cancelling winner frees 6-7 PM immediately
    await cancelPublicBooking(db, {
      code: winner.booking.bookingCode,
      phone: winner.booking.customerPhone!,
      now,
    });

    const availability = await getConsoleAvailability(db, {
      consoleId: console1.id,
      businessDate: testDate,
      now,
    });
    const slot6pm = availability.slots.find((s) => s.minuteOfShift === 1080);
    expect(slot6pm?.isAvailable).toBe(true);

    // Re-booking 6-7 PM now succeeds!
    const rebooked = await createBooking(db, {
      consoleId: console1.id,
      businessDate: testDate,
      startTime: start6pm,
      durationMinutes: 60,
      customerName: "Walk-in Rebook",
      source: "walk_in",
      initialStatus: "playing",
      markPaid: true,
      now,
    });
    createdBookingIds.push(rebooked.booking.id);
    expect(rebooked.booking.status).toBe("playing");
    expect(rebooked.booking.paymentStatus).toBe("paid");
    expect(rebooked.booking.cashCollected).toBe(console1.hourlyRate);
  }, 20_000);

  test("enforces max 2 active upcoming online bookings per phone number", async () => {
    const db = getDb();
    const settings = await getShopSettings(db);
    const allConsoles = await db.select().from(consoles);
    const console2 = allConsoles[1];

    const now = new Date();
    const today = getCurrentBusinessDate(
      now,
      settings.openMinute,
      settings.closeMinute,
      settings.timezone
    );
    const testDate = addDaysToDateString(today, 4);
    const spamPhone = "03008887766";

    const b1 = await createBooking(db, {
      consoleId: console2.id,
      businessDate: testDate,
      startTime: localDateTimeToUtc(testDate, 900, settings.timezone), // 3 PM
      durationMinutes: 60,
      customerName: "Spam Test",
      customerPhone: spamPhone,
      source: "online",
      now,
    });
    createdBookingIds.push(b1.booking.id);

    const b2 = await createBooking(db, {
      consoleId: console2.id,
      businessDate: testDate,
      startTime: localDateTimeToUtc(testDate, 960, settings.timezone), // 4 PM
      durationMinutes: 60,
      customerName: "Spam Test",
      customerPhone: spamPhone,
      source: "online",
      now,
    });
    createdBookingIds.push(b2.booking.id);

    // 3rd booking with same phone fails with PHONE_LIMIT_EXCEEDED
    await expect(
      createBooking(db, {
        consoleId: console2.id,
        businessDate: testDate,
        startTime: localDateTimeToUtc(testDate, 1020, settings.timezone), // 5 PM
        durationMinutes: 60,
        customerName: "Spam Test",
        customerPhone: spamPhone,
        source: "online",
        now,
      })
    ).rejects.toMatchObject({ status: 400, code: "PHONE_LIMIT_EXCEEDED" });
  }, 20_000);
});
