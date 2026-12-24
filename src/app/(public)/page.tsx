import Link from "next/link";
import { Banknote, Ticket } from "lucide-react";
import { getDb } from "@/db";
import {
  getConsoleAvailability,
  listPublicConsolesWithNextSlot,
} from "@/lib/booking-service";
import { formatMinutesOfDay } from "@/lib/format";
import { BookingFlow } from "@/components/public/BookingFlow";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const db = getDb();
  const now = new Date();
  const { settings, todayBusinessDate, consoles } =
    await listPublicConsolesWithNextSlot(db, now);

  const firstActive = consoles.find((c) => c.isActive) ?? null;
  const initialSlots = firstActive
    ? (
        await getConsoleAvailability(db, {
          consoleId: firstActive.id,
          businessDate: todayBusinessDate,
          now,
        })
      ).slots
    : [];

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-border-hairline bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl"
          >
            {settings.shopName}
          </Link>
          <Link
            href="/booking"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-hairline bg-canvas/60 px-3.5 text-sm font-medium text-ink transition-colors hover:border-ink"
          >
            <Ticket className="h-4 w-4" aria-hidden="true" />
            My booking
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
        <div className="mb-7 max-w-2xl">
          <h1 className="text-3xl font-bold leading-tight text-ink sm:text-4xl">
            Book a console in seconds.
          </h1>
          <p className="mt-2 text-base text-ink-muted">
            Live availability across all stations. Open daily{" "}
            <span className="font-medium text-ink">
              {formatMinutesOfDay(settings.openMinute)} –{" "}
              {formatMinutesOfDay(settings.closeMinute)}
            </span>
            .
          </p>
          <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-signal-open-bg px-3 py-1 text-xs font-semibold text-signal-open">
            <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
            Pay cash at the counter — no online card required
          </div>
        </div>

        <BookingFlow
          settings={settings}
          todayBusinessDate={todayBusinessDate}
          initialConsoles={consoles}
          initialConsoleId={firstActive?.id ?? null}
          initialSlots={initialSlots}
        />
      </main>

      <footer className="border-t border-border-hairline py-6">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-ink-muted sm:px-6">
          <span>{settings.shopName}</span>
          <div className="flex items-center gap-4">
            <Link href="/booking" className="hover:text-ink hover:underline">
              Find or cancel booking
            </Link>
            <Link href="/admin" className="hover:text-ink hover:underline">
              Staff counter
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
