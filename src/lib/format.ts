export function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function isValidPhone(raw: string): boolean {
  const digits = normalizePhone(raw);
  return digits.length >= 7 && digits.length <= 15;
}

export function formatCurrency(amount: number, currency: string): string {
  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(amount);
  const trimmed = currency.trim();
  if (/^[£$€¥₹]$/.test(trimmed)) {
    return `${trimmed}${formatted}`;
  }
  return `${trimmed} ${formatted}`;
}

export function formatMinutesOfDay(minute: number): string {
  const wrapped = ((minute % 1440) + 1440) % 1440;
  const hour24 = Math.floor(wrapped / 60);
  const mins = wrapped % 60;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const minsPadded = String(mins).padStart(2, "0");
  return `${hour12}:${minsPadded} ${period}`;
}

export function formatTimeInZone(
  date: Date | string,
  timezone: string
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function formatDateHeading(
  businessDate: string,
  todayBusinessDate: string
): { short: string; sub: string; full: string } {
  const [y, m, d] = businessDate.split("-").map(Number);
  const utcMidday = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));

  const weekday = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "UTC",
  }).format(utcMidday);
  const monthDay = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(utcMidday);

  const [ty, tm, td] = todayBusinessDate.split("-").map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const targetUtc = Date.UTC(y, m - 1, d);
  const diffDays = Math.round((targetUtc - todayUtc) / 86_400_000);

  if (diffDays === 0) {
    return { short: "Today", sub: monthDay, full: `Today, ${monthDay}` };
  }
  if (diffDays === 1) {
    return { short: "Tomorrow", sub: monthDay, full: `Tomorrow, ${monthDay}` };
  }
  return { short: weekday, sub: monthDay, full: `${weekday}, ${monthDay}` };
}

export function calculatePrice(
  hourlyRate: number,
  durationMinutes: number
): number {
  return Math.round((hourlyRate * durationMinutes) / 60);
}

export function generateBookingCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `BK-${num}`;
}

export function formatDurationLabel(minutes: number): string {
  const hours = minutes / 60;
  if (Number.isInteger(hours)) {
    return hours === 1 ? "1 hr" : `${hours} hrs`;
  }
  return `${hours} hrs`;
}
