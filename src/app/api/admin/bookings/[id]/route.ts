import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { getAdminSession } from "@/lib/admin-session";
import { updateAdminBooking } from "@/lib/booking-service";
import { handleApiError, jsonError } from "@/lib/http";

const patchBookingSchema = z.object({
  action: z.enum([
    "check_in",
    "mark_paid",
    "complete",
    "extend",
    "no_show",
    "cancel",
  ]),
  cashCollected: z.number().int().min(0).optional(),
  markPaid: z.boolean().optional(),
  extendMinutes: z.number().int().min(30).max(240).optional(),
  endEarly: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return jsonError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchBookingSchema.parse(body);

    const db = getDb();
    const updated = await updateAdminBooking(db, {
      id,
      action: parsed.action,
      cashCollected: parsed.cashCollected,
      markPaid: parsed.markPaid,
      extendMinutes: parsed.extendMinutes,
      endEarly: parsed.endEarly,
    });

    return NextResponse.json({
      booking: {
        ...updated,
        startTime: updated.startTime.toISOString(),
        endTime: updated.endTime.toISOString(),
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
