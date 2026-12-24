import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { BookingError } from "./booking-service";

export function jsonError(
  error: string,
  status = 400,
  code?: string
): NextResponse {
  return NextResponse.json(
    code ? { error, code } : { error },
    { status }
  );
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof BookingError) {
    return jsonError(err.message, err.status, err.code);
  }
  if (err instanceof ZodError) {
    const first = err.errors[0];
    const message = first
      ? `${first.path.join(".") ? `${first.path.join(".")}: ` : ""}${first.message}`
      : "Invalid request payload";
    return jsonError(message, 400, "VALIDATION_ERROR");
  }
  console.error("[Booki API Error]", err);
  return jsonError("Something went wrong. Please try again.", 500, "INTERNAL_ERROR");
}
