# AGENTS.md — Vibe Coding & Engineering Guide for Booki

Welcome! This repository is **Booki**, a booking & counter-management web app for a 3-console local gaming zone using **offline cash payments** in v1.

Before writing code or changing behavior, read `PRD.md`, `Features.md`, `Architecture.md`, and `IMPLEMENTATION_PLAN.md`.

---

## 1. Non-Negotiable Product & Architecture Rules

1. **Cash-Only in v1:** Do not add Stripe, card forms, or online payment gateways unless explicitly asked. Track `payment_status` (`unpaid` | `paid`) and `cash_collected`.
2. **Never Allow Double-Bookings:** Overlap checks must live in the backend service + Postgres `EXCLUDE USING gist` constraint (`no_overlapping_active_bookings`), never only in frontend React state.
3. **Price Snapshot on Booking:** Always copy `consoles.hourly_rate` into `bookings.hourly_rate_snapshot` at creation time. Changing a console's price later must never retroactively change past bookings or cash reports.
4. **Timezone & Midnight Safety:** Always compute slots and `business_date` using `shop_settings.timezone` and `open_minute` / `close_minute` (`src/lib/slots.ts`). Never use raw browser `new Date().toDateString()` or UTC day truncation for schedule grouping.
5. **Public Privacy:** Public API routes (`/api/availability`, `/api/bookings`) must NEVER leak other customers' names, phone numbers, or admin cash totals.
6. **Configurable Everything:** Never hardcode `$` or the 3 console prices in components—read `currency` and `consoles` from the database/settings.

---

## 2. Installed Skills — When to Use Which

This workspace has local skills in `.agents/skills/` (plus global Neon skills). Load and follow the relevant `SKILL.md` before working in that area:

| Task Area | Skill to Read & Follow |
| :--- | :--- |
| **Starting any new feature / change** | `brainstorming` → `writing-plans` → `executing-plans` |
| **UI / Frontend pages & components** | `design-taste-frontend` + `taste-copywriting` + `web-design-guidelines` + `tailwind-4-docs` |
| **React / Next.js performance & patterns** | `vercel-react-best-practices` + `vercel-composition-patterns` |
| **Page / component transitions** | `vercel-react-view-transitions` |
| **Database, Drizzle, Neon Postgres** | `neon` / `neon-postgres` |
| **Slot math, booking logic, bugfixes** | `test-driven-development` + `systematic-debugging` |
| **Before claiming a task is done** | `verification-before-completion` |
| **Deploying & optimizing on Vercel** | `deploy-to-vercel` + `vercel-optimize` |

### Installed MCP Servers
- **`next-devtools`** (`next-devtools-mcp@latest`): Use during Next.js development/debugging to inspect live routes, build/runtime errors, and Next.js DevTools diagnostics.
- **`Neon`**: Use for inspecting branches, tables, and running SQL checks against Neon Postgres.

> **Note on `tailwind-4-docs`:** Uses Tailwind CSS v4 (`@import "tailwindcss"`, `@theme`). Local reference guides live in `.agents/skills/tailwind-4-docs/references/`; syncing the full upstream Tailwind docs snapshot requires running `python .agents/skills/tailwind-4-docs/scripts/sync_tailwind_docs.py --accept-docs-license`.

---

## 3. Coding Conventions

- **Package Manager & Runtime:** Always use **Bun** (`bun install`, `bun add`, `bun run ...`, `bunx ...`). Never use `npm`, `npx`, `yarn`, or `pnpm` unless explicitly required by a third-party CLI.
- **Language:** Strict TypeScript (`strict: true`). Validate all API request payloads with `zod`.
- **Pure Logic Isolation:** Keep all slot generation, midnight-crossing math, price calculation, and phone normalization in pure unit-tested functions under `src/lib/`.
- **API Errors:** Return consistent JSON `{ error: string, code?: string }` with proper HTTP status codes (`400` validation, `401` auth, `404` not found, `409` slot conflict).
- **UI Principles:**
  - Public booking flow: mobile-first (`375px` viewport tested first), zero login walls, clear tap targets, obvious cash-at-counter messaging.
  - Admin dashboard: high-information-density counter layout—staff should be able to add a walk-in or mark cash paid in 1–2 taps.
- **No Premature Complexity:** Avoid microservices, Redis, WebSockets, or heavy state libraries unless required. Next.js Server Components + clean API routes + Neon Postgres are sufficient.

---

## 4. Verification Checklist (Run Before Finishing Any Milestone)

1. `bun run typecheck` (or `bunx tsc --noEmit`) passes with 0 errors.
2. `bun run lint` passes.
3. Unit/integration tests pass (`bun test` / `bun run test`, covering `src/lib/slots.ts` edge cases + concurrent booking conflict test).
4. Manual sanity check on mobile (`375px`) and desktop (`1280px`) viewports:
   - Public booking creates a slot and immediately removes that slot from availability.
   - Admin walk-in blocks the same slot publicly.
   - Admin marking `No-Show` or `Cancelled` immediately restores the slot publicly.
   - Cash collected updates the daily KPI total accurately.
