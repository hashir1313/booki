import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import {
  cancelPublicBooking,
  lookupPublicBooking,
} from "@/lib/booking-service";
import { handleApiError, jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const { searchParams } = new URL(request.url);
    const phone =
      searchParams.get("phone") || request.headers.get("x-booking-phone") || "";

    if (!phone.trim()) {
      return jsonError(
        "Phone number is required to view this booking.",
        400,
        "PHONE_REQUIRED"
      );
    }

    const db = getDb();
    const result = await lookupPublicBooking(db, { code, phone });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

const cancelSchema = z.object({
  phone: z.string().trim().min(7),
  action: z.literal("cancel").default("cancel"),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = await request.json();
    const parsed = cancelSchema.parse(body);

    const db = getDb();
    const updated = await cancelPublicBooking(db, {
      code,
      phone: parsed.phone,
    });

    return NextResponse.json({
      booking: {
        bookingCode: updated.bookingCode,
        status: updated.status,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
