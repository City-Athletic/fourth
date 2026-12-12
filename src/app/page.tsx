import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { ButtonLink, Card, PageTitle, Seats } from "@/components/ui";
import { getUser } from "@/lib/supabase/server";
import { formatGameTime, recentCutoffIso } from "@/lib/time";

export default async function Home() {
  const { supabase, user } = await getUser();

  if (!user) {
    return (
      <>
        <PageTitle eyebrow="Padel, organized" title="Find your fourth.">
          Fill this week&apos;s game in minutes. Your group keeps chatting in WhatsApp, and Fourth keeps track of
          who&apos;s in, who&apos;s on the bench, and when the court is booked.
        </PageTitle>
        <div className="flex flex-col gap-3">
          <ButtonLink href="/login">Organize a group</ButtonLink>
          <p className="text-[15px] text-muted">Invited to a game? Just open the link you were sent.</p>
        </div>
      </>
    );
  }

  const [{ data: profile }, { data: memberships }, { data: games }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).single(),
    supabase.from("group_members").select("role, groups(id, name)").eq("user_id", user.id),
    supabase
      .from("games")
      .select("id, starts_at, spots, status, booking_status, clubs(name, timezone), groups(name)")
      .eq("status", "open")
      .gte("starts_at", recentCutoffIso())
      .order("starts_at")
      .limit(10),
  ]);

  if (!profile?.display_name) redirect("/welcome");

  const gameIds = (games ?? []).map((g) => g.id);
  const { data: roster } = gameIds.length
    ? await supabase.from("game_roster").select("game_id, user_id, display_name, confirmed, status").in("game_id", gameIds)
    : { data: [] };

  const isGuest = user.is_anonymous;

  return (
    <>
      <PageTitle eyebrow="Welcome back" title={profile?.display_name ? `Hi, ${profile.display_name.split(" ")[0]}` : "Hi"} />

      <h2 className="mb-3 text-[13px] uppercase tracking-[0.12em] text-muted">Upcoming games</h2>
      <div className="space-y-3">
        {(games ?? []).length === 0 && (
          <Card>
            <p className="text-[17px]">No games coming up.</p>
            <p className="text-[15px] text-muted">When someone proposes one in your groups, it shows up here.</p>
          </Card>
        )}
        {(games ?? []).map((g) => {
          const club = g.clubs as unknown as { name: string; timezone: string } | null;
          const group = g.groups as unknown as { name: string } | null;
          const t = formatGameTime(g.starts_at, club?.timezone);
          const mine = (roster ?? []).filter((r) => r.game_id === g.id);
          const confirmed = mine.filter((r) => r.confirmed).map((r) => r.display_name);
          const me = mine.find((r) => r.user_id === user.id);
          const myState = !me ? "Not answered" : me.status === "out" ? "You're out" : me.confirmed ? "You're in" : "On the bench";
          return (
            <Link key={g.id} href={`/games/${g.id}`} className="block">
              <Card className="hover:border-accent transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[13px] text-muted">{group?.name}</p>
                    <p className="font-display text-[22px] leading-tight">
                      {t.weekday} {t.time}
                    </p>
                    <p className="text-[15px] text-muted">{club?.name ?? "Club to be decided"}</p>
                  </div>
                  <span className="text-[13px] font-medium">{myState}</span>
                </div>
                <div className="mt-4">
                  <Seats names={confirmed} spots={g.spots} />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      <h2 className="mt-10 mb-3 text-[13px] uppercase tracking-[0.12em] text-muted">Your groups</h2>
      <div className="space-y-2">
        {(memberships ?? []).map((m) => {
          const g = m.groups as unknown as { id: string; name: string };
          return (
            <Link key={g.id} href={`/groups/${g.id}`} className="flex min-h-11 items-center justify-between rounded-[14px] border border-line bg-surface px-5 py-3">
              <span className="text-[17px]">{g.name}</span>
              <span className="text-[13px] text-muted">{m.role === "organizer" ? "Organizer" : "Member"}</span>
            </Link>
          );
        })}
      </div>

      <div className="mt-6 flex flex-col gap-3">
        {isGuest ? (
          <>
            <p className="text-[15px] text-muted">
              You&apos;re playing as a guest on this device. Sign in with email to organize your own group.
            </p>
            <ButtonLink href="/login" variant="secondary">
              Sign in with email
            </ButtonLink>
          </>
        ) : (
          <ButtonLink href="/groups/new">Create a group</ButtonLink>
        )}
        <form action={signOut}>
          <button className="text-[15px] text-muted underline-offset-4 hover:underline">Sign out</button>
        </form>
      </div>
    </>
  );
}
