"use client";

import { useState, useMemo } from "react";
import {
  AlertCircle,
  Check,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import type { ConsoleRow, ShopSettingsRow } from "@/db/schema";
import { formatMinutesOfDay, formatTimeInZone } from "@/lib/format";

interface BlockItem {
  id: number;
  consoleId: number | null;
  startTime: string;
  endTime: string;
  reason: string | null;
}

interface SettingsManagerProps {
  initialConsoles: ConsoleRow[];
  initialSettings: ShopSettingsRow;
  initialBlocks: BlockItem[];
  todayBusinessDate: string;
}

export function SettingsManager({
  initialConsoles,
  initialSettings,
  initialBlocks,
  todayBusinessDate,
}: SettingsManagerProps) {
  const [consoles, setConsoles] = useState<ConsoleRow[]>(initialConsoles);
  const [savingConsoleId, setSavingConsoleId] = useState<number | null>(null);
  const [savedConsoleId, setSavedConsoleId] = useState<number | null>(null);
  const [consoleError, setConsoleError] = useState<string | null>(null);

  const [settings, setSettings] = useState<ShopSettingsRow>(initialSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedSettings, setSavedSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [blocks, setBlocks] = useState<BlockItem[]>(initialBlocks);
  const [blockConsoleId, setBlockConsoleId] = useState<string>("all");
  const [blockDate, setBlockDate] = useState<string>(todayBusinessDate);
  const [blockStartMinute, setBlockStartMinute] = useState<number>(
    initialSettings.openMinute
  );
  const [blockEndMinute, setBlockEndMinute] = useState<number>(
    Math.min(initialSettings.closeMinute, initialSettings.openMinute + 120)
  );
  const [blockReason, setBlockReason] = useState("");
  const [creatingBlock, setCreatingBlock] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);

  const openHourOptions = useMemo(() => {
    const items: number[] = [];
    for (let m = 0; m <= 1380; m += 30) items.push(m);
    return items;
  }, []);

  const closeHourOptions = useMemo(() => {
    const items: number[] = [];
    for (let m = 60; m <= 1800; m += 30) items.push(m); // up to 6:00 AM next day
    return items;
  }, []);

  const blockTimeOptions = useMemo(() => {
    const items: number[] = [];
    for (
      let m = settings.openMinute;
      m <= settings.closeMinute;
      m += Math.max(30, settings.slotIntervalMinutes)
    ) {
      items.push(m);
    }
    return items;
  }, [settings.openMinute, settings.closeMinute, settings.slotIntervalMinutes]);

  function updateConsoleDraft(
    id: number,
    patch: Partial<ConsoleRow>
  ) {
    setConsoles((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  }

  async function saveConsole(c: ConsoleRow) {
    setConsoleError(null);
    setSavingConsoleId(c.id);
    try {
      const res = await fetch("/api/admin/consoles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: c.id,
          name: c.name,
          description: c.description,
          hourlyRate: Math.max(0, Math.round(Number(c.hourlyRate) || 0)),
          isActive: c.isActive,
          sortOrder: c.sortOrder,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setConsoleError(data.error || "Could not update console.");
        return;
      }
      setConsoles((prev) =>
        prev.map((item) => (item.id === c.id ? data.console : item))
      );
      setSavedConsoleId(c.id);
      setTimeout(() => setSavedConsoleId(null), 2000);
    } catch {
      setConsoleError("Network error while saving console.");
    } finally {
      setSavingConsoleId(null);
    }
  }

  async function saveShopSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsError(null);
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopName: settings.shopName,
          currency: settings.currency,
          timezone: settings.timezone,
          openMinute: settings.openMinute,
          closeMinute: settings.closeMinute,
          slotIntervalMinutes: settings.slotIntervalMinutes,
          gracePeriodMinutes: settings.gracePeriodMinutes,
          maxAdvanceDays: settings.maxAdvanceDays,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsError(data.error || "Could not save settings.");
        return;
      }
      setSettings(data.settings);
      setSavedSettings(true);
      setTimeout(() => setSavedSettings(false), 2500);
    } catch {
      setSettingsError("Network error while saving shop settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function createBlock(e: React.FormEvent) {
    e.preventDefault();
    setBlockError(null);
    setCreatingBlock(true);
    try {
      const res = await fetch("/api/admin/blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consoleId: blockConsoleId === "all" ? null : Number(blockConsoleId),
          businessDate: blockDate,
          startMinute: blockStartMinute,
          endMinute: blockEndMinute,
          reason: blockReason.trim() || "Maintenance",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBlockError(data.error || "Could not create blocked window.");
        return;
      }
      setBlocks((prev) =>
        [...prev, data.block].sort(
          (a, b) =>
            new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
        )
      );
      setBlockReason("");
    } catch {
      setBlockError("Network error while creating block.");
    } finally {
      setCreatingBlock(false);
    }
  }

  async function deleteBlock(id: number) {
    const res = await fetch(`/api/admin/blocks?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      setBlocks((prev) => prev.filter((b) => b.id !== id));
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-ink">Shop &amp; Console Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Update hourly cash rates, operating hours, and maintenance blocks.
          Price changes only apply to new bookings.
        </p>
      </div>

      {/* Consoles & Hourly Pricing */}
      <section className="rounded-2xl border border-border-hairline bg-surface p-5 sm:p-6">
        <h2 className="text-lg font-bold text-ink">Consoles &amp; hourly rates</h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Past bookings retain their rate snapshot so cash reports never shift.
        </p>

        {consoleError ? (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl bg-signal-danger-bg px-3.5 py-2.5 text-sm text-signal-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{consoleError}</span>
          </div>
        ) : null}

        <div className="mt-4 space-y-4">
          {consoles.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-border-hairline bg-canvas/50 p-4"
            >
              <div className="grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label
                    htmlFor={`console-name-${c.id}`}
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Station name
                  </label>
                  <input
                    id={`console-name-${c.id}`}
                    type="text"
                    value={c.name}
                    onChange={(e) =>
                      updateConsoleDraft(c.id, { name: e.target.value })
                    }
                    className="h-10 w-full rounded-lg border border-border-hairline bg-surface px-3 text-sm font-medium text-ink focus:border-ink focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor={`console-rate-${c.id}`}
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Hourly rate ({settings.currency})
                  </label>
                  <input
                    id={`console-rate-${c.id}`}
                    type="number"
                    min={0}
                    step={50}
                    value={c.hourlyRate}
                    onChange={(e) =>
                      updateConsoleDraft(c.id, {
                        hourlyRate: Number(e.target.value),
                      })
                    }
                    className="h-10 w-full rounded-lg border border-border-hairline bg-surface px-3 font-mono text-sm font-semibold tabular-nums text-ink focus:border-ink focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor={`console-order-${c.id}`}
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Order
                  </label>
                  <input
                    id={`console-order-${c.id}`}
                    type="number"
                    min={0}
                    value={c.sortOrder}
                    onChange={(e) =>
                      updateConsoleDraft(c.id, {
                        sortOrder: Number(e.target.value),
                      })
                    }
                    className="h-10 w-full rounded-lg border border-border-hairline bg-surface px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
                  />
                </div>

                <div className="flex items-end sm:col-span-2">
                  <label className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-border-hairline bg-surface px-3 text-xs font-semibold text-ink">
                    <input
                      type="checkbox"
                      checked={c.isActive}
                      onChange={(e) =>
                        updateConsoleDraft(c.id, { isActive: e.target.checked })
                      }
                      className="h-4 w-4 accent-ink"
                    />
                    Active
                  </label>
                </div>

                <div className="sm:col-span-9">
                  <label
                    htmlFor={`console-desc-${c.id}`}
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Specs / games subtitle
                  </label>
                  <input
                    id={`console-desc-${c.id}`}
                    type="text"
                    value={c.description ?? ""}
                    onChange={(e) =>
                      updateConsoleDraft(c.id, { description: e.target.value })
                    }
                    className="h-10 w-full rounded-lg border border-border-hairline bg-surface px-3 text-sm text-ink focus:border-ink focus:outline-none"
                  />
                </div>

                <div className="flex items-end sm:col-span-3">
                  <button
                    type="button"
                    disabled={savingConsoleId === c.id}
                    onClick={() => saveConsole(c)}
                    className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-ink px-4 text-sm font-semibold text-surface hover:opacity-92 disabled:opacity-60"
                  >
                    {savingConsoleId === c.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : savedConsoleId === c.id ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {savedConsoleId === c.id ? "Saved" : "Save station"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Shop Hours & Policy */}
      <section className="rounded-2xl border border-border-hairline bg-surface p-5 sm:p-6">
        <h2 className="text-lg font-bold text-ink">
          Shop hours, currency &amp; policies
        </h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Closing times past midnight (e.g. 2:00 AM next day) automatically
          stay grouped under the evening&apos;s shift.
        </p>

        <form onSubmit={saveShopSettings} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="shop-name"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Shop name
              </label>
              <input
                id="shop-name"
                type="text"
                required
                value={settings.shopName}
                onChange={(e) =>
                  setSettings({ ...settings, shopName: e.target.value })
                }
                className="h-10 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="shop-currency"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Currency label
              </label>
              <input
                id="shop-currency"
                type="text"
                required
                value={settings.currency}
                onChange={(e) =>
                  setSettings({ ...settings, currency: e.target.value })
                }
                className="h-10 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="shop-tz"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                IANA Timezone
              </label>
              <input
                id="shop-tz"
                type="text"
                required
                value={settings.timezone}
                onChange={(e) =>
                  setSettings({ ...settings, timezone: e.target.value })
                }
                className="h-10 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 font-mono text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="shop-open"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Opens at
              </label>
              <select
                id="shop-open"
                value={settings.openMinute}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    openMinute: Number(e.target.value),
                  })
                }
                className="h-10 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 font-mono text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
              >
                {openHourOptions.map((m) => (
                  <option key={m} value={m}>
                    {formatMinutesOfDay(m)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="shop-close"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Closes at
              </label>
              <select
                id="shop-close"
                value={settings.closeMinute}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    closeMinute: Number(e.target.value),
                  })
                }
                className="h-10 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 font-mono text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
              >
                {closeHourOptions.map((m) => (
                  <option key={m} value={m}>
                    {formatMinutesOfDay(m)}
                    {m >= 1440 ? " (next day)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="shop-interval"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Slot interval
              </label>
              <select
                id="shop-interval"
                value={settings.slotIntervalMinutes}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    slotIntervalMinutes: Number(e.target.value),
                  })
                }
                className="h-10 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
              >
                <option value={60}>60 min (1 hour)</option>
                <option value={30}>30 min</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="shop-grace"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                No-show grace (min)
              </label>
              <input
                id="shop-grace"
                type="number"
                min={0}
                max={120}
                value={settings.gracePeriodMinutes}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    gracePeriodMinutes: Number(e.target.value),
                  })
                }
                className="h-10 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 font-mono text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="shop-advance"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Advance days
              </label>
              <input
                id="shop-advance"
                type="number"
                min={1}
                max={30}
                value={settings.maxAdvanceDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    maxAdvanceDays: Number(e.target.value),
                  })
                }
                className="h-10 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 font-mono text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          {settingsError ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl bg-signal-danger-bg px-3.5 py-2.5 text-sm text-signal-danger"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{settingsError}</span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-surface hover:opacity-92 disabled:opacity-60"
          >
            {savingSettings ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : savedSettings ? (
              <Check className="h-4 w-4" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {savedSettings ? "Settings saved" : "Save shop settings"}
          </button>
        </form>
      </section>

      {/* Blocked Maintenance / Event Windows */}
      <section className="rounded-2xl border border-border-hairline bg-surface p-5 sm:p-6">
        <h2 className="text-lg font-bold text-ink">
          Blocked slots &amp; maintenance
        </h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Block one station or the whole shop for controller repairs or private
          tournaments.
        </p>

        <form
          onSubmit={createBlock}
          className="mt-4 grid gap-3 rounded-xl border border-border-hairline bg-canvas/50 p-4 sm:grid-cols-12"
        >
          <div className="sm:col-span-3">
            <label
              htmlFor="block-console"
              className="mb-1 block text-xs font-semibold text-ink"
            >
              Scope
            </label>
            <select
              id="block-console"
              value={blockConsoleId}
              onChange={(e) => setBlockConsoleId(e.target.value)}
              className="h-10 w-full rounded-lg border border-border-hairline bg-surface px-3 text-sm text-ink focus:border-ink focus:outline-none"
            >
              <option value="all">All consoles (whole shop)</option>
              {consoles.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="block-date"
              className="mb-1 block text-xs font-semibold text-ink"
            >
              Business date
            </label>
            <input
              id="block-date"
              type="date"
              required
              value={blockDate}
              onChange={(e) => setBlockDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-border-hairline bg-surface px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="block-start"
              className="mb-1 block text-xs font-semibold text-ink"
            >
              From
            </label>
            <select
              id="block-start"
              value={blockStartMinute}
              onChange={(e) => setBlockStartMinute(Number(e.target.value))}
              className="h-10 w-full rounded-lg border border-border-hairline bg-surface px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
            >
              {blockTimeOptions.slice(0, -1).map((m) => (
                <option key={m} value={m}>
                  {formatMinutesOfDay(m)}
                  {m >= 1440 ? " (+1d)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="block-end"
              className="mb-1 block text-xs font-semibold text-ink"
            >
              Until
            </label>
            <select
              id="block-end"
              value={blockEndMinute}
              onChange={(e) => setBlockEndMinute(Number(e.target.value))}
              className="h-10 w-full rounded-lg border border-border-hairline bg-surface px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
            >
              {blockTimeOptions.slice(1).map((m) => (
                <option key={m} value={m}>
                  {formatMinutesOfDay(m)}
                  {m >= 1440 ? " (+1d)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-9">
            <label
              htmlFor="block-reason"
              className="mb-1 block text-xs font-semibold text-ink"
            >
              Reason
            </label>
            <input
              id="block-reason"
              type="text"
              placeholder="e.g. Controller repair, FC 25 tournament"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              className="h-10 w-full rounded-lg border border-border-hairline bg-surface px-3 text-sm text-ink focus:border-ink focus:outline-none"
            />
          </div>

          <div className="flex items-end sm:col-span-3">
            <button
              type="submit"
              disabled={creatingBlock}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-ink px-4 text-sm font-semibold text-surface hover:opacity-92 disabled:opacity-60"
            >
              {creatingBlock ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Block time
            </button>
          </div>
        </form>

        {blockError ? (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-xl bg-signal-danger-bg px-3.5 py-2.5 text-sm text-signal-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{blockError}</span>
          </div>
        ) : null}

        <div className="mt-4 divide-y divide-border-hairline/70">
          {blocks.length === 0 ? (
            <p className="py-4 text-sm text-ink-muted">
              No active or upcoming blocked windows.
            </p>
          ) : (
            blocks.map((bl) => {
              const targetConsole = bl.consoleId
                ? consoles.find((c) => c.id === bl.consoleId)?.name ??
                  `Console #${bl.consoleId}`
                : "All consoles";
              return (
                <div
                  key={bl.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-ink">
                      {targetConsole} ·{" "}
                      <span className="font-normal text-ink-muted">
                        {bl.reason || "Blocked"}
                      </span>
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-ink-muted">
                      {new Date(bl.startTime).toLocaleDateString("en-CA", {
                        timeZone: settings.timezone,
                      })}{" "}
                      · {formatTimeInZone(bl.startTime, settings.timezone)} –{" "}
                      {formatTimeInZone(bl.endTime, settings.timezone)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteBlock(bl.id)}
                    aria-label="Remove blocked slot"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-signal-danger/30 px-3 text-xs font-semibold text-signal-danger hover:bg-signal-danger-bg"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
