import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { getAdminSession } from "@/lib/admin-session";
import { createBooking } from "@/lib/booking-service";
import { handleApiError, jsonError } from "@/lib/http";

const createWalkInSchema = z.object({
  consoleId: z.number().int().positive(),
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().datetime(),
  durationMinutes: z.number().int().min(30).max(480),
  customerName: z.string().trim().max(80).optional(),
  customerPhone: z.string().trim().max(25).optional().nullable(),
  notes: z.string().trim().max(240).optional().nullable(),
  initialStatus: z.enum(["booked", "playing"]).optional(),
  markPaid: z.boolean().optional(),
  cashCollected: z.number().int().min(0).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return jsonError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const body = await request.json();
    const parsed = createWalkInSchema.parse(body);

    const db = getDb();
    const { booking, console: consoleRow } = await createBooking(db, {
      consoleId: parsed.consoleId,
      businessDate: parsed.businessDate,
      startTime: new Date(parsed.startTime),
      durationMinutes: parsed.durationMinutes,
      customerName: parsed.customerName,
      customerPhone: parsed.customerPhone || null,
      notes: parsed.notes || null,
      source: "walk_in",
      initialStatus: parsed.initialStatus ?? "playing",
      markPaid: parsed.markPaid ?? false,
      cashCollected: parsed.cashCollected,
    });

    return NextResponse.json(
      {
        booking: {
          ...booking,
          consoleName: consoleRow.name,
          startTime: booking.startTime.toISOString(),
          endTime: booking.endTime.toISOString(),
          createdAt: booking.createdAt.toISOString(),
          updatedAt: booking.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
