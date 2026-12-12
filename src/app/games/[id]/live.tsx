"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { markBooked, respond } from "@/app/actions";
import { Button, ErrorNote, inputClass } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useActionState } from "react";

/** Re-renders the page whenever anyone answers or the game changes. */
export function LiveRefresh({ gameId }: { gameId: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let cancelled = false;
    // Join the channel with the user's token, so row-level security lets the changes through.
    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled) return;
      await supabase.realtime.setAuth(data.session?.access_token ?? null);
      channel = supabase
        .channel(`game-${gameId}-${crypto.randomUUID()}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "game_participants", filter: `game_id=eq.${gameId}` }, () => router.refresh())
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${gameId}` }, () => router.refresh())
        .subscribe();
    });
    // Safety net: refresh when the tab comes back, and every 20 seconds while it is visible.
    const onVisible = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(onVisible, 20_000);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [gameId, router]);
  return null;
}

export function RespondButtons({ gameId, state }: { gameId: string; state: "none" | "in" | "bench" | "out" }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const router = useRouter();
  const send = (s: "in" | "out") =>
    start(async () => {
      const res = await respond(gameId, s);
      setError(res?.error);
      router.refresh();
    });

  return (
    <div className="space-y-3">
      {state === "in" || state === "bench" ? (
        <Button variant="secondary" className="w-full" disabled={pending} onClick={() => send("out")}>
          {state === "in" ? "Can't make it" : "Leave the bench"}
        </Button>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Button disabled={pending} onClick={() => send("in")}>
            I&apos;m in
          </Button>
          <Button variant="secondary" disabled={pending || state === "out"} onClick={() => send("out")}>
            {state === "out" ? "You're out" : "Can't make it"}
          </Button>
        </div>
      )}
      <ErrorNote message={error} />
    </div>
  );
}

export function MarkBookedForm({ gameId }: { gameId: string }) {
  const [state, action, pending] = useActionState(markBooked, undefined);
  return (
    <form action={action} className="flex gap-2">
      <input type="hidden" name="game_id" value={gameId} />
      <input name="court" placeholder="Court (optional)" maxLength={40} className={inputClass} aria-label="Court" />
      <Button type="submit" variant="secondary" disabled={pending} className="shrink-0">
        Booked
      </Button>
      <ErrorNote message={state?.error} />
    </form>
  );
}
