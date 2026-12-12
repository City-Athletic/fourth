import { formatGameTime, formatLevel, formatPrice } from "@/lib/time";

export type GamePreview = {
  id: string;
  group_name: string;
  club: string | null;
  timezone: string;
  starts_at: string;
  duration_min: number;
  spots: number;
  level_min: number | null;
  level_max: number | null;
  price_cents: number | null;
  status: "open" | "cancelled" | "played";
  booking_status: "none" | "booked";
  confirmed: number;
  names: string[];
};

/** One-line summary used in share text and link previews. */
export function gameHeadline(g: GamePreview) {
  const t = formatGameTime(g.starts_at, g.timezone);
  const open = Math.max(0, g.spots - g.confirmed);
  const spotsText = open === 0 ? "Full, bench open" : `${open} ${open === 1 ? "spot" : "spots"} left`;
  const extras = [formatLevel(g.level_min, g.level_max) && `Level ${formatLevel(g.level_min, g.level_max)}`, formatPrice(g.price_cents) && `${formatPrice(g.price_cents)} pp`]
    .filter(Boolean)
    .join(" · ");
  return { when: `${t.weekday} ${t.time}`, day: t.day, time: t.time, where: g.club ?? "Club to be decided", spotsText, extras, open };
}
