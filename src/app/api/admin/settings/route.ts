import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { shopSettings } from "@/db/schema";
import { getAdminSession } from "@/lib/admin-session";
import { getShopSettings } from "@/lib/booking-service";
import { handleApiError, jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return jsonError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const db = getDb();
    const settings = await getShopSettings(db);
    return NextResponse.json({ settings });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSettingsSchema = z
  .object({
    shopName: z.string().trim().min(2).max(80).optional(),
    currency: z.string().trim().min(1).max(10).optional(),
    timezone: z
      .string()
      .trim()
      .refine((tz) => {
        try {
          Intl.DateTimeFormat("en-US", { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      }, "Invalid IANA timezone")
      .optional(),
    openMinute: z.number().int().min(0).max(1410).optional(),
    closeMinute: z.number().int().min(60).max(2160).optional(),
    slotIntervalMinutes: z.union([z.literal(30), z.literal(60)]).optional(),
    gracePeriodMinutes: z.number().int().min(0).max(120).optional(),
    maxAdvanceDays: z.number().int().min(1).max(30).optional(),
  })
  .refine(
    (data) =>
      data.openMinute === undefined ||
      data.closeMinute === undefined ||
      data.closeMinute > data.openMinute,
    { message: "Closing time must be after opening time." }
  );

export async function PATCH(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return jsonError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const body = await request.json();
    const parsed = patchSettingsSchema.parse(body);

    const db = getDb();
    const current = await getShopSettings(db);

    const nextOpen = parsed.openMinute ?? current.openMinute;
    const nextClose = parsed.closeMinute ?? current.closeMinute;
    if (nextClose <= nextOpen) {
      return jsonError(
        "Closing time must be after opening time.",
        400,
        "INVALID_HOURS"
      );
    }

    const [updated] = await db
      .update(shopSettings)
      .set({
        shopName: parsed.shopName ?? current.shopName,
        currency: parsed.currency ?? current.currency,
        timezone: parsed.timezone ?? current.timezone,
        openMinute: nextOpen,
        closeMinute: nextClose,
        slotIntervalMinutes:
          parsed.slotIntervalMinutes ?? current.slotIntervalMinutes,
        gracePeriodMinutes:
          parsed.gracePeriodMinutes ?? current.gracePeriodMinutes,
        maxAdvanceDays: parsed.maxAdvanceDays ?? current.maxAdvanceDays,
      })
      .where(eq(shopSettings.id, 1))
      .returning();

    return NextResponse.json({ settings: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
