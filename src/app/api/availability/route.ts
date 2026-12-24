import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  getConsoleAvailability,
  getShopSettings,
} from "@/lib/booking-service";
import { handleApiError, jsonError } from "@/lib/http";
import { getCurrentBusinessDate } from "@/lib/slots";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const consoleIdParam = searchParams.get("consoleId");
    const dateParam = searchParams.get("date");

    const consoleId = Number(consoleIdParam);
    if (!consoleIdParam || !Number.isInteger(consoleId) || consoleId <= 0) {
      return jsonError("Valid consoleId is required.", 400, "INVALID_CONSOLE_ID");
    }

    const db = getDb();
    const now = new Date();
    const settings = await getShopSettings(db);
    const businessDate =
      dateParam ||
      getCurrentBusinessDate(
        now,
        settings.openMinute,
        settings.closeMinute,
        settings.timezone
      );

    const availability = await getConsoleAvailability(db, {
      consoleId,
      businessDate,
      now,
    });

    return NextResponse.json({
      console: {
        id: availability.console.id,
        name: availability.console.name,
        slug: availability.console.slug,
        description: availability.console.description,
        hourlyRate: availability.console.hourlyRate,
        isActive: availability.console.isActive,
      },
      settings: availability.settings,
      businessDate: availability.businessDate,
      todayBusinessDate: availability.todayBusinessDate,
      slots: availability.slots,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
