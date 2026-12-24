"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  AlertCircle,
  Banknote,
  Clock,
  MessageCircle,
  Loader2,
  ArrowLeft,
} from "lucide-react";
import {
  formatCurrency,
  formatDurationLabel,
  formatTimeInZone,
  normalizePhone,
} from "@/lib/format";

export interface PublicTicketData {
  booking: {
    bookingCode: string;
    consoleId: number;
    consoleName: string;
    businessDate: string;
    startTime: string;
    endTime: string;
    customerName: string;
    notes: string | null;
    status: "booked" | "playing" | "completed" | "cancelled" | "no_show";
    hourlyRateSnapshot: number;
    totalPrice: number;
    paymentStatus: "unpaid" | "paid";
    cashCollected: number;
  };
  settings: {
    shopName: string;
    currency: string;
    timezone: string;
    gracePeriodMinutes: number;
  };
}

const STATUS_STYLES: Record<
  PublicTicketData["booking"]["status"],
  { label: string; className: string }
> = {
  booked: {
    label: "Confirmed",
    className: "bg-signal-open-bg text-signal-open",
  },
  playing: {
    label: "Playing now",
    className: "bg-signal-warn-bg text-signal-warn",
  },
  completed: {
    label: "Completed",
    className: "bg-surface-muted text-ink-muted",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-signal-danger-bg text-signal-danger",
  },
  no_show: {
    label: "No-show",
    className: "bg-signal-danger-bg text-signal-danger",
  },
};

export function BookingTicket({
  code,
  initialPhone,
  initialData,
  initialError,
}: {
  code: string;
  initialPhone: string;
  initialData: PublicTicketData | null;
  initialError: string | null;
}) {
  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [verifiedPhone, setVerifiedPhone] = useState(initialPhone);
  const [data, setData] = useState<PublicTicketData | null>(initialData);
  const [error, setError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);

  const [copied, setCopied] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // If navigated without ?phone= in URL, check sessionStorage for recent booking
  useEffect(() => {
    if (data || verifiedPhone) return;
    try {
      const saved = sessionStorage.getItem(`booki_phone_${code.toUpperCase()}`);
      if (saved) {
        setPhoneInput(saved);
        void fetchTicket(code, saved);
      }
    } catch {
      // ignore
    }
  }, [code, data, verifiedPhone]);

  async function fetchTicket(bookingCode: string, phone: string) {
    setLoading(true);
    setError(null);
    try {
      const normalized = normalizePhone(phone);
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(bookingCode)}?phone=${encodeURIComponent(normalized)}`,
        { cache: "no-store" }
      );
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Booking not found.");
        setData(null);
        return;
      }
      setData(body);
      setVerifiedPhone(normalized);
    } catch {
      setError("Network error while loading your booking.");
    } finally {
      setLoading(false);
    }
  }

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    await fetchTicket(code, phoneInput);
  }

  async function handleCopy() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.booking.bookingCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  async function handleCancel() {
    if (!data) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(data.booking.bookingCode)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: verifiedPhone, action: "cancel" }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        setCancelError(body.error || "Could not cancel booking.");
        return;
      }
      setData({
        ...data,
        booking: { ...data.booking, status: "cancelled" },
      });
      setConfirmCancel(false);
    } catch {
      setCancelError("Network error while cancelling. Please try again.");
    } finally {
      setCancelling(false);
    }
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-border-hairline bg-surface p-6">
        <h1 className="text-xl font-bold text-ink">
          View booking <span className="font-mono">{code.toUpperCase()}</span>
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Enter the phone number used when reserving this console.
        </p>

        <form onSubmit={handleUnlock} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="unlock-phone"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              Phone number
            </label>
            <input
              id="unlock-phone"
              type="tel"
              inputMode="tel"
              required
              placeholder="0300 1234567"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              className="h-12 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3.5 text-base text-ink focus:border-ink focus:bg-surface focus:outline-none"
            />
          </div>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-signal-danger/30 bg-signal-danger-bg px-3.5 py-2.5 text-sm text-signal-danger"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-semibold text-surface hover:opacity-92 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            Show booking ticket
          </button>
        </form>
      </div>
    );
  }

  const { booking, settings } = data;
  const statusMeta = STATUS_STYLES[booking.status];
  const durationMinutes = Math.round(
    (new Date(booking.endTime).getTime() -
      new Date(booking.startTime).getTime()) /
      60_000
  );
  const canSelfCancel =
    booking.status === "booked" &&
    new Date(booking.startTime).getTime() > Date.now();

  const whatsappNumber = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "").replace(
    /\D/g,
    ""
  );
  const whatsappText = encodeURIComponent(
    `Booking ${booking.bookingCode} at ${settings.shopName}\nConsole: ${booking.consoleName}\nDate: ${booking.businessDate}\nTime: ${formatTimeInZone(booking.startTime, settings.timezone)} – ${formatTimeInZone(booking.endTime, settings.timezone)}\nCash due: ${formatCurrency(booking.totalPrice, settings.currency)}`
  );
  const whatsappHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${whatsappText}`
    : `https://wa.me/?text=${whatsappText}`;

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Book another slot
      </Link>

      <div className="overflow-hidden rounded-2xl border border-border-hairline bg-surface">
        {/* Top Ticket Band */}
        <div className="border-b border-dashed border-border-hairline bg-canvas/70 px-5 py-5 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-ink-muted">Booking code</p>
              <div className="mt-1 flex items-center gap-2">
                <h1 className="font-mono text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                  {booking.bookingCode}
                </h1>
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label="Copy booking code"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-hairline bg-surface text-ink-muted hover:border-ink hover:text-ink"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-signal-open" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${statusMeta.className}`}
            >
              {statusMeta.label}
            </span>
          </div>
          <p className="mt-2 text-sm text-ink-muted">
            Show this code at the counter when you arrive.
          </p>
        </div>

        {/* Ticket Details */}
        <div className="space-y-4 px-5 py-5 sm:px-6">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
            <div className="col-span-2">
              <dt className="text-xs text-ink-muted">Console</dt>
              <dd className="mt-0.5 text-base font-semibold text-ink">
                {booking.consoleName}
              </dd>
            </div>

            <div>
              <dt className="text-xs text-ink-muted">Date</dt>
              <dd className="mt-0.5 font-medium text-ink">
                {booking.businessDate}
              </dd>
            </div>

            <div>
              <dt className="text-xs text-ink-muted">Time</dt>
              <dd className="mt-0.5 font-mono font-medium tabular-nums text-ink">
                {formatTimeInZone(booking.startTime, settings.timezone)} –{" "}
                {formatTimeInZone(booking.endTime, settings.timezone)}
              </dd>
            </div>

            <div>
              <dt className="text-xs text-ink-muted">Duration</dt>
              <dd className="mt-0.5 font-medium text-ink">
                {formatDurationLabel(durationMinutes)}
              </dd>
            </div>

            <div>
              <dt className="text-xs text-ink-muted">Name</dt>
              <dd className="mt-0.5 font-medium text-ink">
                {booking.customerName}
              </dd>
            </div>

            {booking.notes ? (
              <div className="col-span-2">
                <dt className="text-xs text-ink-muted">Note</dt>
                <dd className="mt-0.5 text-ink">{booking.notes}</dd>
              </div>
            ) : null}
          </dl>

          {/* Cash Total Box */}
          <div className="flex items-center justify-between rounded-xl border border-border-hairline bg-canvas px-4 py-3.5">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                {booking.paymentStatus === "paid"
                  ? "Cash paid at counter"
                  : "Cash due at counter"}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {formatCurrency(booking.hourlyRateSnapshot, settings.currency)}
                /hr
              </p>
            </div>
            <p className="font-mono text-xl font-bold tabular-nums text-ink">
              {formatCurrency(booking.totalPrice, settings.currency)}
            </p>
          </div>

          {booking.status === "booked" ? (
            <div className="flex items-start gap-2.5 rounded-xl bg-signal-warn-bg/70 px-3.5 py-3 text-xs text-signal-warn">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Please arrive on time. Slots are held for{" "}
                <strong>{settings.gracePeriodMinutes} minutes</strong> past
                start time before staff may release the console.
              </span>
            </div>
          ) : null}

          {cancelError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-signal-danger-bg px-3.5 py-2.5 text-sm text-signal-danger"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{cancelError}</span>
            </div>
          ) : null}

          {/* Actions */}
          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-border-hairline bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Save to WhatsApp
            </a>

            {canSelfCancel && !confirmCancel ? (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="flex h-11 items-center justify-center rounded-xl border border-signal-danger/30 bg-surface px-4 text-sm font-semibold text-signal-danger hover:bg-signal-danger-bg"
              >
                Cancel booking
              </button>
            ) : null}
          </div>

          {confirmCancel ? (
            <div className="rounded-xl border border-signal-danger/30 bg-signal-danger-bg p-3.5">
              <p className="text-sm font-medium text-signal-danger">
                Cancel this reservation and free the slot?
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancel}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-signal-danger px-3.5 text-sm font-semibold text-surface disabled:opacity-60"
                >
                  {cancelling ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  Yes, cancel it
                </button>
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => setConfirmCancel(false)}
                  className="h-10 rounded-lg border border-border-hairline bg-surface px-3.5 text-sm font-medium text-ink"
                >
                  Keep booking
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
