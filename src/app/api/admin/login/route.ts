import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { adminUsers } from "@/db/schema";
import { verifyPassword } from "@/lib/auth";
import { setAdminSessionCookie } from "@/lib/admin-session";
import { handleApiError, jsonError } from "@/lib/http";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { username, password } = loginSchema.parse(body);

    const db = getDb();
    const rows = await db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.username, username))
      .limit(1);

    const user = rows[0];
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return jsonError(
        "Invalid username or password.",
        401,
        "INVALID_CREDENTIALS"
      );
    }

    await setAdminSessionCookie({ userId: user.id, username: user.username });
    return NextResponse.json({
      user: { id: user.id, username: user.username },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
