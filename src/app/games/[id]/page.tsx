import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelGame, repeatGame, setPaid, setRepeatWeekly } from "@/app/actions";
import { GuestForm } from "@/components/forms";
import { PushToggle } from "@/components/push";
import { ShareLink } from "@/components/share";
import { Card, PageTitle, Seats } from "@/components/ui";
import { gameHeadline, type GamePreview } from "@/lib/game";
import { formatPrice, hasStarted } from "@/lib/time";
import { createClient, getUser } from "@/lib/supabase/server";
import { LiveRefresh, MarkBookedForm, RespondButtons } from "./live";

async function preview(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("game_preview", { p_game: id });
  return data as GamePreview | null;
}

export async function generateMetadata({ params }: PageProps<"/games/[id]">): Promise<Metadata> {
  const g = await preview((await params).id);
  if (!g) return { title: "Game" };
  const h = gameHeadline(g);
  return {
    title: `${h.when} · ${g.group_name}`,
    description: `${h.where} · ${h.spotsText}${h.extras ? ` · ${h.extras}` : ""}. Tap to say you're in.`,
  };
}

export default async function GamePage({ params, searchParams }: PageProps<"/games/[id]">) {
  const { id } = await params;
  const isNew = (await searchParams).new === "1";
  const g = await preview(id);
  if (!g) notFound();
  const h = gameHeadline(g);
  const { supabase, user } = await getUser();

  // Members get the full roster; everyone else sees the public preview.
  const [{ data: game }, { data: roster }] = user
    ? await Promise.all([
        supabase.from("games").select("group_id, organizer_id, notes, court_label, price_cents, repeats_weekly, previous_game_id, clubs(playtomic_url), groups(pay_note)").eq("id", id).maybeSingle(),
        supabase.from("game_roster").select("user_id, display_name, status, position, confirmed, paid_at").eq("game_id", id).order("position"),
      ])
    : [{ data: null }, { data: null }];

  const confirmedNames = roster ? roster.filter((r) => r.confirmed).map((r) => r.display_name) : g.names;
  const bench = (roster ?? []).filter((r) => r.status === "in" && !r.confirmed);
  const out = (roster ?? []).filter((r) => r.status === "out");
  const me = roster?.find((r) => r.user_id === user?.id);
  const myState = !me ? "none" : me.status === "out" ? "out" : me.confirmed ? "in" : "bench";
  const isOrganizer = !!user && game?.organizer_id === user.id;
  const playtomic = (game?.clubs as unknown as { playtomic_url: string | null } | null)?.playtomic_url;
  const closed = g.status !== "open";
  const started = hasStarted(g.starts_at);
  const payNote = (game?.groups as unknown as { pay_note: string | null } | null)?.pay_note;
  const price = formatPrice(game?.price_cents);
  const confirmed = (roster ?? []).filter((r) => r.confirmed);
  const paidCount = confirmed.filter((r) => r.paid_at).length;

  return (
    <>
      {user && <LiveRefresh key={`${user.id}-${game ? "member" : "guest"}`} gameId={id} />}
      <PageTitle eyebrow={g.group_name} title={h.day}>
        <span className="tabular">{h.time}</span> · {h.where}
        {h.extras && <span className="block text-[15px]">{h.extras}</span>}
      </PageTitle>

      {g.status === "cancelled" && <p className="mb-4 rounded-lg border border-signal/40 px-3 py-2 text-signal">This game was cancelled.</p>}

      <Card>
        <div className="flex items-center justify-between gap-4">
          <Seats names={confirmedNames} spots={g.spots} />
          <p className="text-right text-[15px] font-medium">
            {g.booking_status === "booked" ? (
              <span className="text-accent">Court booked{game?.court_label ? ` · ${game.court_label}` : ""}</span>
            ) : (
              h.spotsText
            )}
          </p>
        </div>

        {roster && (
          <ol className="mt-5 space-y-1 text-[17px]">
            {roster
              .filter((r) => r.confirmed)
              .map((r) => (
                <li key={r.user_id}>
                  {r.display_name}
                  {r.user_id === user?.id && <span className="text-muted"> (you)</span>}
                </li>
              ))}
          </ol>
        )}

        {bench.length > 0 && (
          <div className="mt-4 border-t border-line pt-4">
            <p className="text-[13px] uppercase tracking-[0.12em] text-muted">Bench, in order</p>
            <ol className="mt-1 list-decimal pl-5 text-[15px] text-muted">
              {bench.map((r) => (
                <li key={r.user_id}>{r.display_name}</li>
              ))}
            </ol>
          </div>
        )}
        {out.length > 0 && <p className="mt-3 text-[13px] text-muted">Can&apos;t make it: {out.map((r) => r.display_name).join(", ")}</p>}

        {game?.notes && <p className="mt-4 text-[15px]">“{game.notes}”</p>}

        {!closed && !started && (
          <div className="mt-6">
            {user ? (
              <>
                {myState === "in" && <p className="mb-3 font-display text-[22px]">You&apos;re in.</p>}
                {myState === "bench" && (
                  <p className="mb-3 text-[17px]">
                    You&apos;re #{bench.findIndex((b) => b.user_id === user.id) + 1} on the bench. If someone drops, you&apos;re in automatically.
                  </p>
                )}
                <RespondButtons gameId={id} state={myState} />
              </>
            ) : (
              <GuestForm next={`/games/${id}/in`} cta="I'm in" />
            )}
          </div>
        )}
      </Card>

      {game && !closed && (myState === "in" || myState === "bench") && (
        <section className="mt-6 space-y-3">
          <PushToggle />
          <a href={`/games/${id}/calendar`} className="inline-flex text-[15px] underline underline-offset-4">
            Add to calendar
          </a>
        </section>
      )}

      {game && price && confirmed.length > 0 && g.status !== "cancelled" && (
        <section className="mt-8">
          <h2 className="mb-3 text-[13px] uppercase tracking-[0.12em] text-muted">Cost split</h2>
          <Card>
            <p className="text-[17px]">
              {price} each · <span className="tabular">{paidCount} of {confirmed.length}</span> paid
            </p>
            {payNote && <p className="mt-1 text-[15px] text-muted">Pay the organizer: {payNote}</p>}
            <ul className="mt-4 divide-y divide-line">
              {confirmed.map((r) => {
                const canToggle = isOrganizer || r.user_id === user?.id;
                return (
                  <li key={r.user_id} className="flex min-h-11 items-center justify-between gap-3 py-1">
                    <span>{r.display_name}</span>
                    {canToggle ? (
                      <form action={setPaid.bind(null, id, r.user_id, !r.paid_at)}>
                        <button className={`min-h-11 rounded-full px-4 text-[15px] ${r.paid_at ? "text-accent" : "border border-line"}`}>
                          {r.paid_at ? "Paid ✓" : r.user_id === user?.id ? "I've paid" : "Mark paid"}
                        </button>
                      </form>
                    ) : (
                      <span className={`text-[15px] ${r.paid_at ? "text-accent" : "text-muted"}`}>{r.paid_at ? "Paid ✓" : "Not yet"}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      )}

      {isOrganizer && g.status !== "cancelled" && (
        <section className="mt-8">
          <h2 className="mb-3 text-[13px] uppercase tracking-[0.12em] text-muted">Every week</h2>
          <div className="space-y-3">
            <form action={setRepeatWeekly.bind(null, id, !game?.repeats_weekly)}>
              <button className="text-left text-[15px]">
                <span className="mr-2 inline-block w-5">{game?.repeats_weekly ? "☑" : "☐"}</span>
                Post this game again automatically every week
              </button>
            </form>
            <form action={repeatGame.bind(null, id)}>
              <button className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-5 text-[15px] font-medium">
                Same time next week
              </button>
            </form>
          </div>
        </section>
      )}

      {isOrganizer && !closed && (
        <section className="mt-8 space-y-6">
          <div>
            <h2 className="mb-3 text-[13px] uppercase tracking-[0.12em] text-muted">Post it in the group</h2>
            {isNew && <p className="mb-3 text-[15px]">Your game is ready. Share the link and let people tap in.</p>}
            <ShareLink path={`/games/${id}`} text={`🎾 ${h.when} at ${h.where}. ${h.spotsText}. Tap to say you're in:`} />
          </div>
          {g.booking_status !== "booked" && (
            <div>
              <h2 className="mb-3 text-[13px] uppercase tracking-[0.12em] text-muted">Book the court</h2>
              <a
                href={playtomic ?? "https://playtomic.com/padel-courts/miami"}
                target="_blank"
                rel="noopener"
                className="mb-3 inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-5 text-[15px] font-medium"
              >
                Open {g.club ?? "the club"} on Playtomic ↗
              </a>
              <p className="mb-3 text-[13px] text-muted">Booked it? Let everyone know.</p>
              <MarkBookedForm gameId={id} />
            </div>
          )}
          <form action={cancelGame.bind(null, id)}>
            <button className="text-[15px] text-signal underline-offset-4 hover:underline">Cancel this game</button>
          </form>
        </section>
      )}

      {game && (
        <p className="mt-8 text-[15px]">
          <Link href={`/groups/${game.group_id}`} className="underline underline-offset-4">
            Back to {g.group_name}
          </Link>
        </p>
      )}
    </>
  );
}
