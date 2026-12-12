import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getVapidKeys } from "@/lib/notify";
import { createAdminClient, hasAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

// The public key browsers need to subscribe to push.
export async function GET() {
  if (!hasAdmin()) return NextResponse.json({ error: "Push isn't set up" }, { status: 503 });
  const { publicKey } = await getVapidKeys();
  return NextResponse.json({ publicKey });
}

const Sub = z.object({ endpoint: z.url(), keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }) });

export async function POST(request: NextRequest) {
  const { supabase, user } = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = Sub.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad subscription" }, { status: 400 });
  const { endpoint, keys } = parsed.data;
  // A device belongs to whoever subscribed last on it.
  if (hasAdmin()) await createAdminClient().from("push_subscriptions").delete().eq("endpoint", endpoint);
  else await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({ endpoint, user_id: user.id, p256dh: keys.p256dh, auth: keys.auth });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const { supabase, user } = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { endpoint?: string } | null;
  if (body?.endpoint) await supabase.from("push_subscriptions").delete().eq("endpoint", body.endpoint);
  return NextResponse.json({ ok: true });
}
