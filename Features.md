# Feature Specifications — Booki

> Detailed breakdown of features, user flows, edge cases, and acceptance criteria organized by release priority (`P0` = MVP Launch, `P1` = Fast Follow, `P2` = Future).

---

## Priority Legend
- **P0 (Must-Have MVP):** Needed for day-one launch at the gaming zone.
- **P1 (Fast Follow):** High-value polish once the shop is actively using v1.
- **P2 (Future):** Out of scope for cash-only v1; documented so architecture doesn't block it.

---

## Part 1: Public Experience (Gamers)

### F1. Console Selector & Pricing Cards (`P0`)
- **Description:** Landing view displays all active consoles (`is_active = true`), e.g. 3 consoles with distinct names, specs/games tags, and hourly cash prices.
- **Acceptance Criteria:**
  - Each card shows: Console Name, short subtitle/specs, Hourly Price (`{currency} {hourly_rate}/hr`), and quick availability badge (e.g., `"Free now"` or `"Next slot 7:00 PM"`).
  - Inactive/maintenance consoles are hidden from booking or clearly marked `"Unavailable"`.
  - Tapping a console either scrolls to / opens the slot picker pre-selected to that console.

### F2. Date, Time Slot & Duration Picker (`P0`)
- **Description:** Gamers select a business date (Today through +7 days), an available start slot, and a duration (`1h`, `2h`, `3h`, `4h`).
- **Acceptance Criteria:**
  - Past time slots for Today are disabled/hidden (respecting shop timezone).
  - If the shop operates past midnight (e.g., `12:00 PM` to `02:00 AM`), slots after `12:00 AM` belong to that business day and appear cleanly in sequence.
  - Duration options automatically cap or disable if a later booking blocks consecutive hours (e.g., if `8:00 PM` is booked, picking `7:00 PM` only allows `1 hr`).
  - Live price summary updates immediately: `Total Cash Due at Counter: {currency} {hourly_rate * hours}`.

### F3. Booking Submission & Overlap Protection (`P0`)
- **Description:** Lightweight checkout form collecting Name, Phone Number, and optional Note.
- **Acceptance Criteria:**
  - Validates required fields (non-empty name, normalized phone number with digit length check).
  - Enforces max active upcoming bookings per phone number (default `2`) to limit spam/hoarding.
  - Backend runs an atomic check/constraint so if someone else booked that slot 1 second earlier, the user sees a friendly error (`"That slot was just taken. Please pick another time."`) and refreshed availability.
  - Redirects to `/booking/[code]` (or shows confirmation card) with a unique booking code (`BK-XXXX`).

### F4. Booking Ticket & Lookup / Self-Cancel (`P0`)
- **Description:** Gamers can view their booking confirmation and cancel if plans change.
- **Acceptance Criteria:**
  - `/booking` lookup form accepts `booking_code` + `phone` (both required so strangers can't view or cancel someone else's booking).
  - Displays status badge (`Booked`, `Playing`, `Completed`, `Cancelled`, `No-Show`), console name, date/time window, cash amount due, and shop grace-period reminder.
  - "Cancel Booking" button is enabled only when status is `booked` and session hasn't started yet (or per configurable cutoff). Cancelling frees the slot immediately.

### F5. "Share / Save to WhatsApp" Confirmation Link (`P1`)
- **Description:** A button on the confirmation screen allowing the gamer to save their booking summary or message the shop via a `wa.me` deep link pre-filled with their `BK-XXXX` code.

---

## Part 2: Admin Experience (Counter Staff & Owner)

### F6. Admin Authentication (`P0`)
- **Description:** Secure login for `/admin` routes and `/api/admin/*` endpoints.
- **Acceptance Criteria:**
  - Unauthenticated requests to `/admin/*` redirect to `/admin/login`.
  - Unauthenticated requests to `/api/admin/*` return `401 Unauthorized`.
  - Session persists via HTTP-only signed cookie so staff don't have to re-login every 10 minutes at the counter.

### F7. 3-Console Daily Schedule Board (`P0`)
- **Description:** The default `/admin` screen showing all 3 consoles and their slots for a selected business date (defaults to Today).
- **Acceptance Criteria:**
  - Shows a clear visual timeline/columns for Console 1, Console 2, Console 3.
  - Each booking block displays: Time range, Customer Name (or `"Walk-in"`), Phone, Booking Code, Source badge (`Online` / `Walk-in`), Status badge, and Cash amount (`Paid` / `Unpaid`).
  - Clicking an empty slot opens the **Add Walk-in** modal pre-filled with that console and start time.
  - Clicking an existing booking opens the **Booking Action Drawer/Modal**.

### F8. Quick Walk-in Entry (`P0`)
- **Description:** Fast counter form for walk-in customers.
- **Acceptance Criteria:**
  - Allows selecting Console, Start Time (defaults to current/nearest slot), Duration, Customer Name (defaults to `"Walk-in"` if left blank), and Phone (optional for walk-ins).
  - Supports immediate `"Check In & Mark Paid"` option for walk-ins who pay upfront in cash.
  - Uses the exact same overlap check as online bookings so staff cannot accidentally overwrite an upcoming online reservation.

### F9. Booking Lifecycle & Cash Settlement Actions (`P0`)
- **Description:** Action buttons inside a booking's detail drawer.
- **Acceptance Criteria:**
  - **Check In:** `booked` → `playing`.
  - **Collect Cash & Complete:** Sets `payment_status = 'paid'`, `cash_collected` (pre-filled with `total_price`, editable for discounts/adjustments), and `status = 'completed'` (or allows marking paid upon check-in while keeping `status = 'playing'`).
  - **Extend (+1 hr):** Checks if the next hour on the same console is free; if yes, updates `end_time` and `total_price`. If blocked, explains which booking starts next.
  - **Mark No-Show:** `booked` → `no_show`, immediately releasing the slot for new online or walk-in bookings.
  - **Cancel:** `booked` → `cancelled`, immediately releasing the slot.

### F10. Daily Cash & Console Summary Bar (`P0`)
- **Description:** Top KPI strip on `/admin` for the selected date.
- **Acceptance Criteria:**
  - **Cash Collected:** Sum of `cash_collected` for bookings on that business date.
  - **Expected / Unpaid:** Sum of `total_price` for `booked` + `playing` unpaid bookings today.
  - **Total Sessions & Hours:** Count of active/completed sessions and hours booked per console.

### F11. Console, Pricing & Shop Hours Settings (`/admin/settings`) (`P0`)
- **Description:** Self-serve configuration so the owner doesn't need a developer to change prices or hours.
- **Acceptance Criteria:**
  - Edit each console's `name`, `description`, `hourly_rate`, `sort_order`, and `is_active`.
  - Edit `shop_name`, `currency`, `open_minute`, `close_minute`, `slot_interval_minutes`, `grace_period_minutes`, and `max_advance_days`.
  - Add/remove **Blocked Windows** (e.g., `"Console 2 maintenance: 4 PM – 6 PM"`), which immediately block public slots.

### F12. Booking History & Search (`P1`)
- **Description:** Filterable table of past and upcoming bookings by date range, console, status, phone, or booking code.

### F13. Optional Online Pre-payment / Deposit (`P2`)
- **Description:** Ability to require partial or full online payment during peak hours (future phase; schema keeps `payment_method` extensible).
