/** Extracts up to two uppercase initials from a person or organization name. */
export function getInitials(name: string | null | undefined): string {
  if (typeof name !== "string") return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function validDate(value: Date | string | null | undefined): Date | null {
  const date = typeof value === "string" ? new Date(value) : value;
  return date instanceof Date && Number.isFinite(date.getTime()) ? date : null;
}

export function formatShortDate(date: Date | string | null | undefined): string {
  const d = validDate(date);
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

/** Formats a YYYY-MM-DD calendar date without local timezone drift. */
export function formatIsoDate(isoDate: string | null | undefined): string {
  if (typeof isoDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return "—";
  const date = validDate(isoDate);
  if (!date || date.toISOString().slice(0, 10) !== isoDate) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatDateTime(date: Date | string | null | undefined): string {
  const d = validDate(date);
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

/** Formats integer minor units (cents) cleanly in the given ISO currency. */
export function formatMoney(
  cents: number | null | undefined,
  currency = "USD",
  options?: { compact?: boolean },
): string {
  if (typeof cents !== "number" || !Number.isFinite(cents)) return "—";
  if (typeof currency !== "string" || !/^[a-zA-Z]{3}$/.test(currency)) return "—";
  const amount = cents / 100;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    notation: options?.compact ? "compact" : "standard",
  }).format(amount);
}

/** Formats integer minutes cleanly, e.g. 90 -> "1h 30m", 120 -> "2h". */
export function formatDuration(minutes: number | null | undefined): string {
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) return "—";
  const safe = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

/** Returns today's YYYY-MM-DD calendar date in local time. */
export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
