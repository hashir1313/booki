# Implementation Plan — Booki

> Step-by-step build plan designed for iterative "vibe coding". Complete one milestone at a time and verify before moving to the next.

---

## Milestone 0: Project & Database Bootstrap
**Goal:** Working Next.js + Tailwind + TypeScript app connected to Neon Postgres with schema migrated and seeded.

- [ ] Initialize Next.js (App Router, TypeScript, Tailwind CSS v4, ESLint) in project root using Bun (`bunx create-next-app@latest`).
- [ ] Install dependencies with `bun add drizzle-orm @neondatabase/serverless zod lucide-react` and `bun add -d drizzle-kit vitest` (or use `bun test`).
- [ ] Create `.env.local` from `.env.example` and configure Neon Postgres (`DATABASE_URL`).
- [ ] Define tables in `src/db/schema.ts` (`consoles`, `bookings`, `blocked_slots`, `shop_settings`, `admin_users`).
- [ ] Add custom SQL migration for `btree_gist` extension and `no_overlapping_active_bookings` exclusion constraint.
- [ ] Create `src/db/seed.ts` with 3 example consoles (e.g., 800, 1000, 1200 / hr), default shop settings, and an initial admin user.
- [ ] **Verify:** Run migration + seed script; inspect DB tables and confirm exclusion constraint rejects a manually inserted overlapping booking.

---

## Milestone 1: Core Slot & Booking Engine (TDD)
**Goal:** Bulletproof backend logic and API routes with unit + concurrency tests.

- [ ] Build `src/lib/slots.ts`:
  - Convert `(business_date, open_minute, close_minute, timezone)` into exact UTC range.
  - Generate candidate start slots (`slot_interval_minutes`).
  - Filter out past slots (for Today), existing active bookings, and `blocked_slots`.
  - Compute available durations (`1h`..`4h`) per start slot.
- [ ] Build `src/lib/booking-service.ts`:
  - Generate unique `BK-XXXX` code.
  - Normalize phone numbers and check active booking cap (`<= 2` per phone for online bookings).
  - Transactional insert catching Postgres `23P01` (`exclusion_violation`) → `409 Conflict`.
- [ ] Implement Public API routes:
  - `GET /api/consoles` (active consoles + next available slot)
  - `GET /api/availability?consoleId=&date=`
  - `POST /api/bookings`
  - `GET /api/bookings/[code]?phone=` & `PATCH /api/bookings/[code]` (cancel)
- [ ] **Verify:** Write unit/integration tests (`bun test` or `vitest`) covering normal slots, post-midnight slots (`12:00 PM – 02:00 AM`), consecutive boundary bookings (`18:00–19:00` + `19:00–20:00`), and concurrent double-booking rejection.

---

## Milestone 2: Public Booking UI (Gamers)
**Goal:** Fast, crisp mobile-first booking experience at `/`, `/booking`, and `/booking/[code]`.

*(Read `design-taste-frontend`, `taste-copywriting`, `tailwind-4-docs`, and `vercel-react-best-practices` before building; use `next-devtools` MCP while running the dev server to catch Next.js runtime/build issues early.)*

- [ ] Build `/` landing & booking page:
  - Shop header (name, hours, "Pay cash at counter" clarity).
  - 3 Console Cards with hourly rates and `"Next open"` status.
  - Interactive Date Tabs (Today + next 6 days), Time Slot Grid, and Duration Selector.
  - Live Cash Total bar + Name/Phone booking form.
- [ ] Build `/booking/[code]` Ticket & Confirmation page:
  - Booking summary, `BK-XXXX` badge, arrival grace period note, self-cancel button, and optional `"Message Shop on WhatsApp"` link.
- [ ] Build `/booking` Lookup page (enter code + phone to view/cancel).
- [ ] **Verify:** Complete an end-to-end booking on mobile viewport (`375px`), refresh `/`, and confirm the booked slot is now unavailable.

---

## Milestone 3: Admin Counter Dashboard & Auth
**Goal:** Staff can run daily operations from `/admin` and edit prices/hours in `/admin/settings`.

- [ ] Implement `src/lib/auth.ts` + `/admin/login` + `POST /api/admin/login` & `/logout` + route protection.
- [ ] Implement Admin API routes:
  - `GET /api/admin/schedule?date=` (bookings + blocked slots + daily KPIs)
  - `POST /api/admin/bookings` (walk-in creation)
  - `PATCH /api/admin/bookings/[id]` (check-in, complete, mark paid, extend +1h, cancel, no-show)
  - `GET/PATCH /api/admin/consoles`, `/api/admin/settings`, `POST/DELETE /api/admin/blocks`
- [ ] Build `/admin` Dashboard:
  - Daily KPI strip (Cash Collected, Pending Cash, Active/Total Sessions).
  - Date switcher + 3-Console Schedule Grid.
  - Walk-in Quick Modal (triggered from top button or clicking any empty slot).
  - Booking Action Drawer (1-click Check-In, Mark Paid, Extend +1 hr, No-Show, Cancel).
- [ ] Build `/admin/settings` page for editing the 3 consoles' names/rates, shop hours, grace period, and maintenance blocks.
- [ ] **Verify:** Log in as admin, create a walk-in, verify it disappears from public `/`, extend a session, mark cash paid, verify KPI totals, and mark another booking as `No-Show` to confirm the slot re-opens publicly.

---

## Milestone 4: Polish, Hardening & Vercel Deployment
**Goal:** Production-ready app live on a shareable URL + QR code for the shop counter.

- [ ] Run `web-design-guidelines` audit and fix accessibility, contrast, empty states, and loading states.
- [ ] Verify timezone accuracy in production (Vercel runs in UTC; confirm shop local time matches).
- [ ] Run `bun run typecheck`, `bun run lint`, and full test suite (`bun test` / `bun run test`).
- [ ] Provision production Neon branch/database and deploy via `deploy-to-vercel`.
- [ ] Smoke-test live URL on a real phone over mobile data.
