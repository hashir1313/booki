import { cookies, headers } from "next/headers";
import {
  createSessionToken,
  verifySessionToken,
  type AdminSessionPayload,
} from "./auth";

export const ADMIN_COOKIE_NAME = "booki_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSessionSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "ADMIN_SESSION_SECRET must be configured with at least 16 characters"
    );
  }
  return secret;
}

async function isHttpsRequest(): Promise<boolean> {
  const h = await headers();
  const forwardedProto = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedProto) {
    return forwardedProto === "https";
  }
  const origin = h.get("origin");
  if (origin) {
    return origin.startsWith("https://");
  }
  return false;
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    return verifySessionToken(token, getSessionSecret());
  } catch {
    return null;
  }
}

export async function setAdminSessionCookie(user: {
  userId: number;
  username: string;
}): Promise<void> {
  const token = createSessionToken(user, getSessionSecret(), SESSION_TTL_SECONDS);
  const [cookieStore, secure] = await Promise.all([
    cookies(),
    isHttpsRequest(),
  ]);
  cookieStore.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const [cookieStore, secure] = await Promise.all([
    cookies(),
    isHttpsRequest(),
  ]);
  cookieStore.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
}
