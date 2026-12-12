import "server-only";
import { notifyOnce, type Message } from "@/lib/notify";
import { dueReminders, newlyConfirmed } from "@/lib/reminders";
import { createAdminClient, hasAdmin } from "@/lib/supabase/admin";
import { DEFAULT_TZ, formatGameTime } from "@/lib/time";

type GameRow = {
  id: string;
  group_id: string;
  organizer_id: string;
  starts_at: string;
  spots: number;
  status: string;
  booking_status: string;
  court_label: string | null;
  groups: { name: string } | null;
  clubs: { name: string; timezone: string } | null;
};

const GAME_FIELDS = "id, group_id, organizer_id, starts_at, spots, status, booking_status, court_label, groups(name), clubs(name, timezone)";

function describe(g: GameRow) {
  const t = formatGameTime(g.starts_at, g.clubs?.timezone ?? DEFAULT_TZ);
  return { when: `${t.weekday} ${t.time}`, where: g.clubs?.name ?? "the club", group: g.groups?.name ?? "Your group" };
}

async function loadGame(gameId: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("games").select(GAME_FIELDS).eq("id", gameId).maybeSingle();
  return data as unknown as GameRow | null;
}

export async function confirmedIds(gameId: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("game_roster").select("user_id").eq("game_id", gameId).eq("confirmed", true);
  return (data ?? []).map((r) => r.user_id as string);
}

/** After someone answers: tell anyone who moved up from the bench, and nudge the organizer when it fills. */
export async function afterRespond(gameId: string, before: string[], actor: string) {
  if (!hasAdmin()) return;
  const g = await loadGame(gameId);
  if (!g) return;
  const after = await confirmedIds(gameId);
  const d = describe(g);
  const url = `/games/${gameId}`;
  const promoted = newlyConfirmed(before, after, actor);
  if (promoted.length) {
    // A new kind each time, so someone moved up twice hears about it twice.
    await notifyOnce(gameId, promoted, `promoted:${new Date().toISOString()}`, {
      title: "You're in! 🎾",
      body: `A spot opened up for ${d.when} at ${d.where}. You've been moved off the bench. Can't make it? Tap to drop out.`,
      url,
    }, { email: true });
  }
  if (after.length >= g.spots && before.length < g.spots && g.booking_status !== "booked") {
    await notifyOnce(gameId, [g.organizer_id], "full_book", {
      title: "Your game is full",
      body: `${d.when} at ${d.where} has ${g.spots} players. Book the court and mark it booked so everyone knows.`,
      url,
    });
  }
}

/** Tell the group a new game is up (manual or the weekly copy). */
export async function announceGame(gameId: string) {
  if (!hasAdmin()) return;
  const admin = createAdminClient();
  const g = await loadGame(gameId);
  if (!g) return;
  const { data: members } = await admin.from("group_members").select("user_id").eq("group_id", g.group_id);
  const ids = (members ?? []).map((m) => m.user_id as string).filter((id) => id !== g.organizer_id);
  const d = describe(g);
  await notifyOnce(gameId, ids, "new_game", {
    title: `${d.group}: new game`,
    body: `${d.when} at ${d.where}. ${g.spots} spots. Tap to say you're in.`,
    url: `/games/${gameId}`,
  });
}

/** Runs every 10 minutes from the database scheduler. */
export async function runTick(now = new Date()) {
  const admin = createAdminClient();
  const horizon = new Date(now.getTime() + 36 * 3600 * 1000).toISOString();
  const { data: games } = await admin
    .from("games")
    .select(GAME_FIELDS)
    .eq("status", "open")
    .gt("starts_at", now.toISOString())
    .lt("starts_at", horizon);
  const summary = { games: 0, sent: 0, announced: 0 };
  for (const g of (games ?? []) as unknown as GameRow[]) {
    summary.games++;
    const d = describe(g);
    const url = `/games/${g.id}`;
    const court = g.booking_status === "booked" ? `Court booked${g.court_label ? `: ${g.court_label}` : ""}.` : "Court not booked yet.";
    for (const kind of dueReminders(new Date(g.starts_at), now, { booked: g.booking_status === "booked", status: g.status })) {
      let msg: Message;
      let to: string[];
      if (kind === "book_check") {
        to = [g.organizer_id];
        msg = { title: "Did you book the court?", body: `${d.when} at ${d.where}. Tap to mark it booked, or open Playtomic.`, url };
      } else {
        to = await confirmedIds(g.id);
        msg =
          kind === "day_before"
            ? { title: `Padel tomorrow, ${d.when}`, body: `You're in at ${d.where}. ${court} Can't make it? Drop out so the bench can step in.`, url }
            : { title: `Padel at ${d.when.split(" ").slice(1).join(" ")}`, body: `${d.where} in about 2 hours. ${court}`, url };
      }
      summary.sent += (await notifyOnce(g.id, to, kind, msg, { email: kind !== "two_hours" })).length;
    }
  }
  // Weekly copies the scheduler posted in the last hour.
  const { data: fresh } = await admin
    .from("games")
    .select("id")
    .not("previous_game_id", "is", null)
    .gt("created_at", new Date(now.getTime() - 3600 * 1000).toISOString());
  for (const f of fresh ?? []) {
    await announceGame(f.id);
    summary.announced++;
  }
  return summary;
}
