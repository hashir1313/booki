"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";
import { normalizePhone } from "@/lib/format";

export default function BookingLookupPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanPhone = normalizePhone(phone);
    if (!cleanCode) {
      setError("Enter your booking code (for example BK-4821).");
      return;
    }
    if (cleanPhone.length < 7) {
      setError("Enter the phone number used for your booking.");
      return;
    }
    setError(null);
    router.push(
      `/booking/${encodeURIComponent(cleanCode)}?phone=${encodeURIComponent(cleanPhone)}`
    );
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-border-hairline bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="font-display text-lg font-bold tracking-tight text-ink"
          >
            {process.env.NEXT_PUBLIC_SHOP_NAME || "Booki Gaming Zone"}
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Book a slot
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 py-10 sm:px-6 sm:py-16">
        <div className="rounded-2xl border border-border-hairline bg-surface p-6">
          <h1 className="text-2xl font-bold text-ink">Find your booking</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Check your session time, cash total, or cancel before it starts.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="lookup-code"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Booking code
              </label>
              <input
                id="lookup-code"
                type="text"
                required
                placeholder="BK-4821"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="h-12 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3.5 font-mono text-base uppercase text-ink placeholder:text-ink-muted/60 focus:border-ink focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="lookup-phone"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Phone number
              </label>
              <input
                id="lookup-phone"
                type="tel"
                inputMode="tel"
                required
                placeholder="0300 1234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-12 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3.5 text-base text-ink placeholder:text-ink-muted/60 focus:border-ink focus:bg-surface focus:outline-none"
              />
            </div>

            {error ? (
              <p role="alert" className="text-sm text-signal-danger">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-semibold text-surface hover:opacity-92"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Find booking
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
