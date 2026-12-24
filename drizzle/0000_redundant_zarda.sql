CREATE TYPE "public"."booking_source" AS ENUM('online', 'walk_in');--> statement-breakpoint
CREATE TYPE "public"."booking_status" AS ENUM('booked', 'playing', 'completed', 'cancelled', 'no_show');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('unpaid', 'paid');--> statement-breakpoint
CREATE TABLE "admin_users" (
	"id" serial PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "blocked_slots" (
	"id" serial PRIMARY KEY NOT NULL,
	"console_id" integer,
	"start_time" timestamp with time zone NOT NULL,
	"end_time" timestamp with time zone NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_code" text NOT NULL,
	"console_id" integer NOT NULL,
	"business_date" date NOT NULL,
	"start_time" timestamp with time zone NOT NULL,
	"end_time" timestamp with time zone NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" text,
	"notes" text,
	"source" "booking_source" NOT NULL,
	"status" "booking_status" DEFAULT 'booked' NOT NULL,
	"hourly_rate_snapshot" integer NOT NULL,
	"total_price" integer NOT NULL,
	"payment_status" "payment_status" DEFAULT 'unpaid' NOT NULL,
	"cash_collected" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_booking_code_unique" UNIQUE("booking_code")
);
--> statement-breakpoint
CREATE TABLE "consoles" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"hourly_rate" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consoles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "shop_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"shop_name" text DEFAULT 'Booki Gaming Zone' NOT NULL,
	"currency" text DEFAULT 'Rs.' NOT NULL,
	"timezone" text DEFAULT 'Asia/Karachi' NOT NULL,
	"open_minute" integer DEFAULT 720 NOT NULL,
	"close_minute" integer DEFAULT 1560 NOT NULL,
	"slot_interval_minutes" integer DEFAULT 60 NOT NULL,
	"grace_period_minutes" integer DEFAULT 15 NOT NULL,
	"max_advance_days" integer DEFAULT 7 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "blocked_slots" ADD CONSTRAINT "blocked_slots_console_id_consoles_id_fk" FOREIGN KEY ("console_id") REFERENCES "public"."consoles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_console_id_consoles_id_fk" FOREIGN KEY ("console_id") REFERENCES "public"."consoles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "blocked_slots_console_time_idx" ON "blocked_slots" USING btree ("console_id","start_time","end_time");--> statement-breakpoint
CREATE INDEX "bookings_console_business_date_idx" ON "bookings" USING btree ("console_id","business_date");--> statement-breakpoint
CREATE INDEX "bookings_business_date_idx" ON "bookings" USING btree ("business_date");--> statement-breakpoint
CREATE INDEX "bookings_phone_status_idx" ON "bookings" USING btree ("customer_phone","status");