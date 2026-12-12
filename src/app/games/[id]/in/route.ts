import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// After a guest enters their name from a game link, count them in and go back to the game.
export async function GET(request: NextRequest, ctx: RouteContext<"/games/[id]/in">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  await supabase.rpc("respond_to_game", { p_game: id, p_status: "in" });
  return NextResponse.redirect(new URL(`/games/${id}`, request.url));
}
