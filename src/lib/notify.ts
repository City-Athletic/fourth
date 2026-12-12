import "server-only";
import * as webpush from "web-push";
import { createAdminClient, hasAdmin } from "@/lib/supabase/admin";

export type Message = { title: string; body: string; url: string };

type Admin = ReturnType<typeof createAdminClient>;

let vapid: { publicKey: string; privateKey: string } | null = null;

/** Web push keys are generated once and kept in the database's private config. */
export async function getVapidKeys(admin: Admin = createAdminClient()) {
  if (vapid) return vapid;
  let stored = (await admin.rpc("get_config", { p_key: "vapid" })).data as string | null;
  if (!stored) {
    // Stored as one value, and set_config_once keeps the first pair written if two requests race.
    const fresh = JSON.stringify(webpush.generateVAPIDKeys());
    stored = (await admin.rpc("set_config_once", { p_key: "vapid", p_value: fresh })).data as string;
  }
  vapid = JSON.parse(stored) as { publicKey: string; privateKey: string };
  return vapid;
}

async function sendPush(admin: Admin, userIds: string[], msg: Message) {
  if (!userIds.length) return 0;
  const { data: subs } = await admin.from("push_subscriptions").select("endpoint, p256dh, auth").in("user_id", userIds);
  if (!subs?.length) return 0;
  const keys = await getVapidKeys(admin);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:hello@fourth.app", keys.publicKey, keys.privateKey);
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 3600 });
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await admin.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
      }
    }),
  );
  return sent;
}

/** Email goes out only when a sender is configured (RESEND_API_KEY and EMAIL_FROM). */
async function sendEmail(admin: Admin, userIds: string[], msg: Message, siteUrl: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from || !userIds.length) return 0;
  const { data: prefs } = await admin.from("profiles").select("id").in("id", userIds).eq("email_reminders", true);
  let sent = 0;
  for (const { id } of prefs ?? []) {
    const { data } = await admin.auth.admin.getUserById(id);
    const to = data.user?.email;
    if (!to) continue;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to, subject: msg.title, text: `${msg.body}\n\n${siteUrl}${msg.url}` }),
    });
    if (res.ok) sent++;
  }
  return sent;
}

/**
 * Send a message about a game to people who haven't had this kind of message for it yet.
 * Records each send first, so a retry or a second tick never sends twice.
 */
export async function notifyOnce(gameId: string, userIds: string[], kind: string, msg: Message, opts: { email?: boolean } = {}) {
  if (!hasAdmin() || !userIds.length) return [];
  const admin = createAdminClient();
  const { data: fresh } = await admin
    .from("notifications_sent")
    .upsert(userIds.map((user_id) => ({ game_id: gameId, user_id, kind })), { onConflict: "game_id,user_id,kind", ignoreDuplicates: true })
    .select("user_id");
  const targets = (fresh ?? []).map((r) => r.user_id as string);
  if (!targets.length) return [];
  await sendPush(admin, targets, msg);
  if (opts.email) await sendEmail(admin, targets, msg, siteUrl());
  return targets;
}

export function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}
