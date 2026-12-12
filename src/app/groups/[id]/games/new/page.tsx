import { notFound, redirect } from "next/navigation";
import { NewGameForm } from "./form";
import { PageTitle } from "@/components/ui";
import { getUser } from "@/lib/supabase/server";
import { todayIn } from "@/lib/time";

export const metadata = { title: "Propose a game" };

export default async function NewGamePage({ params }: PageProps<"/groups/[id]/games/new">) {
  const { id } = await params;
  const { supabase, user } = await getUser();
  if (!user) redirect(`/login?next=/groups/${id}/games/new`);
  const [{ data: group }, { data: clubs }, { data: last }] = await Promise.all([
    supabase.from("groups").select("id, name, default_club_id, default_spots, default_price_cents").eq("id", id).single(),
    supabase.from("clubs").select("id, name, area").order("name"),
    supabase.from("games").select("club_id, duration_min, spots, price_cents").eq("group_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!group) notFound();

  return (
    <>
      <PageTitle eyebrow={group.name} title="Propose a game">
        You&apos;ll get a link to post in the group. The first {last?.spots ?? group.default_spots} to tap “I&apos;m in” play, and the
        rest go on the bench.
      </PageTitle>
      <NewGameForm
        groupId={group.id}
        clubs={clubs ?? []}
        today={todayIn()}
        defaults={{
          club: last?.club_id ?? group.default_club_id ?? "",
          duration: last?.duration_min ?? 90,
          spots: last?.spots ?? group.default_spots,
          price: (last?.price_cents ?? group.default_price_cents) != null ? ((last?.price_cents ?? group.default_price_cents)! / 100).toString() : "",
        }}
      />
    </>
  );
}
