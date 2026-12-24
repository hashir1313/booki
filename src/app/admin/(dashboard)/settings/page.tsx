import { asc, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { blockedSlots, consoles } from "@/db/schema";
import { getShopSettings } from "@/lib/booking-service";
import { getCurrentBusinessDate } from "@/lib/slots";
import { SettingsManager } from "@/components/admin/SettingsManager";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const db = getDb();
  const now = new Date();
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [settings, allConsoles, upcomingBlocks] = await Promise.all([
    getShopSettings(db),
    db
      .select()
      .from(consoles)
      .orderBy(asc(consoles.sortOrder), asc(consoles.id)),
    db
      .select()
      .from(blockedSlots)
      .where(gte(blockedSlots.endTime, cutoff))
      .orderBy(asc(blockedSlots.startTime)),
  ]);

  const todayBusinessDate = getCurrentBusinessDate(
    now,
    settings.openMinute,
    settings.closeMinute,
    settings.timezone
  );

  return (
    <SettingsManager
      initialConsoles={allConsoles}
      initialSettings={settings}
      initialBlocks={upcomingBlocks.map((b) => ({
        id: b.id,
        consoleId: b.consoleId,
        startTime: b.startTime.toISOString(),
        endTime: b.endTime.toISOString(),
        reason: b.reason,
      }))}
      todayBusinessDate={todayBusinessDate}
    />
  );
}
