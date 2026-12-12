// Pure rules for which reminders are due. Kept free of I/O so they're easy to test.

export type ReminderKind = "day_before" | "two_hours" | "book_check";

const H = 3600 * 1000;

/** Which reminders a game is due for at `now`. */
export function dueReminders(startsAt: Date, now: Date, opts: { booked: boolean; status: string }): ReminderKind[] {
  if (opts.status !== "open") return [];
  const until = startsAt.getTime() - now.getTime();
  if (until <= 0) return [];
  const due: ReminderKind[] = [];
  // Day-before: from 24h out. Skipped if we only notice it within 3h (the 2h one covers that).
  if (until <= 24 * H && until > 3 * H) due.push("day_before");
  if (until <= 2 * H) due.push("two_hours");
  // Ask the organizer about the court from 36h out until 3h before, if it isn't marked booked.
  if (!opts.booked && until <= 36 * H && until > 3 * H) due.push("book_check");
  return due;
}

/** People who are confirmed now but weren't before (moved up from the bench). */
export function newlyConfirmed(before: Iterable<string>, after: Iterable<string>, actor?: string) {
  const prev = new Set(before);
  return [...after].filter((id) => !prev.has(id) && id !== actor);
}

/** A tiny .ics calendar file for one game. */
export function gameIcs(g: { id: string; title: string; location: string; startsAt: Date; durationMin: number; url: string; now: Date }) {
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  const end = new Date(g.startsAt.getTime() + g.durationMin * 60 * 1000);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Fourth//Padel//EN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${g.id}@fourth`,
    `DTSTAMP:${fmt(g.now)}`,
    `DTSTART:${fmt(g.startsAt)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${esc(g.title)}`,
    `LOCATION:${esc(g.location)}`,
    `URL:${g.url}`,
    `DESCRIPTION:${esc(`Who's in: ${g.url}`)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT2H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(g.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
