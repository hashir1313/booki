import Link from "next/link";
import { getDb } from "@/db";
import {
  BookingError,
  getShopSettings,
  lookupPublicBooking,
} from "@/lib/booking-service";
import {
  BookingTicket,
  type PublicTicketData,
} from "@/components/public/BookingTicket";

export const dynamic = "force-dynamic";

export default async function BookingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ phone?: string }>;
}) {
  const { code } = await params;
  const { phone = "" } = await searchParams;

  const db = getDb();
  const settings = await getShopSettings(db);

  let initialData: PublicTicketData | null = null;
  let initialError: string | null = null;

  if (phone.trim()) {
    try {
      initialData = await lookupPublicBooking(db, { code, phone });
    } catch (err) {
      if (err instanceof BookingError) {
        initialError = err.message;
      } else {
        initialError = "Could not load booking.";
      }
    }
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-border-hairline bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="font-display text-lg font-bold tracking-tight text-ink"
          >
            {settings.shopName}
          </Link>
          <Link
            href="/booking"
            className="text-sm font-medium text-ink-muted hover:text-ink"
          >
            Look up another
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <BookingTicket
          code={code}
          initialPhone={phone}
          initialData={initialData}
          initialError={initialError}
        />
      </main>
    </div>
  );
}
