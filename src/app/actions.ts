"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { afterRespond, announceGame } from "@/lib/game-events";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_TZ, zonedTimeToUtc } from "@/lib/time";

export type ActionState = { error?: string; ok?: string } | undefined;

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

function safeNext(next: unknown) {
  const s = typeof next === "string" ? next : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

/**
 * Some "next" paths are follow-up steps (count me in, join the group). A server action's redirect
 * is followed client-side, so do those steps here and land on the real page instead.
 */
async function finishNext(supabase: Awaited<ReturnType<typeof createClient>>, nextRaw: unknown) {
  const next = safeNext(nextRaw);
  const gameIn = next.match(/^\/games\/([0-9a-f-]{36})\/in$/);
  if (gameIn) {
    const { data: auth } = await supabase.auth.getUser();
    const { data: before } = await supabase.from("game_roster").select("user_id").eq("game_id", gameIn[1]).eq("confirmed", true);
    const { error } = await supabase.rpc("respond_to_game", { p_game: gameIn[1], p_status: "in" });
    if (!error) {
      const ids = (before ?? []).map((r) => r.user_id as string);
      after(() => afterRespond(gameIn[1], ids, auth.user?.id ?? ""));
    }
    return `/games/${gameIn[1]}`;
  }
  const groupJoin = next.match(/^\/g\/([A-Za-z0-9]+)\/join$/);
  if (groupJoin) {
    const { data, error } = await supabase.rpc("join_group", { p_code: groupJoin[1] });
    return error ? `/g/${groupJoin[1]}` : `/groups/${data}`;
  }
  return next;
}

const friendly = (e: { message: string } | null) => (e ? e.message.replace(/^.*?:\s*/, "") : undefined);

// --- Auth -------------------------------------------------------------------

export async function sendMagicLink(_: ActionState, form: FormData): Promise<ActionState> {
  const email = z.email().safeParse(String(form.get("email") ?? "").trim());
  if (!email.success) return { error: "Please enter a valid email." };
  const next = safeNext(form.get("next"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) return { error: error.message };
  return { ok: `Check ${email.data} for your sign-in link.` };
}

export async function continueAsGuest(_: ActionState, form: FormData): Promise<ActionState> {
  const name = String(form.get("name") ?? "").trim().slice(0, 60);
  if (name.length < 2) return { error: "Please enter your name so the group knows who you are." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInAnonymously({ options: { data: { display_name: name } } });
  if (error) return { error: error.message };
  redirect(await finishNext(supabase, form.get("next")));
}

export async function saveName(_: ActionState, form: FormData): Promise<ActionState> {
  const name = String(form.get("name") ?? "").trim().slice(0, 60);
  if (name.length < 2) return { error: "Please enter your name." };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const { error } = await supabase.from("profiles").update({ display_name: name }).eq("id", data.user.id);
  if (error) return { error: error.message };
  redirect(await finishNext(supabase, form.get("next")));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// --- Groups -----------------------------------------------------------------

export async function createGroup(_: ActionState, form: FormData): Promise<ActionState> {
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: "Give your group a name." };
  const club = String(form.get("club") ?? "") || null;
  const level = (k: string) => {
    const v = Number(form.get(k));
    return form.get(k) && !Number.isNaN(v) ? v : null;
  };
  const price = form.get("price") ? Math.round(Number(form.get("price")) * 100) : null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_group", {
    p_name: name,
    p_club: club,
    p_level_min: level("level_min"),
    p_level_max: level("level_max"),
    p_price_cents: price,
  });
  if (error) return { error: friendly(error) };
  redirect(`/groups/${data.id}`);
}

export async function joinGroup(code: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_group", { p_code: code });
  if (error) throw new Error(friendly(error));
  redirect(`/groups/${data}`);
}

// --- Games ------------------------------------------------------------------

export async function createGame(_: ActionState, form: FormData): Promise<ActionState> {
  const groupId = String(form.get("group_id"));
  const date = String(form.get("date") ?? "");
  const time = String(form.get("time") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Pick a date and time." };
  const startsAt = zonedTimeToUtc(date, time, DEFAULT_TZ);
  if (startsAt.getTime() < Date.now()) return { error: "That time has already passed." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_game", {
    p_group: groupId,
    p_starts_at: startsAt.toISOString(),
    p_club: String(form.get("club") ?? "") || null,
    p_duration: Number(form.get("duration") ?? 90),
    p_spots: Number(form.get("spots") ?? 4),
    p_price_cents: form.get("price") ? Math.round(Number(form.get("price")) * 100) : null,
    p_notes: String(form.get("notes") ?? "").trim() || null,
    p_organizer_in: form.get("organizer_in") === "on",
    p_repeats_weekly: form.get("repeats_weekly") === "on",
  });
  if (error) return { error: friendly(error) };
  after(() => announceGame(data.id));
  redirect(`/games/${data.id}?new=1`);
}

export async function respond(gameId: string, status: "in" | "out"): Promise<ActionState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: before } = await supabase.from("game_roster").select("user_id").eq("game_id", gameId).eq("confirmed", true);
  const { error } = await supabase.rpc("respond_to_game", { p_game: gameId, p_status: status });
  if (error) return { error: friendly(error) };
  const beforeIds = (before ?? []).map((r) => r.user_id as string);
  after(() => afterRespond(gameId, beforeIds, auth.user?.id ?? ""));
  revalidatePath(`/games/${gameId}`);
  return { ok: status };
}

export async function markBooked(_: ActionState, form: FormData): Promise<ActionState> {
  const gameId = String(form.get("game_id"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_game", {
    p_game: gameId,
    p_booking_status: "booked",
    p_court_label: String(form.get("court") ?? "").trim() || null,
  });
  if (error) return { error: friendly(error) };
  revalidatePath(`/games/${gameId}`);
  return { ok: "Marked as booked." };
}

export async function cancelGame(gameId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_game", { p_game: gameId, p_status: "cancelled" });
  if (error) throw new Error(friendly(error));
  revalidatePath(`/games/${gameId}`);
}

export async function setPaid(gameId: string, userId: string, paid: boolean) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_paid", { p_game: gameId, p_user: userId, p_paid: paid });
  if (error) throw new Error(friendly(error));
  revalidatePath(`/games/${gameId}`);
}

export async function repeatGame(gameId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("repeat_game", { p_game: gameId });
  if (error) throw new Error(friendly(error));
  after(() => announceGame(data as string));
  redirect(`/games/${data}?new=1`);
}

export async function setRepeatWeekly(gameId: string, on: boolean) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_game", { p_game: gameId, p_repeats_weekly: on });
  if (error) throw new Error(friendly(error));
  revalidatePath(`/games/${gameId}`);
}

export async function removeMember(groupId: string, userId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_member", { p_group: groupId, p_user: userId });
  if (error) throw new Error(friendly(error));
  revalidatePath(`/groups/${groupId}`);
}

export async function savePayNote(_: ActionState, form: FormData): Promise<ActionState> {
  const groupId = String(form.get("group_id"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_group_pay_note", { p_group: groupId, p_note: String(form.get("pay_note") ?? "").slice(0, 80) });
  if (error) return { error: friendly(error) };
  revalidatePath(`/groups/${groupId}`);
  return { ok: "Saved." };
}
