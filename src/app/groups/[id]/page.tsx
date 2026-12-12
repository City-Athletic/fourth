import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { removeMember } from "@/app/actions";
import { PayNoteForm } from "@/components/forms";
import { PushToggle } from "@/components/push";
import { ShareLink } from "@/components/share";
import { ButtonLink, Card, PageTitle } from "@/components/ui";
import { getUser } from "@/lib/supabase/server";
import { formatGameTime, formatLevel, formatPrice, recentCutoffIso } from "@/lib/time";

export default async function GroupPage({ params }: PageProps<"/groups/[id]">) {
  const { id } = await params;
  const { supabase, user } = await getUser();
  if (!user) redirect(`/login?next=/groups/${id}`);

  const { data: group } = await supabase
    .from("groups")
    .select("id, name, owner_id, pay_note, invite_code, level_min, level_max, default_price_cents, clubs(name)")
    .eq("id", id)
    .single();
  if (!group) notFound();

  const [{ data: members }, { data: games }] = await Promise.all([
    supabase.from("group_members").select("role, joined_at, profiles(id, display_name)").eq("group_id", id).order("joined_at"),
    supabase
      .from("games")
      .select("id, starts_at, spots, booking_status, clubs(name, timezone)")
      .eq("group_id", id)
      .eq("status", "open")
      .gte("starts_at", recentCutoffIso())
      .order("starts_at"),
  ]);

  const me = (members ?? []).find((m) => (m.profiles as unknown as { id: string }).id === user.id);
  const isOrganizer = me?.role === "organizer";
  const club = group.clubs as unknown as { name: string } | null;
  const details = [club?.name, formatLevel(group.level_min, group.level_max) && `Level ${formatLevel(group.level_min, group.level_max)}`, formatPrice(group.default_price_cents) && `${formatPrice(group.default_price_cents)} pp`]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <PageTitle eyebrow="Group" title={group.name}>
        {details || `${members?.length ?? 0} members`}
      </PageTitle>

      {isOrganizer && (
        <div className="mb-8 flex flex-col gap-3">
          <ButtonLink href={`/groups/${id}/games/new`}>Propose a game</ButtonLink>
        </div>
      )}

      <h2 className="mb-3 text-[13px] uppercase tracking-[0.12em] text-muted">Upcoming</h2>
      <div className="space-y-2">
        {(games ?? []).length === 0 && <p className="text-[15px] text-muted">No games proposed yet.</p>}
        {(games ?? []).map((g) => {
          const c = g.clubs as unknown as { name: string; timezone: string } | null;
          const t = formatGameTime(g.starts_at, c?.timezone);
          return (
            <Link key={g.id} href={`/games/${g.id}`} className="flex min-h-11 items-center justify-between rounded-[14px] border border-line bg-surface px-5 py-3">
              <span className="text-[17px]">
                {t.day}, {t.time}
              </span>
              <span className="text-[13px] text-muted">{g.booking_status === "booked" ? "Booked" : c?.name ?? ""}</span>
            </Link>
          );
        })}
      </div>

      <div className="mt-6">
        <PushToggle />
      </div>

      <h2 className="mt-10 mb-3 text-[13px] uppercase tracking-[0.12em] text-muted">Invite people</h2>
      <Card>
        <p className="mb-4 text-[15px] text-muted">
          Post this link in your WhatsApp group. People join with just their name, no app needed.
        </p>
        <ShareLink path={`/g/${group.invite_code}`} text={`Join ${group.name} on Fourth to get into our games:`} label="Share invite in WhatsApp" />
      </Card>

      <h2 className="mt-10 mb-3 text-[13px] uppercase tracking-[0.12em] text-muted">
        Members ({members?.length ?? 0})
      </h2>
      <ul className="divide-y divide-line rounded-[14px] border border-line bg-surface">
        {(members ?? []).map((m) => {
          const p = m.profiles as unknown as { id: string; display_name: string };
          return (
            <li key={p.id} className="flex min-h-11 items-center justify-between px-5 py-3">
              <span className="text-[17px]">{p.display_name || "Unnamed player"}</span>
              {m.role === "organizer" ? (
                <span className="text-[13px] text-muted">Organizer</span>
              ) : (
                isOrganizer &&
                p.id !== group.owner_id && (
                  <details className="text-right">
                    <summary className="cursor-pointer list-none text-[13px] text-muted underline-offset-4 hover:underline">Remove</summary>
                    <form action={removeMember.bind(null, id, p.id)} className="mt-1">
                      <button className="min-h-11 text-[15px] text-signal">Remove {p.display_name || "this player"}?</button>
                    </form>
                  </details>
                )
              )}
            </li>
          );
        })}
      </ul>

      {isOrganizer && (
        <>
          <h2 className="mt-10 mb-3 text-[13px] uppercase tracking-[0.12em] text-muted">How people pay you</h2>
          <Card>
            <PayNoteForm groupId={id} current={group.pay_note ?? ""} />
          </Card>
        </>
      )}
    </>
  );
}
