import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { consoles } from "@/db/schema";
import { getAdminSession } from "@/lib/admin-session";
import { handleApiError, jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return jsonError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const db = getDb();
    const rows = await db
      .select()
      .from(consoles)
      .orderBy(asc(consoles.sortOrder), asc(consoles.id));

    return NextResponse.json({ consoles: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

const updateConsoleSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(240).optional().nullable(),
  hourlyRate: z.number().int().min(0).max(1_000_000).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(100).optional(),
});

export async function PATCH(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return jsonError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const body = await request.json();
    const parsed = updateConsoleSchema.parse(body);

    const db = getDb();
    const updateData: Partial<typeof consoles.$inferInsert> = {};
    if (parsed.name !== undefined) updateData.name = parsed.name;
    if (parsed.description !== undefined)
      updateData.description = parsed.description;
    if (parsed.hourlyRate !== undefined)
      updateData.hourlyRate = parsed.hourlyRate;
    if (parsed.isActive !== undefined) updateData.isActive = parsed.isActive;
    if (parsed.sortOrder !== undefined) updateData.sortOrder = parsed.sortOrder;

    const [updated] = await db
      .update(consoles)
      .set(updateData)
      .where(eq(consoles.id, parsed.id))
      .returning();

    if (!updated) {
      return jsonError("Console not found.", 404, "CONSOLE_NOT_FOUND");
    }

    return NextResponse.json({ console: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

const createConsoleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional().nullable(),
  hourlyRate: z.number().int().min(0).max(1_000_000),
  sortOrder: z.number().int().min(0).max(100).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return jsonError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const body = await request.json();
    const parsed = createConsoleSchema.parse(body);
    const slugBase = parsed.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const slug = `${slugBase || "station"}-${Math.floor(100 + Math.random() * 900)}`;

    const db = getDb();
    const [created] = await db
      .insert(consoles)
      .values({
        name: parsed.name,
        slug,
        description: parsed.description ?? null,
        hourlyRate: parsed.hourlyRate,
        isActive: true,
        sortOrder: parsed.sortOrder ?? 10,
      })
      .returning();

    return NextResponse.json({ console: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
