import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { listPublicConsolesWithNextSlot } from "@/lib/booking-service";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const data = await listPublicConsolesWithNextSlot(db);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
