# Booki

Console booking and counter-management web app for local gaming zones, built around offline cash payments at the counter.

Gamers can check live availability across stations, see exact hourly cash rates, and reserve a slot in seconds without creating an account. Staff run daily counter operations—walk-ins, check-ins, session extensions, cash collection, pricing, and maintenance blocks—from a single `/admin` dashboard.

---

## Features

### Public Booking (`/`, `/booking`, `/booking/[code]`)
- **Live Station Overview:** Displays all active consoles, hourly cash rates, descriptions, and real-time `"Free now"` / next available slot indicators.
- **Timezone & Midnight-Safe Slot Picker:** Supports late-night operating hours past midnight (e.g., `12:00 PM – 02:00 AM`), automatically hides past slots, and caps selectable durations (`1h–4h`) when a later booking or maintenance block follows.
- **Account-Free Checkout:** Collects only name, phone number, and an optional note, with live cash total calculation (`hourly_rate × duration`) and spam capping per phone number.
- **Booking Ticket & Self-Cancel:** Issues a unique `BK-XXXX` booking code with optional WhatsApp shop link, and lets gamers look up or cancel upcoming reservations using their booking code + phone number.

### Admin Counter Dashboard (`/admin`, `/admin/settings`)
- **3-Console Daily Schedule Board:** Side-by-side timeline by business date distinguishing online bookings, walk-ins, statuses, and payment state.
- **Quick Walk-In Entry:** Log a walk-in in a couple of clicks (including optional immediate check-in and upfront cash payment) using the same overlap protection as public bookings.
- **One-Click Session & Cash Actions:** Check in, extend by `+1 hr` when the next slot is open, record cash collected, mark no-show, or cancel (immediately freeing the slot publicly).
- **Daily KPI Strip:** Tracks cash collected, expected unpaid cash, active sessions, and hours booked per station.
- **Self-Serve Settings (`/admin/settings`):** Configure console names, descriptions, hourly rates, active status, shop hours, slot intervals, grace period, advance booking window, and maintenance blocks.

### Data Integrity & Privacy
- **Zero Double-Bookings:** Enforced both in the transactional booking service and at the database layer via a PostgreSQL `btree_gist` exclusion constraint (`no_overlapping_active_bookings`) on half-open `[start_time, end_time)` ranges.
- **Historical Price Snapshots:** Each booking stores `hourly_rate_snapshot` so later rate edits never alter past bookings or daily cash reports.
- **Public Privacy Boundary:** Public endpoints never expose other customers' names, phone numbers, notes, or revenue totals; ticket lookup requires both booking code and matching phone number.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Runtime & Package Manager** | [Bun](https://bun.sh) |
| **Framework** | [Next.js 15](https://nextjs.org) (App Router), React 19, TypeScript |
| **Styling** | [Tailwind CSS v4](https://tailwindcss.com), Lucide icons |
| **Database** | [Neon Postgres](https://neon.tech) (`@neondatabase/serverless`) |
| **ORM & Validation** | [Drizzle ORM](https://orm.drizzle.team), [Zod](https://zod.dev) |
| **Admin Auth** | `scrypt` password hashing + HMAC-signed HTTP-only session cookie |

---

## Getting Started

### Prerequisites
- [Bun](https://bun.sh) installed locally
- A PostgreSQL database (recommended: [Neon Postgres](https://neon.tech), which supports `btree_gist`)

### 1. Install dependencies

```bash
bun install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

| Variable | Required | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | Yes | Pooled Neon Postgres connection string used by the Next.js app at runtime |
| `DATABASE_URL_UNPOOLED` | Recommended | Direct (unpooled) connection string used by Drizzle migrations and seed scripts |
| `ADMIN_SESSION_SECRET` | Yes | Long random secret (32+ chars, e.g. `openssl rand -hex 32`) for signing admin session cookies |
| `SEED_ADMIN_USERNAME` | Seed only | Initial admin username created by `bun run db:seed` (default: `admin`) |
| `SEED_ADMIN_PASSWORD` | Seed only | Initial admin password created by `bun run db:seed` (change before deploying) |
| `NEXT_PUBLIC_SHOP_NAME` | Optional | Default shop name used during initial seed (default: `Booki Gaming Zone`) |
| `NEXT_PUBLIC_SHOP_TIMEZONE` | Optional | Default IANA timezone (default: `Asia/Karachi`) |
| `NEXT_PUBLIC_CURRENCY` | Optional | Default currency prefix (default: `Rs.`) |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Optional | Shop WhatsApp number (digits with country code) for ticket confirmation links |
| `MAX_ACTIVE_BOOKINGS_PER_PHONE` | Optional | Max concurrent upcoming online bookings per phone number (default: `2`) |

### 3. Run database migrations & seed initial data

```bash
bun run db:migrate
bun run db:seed
```

This creates the schema (including the `btree_gist` overlap exclusion constraint) and seeds 3 default consoles, shop settings, and your initial admin account.

### 4. Start the development server

```bash
bun run dev
```

- Public booking site: `http://localhost:3000`
- Booking lookup: `http://localhost:3000/booking`
- Admin counter dashboard: `http://localhost:3000/admin` (login at `/admin/login`)

---

## Scripts

| Command | Description |
| :--- | :--- |
| `bun run dev` | Start the Next.js development server |
| `bun run build` | Build the production bundle |
| `bun run start` | Start the production server |
| `bun run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `bun run lint` | Run ESLint |
| `bun test` | Run unit and integration tests |
| `bun run db:generate` | Generate Drizzle SQL migrations from `src/db/schema.ts` |
| `bun run db:migrate` | Apply pending migrations in `drizzle/` |
| `bun run db:seed` | Seed default consoles, shop settings, and admin user |

---

## Project Structure

```text
booki/
├── drizzle/                  # SQL migrations (including btree_gist exclusion constraint)
├── src/
│   ├── app/
│   │   ├── (public)/         # Public booking page, lookup, and ticket view
│   │   ├── admin/            # Staff login, counter schedule dashboard, and settings
│   │   └── api/              # Public and authenticated admin API route handlers
│   ├── components/
│   │   ├── public/           # BookingFlow, BookingTicket
│   │   └── admin/            # CounterDashboard, WalkInModal, BookingDrawer, SettingsManager
│   ├── db/                   # Drizzle schema, Neon client, migrate & seed scripts
│   └── lib/                  # Pure slot math, booking service, auth, formatting & tests
├── PRD.md                    # Product requirements
├── Features.md               # Feature specifications and acceptance criteria
├── Architecture.md           # System architecture and database design
└── IMPLEMENTATION_PLAN.md    # Milestone tracker
```

---

## Note on Contributions

This is a personal project shared publicly for reference/portfolio purposes and is **not open for external contributions or pull requests**.

---

## License

[MIT](./LICENSE) © 2026 hashir1313
