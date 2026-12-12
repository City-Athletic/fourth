import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// After a guest enters their name, join the group and go to it.
export async function GET(request: NextRequest, ctx: RouteContext<"/g/[code]/join">) {
  const { code } = await ctx.params;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_group", { p_code: code });
  const url = new URL(error ? `/g/${code}` : `/groups/${data}`, request.url);
  return NextResponse.redirect(url);
}
