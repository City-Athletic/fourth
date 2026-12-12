export const DEFAULT_TZ = "America/New_York";

/** Offset in minutes between `tz` and UTC at the given instant. */
function tzOffsetMinutes(instant: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return (asUtc - instant.getTime()) / 60000;
}

/** Converts a wall-clock date ("2026-12-17") and time ("19:00") in `tz` to a UTC Date. */
export function zonedTimeToUtc(date: string, time: string, tz: string = DEFAULT_TZ): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const first = guess - tzOffsetMinutes(new Date(guess), tz) * 60000;
  // Re-check in case the guess crossed a DST boundary.
  return new Date(guess - tzOffsetMinutes(new Date(first), tz) * 60000);
}

/** Today's date in `tz` as YYYY-MM-DD. */
export function todayIn(tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
}

export function formatGameTime(iso: string, tz: string = DEFAULT_TZ) {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "short", day: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(d);
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(d);
  return { day, time, weekday };
}

export function formatPrice(cents: number | null | undefined) {
  if (cents == null) return null;
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

export function formatLevel(min: number | null | undefined, max: number | null | undefined) {
  if (min == null && max == null) return null;
  if (min != null && max != null) return `${Number(min).toFixed(1)}–${Number(max).toFixed(1)}`;
  return min != null ? `${Number(min).toFixed(1)}+` : `up to ${Number(max).toFixed(1)}`;
}

/** ISO time a few hours ago: games that started recently still show as upcoming. */
export function recentCutoffIso(hours = 3) {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

export function hasStarted(iso: string) {
  return new Date(iso).getTime() < Date.now();
}
