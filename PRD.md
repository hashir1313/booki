# Product Requirements Document (PRD) — Booki

> **Status:** Draft v1.0 (MVP)  
> **Payment Model:** Offline cash at the counter (no online payment gateway in v1)  
> **Target Venue:** Local gaming zone with 3 consoles, each priced differently per hour

---

## 1. Problem Statement
Local gaming zones typically handle console reservations through WhatsApp messages, phone calls, or a paper notebook at the counter. This creates recurring operational problems:
- **Double-bookings** when walk-in players take a console that was promised over WhatsApp.
- **Lost revenue from no-shows** because staff hesitate to give away a console when a customer is late.
- **Friction for gamers** who have to message or call just to find out whether a console is free and how much it costs.
- **Poor daily visibility** when tracking cash collected across 3 differently priced consoles by hand.

## 2. Product Vision
A fast, lightweight web system with two focused experiences backed by one live schedule:
1. **Public Booking Site (`/`)** — Mobile-first page where gamers see the 3 consoles, check real-time open slots, see exact cash pricing up front, and lock in a slot in under 30 seconds without creating an account.
2. **Admin Counter Dashboard (`/admin`)** — Single-screen operations board for gaming zone staff to view today's schedule across all 3 consoles, add walk-ins immediately, check gamers in, record cash payments, and adjust console pricing or shop hours.

---

## 3. Target Users & Personas

| Persona | Goal | Pain Points Today |
| :--- | :--- | :--- |
| **Gamer (Public User)** | Quickly see if a specific console is free tonight, know the exact cost, and reserve it from their phone. | Waiting on WhatsApp replies, showing up to find all 3 consoles occupied, unclear hourly rates. |
| **Counter Staff / Owner (Admin)** | Keep all 3 consoles busy without clashes between online bookings and walk-ins, and track daily cash accurately. | Juggling walk-ins vs. calls, forgetting who booked what time, calculating end-of-day cash totals manually. |

---

## 4. Assumptions & Open Decisions (Confirm Before Build)

The docs use sensible MVP defaults for anything marked **[Configurable]**:

| Item | Default Assumption for v1 | Configurable in Admin? |
| :--- | :--- | :--- |
| Number of consoles | 3 consoles (supports adding/hiding consoles later) | Yes |
| Example console pricing | Console 1: 800/hr, Console 2: 1,000/hr, Console 3: 1,200/hr *(placeholders)* | Yes |
| Booking granularity | Fixed 1-hour blocks (`60` min intervals; schema supports `30` min too) | Yes |
| Operating hours | e.g., 12:00 PM – 02:00 AM (supports late-night past midnight) | Yes |
| Approval mode | Auto-confirm immediately on booking (optional manual approval later) | Future |
| Grace period for no-shows | 15 minutes past start time before staff can mark `No-Show` and free the slot | Yes |
| Max advance booking window | Up to 7 days ahead | Yes |
| Spam limit per phone | Max 2 active upcoming bookings per phone number | Config / Env |

---

## 5. Functional Requirements

### 5.1 Public Side (Gamers)
- **FR-P1: Console Showcase & Rates** — Display all active consoles with name, short description (e.g., PS5 / Xbox / VIP room, games/controllers), hourly rate, and live "Next Available" indicator.
- **FR-P2: Live Slot Availability** — Selecting a console and date displays available start times and valid durations (`1 hr`, `2 hrs`, `3 hrs`, `4 hrs`) based on existing online bookings, walk-ins, and maintenance blocks.
- **FR-P3: Instant Price Calculation** — Show `hourly_rate × duration` clearly as "Pay in cash at the counter" before submitting.
- **FR-P4: Frictionless Booking** — Require only Customer Name and Phone Number (plus optional note, e.g., "2 controllers / FIFA"). No login or password required.
- **FR-P5: Booking Ticket / Confirmation** — Return a unique, human-readable booking code (e.g., `BK-4821`), summary of console/time/cash amount, and arrival policy (grace period).
- **FR-P6: Lookup & Self-Cancel** — Gamers can look up an upcoming booking via `booking_code + phone` to view details or cancel it before the session starts.

### 5.2 Admin Side (Staff / Owner)
- **FR-A1: Protected Access** — `/admin` requires staff authentication; public routes cannot read customer phone numbers or admin totals.
- **FR-A2: 3-Console Daily Schedule Board** — Show today's (and any chosen date's) bookings side-by-side across the 3 consoles, distinguishing `Online` vs. `Walk-in` bookings and current status.
- **FR-A3: Fast Walk-in Creation** — Staff can add a walk-in booking in 2–3 clicks (pick console, start time/now, duration, optional name) which immediately blocks the slot publicly.
- **FR-A4: Session & Cash Actions** — One-click state transitions:
  - Check In (`booked` → `playing`)
  - Complete & Mark Cash Paid (`playing` / `booked` → `completed`, storing `cash_collected`)
  - Extend Session (add +1 hr if the next slot on that console is free)
  - Mark No-Show (`booked` → `no_show`, freeing the console)
  - Cancel (`booked` → `cancelled`, freeing the console)
- **FR-A5: Console & Pricing Management** — Edit console name, description, hourly rate, display order, and active/maintenance status.
- **FR-A6: Shop Hours & Blocked Time** — Set opening/closing times, slot interval, and grace period; block specific consoles for repairs or private events.
- **FR-A7: Daily Cash & Utilization Summary** — Display today's total cash collected, pending cash from active/upcoming bookings, booking count, and hours booked per console.

---

## 6. Non-Functional Requirements
- **Zero Double-Bookings:** Concurrent requests (two gamers or a gamer + walk-in) for overlapping time on the same console must fail safely at the database layer.
- **Mobile-First Speed:** Public booking flow must be usable one-handed on a smartphone over mobile data.
- **Timezone Correctness:** All availability and midnight-crossing logic must use the shop's configured local timezone, never the user's browser timezone or server UTC blindly.
- **Data Privacy:** Public APIs must return only slot availability (`is_available`), never other customers' names or phone numbers.

---

## 7. Out of Scope for v1
- Online payments (cards, JazzCash/EasyPaisa, Stripe, deposits).
- Gamer user accounts, loyalty points, or leaderboards.
- Automated SMS/WhatsApp API billing (v1 can include a free "Open in WhatsApp" deep link with pre-filled message text for staff).
- Multi-branch / multi-location management.

---

## 8. Success Criteria (MVP Launch)
- A gamer can book an open console slot from a mobile phone in under 30 seconds.
- Staff can log a walk-in at the counter in under 10 seconds and see the slot disappear from the public page immediately.
- Two simultaneous booking attempts for the same console and hour result in 1 confirmed booking and 1 clean conflict message.
- Staff can reconcile end-of-day cash against the `/admin` daily summary without using paper notes.
