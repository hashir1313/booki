import { and, asc, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import {
  bookings,
  blockedSlots,
  consoles,
  shopSettings,
  type BookingRow,
  type ConsoleRow,
  type ShopSettingsRow,
} from "@/db/schema";
import type { Database } from "@/db";
import {
  calculatePrice,
  formatTimeInZone,
  generateBookingCode,
  isValidPhone,
  normalizePhone,
} from "./format";
import {
  addDaysToDateString,
  findNextAvailableSlot,
  generateSlots,
  getBusinessWindowUtc,
  getCurrentBusinessDate,
  intervalsOverlap,
  isValidBusinessDateString,
  type AvailableSlot,
} from "./slots";

const ACTIVE_STATUSES = ["booked", "playing", "completed"] as const;
const MAX_ACTIVE_ONLINE_PER_PHONE = Number(
  process.env.MAX_ACTIVE_BOOKINGS_PER_PHONE || "2"
);

export class BookingError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status = 400) {
    super(message);
    this.name = "BookingError";
    this.code = code;
    this.status = status;
  }
}

export const DEFAULT_SHOP_SETTINGS: ShopSettingsRow = {
  id: 1,
  shopName: process.env.NEXT_PUBLIC_SHOP_NAME || "Booki Gaming Zone",
  currency: process.env.NEXT_PUBLIC_CURRENCY || "Rs.",
  timezone: process.env.NEXT_PUBLIC_SHOP_TIMEZONE || "Asia/Karachi",
  openMinute: 720,
  closeMinute: 1560,
  slotIntervalMinutes: 60,
  gracePeriodMinutes: 15,
  maxAdvanceDays: 7,
};

export async function getShopSettings(db: Database): Promise<ShopSettingsRow> {
  const rows = await db
    .select()
    .from(shopSettings)
    .where(eq(shopSettings.id, 1))
    .limit(1);
  return rows[0] ?? DEFAULT_SHOP_SETTINGS;
}

function getPgErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  if (typeof e.code === "string") return e.code;
  if (e.cause && typeof e.cause.code === "string") return e.cause.code;
  return undefined;
}

function getPgConstraintName(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { constraint?: unknown; cause?: { constraint?: unknown } };
  if (typeof e.constraint === "string") return e.constraint;
  if (e.cause && typeof e.cause.constraint === "string")
    return e.cause.constraint;
  return undefined;
}

export interface PublicConsoleSummary {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  hourlyRate: number;
  isActive: boolean;
  sortOrder: number;
  isFreeNow: boolean;
  nextAvailableLabel: string | null;
  nextAvailableDate: string | null;
  nextAvailableStartTime: string | null;
}

export async function listPublicConsolesWithNextSlot(
  db: Database,
  now = new Date()
): Promise<{
  settings: ShopSettingsRow;
  todayBusinessDate: string;
  consoles: PublicConsoleSummary[];
}> {
  const [settings, allConsoles] = await Promise.all([
    getShopSettings(db),
    db
      .select()
      .from(consoles)
      .orderBy(asc(consoles.sortOrder), asc(consoles.id)),
  ]);

  const todayBusinessDate = getCurrentBusinessDate(
    now,
    settings.openMinute,
    settings.closeMinute,
    settings.timezone
  );
  const tomorrowBusinessDate = addDaysToDateString(todayBusinessDate, 1);

  const todayWindow = getBusinessWindowUtc(
    todayBusinessDate,
    settings.openMinute,
    settings.closeMinute,
    settings.timezone
  );
  const tomorrowWindow = getBusinessWindowUtc(
    tomorrowBusinessDate,
    settings.openMinute,
    settings.closeMinute,
    settings.timezone
  );

  const [activeBookings, blocks] = await Promise.all([
    db
      .select({
        consoleId: bookings.consoleId,
        startTime: bookings.startTime,
        endTime: bookings.endTime,
      })
      .from(bookings)
      .where(
        and(
          inArray(bookings.status, [...ACTIVE_STATUSES]),
          lt(bookings.startTime, tomorrowWindow.windowEnd),
          gt(bookings.endTime, todayWindow.windowStart)
        )
      ),
    db
      .select({
        consoleId: blockedSlots.consoleId,
        startTime: blockedSlots.startTime,
        endTime: blockedSlots.endTime,
      })
      .from(blockedSlots)
      .where(
        and(
          lt(blockedSlots.startTime, tomorrowWindow.windowEnd),
          gt(blockedSlots.endTime, todayWindow.windowStart)
        )
      ),
  ]);

  const summaries: PublicConsoleSummary[] = allConsoles.map((c) => {
    if (!c.isActive) {
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        hourlyRate: c.hourlyRate,
        isActive: false,
        sortOrder: c.sortOrder,
        isFreeNow: false,
        nextAvailableLabel: null,
        nextAvailableDate: null,
        nextAvailableStartTime: null,
      };
    }

    const consoleBookings = activeBookings.filter((b) => b.consoleId === c.id);
    const consoleBlocks = blocks.filter(
      (b) => b.consoleId === null || b.consoleId === c.id
    );

    const todaySlots = generateSlots({
      businessDate: todayBusinessDate,
      openMinute: settings.openMinute,
      closeMinute: settings.closeMinute,
      slotIntervalMinutes: settings.slotIntervalMinutes,
      timezone: settings.timezone,
      now,
      activeBookings: consoleBookings,
      blockedSlots: consoleBlocks,
    });

    const isShopOpenNow =
      now.getTime() >= todayWindow.windowStart.getTime() &&
      now.getTime() < todayWindow.windowEnd.getTime();

    const occupiedRightNow =
      consoleBookings.some((b) =>
        intervalsOverlap(now, new Date(now.getTime() + 60_000), b.startTime, b.endTime)
      ) ||
      consoleBlocks.some((b) =>
        intervalsOverlap(now, new Date(now.getTime() + 60_000), b.startTime, b.endTime)
      );

    const nextToday = findNextAvailableSlot(todaySlots);
    if (nextToday) {
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        hourlyRate: c.hourlyRate,
        isActive: true,
        sortOrder: c.sortOrder,
        isFreeNow: isShopOpenNow && !occupiedRightNow,
        nextAvailableLabel: `Today ${nextToday.label}`,
        nextAvailableDate: todayBusinessDate,
        nextAvailableStartTime: nextToday.startTime,
      };
    }

    const tomorrowSlots = generateSlots({
      businessDate: tomorrowBusinessDate,
      openMinute: settings.openMinute,
      closeMinute: settings.closeMinute,
      slotIntervalMinutes: settings.slotIntervalMinutes,
      timezone: settings.timezone,
      now,
      activeBookings: consoleBookings,
      blockedSlots: consoleBlocks,
    });
    const nextTomorrow = findNextAvailableSlot(tomorrowSlots);

    return {
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      hourlyRate: c.hourlyRate,
      isActive: true,
      sortOrder: c.sortOrder,
      isFreeNow: false,
      nextAvailableLabel: nextTomorrow ? `Tomorrow ${nextTomorrow.label}` : null,
      nextAvailableDate: nextTomorrow ? tomorrowBusinessDate : null,
      nextAvailableStartTime: nextTomorrow ? nextTomorrow.startTime : null,
    };
  });

  return { settings, todayBusinessDate, consoles: summaries };
}

export async function getConsoleAvailability(
  db: Database,
  params: {
    consoleId: number;
    businessDate: string;
    now?: Date;
    allowCurrentInProgressSlot?: boolean;
    includeInactive?: boolean;
  }
): Promise<{
  console: ConsoleRow;
  settings: ShopSettingsRow;
  businessDate: string;
  todayBusinessDate: string;
  slots: AvailableSlot[];
}> {
  const {
    consoleId,
    businessDate,
    now = new Date(),
    allowCurrentInProgressSlot = false,
    includeInactive = false,
  } = params;

  if (!isValidBusinessDateString(businessDate)) {
    throw new BookingError(
      "Invalid date format. Use YYYY-MM-DD.",
      "INVALID_DATE",
      400
    );
  }

  const [settings, consoleRows] = await Promise.all([
    getShopSettings(db),
    db.select().from(consoles).where(eq(consoles.id, consoleId)).limit(1),
  ]);

  const consoleRow = consoleRows[0];
  if (!consoleRow) {
    throw new BookingError("Console not found.", "CONSOLE_NOT_FOUND", 404);
  }
  if (!includeInactive && !consoleRow.isActive) {
    throw new BookingError(
      "This console is currently unavailable for booking.",
      "CONSOLE_INACTIVE",
      400
    );
  }

  const todayBusinessDate = getCurrentBusinessDate(
    now,
    settings.openMinute,
    settings.closeMinute,
    settings.timezone
  );
  const { windowStart, windowEnd } = getBusinessWindowUtc(
    businessDate,
    settings.openMinute,
    settings.closeMinute,
    settings.timezone
  );

  const [activeBookings, blocks] = await Promise.all([
    db
      .select({
        startTime: bookings.startTime,
        endTime: bookings.endTime,
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.consoleId, consoleId),
          inArray(bookings.status, [...ACTIVE_STATUSES]),
          lt(bookings.startTime, windowEnd),
          gt(bookings.endTime, windowStart)
        )
      ),
    db
      .select({
        startTime: blockedSlots.startTime,
        endTime: blockedSlots.endTime,
      })
      .from(blockedSlots)
      .where(
        and(
          or(eq(blockedSlots.consoleId, consoleId), isNull(blockedSlots.consoleId)),
          lt(blockedSlots.startTime, windowEnd),
          gt(blockedSlots.endTime, windowStart)
        )
      ),
  ]);

  const slots = generateSlots({
    businessDate,
    openMinute: settings.openMinute,
    closeMinute: settings.closeMinute,
    slotIntervalMinutes: settings.slotIntervalMinutes,
    timezone: settings.timezone,
    now,
    activeBookings,
    blockedSlots: blocks,
    allowCurrentInProgressSlot,
  });

  return {
    console: consoleRow,
    settings,
    businessDate,
    todayBusinessDate,
    slots,
  };
}

export interface CreateBookingInput {
  consoleId: number;
  businessDate: string;
  startTime: Date;
  durationMinutes: number;
  customerName?: string;
  customerPhone?: string | null;
  notes?: string | null;
  source: "online" | "walk_in";
  initialStatus?: "booked" | "playing";
  markPaid?: boolean;
  cashCollected?: number;
  now?: Date;
}

export async function createBooking(
  db: Database,
  input: CreateBookingInput
): Promise<{ booking: BookingRow; console: ConsoleRow; settings: ShopSettingsRow }> {
  const now = input.now ?? new Date();

  if (!isValidBusinessDateString(input.businessDate)) {
    throw new BookingError("Invalid booking date.", "INVALID_DATE", 400);
  }
  if (Number.isNaN(input.startTime.getTime())) {
    throw new BookingError("Invalid start time.", "INVALID_START_TIME", 400);
  }
  if (
    !Number.isInteger(input.durationMinutes) ||
    input.durationMinutes < 30 ||
    input.durationMinutes > (input.source === "online" ? 240 : 480)
  ) {
    throw new BookingError(
      "Please select a valid session duration.",
      "INVALID_DURATION",
      400
    );
  }

  const normalizedPhone = input.customerPhone
    ? normalizePhone(input.customerPhone)
    : null;

  if (input.source === "online") {
    if (!input.customerName || input.customerName.trim().length < 2) {
      throw new BookingError(
        "Please enter your name (at least 2 characters).",
        "INVALID_NAME",
        400
      );
    }
    if (!normalizedPhone || !isValidPhone(normalizedPhone)) {
      throw new BookingError(
        "Please enter a valid phone number (7–15 digits).",
        "INVALID_PHONE",
        400
      );
    }
  } else if (normalizedPhone && !isValidPhone(normalizedPhone)) {
    throw new BookingError(
      "Phone number must contain 7–15 digits.",
      "INVALID_PHONE",
      400
    );
  }

  const customerName =
    input.customerName && input.customerName.trim().length > 0
      ? input.customerName.trim()
      : "Walk-in";

  const endTime = new Date(
    input.startTime.getTime() + input.durationMinutes * 60_000
  );

  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.transaction(async (tx) => {
        const [settingsRows, consoleRows] = await Promise.all([
          tx
            .select()
            .from(shopSettings)
            .where(eq(shopSettings.id, 1))
            .limit(1),
          tx
            .select()
            .from(consoles)
            .where(eq(consoles.id, input.consoleId))
            .limit(1),
        ]);

        const settings = settingsRows[0] ?? DEFAULT_SHOP_SETTINGS;
        const consoleRow = consoleRows[0];

        if (!consoleRow) {
          throw new BookingError(
            "Console not found.",
            "CONSOLE_NOT_FOUND",
            404
          );
        }
        if (input.source === "online" && !consoleRow.isActive) {
          throw new BookingError(
            "This console is currently unavailable.",
            "CONSOLE_INACTIVE",
            400
          );
        }

        const todayBusinessDate = getCurrentBusinessDate(
          now,
          settings.openMinute,
          settings.closeMinute,
          settings.timezone
        );
        const maxDate = addDaysToDateString(
          todayBusinessDate,
          Math.max(1, settings.maxAdvanceDays) - 1
        );

        if (input.source === "online") {
          if (
            input.businessDate < todayBusinessDate ||
            input.businessDate > maxDate
          ) {
            throw new BookingError(
              `Bookings can be made from today up to ${settings.maxAdvanceDays} days ahead.`,
              "DATE_OUT_OF_RANGE",
              400
            );
          }
          if (input.startTime.getTime() <= now.getTime()) {
            throw new BookingError(
              "This time slot has already passed. Please choose an upcoming slot.",
              "SLOT_IN_PAST",
              400
            );
          }
        }

        const { windowStart, windowEnd } = getBusinessWindowUtc(
          input.businessDate,
          settings.openMinute,
          settings.closeMinute,
          settings.timezone
        );

        if (
          input.startTime.getTime() < windowStart.getTime() ||
          endTime.getTime() > windowEnd.getTime()
        ) {
          throw new BookingError(
            "Selected time is outside shop operating hours.",
            "OUTSIDE_SHOP_HOURS",
            400
          );
        }

        // Check maintenance / event blocks
        const overlappingBlocks = await tx
          .select({ id: blockedSlots.id, reason: blockedSlots.reason })
          .from(blockedSlots)
          .where(
            and(
              or(
                eq(blockedSlots.consoleId, input.consoleId),
                isNull(blockedSlots.consoleId)
              ),
              lt(blockedSlots.startTime, endTime),
              gt(blockedSlots.endTime, input.startTime)
            )
          )
          .limit(1);

        if (overlappingBlocks.length > 0) {
          throw new BookingError(
            overlappingBlocks[0].reason
              ? `Slot unavailable: ${overlappingBlocks[0].reason}`
              : "That time is blocked for maintenance or a private event.",
            "SLOT_BLOCKED",
            409
          );
        }

        // Enforce active booking cap per phone for online bookings
        if (input.source === "online" && normalizedPhone) {
          const [{ count }] = await tx
            .select({ count: sql<number>`count(*)::int` })
            .from(bookings)
            .where(
              and(
                eq(bookings.customerPhone, normalizedPhone),
                eq(bookings.source, "online"),
                inArray(bookings.status, ["booked", "playing"]),
                gt(bookings.endTime, now)
              )
            );

          if (count >= MAX_ACTIVE_ONLINE_PER_PHONE) {
            throw new BookingError(
              `You already have ${MAX_ACTIVE_ONLINE_PER_PHONE} active bookings with this phone number. Cancel an existing booking first.`,
              "PHONE_LIMIT_EXCEEDED",
              400
            );
          }
        }

        const hourlyRateSnapshot = consoleRow.hourlyRate;
        const totalPrice = calculatePrice(
          hourlyRateSnapshot,
          input.durationMinutes
        );
        const status =
          input.source === "walk_in" && input.initialStatus === "playing"
            ? "playing"
            : "booked";
        const paymentStatus =
          input.source === "walk_in" && input.markPaid ? "paid" : "unpaid";
        const cashCollected =
          paymentStatus === "paid"
            ? Math.max(0, input.cashCollected ?? totalPrice)
            : 0;

        const bookingCode = generateBookingCode();
        const [inserted] = await tx
          .insert(bookings)
          .values({
            bookingCode,
            consoleId: input.consoleId,
            businessDate: input.businessDate,
            startTime: input.startTime,
            endTime,
            customerName,
            customerPhone: normalizedPhone,
            notes: input.notes?.trim() || null,
            source: input.source,
            status,
            hourlyRateSnapshot,
            totalPrice,
            paymentStatus,
            cashCollected,
            updatedAt: now,
          })
          .returning();

        return { booking: inserted, console: consoleRow, settings };
      });
    } catch (err) {
      lastError = err;
      const pgCode = getPgErrorCode(err);
      if (pgCode === "23P01") {
        throw new BookingError(
          "That slot was just taken. Please pick another time.",
          "SLOT_CONFLICT",
          409
        );
      }
      if (
        pgCode === "23505" &&
        getPgConstraintName(err)?.includes("booking_code")
      ) {
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

export async function lookupPublicBooking(
  db: Database,
  params: { code: string; phone: string }
) {
  const cleanCode = params.code.trim().toUpperCase();
  const normalizedPhone = normalizePhone(params.phone);

  if (!cleanCode || !isValidPhone(normalizedPhone)) {
    throw new BookingError(
      "Enter both your booking code and phone number.",
      "INVALID_LOOKUP",
      400
    );
  }

  const [settings, rows] = await Promise.all([
    getShopSettings(db),
    db
      .select({
        booking: bookings,
        console: consoles,
      })
      .from(bookings)
      .innerJoin(consoles, eq(bookings.consoleId, consoles.id))
      .where(
        and(
          eq(bookings.bookingCode, cleanCode),
          eq(bookings.customerPhone, normalizedPhone)
        )
      )
      .limit(1),
  ]);

  if (rows.length === 0) {
    throw new BookingError(
      "No booking found matching that code and phone number.",
      "BOOKING_NOT_FOUND",
      404
    );
  }

  const { booking, console: consoleRow } = rows[0];
  return {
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
      cashCollected: booking.cashCollected,
      createdAt: booking.createdAt.toISOString(),
    },
    settings: {
      shopName: settings.shopName,
      currency: settings.currency,
      timezone: settings.timezone,
      gracePeriodMinutes: settings.gracePeriodMinutes,
    },
  };
}

export async function cancelPublicBooking(
  db: Database,
  params: { code: string; phone: string; now?: Date }
) {
  const now = params.now ?? new Date();
  const cleanCode = params.code.trim().toUpperCase();
  const normalizedPhone = normalizePhone(params.phone);

  if (!cleanCode || !isValidPhone(normalizedPhone)) {
    throw new BookingError(
      "Booking code and matching phone number are required.",
      "INVALID_LOOKUP",
      400
    );
  }

  const rows = await db
    .select()
    .from(bookings)
    .where(
      and(
        eq(bookings.bookingCode, cleanCode),
        eq(bookings.customerPhone, normalizedPhone)
      )
    )
    .limit(1);

  const booking = rows[0];
  if (!booking) {
    throw new BookingError(
      "No booking found matching that code and phone number.",
      "BOOKING_NOT_FOUND",
      404
    );
  }

  if (booking.status !== "booked") {
    throw new BookingError(
      `This booking cannot be cancelled because it is already ${booking.status.replace("_", " ")}.`,
      "CANNOT_CANCEL_STATUS",
      400
    );
  }

  if (booking.startTime.getTime() <= now.getTime()) {
    throw new BookingError(
      "This session has already started. Please contact the counter to cancel.",
      "SESSION_STARTED",
      400
    );
  }

  const [updated] = await db
    .update(bookings)
    .set({ status: "cancelled", updatedAt: now })
    .where(eq(bookings.id, booking.id))
    .returning();

  return updated;
}

export type AdminBookingAction =
  | "check_in"
  | "mark_paid"
  | "complete"
  | "extend"
  | "no_show"
  | "cancel";

export async function updateAdminBooking(
  db: Database,
  params: {
    id: string;
    action: AdminBookingAction;
    cashCollected?: number;
    markPaid?: boolean;
    extendMinutes?: number;
    endEarly?: boolean;
    now?: Date;
  }
): Promise<BookingRow> {
  const now = params.now ?? new Date();

  return db.transaction(async (tx) => {
    const [settingsRows, bookingRows] = await Promise.all([
      tx.select().from(shopSettings).where(eq(shopSettings.id, 1)).limit(1),
      tx.select().from(bookings).where(eq(bookings.id, params.id)).limit(1),
    ]);

    const settings = settingsRows[0] ?? DEFAULT_SHOP_SETTINGS;
    const booking = bookingRows[0];

    if (!booking) {
      throw new BookingError("Booking not found.", "BOOKING_NOT_FOUND", 404);
    }

    switch (params.action) {
      case "check_in": {
        if (booking.status !== "booked") {
          throw new BookingError(
            "Only booked sessions can be checked in.",
            "INVALID_TRANSITION",
            400
          );
        }
        const paid = params.markPaid ?? booking.paymentStatus === "paid";
        const cash = paid
          ? Math.max(0, params.cashCollected ?? (booking.cashCollected || booking.totalPrice))
          : booking.cashCollected;
        const [updated] = await tx
          .update(bookings)
          .set({
            status: "playing",
            paymentStatus: paid ? "paid" : "unpaid",
            cashCollected: cash,
            updatedAt: now,
          })
          .where(eq(bookings.id, booking.id))
          .returning();
        return updated;
      }

      case "mark_paid": {
        if (booking.status === "cancelled" || booking.status === "no_show") {
          throw new BookingError(
            "Cannot mark a cancelled or no-show booking as paid.",
            "INVALID_TRANSITION",
            400
          );
        }
        const cash = Math.max(0, params.cashCollected ?? booking.totalPrice);
        const [updated] = await tx
          .update(bookings)
          .set({
            paymentStatus: "paid",
            cashCollected: cash,
            updatedAt: now,
          })
          .where(eq(bookings.id, booking.id))
          .returning();
        return updated;
      }

      case "complete": {
        if (booking.status !== "booked" && booking.status !== "playing") {
          throw new BookingError(
            "Only booked or playing sessions can be completed.",
            "INVALID_TRANSITION",
            400
          );
        }
        const shouldMarkPaid = params.markPaid ?? true;
        const cash = shouldMarkPaid
          ? Math.max(0, params.cashCollected ?? (booking.cashCollected || booking.totalPrice))
          : booking.cashCollected;

        const nextEndTime =
          params.endEarly &&
          now.getTime() > booking.startTime.getTime() &&
          now.getTime() < booking.endTime.getTime()
            ? now
            : booking.endTime;

        const [updated] = await tx
          .update(bookings)
          .set({
            status: "completed",
            endTime: nextEndTime,
            paymentStatus: shouldMarkPaid ? "paid" : booking.paymentStatus,
            cashCollected: cash,
            updatedAt: now,
          })
          .where(eq(bookings.id, booking.id))
          .returning();
        return updated;
      }

      case "extend": {
        if (booking.status !== "booked" && booking.status !== "playing") {
          throw new BookingError(
            "Only active bookings can be extended.",
            "INVALID_TRANSITION",
            400
          );
        }
        const addMins = params.extendMinutes ?? 60;
        const newEndTime = new Date(booking.endTime.getTime() + addMins * 60_000);
        const { windowEnd } = getBusinessWindowUtc(
          booking.businessDate,
          settings.openMinute,
          settings.closeMinute,
          settings.timezone
        );

        if (newEndTime.getTime() > windowEnd.getTime()) {
          throw new BookingError(
            "Cannot extend past shop closing time.",
            "OUTSIDE_SHOP_HOURS",
            400
          );
        }

        // Check blocked slots in the extension window
        const blocks = await tx
          .select({ id: blockedSlots.id, reason: blockedSlots.reason })
          .from(blockedSlots)
          .where(
            and(
              or(
                eq(blockedSlots.consoleId, booking.consoleId),
                isNull(blockedSlots.consoleId)
              ),
              lt(blockedSlots.startTime, newEndTime),
              gt(blockedSlots.endTime, booking.endTime)
            )
          )
          .limit(1);

        if (blocks.length > 0) {
          throw new BookingError(
            blocks[0].reason
              ? `Next slot is blocked: ${blocks[0].reason}`
              : "Next slot is blocked for maintenance.",
            "SLOT_BLOCKED",
            409
          );
        }

        // Check if another active booking starts inside the extension window
        const conflicting = await tx
          .select({
            id: bookings.id,
            customerName: bookings.customerName,
            bookingCode: bookings.bookingCode,
            startTime: bookings.startTime,
          })
          .from(bookings)
          .where(
            and(
              eq(bookings.consoleId, booking.consoleId),
              inArray(bookings.status, [...ACTIVE_STATUSES]),
              lt(bookings.startTime, newEndTime),
              gt(bookings.endTime, booking.endTime)
            )
          )
          .limit(1);

        if (conflicting.length > 0 && conflicting[0].id !== booking.id) {
          const conflict = conflicting[0];
          throw new BookingError(
            `Cannot extend: ${conflict.customerName} (${conflict.bookingCode}) starts at ${formatTimeInZone(conflict.startTime, settings.timezone)}.`,
            "SLOT_CONFLICT",
            409
          );
        }

        const totalDurationMinutes = Math.round(
          (newEndTime.getTime() - booking.startTime.getTime()) / 60_000
        );
        const newTotalPrice = calculatePrice(
          booking.hourlyRateSnapshot,
          totalDurationMinutes
        );

        try {
          const [updated] = await tx
            .update(bookings)
            .set({
              endTime: newEndTime,
              totalPrice: newTotalPrice,
              // If already paid for original hours, mark unpaid so staff collects the extra hour
              paymentStatus:
                booking.cashCollected >= newTotalPrice ? "paid" : "unpaid",
              updatedAt: now,
            })
            .where(eq(bookings.id, booking.id))
            .returning();
          return updated;
        } catch (err) {
          if (getPgErrorCode(err) === "23P01") {
            throw new BookingError(
              "Cannot extend: the next slot on this console is already booked.",
              "SLOT_CONFLICT",
              409
            );
          }
          throw err;
        }
      }

      case "no_show": {
        if (booking.status !== "booked") {
          throw new BookingError(
            "Only upcoming booked sessions can be marked as no-show.",
            "INVALID_TRANSITION",
            400
          );
        }
        const [updated] = await tx
          .update(bookings)
          .set({
            status: "no_show",
            updatedAt: now,
          })
          .where(eq(bookings.id, booking.id))
          .returning();
        return updated;
      }

      case "cancel": {
        if (booking.status !== "booked" && booking.status !== "playing") {
          throw new BookingError(
            "This booking is already finished or cancelled.",
            "INVALID_TRANSITION",
            400
          );
        }
        const [updated] = await tx
          .update(bookings)
          .set({
            status: "cancelled",
            updatedAt: now,
          })
          .where(eq(bookings.id, booking.id))
          .returning();
        return updated;
      }
    }
  });
}
