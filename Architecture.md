# System Architecture — Booki

> Architecture blueprint for a single-repo, full-stack web application built for fast iteration ("vibe coding") with strict data integrity around time-slot concurrency and cash tracking.

---

## 1. Tech Stack

| Layer | Choice | Why |
| :--- | :--- | :--- |
| **Runtime & Package Manager** | **Bun** | Fast dependency installs (`bun add`), script runner (`bun run`), and test runner (`bun test`). |
| **Framework** | **Next.js (App Router, TypeScript)** | Single codebase for public pages, admin dashboard, and backend API/Server Actions. |
| **Styling** | **Tailwind CSS v4** | CSS-first `@theme` configuration (`@import "tailwindcss"`) for fast mobile-first UI. |
| **Database** | **Neon Postgres (Serverless PostgreSQL)** | ACID transactions, native timezone/timestamp support, and `btree_gist` exclusion constraints to guarantee zero double-bookings. |
| **ORM** | **Drizzle ORM** *(recommended)* or Prisma | Lightweight, type-safe SQL queries, easy migrations, great with Neon serverless driver. |
| **Admin Auth** | **Signed HTTP-only Session Cookie** (or Neon Auth) | Zero friction for v1 staff login; gamers remain guest users. |
| **Hosting** | **Vercel** | Native Next.js deployment, preview URLs, free hobby tier for MVP. |

---

## 2. Repository Structure (Planned)

```text
booki/
├── src/
│   ├── app/
│   │   ├── (public)/
│   │   │   ├── page.tsx                  # Console showcase + live slot booking flow
│   │   │   ├── booking/page.tsx          # Lookup booking by code + phone
│   │   │   └── booking/[code]/page.tsx   # Booking ticket & self-cancel
│   │   ├── admin/
│   │   │   ├── login/page.tsx            # Staff login
│   │   │   ├── page.tsx                  # 3-console daily schedule + KPIs + walk-in modal
│   │   │   └── settings/page.tsx         # Console prices, shop hours, blocked slots
│   │   └── api/
│   │       ├── availability/route.ts     # GET available slots for console + date
│   │       ├── bookings/route.ts         # POST create online booking
│   │       ├── bookings/[code]/route.ts  # GET lookup / PATCH cancel (with phone check)
│   │       └── admin/
│   │           ├── login/route.ts        # POST staff login
│   │           ├── logout/route.ts       # POST staff logout
│   │           ├── schedule/route.ts     # GET daily bookings + KPIs
│   │           ├── bookings/route.ts     # POST walk-in booking
│   │           ├── bookings/[id]/route.ts# PATCH status, cash_collected, extend time
│   │           ├── consoles/route.ts     # GET / PATCH consoles & hourly prices
│   │           ├── blocks/route.ts       # POST / DELETE maintenance blocks
│   │           └── settings/route.ts     # GET / PATCH shop settings
│   ├── db/
│   │   ├── index.ts                      # Neon Postgres connection + Drizzle instance
│   │   ├── schema.ts                     # Tables, enums, indexes
│   │   └── seed.ts                       # Initial 3 consoles, default settings, admin user
│   ├── lib/
│   │   ├── slots.ts                      # Pure functions: business day windows, slot generation, overlap math
│   │   ├── booking-service.ts            # Transactional create/extend/cancel logic
│   │   ├── auth.ts                       # Admin password hashing & session cookie verify
│   │   └── format.ts                     # Currency, time, and booking code formatting
│   └── components/
│       ├── public/                       # ConsoleCard, SlotPicker, BookingForm, TicketCard
│       └── admin/                        # ScheduleGrid, WalkInModal, BookingDrawer, DailyKpis
├── drizzle/                              # SQL migrations (including exclusion constraint)
├── PRD.md
├── Features.md
├── Architecture.md
├── AGENTS.md
├── IMPLEMENTATION_PLAN.md
└── .env.example
```

---

## 3. Database Schema (PostgreSQL)

### 3.1 Tables

#### `consoles`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `serial PK` | |
| `name` | `text NOT NULL` | e.g. `"Station 1 — PS5 Standard"` |
| `slug` | `text UNIQUE NOT NULL` | e.g. `"ps5-standard"` |
| `description` | `text` | Games, controllers, screen details |
| `hourly_rate` | `integer NOT NULL` | Stored in whole currency units (e.g., `800`) |
| `is_active` | `boolean DEFAULT true` | Inactive consoles cannot be booked publicly |
| `sort_order` | `integer DEFAULT 0` | Display order (`1`, `2`, `3`) |
| `created_at` | `timestamptz DEFAULT now()` | |

#### `bookings`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid PK DEFAULT gen_random_uuid()` | |
| `booking_code` | `text UNIQUE NOT NULL` | Short code e.g. `BK-4821` |
| `console_id` | `integer FK -> consoles.id` | |
| `business_date` | `date NOT NULL` | Shop business day (handles post-midnight slots cleanly) |
| `start_time` | `timestamptz NOT NULL` | Exact UTC timestamp |
| `end_time` | `timestamptz NOT NULL` | Exact UTC timestamp (`end_time > start_time`) |
| `customer_name` | `text NOT NULL` | Defaults to `"Walk-in"` if staff leaves blank |
| `customer_phone` | `text` | Normalized digits; required for `online`, optional for `walk_in` |
| `notes` | `text` | Optional gamer note |
| `source` | `enum('online', 'walk_in')` | |
| `status` | `enum('booked', 'playing', 'completed', 'cancelled', 'no_show')` | Default `'booked'` |
| `hourly_rate_snapshot` | `integer NOT NULL` | Captures rate at booking time so later price edits don't alter past totals |
| `total_price` | `integer NOT NULL` | Calculated cash due |
| `payment_status` | `enum('unpaid', 'paid')` | Default `'unpaid'` |
| `cash_collected` | `integer DEFAULT 0` | Actual cash recorded by staff |
| `created_at` | `timestamptz DEFAULT now()` | |
| `updated_at` | `timestamptz DEFAULT now()` | |

#### `blocked_slots`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `serial PK` | |
| `console_id` | `integer FK -> consoles.id` | Nullable if blocking entire shop, or one row per console |
| `start_time` | `timestamptz NOT NULL` | |
| `end_time` | `timestamptz NOT NULL` | |
| `reason` | `text` | e.g. `"Controller repair"`, `"Tournament"` |
| `created_at` | `timestamptz DEFAULT now()` | |

#### `shop_settings` (Single-row config table, `id = 1`)
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `integer PK DEFAULT 1` | |
| `shop_name` | `text NOT NULL` | |
| `currency` | `text DEFAULT 'Rs.'` | |
| `timezone` | `text DEFAULT 'Asia/Karachi'` | IANA timezone for slot math |
| `open_minute` | `integer DEFAULT 720` | Minutes from 00:00 (e.g., `720` = 12:00 PM) |
| `close_minute` | `integer DEFAULT 1560` | Minutes from 00:00 (`> 1440` means past midnight; `1560` = 02:00 AM next day) |
| `slot_interval_minutes` | `integer DEFAULT 60` | `60` for 1-hr slots, `30` for half-hour |
| `grace_period_minutes` | `integer DEFAULT 15` | Hold period before no-show |
| `max_advance_days` | `integer DEFAULT 7` | Public lookahead window |

#### `admin_users`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `serial PK` | |
| `username` | `text UNIQUE NOT NULL` | |
| `password_hash` | `text NOT NULL` | `scrypt` / `argon2` hash |
| `created_at` | `timestamptz DEFAULT now()` | |

---

## 4. Concurrency & Double-Booking Prevention

Application-level `SELECT` checks alone can race when two users tap "Confirm" simultaneously. We enforce overlap protection in **two layers**:

1. **PostgreSQL Exclusion Constraint (Hard Guarantee):**
   Enable `btree_gist` and create an exclusion constraint on `bookings`:
   ```sql
   CREATE EXTENSION IF NOT EXISTS btree_gist;

   ALTER TABLE bookings
   ADD CONSTRAINT no_overlapping_active_bookings
   EXCLUDE USING gist (
     console_id WITH =,
     tstzrange(start_time, end_time, '[)') WITH &&
   )
   WHERE (status IN ('booked', 'playing', 'completed'));
   ```
   - Using `'[)'` (half-open interval) allows one booking to end at `19:00` and the next to start at `19:00` without conflict.
   - Cancelled and no-show bookings are excluded from the constraint, immediately freeing the slot.
   - If staff end a `completed` session early to free the console, update `end_time = now()` (rounded or exact) in the same action so future slots open up cleanly.

2. **Transactional Service Layer:**
   - Booking creation checks: console is active, requested window falls inside `shop_settings` hours, no overlap with `blocked_slots`, phone spam limit (`COUNT(*) < 2` active upcoming `online` bookings for that phone), and inserts inside a transaction.
   - Catch Postgres error code `23P01` (`exclusion_violation`) and return HTTP `409 Conflict` with a clear retry message.

---

## 5. Booking State Machine

```text
                ┌──────────────┐
       ┌───────▶│   booked     │───────┐
       │        └──────┬───────┘       │
       │               │               ▼
  (created)     (check in)       (cancel / no_show)
       │               │         [frees slot]
       │               ▼
       │        ┌──────────────┐
       └────────│   playing    │
  (walk-in can  └──────┬───────┘
   start here)         │
                 (finish + settle cash)
                       ▼
                ┌──────────────┐
                │  completed   │
                └──────────────┘
```

- **Payment Status (`unpaid` / `paid`)** is tracked alongside `status` so a walk-in or gamer who pays upfront in cash can be marked `paid` while still `playing`.

---

## 6. Timezone & Midnight-Crossing Rules

Gaming zones frequently stay open past midnight (e.g., `12:00 PM` to `02:00 AM`).
- Never group schedules by `DATE(start_time AT TIME ZONE ...)` alone, because `01:00 AM` on Saturday belongs to Friday night's business shift.
- Instead:
  - Store `open_minute` (e.g., `720`) and `close_minute` (e.g., `1560`, meaning 26:00).
  - Given a `business_date` (e.g., `2026-12-24`), the valid window in shop timezone is `[business_date + open_minute, business_date + close_minute)`.
  - Store `business_date` explicitly on every `bookings` row so the Admin schedule and daily cash summary match the owner's mental shift, even past midnight.

---

## 7. Security & Privacy Boundaries

- **Public endpoints** (`/api/availability`, `/api/bookings`):
  - Never return customer names, phone numbers, notes, or revenue totals.
  - `/api/bookings/[code]` requires matching `phone` query/header parameter to return booking details or allow cancellation.
  - Rate-limit or cap active `booked` entries per normalized phone number (`<= 2`).
- **Admin endpoints** (`/api/admin/*`):
  - Verified in middleware/route helper using an HMAC-signed or encrypted HTTP-only session cookie (`ADMIN_SESSION_SECRET`).
  - Passwords hashed with Node `crypto.scryptSync` + per-user random salt and timing-safe comparison.
