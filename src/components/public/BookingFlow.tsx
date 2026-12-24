"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Clock,
  Gamepad2,
  AlertCircle,
  Loader2,
  Banknote,
} from "lucide-react";
import type { PublicConsoleSummary } from "@/lib/booking-service";
import type { ShopSettingsRow } from "@/db/schema";
import type { AvailableSlot } from "@/lib/slots";
import {
  calculatePrice,
  formatCurrency,
  formatDateHeading,
  formatDurationLabel,
  formatMinutesOfDay,
  formatTimeInZone,
  normalizePhone,
} from "@/lib/format";
import { getBusinessDateRange } from "@/lib/slots";

interface BookingFlowProps {
  settings: ShopSettingsRow;
  todayBusinessDate: string;
  initialConsoles: PublicConsoleSummary[];
  initialConsoleId: number | null;
  initialSlots: AvailableSlot[];
}

export function BookingFlow({
  settings,
  todayBusinessDate,
  initialConsoles,
  initialConsoleId,
  initialSlots,
}: BookingFlowProps) {
  const router = useRouter();
  const slotSectionRef = useRef<HTMLElement | null>(null);

  const [selectedConsoleId, setSelectedConsoleId] = useState<number | null>(
    initialConsoleId
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayBusinessDate);
  const [slots, setSlots] = useState<AvailableSlot[]>(initialSlots);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);

  const [selectedSlotStart, setSelectedSlotStart] = useState<string | null>(
    () => initialSlots.find((s) => s.isAvailable)?.startTime ?? null
  );
  const [selectedDuration, setSelectedDuration] = useState<number>(60);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const dates = getBusinessDateRange(
    todayBusinessDate,
    Math.max(1, settings.maxAdvanceDays)
  );

  const selectedConsole =
    initialConsoles.find((c) => c.id === selectedConsoleId) ?? null;

  const selectedSlot =
    slots.find((s) => s.startTime === selectedSlotStart && s.isAvailable) ?? null;

  const hasInitialFetched = useRef(true);
  const fetchSeqRef = useRef(0);

  async function fetchSlots(consoleId: number, date: string) {
    const seq = ++fetchSeqRef.current;
    setLoadingSlots(true);
    setSlotsError(null);
    try {
      const res = await fetch(
        `/api/availability?consoleId=${consoleId}&date=${encodeURIComponent(date)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (seq !== fetchSeqRef.current) return;
      if (!res.ok) {
        setSlots([]);
        setSelectedSlotStart(null);
        setSlotsError(data.error || "Could not load available times.");
        return;
      }
      const nextSlots: AvailableSlot[] = data.slots ?? [];
      setSlots(nextSlots);
      const firstOpen = nextSlots.find((s) => s.isAvailable) ?? null;
      setSelectedSlotStart(firstOpen?.startTime ?? null);
      if (firstOpen) {
        setSelectedDuration((prev) =>
          firstOpen.availableDurations.includes(prev)
            ? prev
            : firstOpen.availableDurations[0] ?? 60
        );
      }
    } catch {
      if (seq !== fetchSeqRef.current) return;
      setSlotsError("Network error while checking open times. Tap to retry.");
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoadingSlots(false);
      }
    }
  }

  useEffect(() => {
    if (hasInitialFetched.current) {
      hasInitialFetched.current = false;
      return;
    }
    if (selectedConsoleId === null) return;
    fetchSlots(selectedConsoleId, selectedDate);
  }, [selectedConsoleId, selectedDate]);

  function handleSelectConsole(c: PublicConsoleSummary) {
    if (!c.isActive) return;
    setSubmitError(null);
    setSelectedConsoleId(c.id);
    if (window.innerWidth < 768) {
      setTimeout(() => {
        slotSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 60);
    }
  }

  function handleSelectSlot(slot: AvailableSlot) {
    if (!slot.isAvailable) return;
    setSubmitError(null);
    setSelectedSlotStart(slot.startTime);
    if (!slot.availableDurations.includes(selectedDuration)) {
      setSelectedDuration(slot.availableDurations[0] ?? 60);
    }
  }

  const totalCash =
    selectedConsole && selectedSlot
      ? calculatePrice(selectedConsole.hourlyRate, selectedDuration)
      : 0;

  const computedEndTime =
    selectedSlot !== null
      ? new Date(
          new Date(selectedSlot.startTime).getTime() + selectedDuration * 60_000
        )
      : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedConsole || !selectedSlot) return;

    setSubmitError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consoleId: selectedConsole.id,
          businessDate: selectedDate,
          startTime: selectedSlot.startTime,
          durationMinutes: selectedDuration,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          notes: notes.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSubmitError(
          data.error || "Could not complete your booking. Please try again."
        );
        if (res.status === 409) {
          await fetchSlots(selectedConsole.id, selectedDate);
        }
        return;
      }

      const code = data.booking.bookingCode as string;
      const phoneDigits = normalizePhone(customerPhone);
      try {
        sessionStorage.setItem(`booki_phone_${code}`, phoneDigits);
      } catch {
        // Ignore storage errors in restricted contexts
      }
      router.push(
        `/booking/${encodeURIComponent(code)}?phone=${encodeURIComponent(phoneDigits)}`
      );
    } catch {
      setSubmitError("Connection lost. Check your internet and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const openSlotsCount = slots.filter((s) => s.isAvailable).length;
  const durationOptions =
    settings.slotIntervalMinutes === 30
      ? [30, 60, 90, 120, 180, 240]
      : [60, 120, 180, 240];

  return (
    <div className="space-y-8">
      {/* Step 1: Console Selection */}
      <section aria-labelledby="consoles-heading">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2
            id="consoles-heading"
            className="text-lg font-semibold text-ink sm:text-xl"
          >
            Choose a console
          </h2>
          <span className="text-sm text-ink-muted">
            {formatMinutesOfDay(settings.openMinute)} –{" "}
            {formatMinutesOfDay(settings.closeMinute)}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {initialConsoles.map((consoleItem) => {
            const isSelected = consoleItem.id === selectedConsoleId;
            return (
              <button
                key={consoleItem.id}
                type="button"
                disabled={!consoleItem.isActive}
                onClick={() => handleSelectConsole(consoleItem)}
                aria-pressed={isSelected}
                className={`group relative flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  !consoleItem.isActive
                    ? "cursor-not-allowed border-border-hairline bg-surface-muted/60 opacity-65"
                    : isSelected
                      ? "border-ink bg-surface ring-1 ring-ink"
                      : "border-border-hairline bg-surface hover:border-ink/40"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-display text-base font-semibold leading-snug text-ink">
                      {consoleItem.name}
                    </span>
                    {isSelected ? (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-surface">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    ) : (
                      <Gamepad2
                        className="h-4 w-4 shrink-0 text-ink-muted"
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  {consoleItem.description ? (
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                      {consoleItem.description}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border-hairline/80 pt-3">
                  <span className="font-mono text-base font-semibold tabular-nums text-ink">
                    {formatCurrency(consoleItem.hourlyRate, settings.currency)}
                    <span className="font-sans text-xs font-normal text-ink-muted">
                      /hr
                    </span>
                  </span>

                  {!consoleItem.isActive ? (
                    <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                      Unavailable
                    </span>
                  ) : consoleItem.isFreeNow ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-signal-open-bg px-2.5 py-0.5 text-xs font-semibold text-signal-open">
                      <span className="h-1.5 w-1.5 rounded-full bg-signal-open" />
                      Free now
                    </span>
                  ) : consoleItem.nextAvailableLabel ? (
                    <span className="text-xs font-medium text-ink-muted">
                      Next: {consoleItem.nextAvailableLabel}
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-ink-muted">
                      Booked today
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2 & 3: Date, Time & Duration */}
      {selectedConsole ? (
        <section
          ref={slotSectionRef}
          aria-labelledby="time-heading"
          className="rounded-2xl border border-border-hairline bg-surface p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="time-heading"
              className="text-lg font-semibold text-ink sm:text-xl"
            >
              Pick day &amp; start time
            </h2>
            <span className="text-sm text-ink-muted">
              {selectedConsole.name} ·{" "}
              <strong className="font-mono font-semibold text-ink tabular-nums">
                {formatCurrency(selectedConsole.hourlyRate, settings.currency)}/hr
              </strong>
            </span>
          </div>

          {/* Date strip */}
          <div
            role="tablist"
            aria-label="Booking dates"
            className="mt-4 flex gap-2 overflow-x-auto pb-1"
          >
            {dates.map((dateStr) => {
              const heading = formatDateHeading(dateStr, todayBusinessDate);
              const active = dateStr === selectedDate;
              return (
                <button
                  key={dateStr}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setSelectedDate(dateStr)}
                  className={`flex min-w-[84px] shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    active
                      ? "border-ink bg-ink text-surface"
                      : "border-border-hairline bg-canvas/50 text-ink hover:border-ink/40"
                  }`}
                >
                  <span className="text-xs font-semibold">{heading.short}</span>
                  <span
                    className={`mt-0.5 text-xs ${active ? "text-surface/80" : "text-ink-muted"}`}
                  >
                    {heading.sub}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Time slots */}
          <div className="mt-5">
            <div className="mb-2.5 flex items-center justify-between text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {loadingSlots
                  ? "Checking live availability..."
                  : `${openSlotsCount} open ${openSlotsCount === 1 ? "slot" : "slots"}`}
              </span>
              <span>Times in shop local time</span>
            </div>

            {slotsError ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-signal-danger/30 bg-signal-danger-bg px-3.5 py-3 text-sm text-signal-danger">
                <span className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {slotsError}
                </span>
                <button
                  type="button"
                  onClick={() => fetchSlots(selectedConsole.id, selectedDate)}
                  className="shrink-0 font-semibold underline underline-offset-2"
                >
                  Retry
                </button>
              </div>
            ) : loadingSlots ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-7">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-11 animate-pulse rounded-xl bg-surface-muted"
                  />
                ))}
              </div>
            ) : openSlotsCount === 0 ? (
              <div className="rounded-xl border border-border-hairline bg-canvas/60 px-4 py-6 text-center">
                <p className="text-sm font-medium text-ink">
                  No open slots left on this day for {selectedConsole.name}.
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Try another day above or pick a different console.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-7">
                {slots.map((slot) => {
                  const isSelected = selectedSlotStart === slot.startTime;
                  return (
                    <button
                      key={slot.startTime}
                      type="button"
                      disabled={!slot.isAvailable}
                      onClick={() => handleSelectSlot(slot)}
                      aria-pressed={isSelected}
                      className={`min-h-[44px] rounded-xl border px-2 py-2 text-center font-mono text-sm font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                        !slot.isAvailable
                          ? "cursor-not-allowed border-border-hairline/60 bg-surface-muted/50 text-ink-muted/50 line-through"
                          : isSelected
                            ? "border-ink bg-ink text-surface"
                            : "border-border-hairline bg-surface text-ink hover:border-ink"
                      }`}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Duration selector */}
          {selectedSlot ? (
            <div className="mt-6 border-t border-border-hairline pt-5">
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-ink">
                  How long?
                </span>
                <span className="text-xs text-ink-muted">
                  Up to {formatDurationLabel(selectedSlot.maxDurationMinutes)}{" "}
                  open from {selectedSlot.label}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {durationOptions.map((dur) => {
                  const allowed = selectedSlot.availableDurations.includes(dur);
                  const active = selectedDuration === dur;
                  const price = calculatePrice(selectedConsole.hourlyRate, dur);
                  return (
                    <button
                      key={dur}
                      type="button"
                      disabled={!allowed}
                      onClick={() => setSelectedDuration(dur)}
                      aria-pressed={active}
                      className={`flex min-h-[56px] flex-col items-center justify-center rounded-xl border px-2 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                        !allowed
                          ? "cursor-not-allowed border-border-hairline/50 bg-surface-muted/40 text-ink-muted/45"
                          : active
                            ? "border-ink bg-ink text-surface"
                            : "border-border-hairline bg-canvas/40 text-ink hover:border-ink"
                      }`}
                    >
                      <span className="text-sm font-semibold">
                        {formatDurationLabel(dur)}
                      </span>
                      <span
                        className={`mt-0.5 font-mono text-xs tabular-nums ${
                          active
                            ? "text-surface/85"
                            : allowed
                              ? "text-ink-muted"
                              : "text-ink-muted/40"
                        }`}
                      >
                        {formatCurrency(price, settings.currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Step 4: Details & Cash Confirmation */}
      {selectedConsole && selectedSlot && computedEndTime ? (
        <section
          aria-labelledby="reserve-heading"
          className="rounded-2xl border border-border-hairline bg-surface p-4 sm:p-6"
        >
          <h2
            id="reserve-heading"
            className="text-lg font-semibold text-ink sm:text-xl"
          >
            Your details
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            No account needed. Pay in cash when you arrive at the counter.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="customer-name"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  Your name
                </label>
                <input
                  id="customer-name"
                  name="customerName"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                  placeholder="e.g. Hamza Khan"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="h-12 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3.5 text-base text-ink placeholder:text-ink-muted/60 focus:border-ink focus:bg-surface focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="customer-phone"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  Phone number
                </label>
                <input
                  id="customer-phone"
                  name="customerPhone"
                  type="tel"
                  inputMode="tel"
                  required
                  autoComplete="tel"
                  placeholder="0300 1234567"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="h-12 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3.5 text-base text-ink placeholder:text-ink-muted/60 focus:border-ink focus:bg-surface focus:outline-none"
                />
                <p className="mt-1 text-xs text-ink-muted">
                  Used to look up or cancel your booking.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="booking-notes"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Note <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="booking-notes"
                name="notes"
                type="text"
                maxLength={240}
                placeholder="e.g. 2 controllers, FC 25 ready"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="h-12 w-full rounded-xl border border-border-hairline bg-canvas/40 px-3.5 text-base text-ink placeholder:text-ink-muted/60 focus:border-ink focus:bg-surface focus:outline-none"
              />
            </div>

            {/* Cash Summary Box */}
            <div className="rounded-xl border border-border-hairline bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <p className="font-semibold text-ink">
                    {selectedConsole.name}
                  </p>
                  <p className="mt-0.5 text-ink-muted">
                    {formatDateHeading(selectedDate, todayBusinessDate).full} ·{" "}
                    <span className="font-mono text-ink tabular-nums">
                      {formatTimeInZone(selectedSlot.startTime, settings.timezone)}{" "}
                      – {formatTimeInZone(computedEndTime, settings.timezone)}
                    </span>{" "}
                    ({formatDurationLabel(selectedDuration)})
                  </p>
                </div>

                <div className="text-right">
                  <p className="flex items-center justify-end gap-1 text-xs font-medium text-signal-open">
                    <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                    Pay cash at counter
                  </p>
                  <p className="font-mono text-xl font-semibold tabular-nums text-ink">
                    {formatCurrency(totalCash, settings.currency)}
                  </p>
                </div>
              </div>
              <p className="mt-2.5 border-t border-border-hairline/80 pt-2.5 text-xs text-ink-muted">
                We hold your console for {settings.gracePeriodMinutes} minutes
                past start time. Max 2 active bookings per phone number.
              </p>
            </div>

            {submitError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-signal-danger/30 bg-signal-danger-bg px-3.5 py-3 text-sm text-signal-danger"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{submitError}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-ink px-5 text-base font-semibold text-surface transition-opacity hover:opacity-92 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {submitting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Reserving slot...
                </>
              ) : (
                <>
                  Reserve slot · {formatCurrency(totalCash, settings.currency)}{" "}
                  cash
                </>
              )}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
