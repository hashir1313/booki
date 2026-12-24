import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { createBooking } from "@/lib/booking-service";
import { handleApiError } from "@/lib/http";

const createPublicBookingSchema = z.object({
  consoleId: z.number().int().positive(),
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().datetime(),
  durationMinutes: z.number().int().min(30).max(240),
  customerName: z.string().trim().min(2, "Please enter your name").max(80),
  customerPhone: z.string().trim().min(7, "Please enter a valid phone number").max(25),
  notes: z.string().trim().max(240).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createPublicBookingSchema.parse(body);

    const db = getDb();
    const { booking, console: consoleRow, settings } = await createBooking(db, {
      consoleId: parsed.consoleId,
      businessDate: parsed.businessDate,
      startTime: new Date(parsed.startTime),
      durationMinutes: parsed.durationMinutes,
      customerName: parsed.customerName,
      customerPhone: parsed.customerPhone,
      notes: parsed.notes ?? null,
      source: "online",
    });

    return NextResponse.json(
      {
        booking: {
          bookingCode: booking.bookingCode,
          consoleId: booking.consoleId,
          consoleName: consoleRow.name,
          businessDate: booking.businessDate,
          startTime: booking.startTime.toISOString(),
          endTime: booking.endTime.toISOString(),
          customerName: booking.customerName,
          notes: booking.notes,
          status: booking.status,
          hourlyRateSnapshot: booking.hourlyRateSnapshot,
          totalPrice: booking.totalPrice,
          paymentStatus: booking.paymentStatus,
        },
        settings: {
          shopName: settings.shopName,
          currency: settings.currency,
          timezone: settings.timezone,
          gracePeriodMinutes: settings.gracePeriodMinutes,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
