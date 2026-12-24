"use client";

import { useState } from "react";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  Plus,
  UserX,
  X,
  XCircle,
} from "lucide-react";
import type { ConsoleRow, ShopSettingsRow } from "@/db/schema";
import type { AdminBookingAction } from "@/lib/booking-service";
import type { AdminBookingItem } from "./WalkInModal";
import {
  formatCurrency,
  formatDurationLabel,
  formatTimeInZone,
} from "@/lib/format";

interface BookingDrawerProps {
  booking: AdminBookingItem;
  consoleItem: ConsoleRow | undefined;
  settings: ShopSettingsRow;
  onClose: () => void;
  onUpdated: () => void;
}

export function BookingDrawer({
  booking,
  consoleItem,
  settings,
  onClose,
  onUpdated,
}: BookingDrawerProps) {
  const [cashInput, setCashInput] = useState(
    String(booking.cashCollected > 0 ? booking.cashCollected : booking.totalPrice)
  );
  const [endEarly, setEndEarly] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const durationMinutes = Math.round(
    (new Date(booking.endTime).getTime() -
      new Date(booking.startTime).getTime()) /
      60_000
  );

  const isActive = booking.status === "booked" || booking.status === "playing";
  const canEndEarly =
    booking.status === "playing" &&
    Date.now() > new Date(booking.startTime).getTime() &&
    Date.now() < new Date(booking.endTime).getTime();

  async function runAction(
    action: AdminBookingAction,
    extra?: { markPaid?: boolean; cashCollected?: number; endEarly?: boolean }
  ) {
    setError(null);
    setBusyAction(action + (extra?.markPaid ? "_paid" : ""));
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...extra,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Action failed.");
        return;
      }
      onUpdated();
    } catch {
      setError("Network error while updating booking.");
    } finally {
      setBusyAction(null);
    }
  }

  const parsedCash = Math.max(0, Math.round(Number(cashInput) || 0));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-ink/40"
    >
      <div className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-border-hairline bg-surface p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-ink">
                {booking.bookingCode}
              </span>
              <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-medium text-ink-muted">
                {booking.source === "online" ? "Online" : "Walk-in"}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${
                  booking.status === "playing"
                    ? "bg-signal-warn-bg text-signal-warn"
                    : booking.status === "booked"
                      ? "bg-signal-open-bg text-signal-open"
                      : booking.status === "completed"
                        ? "bg-surface-muted text-ink"
                        : "bg-signal-danger-bg text-signal-danger"
                }`}
              >
                {booking.status.replace("_", " ")}
              </span>
            </div>
            <h2 id="drawer-title" className="mt-1.5 text-xl font-bold text-ink">
              {booking.customerName}
            </h2>
            {booking.customerPhone ? (
              <p className="font-mono text-sm text-ink-muted">
                {booking.customerPhone}
              </p>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking details"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary Grid */}
        <div className="mt-5 rounded-xl border border-border-hairline bg-canvas p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-ink-muted">Console</span>
            <span className="font-semibold text-ink">
              {consoleItem?.name ?? `Console #${booking.consoleId}`}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-ink-muted">Time</span>
            <span className="font-mono font-medium tabular-nums text-ink">
              {formatTimeInZone(booking.startTime, settings.timezone)} –{" "}
              {formatTimeInZone(booking.endTime, settings.timezone)} (
              {formatDurationLabel(durationMinutes)})
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-ink-muted">Rate snapshot</span>
            <span className="font-mono tabular-nums text-ink">
              {formatCurrency(booking.hourlyRateSnapshot, settings.currency)}/hr
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-border-hairline pt-2">
            <span className="font-medium text-ink">Total due</span>
            <span className="font-mono text-base font-bold tabular-nums text-ink">
              {formatCurrency(booking.totalPrice, settings.currency)}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between">
            <span className="text-ink-muted">Cash collected</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                booking.paymentStatus === "paid"
                  ? "text-signal-open"
                  : "text-signal-warn"
              }`}
            >
              {booking.paymentStatus === "paid"
                ? `Paid · ${formatCurrency(booking.cashCollected, settings.currency)}`
                : `Unpaid (${formatCurrency(booking.cashCollected, settings.currency)})`}
            </span>
          </div>
          {booking.notes ? (
            <div className="mt-2.5 border-t border-border-hairline pt-2 text-xs text-ink-muted">
              <strong className="text-ink">Note:</strong> {booking.notes}
            </div>
          ) : null}
        </div>

        {/* Cash Settlement Field */}
        {booking.status !== "cancelled" && booking.status !== "no_show" ? (
          <div className="mt-5">
            <label
              htmlFor="drawer-cash-input"
              className="mb-1.5 block text-xs font-semibold text-ink"
            >
              Cash amount to record ({settings.currency})
            </label>
            <input
              id="drawer-cash-input"
              type="number"
              min={0}
              step={1}
              value={cashInput}
              onChange={(e) => setCashInput(e.target.value)}
              className="h-11 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3.5 font-mono text-base font-semibold tabular-nums text-ink focus:border-ink focus:bg-surface focus:outline-none"
            />
            <p className="mt-1 text-xs text-ink-muted">
              Pre-filled with session total; adjust for discounts or partial cash.
            </p>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl bg-signal-danger-bg px-3.5 py-2.5 text-sm text-signal-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Action Buttons */}
        <div className="mt-5 space-y-2.5">
          {booking.status === "booked" ? (
            <>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => runAction("check_in")}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-semibold text-surface hover:opacity-92 disabled:opacity-60"
              >
                {busyAction === "check_in" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Check in (Start playing)
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  runAction("check_in", {
                    markPaid: true,
                    cashCollected: parsedCash,
                  })
                }
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-signal-open px-4 text-sm font-semibold text-surface hover:opacity-92 disabled:opacity-60"
              >
                {busyAction === "check_in_paid" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Banknote className="h-4 w-4" />
                )}
                Check in &amp; mark cash paid (
                {formatCurrency(parsedCash, settings.currency)})
              </button>
            </>
          ) : null}

          {booking.status === "playing" ? (
            <>
              {canEndEarly ? (
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border-hairline bg-canvas/60 px-3 py-2 text-xs text-ink">
                  <input
                    type="checkbox"
                    checked={endEarly}
                    onChange={(e) => setEndEarly(e.target.checked)}
                    className="h-4 w-4 accent-ink"
                  />
                  End session early &amp; free remaining time
                </label>
              ) : null}

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  runAction("complete", {
                    markPaid: true,
                    cashCollected: parsedCash,
                    endEarly,
                  })
                }
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-signal-open px-4 text-sm font-semibold text-surface hover:opacity-92 disabled:opacity-60"
              >
                {busyAction === "complete_paid" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Complete &amp; collect{" "}
                {formatCurrency(parsedCash, settings.currency)}
              </button>
            </>
          ) : null}

          {booking.status !== "cancelled" &&
          booking.status !== "no_show" &&
          booking.paymentStatus === "unpaid" ? (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                runAction("mark_paid", { cashCollected: parsedCash })
              }
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-signal-open/40 bg-signal-open-bg px-4 text-sm font-semibold text-signal-open hover:opacity-90 disabled:opacity-60"
            >
              {busyAction === "mark_paid" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Banknote className="h-4 w-4" />
              )}
              Mark cash paid ({formatCurrency(parsedCash, settings.currency)})
            </button>
          ) : null}

          {isActive ? (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => runAction("extend")}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border-hairline bg-surface px-4 text-sm font-semibold text-ink hover:border-ink disabled:opacity-60"
            >
              {busyAction === "extend" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Extend session +1 hr
            </button>
          ) : null}

          {isActive ? (
            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-border-hairline">
              {booking.status === "booked" ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => runAction("no_show")}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-signal-danger/30 bg-surface px-3 text-xs font-semibold text-signal-danger hover:bg-signal-danger-bg disabled:opacity-60"
                >
                  {busyAction === "no_show" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserX className="h-3.5 w-3.5" />
                  )}
                  Mark No-Show
                </button>
              ) : null}

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => runAction("cancel")}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border border-signal-danger/30 bg-surface px-3 text-xs font-semibold text-signal-danger hover:bg-signal-danger-bg disabled:opacity-60 ${
                  booking.status !== "booked" ? "col-span-2" : ""
                }`}
              >
                {busyAction === "cancel" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <XCircle className="h-3.5 w-3.5" />
                )}
                Cancel &amp; free slot
              </button>
            </div>
          ) : null}

          {booking.status === "booked" ? (
            <p className="flex items-center gap-1.5 pt-1 text-xs text-ink-muted">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              Grace period: {settings.gracePeriodMinutes} min past start time.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
