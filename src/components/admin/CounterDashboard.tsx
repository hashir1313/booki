"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Banknote,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gamepad2,
  Plus,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import type { ConsoleRow, ShopSettingsRow } from "@/db/schema";
import {
  formatCurrency,
  formatDateHeading,
  formatMinutesOfDay,
  formatTimeInZone,
} from "@/lib/format";
import {
  addDaysToDateString,
  getZonedParts,
  intervalsOverlap,
  localDateTimeToUtc,
} from "@/lib/slots";
import { WalkInModal, type AdminBookingItem } from "./WalkInModal";
import { BookingDrawer } from "./BookingDrawer";

interface BlockedSlotItem {
  id: number;
  consoleId: number | null;
  startTime: string;
  endTime: string;
  reason: string | null;
}

interface SchedulePayload {
  settings: ShopSettingsRow;
  todayBusinessDate: string;
  businessDate: string;
  consoles: ConsoleRow[];
  bookings: AdminBookingItem[];
  blockedSlots: BlockedSlotItem[];
  kpis: {
    cashCollected: number;
    expectedUnpaid: number;
    totalSessions: number;
    activeNow: number;
    totalHours: number;
    byConsole: {
      consoleId: number;
      consoleName: string;
      sessions: number;
      hours: number;
      cashCollected: number;
    }[];
  };
}

export function CounterDashboard({
  initialData,
}: {
  initialData: SchedulePayload;
}) {
  const [data, setData] = useState<SchedulePayload>(initialData);
  const [selectedDate, setSelectedDate] = useState(initialData.businessDate);
  const [loading, setLoading] = useState(false);
  const [showCancelled, setShowCancelled] = useState(false);

  const [walkInTarget, setWalkInTarget] = useState<{
    consoleId: number;
    startMinute: number;
  } | null>(null);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    null
  );

  const loadSchedule = useCallback(async (date: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/schedule?date=${encodeURIComponent(date)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const next: SchedulePayload = await res.json();
        setData(next);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedDate !== data.businessDate) {
      void loadSchedule(selectedDate);
    }
  }, [selectedDate, data.businessDate, loadSchedule]);

  const { settings, consoles, bookings, blockedSlots, kpis } = data;

  const timeRows = useMemo(() => {
    const step = Math.max(30, settings.slotIntervalMinutes);
    const rows: number[] = [];
    for (
      let m = settings.openMinute;
      m + step <= settings.closeMinute;
      m += step
    ) {
      rows.push(m);
    }
    return rows;
  }, [settings.openMinute, settings.closeMinute, settings.slotIntervalMinutes]);

  const activeBookings = useMemo(
    () =>
      bookings.filter(
        (b) =>
          b.status === "booked" ||
          b.status === "playing" ||
          b.status === "completed"
      ),
    [bookings]
  );

  const inactiveBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.status === "cancelled" || b.status === "no_show"
      ),
    [bookings]
  );

  const selectedBooking =
    bookings.find((b) => b.id === selectedBookingId) ?? null;

  function openDefaultWalkIn() {
    const firstConsoleId = consoles[0]?.id;
    if (!firstConsoleId) return;
    const step = Math.max(30, settings.slotIntervalMinutes);
    let defaultMinute = settings.openMinute;
    if (selectedDate === data.todayBusinessDate) {
      const parts = getZonedParts(new Date(), settings.timezone);
      let currentMinute = parts.hour * 60 + parts.minute;
      if (settings.closeMinute > 1440 && currentMinute < settings.openMinute) {
        currentMinute += 1440;
      }
      const floored = Math.floor(currentMinute / step) * step;
      defaultMinute = Math.min(
        Math.max(settings.openMinute, floored),
        settings.closeMinute - step
      );
    }
    setWalkInTarget({
      consoleId: firstConsoleId,
      startMinute: defaultMinute,
    });
  }

  const dateHeading = formatDateHeading(
    data.businessDate,
    data.todayBusinessDate
  );

  return (
    <div className="space-y-6">
      {/* Top KPI Bar */}
      <section
        aria-label="Daily counter summary"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-border-hairline bg-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Cash collected</span>
            <Banknote className="h-4 w-4 text-signal-open" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-signal-open">
            {formatCurrency(kpis.cashCollected, settings.currency)}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            Recorded for {dateHeading.short.toLowerCase()}
          </p>
        </div>

        <div className="rounded-2xl border border-border-hairline bg-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Pending / unpaid cash</span>
            <Clock className="h-4 w-4 text-signal-warn" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-signal-warn">
            {formatCurrency(kpis.expectedUnpaid, settings.currency)}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            From booked &amp; playing sessions
          </p>
        </div>

        <div className="rounded-2xl border border-border-hairline bg-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Sessions &amp; hours</span>
            <Gamepad2 className="h-4 w-4 text-ink-muted" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink">
            {kpis.totalSessions}{" "}
            <span className="font-sans text-sm font-medium text-ink-muted">
              ({kpis.totalHours}h)
            </span>
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {kpis.activeNow} playing right now
          </p>
        </div>

        <div className="rounded-2xl border border-border-hairline bg-surface p-4">
          <p className="text-xs font-medium text-ink-muted">By console</p>
          <ul className="mt-2 space-y-1 text-xs">
            {kpis.byConsole.map((c) => (
              <li
                key={c.consoleId}
                className="flex items-center justify-between gap-2"
              >
                <span className="truncate font-medium text-ink">
                  {c.consoleName.split("—")[0].trim()}
                </span>
                <span className="shrink-0 font-mono tabular-nums text-ink-muted">
                  {c.hours}h ·{" "}
                  <strong className="text-ink">
                    {formatCurrency(c.cashCollected, settings.currency)}
                  </strong>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-border-hairline bg-surface p-1">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() =>
                setSelectedDate(addDaysToDateString(selectedDate, -1))
              }
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink hover:bg-canvas"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(data.todayBusinessDate)}
              className="h-8 rounded-lg px-2.5 text-xs font-semibold text-ink hover:bg-canvas"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next day"
              onClick={() =>
                setSelectedDate(addDaysToDateString(selectedDate, 1))
              }
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink hover:bg-canvas"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <label className="relative inline-flex items-center">
            <Calendar className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted" />
            <input
              type="date"
              aria-label="Select business date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="h-10 rounded-xl border border-border-hairline bg-surface pl-9 pr-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
            />
          </label>

          <button
            type="button"
            onClick={() => loadSchedule(selectedDate)}
            disabled={loading}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-hairline bg-surface px-3 text-xs font-medium text-ink hover:border-ink disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>

        <div className="flex items-center gap-2">
          {inactiveBookings.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowCancelled((v) => !v)}
              className="h-10 rounded-xl border border-border-hairline bg-surface px-3 text-xs font-medium text-ink-muted hover:border-ink hover:text-ink"
            >
              {showCancelled ? "Hide" : "Show"} cancelled / no-shows (
              {inactiveBookings.length})
            </button>
          ) : null}

          <button
            type="button"
            onClick={openDefaultWalkIn}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-ink px-4 text-sm font-semibold text-surface hover:opacity-92"
          >
            <Plus className="h-4 w-4" />
            Add walk-in
          </button>
        </div>
      </div>

      {/* 3-Console Schedule Grid */}
      <section
        aria-label="Console schedule grid"
        className="overflow-x-auto rounded-2xl border border-border-hairline bg-surface"
      >
        <div className="min-w-[720px]">
          {/* Header Row */}
          <div
            className="grid border-b border-border-hairline bg-canvas/70"
            style={{
              gridTemplateColumns: `92px repeat(${consoles.length}, minmax(200px, 1fr))`,
            }}
          >
            <div className="px-3 py-3 text-xs font-semibold text-ink-muted">
              Time
            </div>
            {consoles.map((c) => (
              <div
                key={c.id}
                className="border-l border-border-hairline px-3.5 py-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-display text-sm font-bold text-ink">
                    {c.name}
                  </span>
                  {!c.isActive ? (
                    <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium text-ink-muted">
                      Hidden
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-ink-muted">
                  {formatCurrency(c.hourlyRate, settings.currency)}/hr
                </p>
              </div>
            ))}
          </div>

          {/* Slot Rows */}
          <div className="divide-y divide-border-hairline/70">
            {timeRows.map((minute) => {
              const step = Math.max(30, settings.slotIntervalMinutes);
              const cellStart = localDateTimeToUtc(
                data.businessDate,
                minute,
                settings.timezone
              );
              const cellEnd = localDateTimeToUtc(
                data.businessDate,
                minute + step,
                settings.timezone
              );

              return (
                <div
                  key={minute}
                  className="grid"
                  style={{
                    gridTemplateColumns: `92px repeat(${consoles.length}, minmax(200px, 1fr))`,
                  }}
                >
                  <div className="flex items-center px-3 py-2.5 font-mono text-xs font-medium tabular-nums text-ink-muted">
                    {formatMinutesOfDay(minute)}
                  </div>

                  {consoles.map((c) => {
                    const booking = activeBookings.find(
                      (b) =>
                        b.consoleId === c.id &&
                        intervalsOverlap(
                          cellStart,
                          cellEnd,
                          new Date(b.startTime),
                          new Date(b.endTime)
                        )
                    );

                    const block = blockedSlots.find(
                      (bl) =>
                        (bl.consoleId === null || bl.consoleId === c.id) &&
                        intervalsOverlap(
                          cellStart,
                          cellEnd,
                          new Date(bl.startTime),
                          new Date(bl.endTime)
                        )
                    );

                    if (booking) {
                      const isStartCell =
                        Math.abs(
                          new Date(booking.startTime).getTime() -
                            cellStart.getTime()
                        ) <
                        step * 60_000;

                      return (
                        <div
                          key={c.id}
                          className="border-l border-border-hairline p-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedBookingId(booking.id)}
                            className={`flex w-full flex-col rounded-xl border px-3 py-2 text-left transition-colors ${
                              booking.status === "playing"
                                ? "border-signal-warn/40 bg-signal-warn-bg/80 hover:border-signal-warn"
                                : booking.status === "completed"
                                  ? "border-border-hairline bg-surface-muted/70 hover:border-ink/40"
                                  : "border-signal-open/35 bg-signal-open-bg/70 hover:border-signal-open"
                            }`}
                          >
                            {isStartCell ? (
                              <>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate text-sm font-semibold text-ink">
                                    {booking.customerName}
                                  </span>
                                  <span className="shrink-0 font-mono text-[11px] font-semibold text-ink-muted">
                                    {booking.bookingCode}
                                  </span>
                                </div>

                                <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-xs">
                                  <span className="font-mono tabular-nums text-ink-muted">
                                    {formatTimeInZone(
                                      booking.startTime,
                                      settings.timezone
                                    )}{" "}
                                    –{" "}
                                    {formatTimeInZone(
                                      booking.endTime,
                                      settings.timezone
                                    )}
                                  </span>
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                      booking.paymentStatus === "paid"
                                        ? "bg-signal-open text-surface"
                                        : "bg-surface text-signal-warn"
                                    }`}
                                  >
                                    {booking.paymentStatus === "paid"
                                      ? `Paid ${formatCurrency(booking.cashCollected, settings.currency)}`
                                      : `Unpaid ${formatCurrency(booking.totalPrice, settings.currency)}`}
                                  </span>
                                </div>

                                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-muted">
                                  <span className="font-medium capitalize text-ink">
                                    {booking.status}
                                  </span>
                                  <span>·</span>
                                  <span>
                                    {booking.source === "online"
                                      ? "Online"
                                      : "Walk-in"}
                                  </span>
                                  {booking.customerPhone ? (
                                    <>
                                      <span>·</span>
                                      <span className="font-mono">
                                        {booking.customerPhone}
                                      </span>
                                    </>
                                  ) : null}
                                </div>
                              </>
                            ) : (
                              <span className="text-xs font-medium text-ink-muted">
                                ↳ {booking.customerName} ({booking.bookingCode}{" "}
                                continues)
                              </span>
                            )}
                          </button>
                        </div>
                      );
                    }

                    if (block) {
                      return (
                        <div
                          key={c.id}
                          className="border-l border-border-hairline p-1.5"
                        >
                          <div className="flex h-full min-h-[44px] items-center gap-2 rounded-xl border border-dashed border-border-hairline bg-surface-muted/60 px-3 py-2 text-xs text-ink-muted">
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              Blocked: {block.reason || "Maintenance"}
                            </span>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={c.id}
                        className="border-l border-border-hairline p-1.5"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setWalkInTarget({
                              consoleId: c.id,
                              startMinute: minute,
                            })
                          }
                          className="group flex h-full min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-xs text-ink-muted/60 transition-colors hover:bg-canvas hover:text-ink"
                        >
                          <span>Open</span>
                          <span className="opacity-0 transition-opacity group-hover:opacity-100">
                            + Walk-in
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Optional Cancelled / No-Show list */}
      {showCancelled && inactiveBookings.length > 0 ? (
        <section className="rounded-2xl border border-border-hairline bg-surface p-4">
          <h2 className="text-sm font-bold text-ink">
            Cancelled &amp; No-Show ({inactiveBookings.length})
          </h2>
          <div className="mt-3 divide-y divide-border-hairline/70">
            {inactiveBookings.map((b) => {
              const c = consoles.find((x) => x.id === b.consoleId);
              return (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div>
                    <span className="font-mono text-xs font-semibold text-ink-muted">
                      {b.bookingCode}
                    </span>{" "}
                    <span className="font-medium text-ink">
                      {b.customerName}
                    </span>{" "}
                    <span className="text-ink-muted">
                      · {c?.name ?? `#${b.consoleId}`} ·{" "}
                      {formatTimeInZone(b.startTime, settings.timezone)}
                    </span>
                  </div>
                  <span className="rounded-full bg-signal-danger-bg px-2.5 py-0.5 text-xs font-semibold capitalize text-signal-danger">
                    {b.status.replace("_", " ")}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Walk-In Modal */}
      {walkInTarget ? (
        <WalkInModal
          consoles={consoles}
          settings={settings}
          businessDate={data.businessDate}
          initialConsoleId={walkInTarget.consoleId}
          initialStartMinute={walkInTarget.startMinute}
          onClose={() => setWalkInTarget(null)}
          onCreated={() => {
            setWalkInTarget(null);
            void loadSchedule(selectedDate);
          }}
        />
      ) : null}

      {/* Booking Action Drawer */}
      {selectedBooking ? (
        <BookingDrawer
          booking={selectedBooking}
          consoleItem={consoles.find((c) => c.id === selectedBooking.consoleId)}
          settings={settings}
          onClose={() => setSelectedBookingId(null)}
          onUpdated={() => {
            setSelectedBookingId(null);
            void loadSchedule(selectedDate);
          }}
        />
      ) : null}
    </div>
  );
}
