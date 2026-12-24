import {
  pgTable,
  pgEnum,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  uuid,
  date,
  index,
} from "drizzle-orm/pg-core";

export const bookingSourceEnum = pgEnum("booking_source", ["online", "walk_in"]);
export const bookingStatusEnum = pgEnum("booking_status", [
  "booked",
  "playing",
  "completed",
  "cancelled",
  "no_show",
]);
export const paymentStatusEnum = pgEnum("payment_status", ["unpaid", "paid"]);

export const consoles = pgTable("consoles", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  hourlyRate: integer("hourly_rate").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bookingCode: text("booking_code").notNull().unique(),
    consoleId: integer("console_id")
      .notNull()
      .references(() => consoles.id, { onDelete: "restrict" }),
    businessDate: date("business_date").notNull(),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    endTime: timestamp("end_time", { withTimezone: true }).notNull(),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone"),
    notes: text("notes"),
    source: bookingSourceEnum("source").notNull(),
    status: bookingStatusEnum("status").notNull().default("booked"),
    hourlyRateSnapshot: integer("hourly_rate_snapshot").notNull(),
    totalPrice: integer("total_price").notNull(),
    paymentStatus: paymentStatusEnum("payment_status")
      .notNull()
      .default("unpaid"),
    cashCollected: integer("cash_collected").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("bookings_console_business_date_idx").on(
      table.consoleId,
      table.businessDate
    ),
    index("bookings_business_date_idx").on(table.businessDate),
    index("bookings_phone_status_idx").on(table.customerPhone, table.status),
  ]
);

export const blockedSlots = pgTable(
  "blocked_slots",
  {
    id: serial("id").primaryKey(),
    consoleId: integer("console_id").references(() => consoles.id, {
      onDelete: "cascade",
    }),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    endTime: timestamp("end_time", { withTimezone: true }).notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("blocked_slots_console_time_idx").on(
      table.consoleId,
      table.startTime,
      table.endTime
    ),
  ]
);

export const shopSettings = pgTable("shop_settings", {
  id: integer("id").primaryKey().default(1),
  shopName: text("shop_name").notNull().default("Booki Gaming Zone"),
  currency: text("currency").notNull().default("Rs."),
  timezone: text("timezone").notNull().default("Asia/Karachi"),
  openMinute: integer("open_minute").notNull().default(720),
  closeMinute: integer("close_minute").notNull().default(1560),
  slotIntervalMinutes: integer("slot_interval_minutes").notNull().default(60),
  gracePeriodMinutes: integer("grace_period_minutes").notNull().default(15),
  maxAdvanceDays: integer("max_advance_days").notNull().default(7),
});

export const adminUsers = pgTable("admin_users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type ConsoleRow = typeof consoles.$inferSelect;
export type BookingRow = typeof bookings.$inferSelect;
export type BlockedSlotRow = typeof blockedSlots.$inferSelect;
export type ShopSettingsRow = typeof shopSettings.$inferSelect;
export type AdminUserRow = typeof adminUsers.$inferSelect;
