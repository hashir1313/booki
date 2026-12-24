import { NextRequest, NextResponse } from "next/server";
import { asc, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { blockedSlots } from "@/db/schema";
import { getAdminSession } from "@/lib/admin-session";
import { getShopSettings } from "@/lib/booking-service";
import { handleApiError, jsonError } from "@/lib/http";
import { localDateTimeToUtc } from "@/lib/slots";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return jsonError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const db = getDb();
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const rows = await db
      .select()
      .from(blockedSlots)
      .where(gte(blockedSlots.endTime, cutoff))
      .orderBy(asc(blockedSlots.startTime));

    return NextResponse.json({
      blocks: rows.map((r) => ({
        ...r,
        startTime: r.startTime.toISOString(),
        endTime: r.endTime.toISOString(),
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const createBlockSchema = z.object({
  consoleId: z.number().int().positive().nullable().optional(),
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startMinute: z.number().int().min(0).max(2100),
  endMinute: z.number().int().min(30).max(2160),
  reason: z.string().trim().max(140).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return jsonError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const body = await request.json();
    const parsed = createBlockSchema.parse(body);

    if (parsed.endMinute <= parsed.startMinute) {
      return jsonError(
        "End time must be after start time.",
        400,
        "INVALID_WINDOW"
      );
    }

    const db = getDb();
    const settings = await getShopSettings(db);
    const startTime = localDateTimeToUtc(
      parsed.businessDate,
      parsed.startMinute,
      settings.timezone
    );
    const endTime = localDateTimeToUtc(
      parsed.businessDate,
      parsed.endMinute,
      settings.timezone
    );

    const [created] = await db
      .insert(blockedSlots)
      .values({
        consoleId: parsed.consoleId ?? null,
        startTime,
        endTime,
        reason: parsed.reason?.trim() || "Blocked by staff",
      })
      .returning();

    return NextResponse.json(
      {
        block: {
          ...created,
          startTime: created.startTime.toISOString(),
          endTime: created.endTime.toISOString(),
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return jsonError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const { searchParams } = new URL(request.url);
    const id = Number(searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      return jsonError("Valid block id is required.", 400, "INVALID_ID");
    }

    const db = getDb();
    const deleted = await db
      .delete(blockedSlots)
      .where(eq(blockedSlots.id, id))
      .returning();

    if (deleted.length === 0) {
      return jsonError("Blocked slot not found.", 404, "NOT_FOUND");
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
