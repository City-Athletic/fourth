import { NextResponse, type NextRequest } from "next/server";
import { runTick } from "@/lib/game-events";
import { createAdminClient, hasAdmin } from "@/lib/supabase/admin";

// Called by the database scheduler every 10 minutes with a single-use token.
export async function POST(request: NextRequest) {
  const token = request.headers.get("x-cron-token");
  if (!token || !hasAdmin()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: ok } = await createAdminClient().rpc("claim_cron_token", { p_token: token });
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await runTick());
}
