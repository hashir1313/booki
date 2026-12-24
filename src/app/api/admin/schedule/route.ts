import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, gt, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { blockedSlots, bookings, consoles } from "@/db/schema";
import { getAdminSession } from "@/lib/admin-session";
import { getShopSettings } from "@/lib/booking-service";
import { handleApiError, jsonError } from "@/lib/http";
import {
  getBusinessWindowUtc,
  getCurrentBusinessDate,
  isValidBusinessDateString,
} from "@/lib/slots";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return jsonError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const db = getDb();
    const now = new Date();
    const settings = await getShopSettings(db);
    const todayBusinessDate = getCurrentBusinessDate(
      now,
      settings.openMinute,
      settings.closeMinute,
      settings.timezone
    );

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date") || todayBusinessDate;
    if (!isValidBusinessDateString(dateParam)) {
      return jsonError("Invalid date format.", 400, "INVALID_DATE");
    }

    const { windowStart, windowEnd } = getBusinessWindowUtc(
      dateParam,
      settings.openMinute,
      settings.closeMinute,
      settings.timezone
    );

    const [allConsoles, dayBookings, dayBlocks] = await Promise.all([
      db
        .select()
        .from(consoles)
        .orderBy(asc(consoles.sortOrder), asc(consoles.id)),
      db
        .select()
        .from(bookings)
        .where(eq(bookings.businessDate, dateParam))
        .orderBy(asc(bookings.startTime)),
      db
        .select()
        .from(blockedSlots)
        .where(
          and(
            lt(blockedSlots.startTime, windowEnd),
            gt(blockedSlots.endTime, windowStart)
          )
        )
        .orderBy(asc(blockedSlots.startTime)),
    ]);

    let cashCollected = 0;
    let expectedUnpaid = 0;
    let totalSessions = 0;
    let activeNow = 0;
    let totalHours = 0;

    const byConsoleMap = new Map<
      number,
      {
        consoleId: number;
        consoleName: string;
        sessions: number;
        hours: number;
        cashCollected: number;
      }
    >();

    for (const c of allConsoles) {
      byConsoleMap.set(c.id, {
        consoleId: c.id,
        consoleName: c.name,
        sessions: 0,
        hours: 0,
        cashCollected: 0,
      });
    }

    for (const b of dayBookings) {
      cashCollected += b.cashCollected;

      if (b.status === "booked" || b.status === "playing") {
        if (b.paymentStatus === "unpaid") {
          expectedUnpaid += Math.max(0, b.totalPrice - b.cashCollected);
        }
      }

      if (b.status === "playing") {
        activeNow += 1;
      }

      if (
        b.status === "booked" ||
        b.status === "playing" ||
        b.status === "completed"
      ) {
        totalSessions += 1;
        const hrs =
          (b.endTime.getTime() - b.startTime.getTime()) / (60 * 60 * 1000);
        totalHours += hrs;
        const entry = byConsoleMap.get(b.consoleId);
        if (entry) {
          entry.sessions += 1;
          entry.hours = Math.round((entry.hours + hrs) * 10) / 10;
          entry.cashCollected += b.cashCollected;
        }
      }
    }

    return NextResponse.json({
      settings,
      todayBusinessDate,
      businessDate: dateParam,
      windowStart: windowStart.toISOString(),
      windowEnd: windowEnd.toISOString(),
      consoles: allConsoles,
      bookings: dayBookings.map((b) => ({
        ...b,
        startTime: b.startTime.toISOString(),
        endTime: b.endTime.toISOString(),
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      })),
      blockedSlots: dayBlocks.map((bl) => ({
        ...bl,
        startTime: bl.startTime.toISOString(),
        endTime: bl.endTime.toISOString(),
        createdAt: bl.createdAt.toISOString(),
      })),
      kpis: {
        cashCollected,
        expectedUnpaid,
        totalSessions,
        activeNow,
        totalHours: Math.round(totalHours * 10) / 10,
        byConsole: Array.from(byConsoleMap.values()),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
