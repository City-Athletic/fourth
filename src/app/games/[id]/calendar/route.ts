import { type NextRequest } from "next/server";
import { gameIcs } from "@/lib/reminders";
import { createClient } from "@/lib/supabase/server";

// "Add to calendar": a one-event .ics file. Uses the public preview, so the link works for anyone in the chat.
export async function GET(request: NextRequest, ctx: RouteContext<"/games/[id]/calendar">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("game_preview", { p_game: id });
  const g = data as { group_name: string; club: string | null; starts_at: string; duration_min: number } | null;
  if (!g) return new Response("Not found", { status: 404 });
  const url = new URL(`/games/${id}`, request.url).href;
  const ics = gameIcs({
    id,
    title: `Padel · ${g.group_name}`,
    location: g.club ?? "",
    startsAt: new Date(g.starts_at),
    durationMin: g.duration_min,
    url,
    now: new Date(),
  });
  return new Response(ics, {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="padel-${id.slice(0, 8)}.ics"` },
  });
}
