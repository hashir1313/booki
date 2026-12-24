"use client";

import { useState, useMemo } from "react";
import { AlertCircle, Banknote, Loader2, X } from "lucide-react";
import type { ConsoleRow, ShopSettingsRow } from "@/db/schema";
import {
  calculatePrice,
  formatCurrency,
  formatDurationLabel,
  formatMinutesOfDay,
} from "@/lib/format";
import { localDateTimeToUtc } from "@/lib/slots";

export interface AdminBookingItem {
  id: string;
  bookingCode: string;
  consoleId: number;
  businessDate: string;
  startTime: string;
  endTime: string;
  customerName: string;
  customerPhone: string | null;
  notes: string | null;
  source: "online" | "walk_in";
  status: "booked" | "playing" | "completed" | "cancelled" | "no_show";
  hourlyRateSnapshot: number;
  totalPrice: number;
  paymentStatus: "unpaid" | "paid";
  cashCollected: number;
}

interface WalkInModalProps {
  consoles: ConsoleRow[];
  settings: ShopSettingsRow;
  businessDate: string;
  initialConsoleId: number;
  initialStartMinute: number;
  onClose: () => void;
  onCreated: () => void;
}

export function WalkInModal({
  consoles,
  settings,
  businessDate,
  initialConsoleId,
  initialStartMinute,
  onClose,
  onCreated,
}: WalkInModalProps) {
  const [consoleId, setConsoleId] = useState<number>(initialConsoleId);
  const [startMinute, setStartMinute] = useState<number>(initialStartMinute);
  const durationOptions =
    settings.slotIntervalMinutes === 30
      ? [30, 60, 90, 120, 180, 240]
      : [60, 120, 180, 240];
  const minDuration = settings.slotIntervalMinutes === 30 ? 30 : 60;
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [startPlaying, setStartPlaying] = useState(true);
  const [markPaid, setMarkPaid] = useState(false);
  const [customCash, setCustomCash] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedConsole = consoles.find((c) => c.id === consoleId) ?? consoles[0];
  const calculatedTotal = selectedConsole
    ? calculatePrice(selectedConsole.hourlyRate, durationMinutes)
    : 0;

  const startOptions = useMemo(() => {
    const step = Math.max(30, settings.slotIntervalMinutes);
    const items: number[] = [];
    for (let m = settings.openMinute; m + step <= settings.closeMinute; m += step) {
      items.push(m);
    }
    return items;
  }, [settings.openMinute, settings.closeMinute, settings.slotIntervalMinutes]);

  const maxAllowedDuration = Math.min(240, settings.closeMinute - startMinute);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const startUtc = localDateTimeToUtc(
        businessDate,
        startMinute,
        settings.timezone
      );
      const parsedCash =
        customCash.trim() !== "" ? Number(customCash) : calculatedTotal;

      const res = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consoleId,
          businessDate,
          startTime: startUtc.toISOString(),
          durationMinutes,
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          notes: notes.trim() || undefined,
          initialStatus: startPlaying ? "playing" : "booked",
          markPaid,
          cashCollected: markPaid ? Math.max(0, Math.round(parsedCash)) : 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create walk-in booking.");
        return;
      }
      onCreated();
    } catch {
      setError("Network error while saving walk-in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="walkin-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
    >
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-border-hairline bg-surface p-5 sm:rounded-2xl sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 id="walkin-title" className="text-lg font-bold text-ink">
              Add walk-in
            </h2>
            <p className="text-xs text-ink-muted">
              Immediately blocks this console on the public schedule.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close walk-in modal"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="walkin-console"
              className="mb-1 block text-xs font-semibold text-ink"
            >
              Console
            </label>
            <select
              id="walkin-console"
              value={consoleId}
              onChange={(e) => setConsoleId(Number(e.target.value))}
              className="h-11 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3 text-sm font-medium text-ink focus:border-ink focus:bg-surface focus:outline-none"
            >
              {consoles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({formatCurrency(c.hourlyRate, settings.currency)}/hr)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="walkin-start"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Start time ({businessDate})
              </label>
              <select
                id="walkin-start"
                value={startMinute}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setStartMinute(next);
                  const maxDur = Math.min(240, settings.closeMinute - next);
                  if (durationMinutes > maxDur) {
                    setDurationMinutes(Math.max(minDuration, maxDur));
                  }
                }}
                className="h-11 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3 font-mono text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
              >
                {startOptions.map((m) => (
                  <option key={m} value={m}>
                    {formatMinutesOfDay(m)}
                    {m >= 1440 ? " (+1d)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="walkin-duration"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Duration
              </label>
              <select
                id="walkin-duration"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="h-11 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3 text-sm font-medium text-ink focus:border-ink focus:bg-surface focus:outline-none"
              >
                {durationOptions
                  .filter((d) => d <= maxAllowedDuration)
                  .map((d) => (
                    <option key={d} value={d}>
                      {formatDurationLabel(d)}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="walkin-name"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Name <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="walkin-name"
                type="text"
                placeholder="Walk-in"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="h-10 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3 text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="walkin-phone"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Phone <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="walkin-phone"
                type="tel"
                placeholder="0300..."
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="h-10 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3 text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="walkin-notes"
              className="mb-1 block text-xs font-semibold text-ink"
            >
              Note <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <input
              id="walkin-notes"
              type="text"
              placeholder="e.g. 2 controllers"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="h-10 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3 text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
            />
          </div>

          <div className="space-y-2.5 rounded-xl border border-border-hairline bg-canvas p-3.5">
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5 font-medium text-ink">
                <Banknote className="h-4 w-4 text-signal-open" />
                Session total
              </span>
              <span className="font-mono text-base font-bold tabular-nums text-ink">
                {formatCurrency(calculatedTotal, settings.currency)}
              </span>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={startPlaying}
                onChange={(e) => setStartPlaying(e.target.checked)}
                className="h-4 w-4 rounded accent-ink"
              />
              Check in now (mark Playing)
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={markPaid}
                onChange={(e) => setMarkPaid(e.target.checked)}
                className="h-4 w-4 rounded accent-ink"
              />
              Mark cash paid upfront
            </label>

            {markPaid ? (
              <div className="pt-1">
                <label
                  htmlFor="walkin-cash"
                  className="mb-1 block text-xs text-ink-muted"
                >
                  Cash received ({settings.currency})
                </label>
                <input
                  id="walkin-cash"
                  type="number"
                  min={0}
                  step={1}
                  placeholder={String(calculatedTotal)}
                  value={customCash}
                  onChange={(e) => setCustomCash(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border-hairline bg-surface px-3 font-mono text-sm tabular-nums text-ink focus:border-ink focus:outline-none"
                />
              </div>
            ) : null}
          </div>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-signal-danger-bg px-3 py-2.5 text-sm text-signal-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-xl border border-border-hairline bg-surface text-sm font-medium text-ink hover:border-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex h-11 flex-[1.6] items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-semibold text-surface hover:opacity-92 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              Save walk-in
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
