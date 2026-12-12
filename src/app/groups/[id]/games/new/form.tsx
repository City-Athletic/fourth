"use client";

import { useActionState } from "react";
import { createGame } from "@/app/actions";
import { Button, ErrorNote, Field, inputClass } from "@/components/ui";

type Club = { id: string; name: string; area: string | null };
type Defaults = { club: string; duration: number; spots: number; price: string };

export function NewGameForm({ groupId, clubs, today, defaults }: { groupId: string; clubs: Club[]; today: string; defaults: Defaults }) {
  const [state, action, pending] = useActionState(createGame, undefined);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="group_id" value={groupId} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <input name="date" type="date" required min={today} className={inputClass} />
        </Field>
        <Field label="Time">
          <input name="time" type="time" required step={900} defaultValue="19:00" className={inputClass} />
        </Field>
      </div>
      <Field label="Club">
        <select name="club" defaultValue={defaults.club} className={inputClass}>
          <option value="">To be decided</option>
          {clubs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.area ? ` · ${c.area}` : ""}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Minutes">
          <select name="duration" defaultValue={String(defaults.duration)} className={inputClass}>
            {[60, 90, 120].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <Field label="Players">
          <select name="spots" defaultValue={String(defaults.spots)} className={inputClass}>
            {[2, 4, 6, 8].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </Field>
        <Field label="$ per person">
          <input name="price" type="number" min="0" step="0.5" defaultValue={defaults.price} className={inputClass} />
        </Field>
      </div>
      <Field label="Note (optional)">
        <input name="notes" maxLength={280} placeholder="New balls on me" className={inputClass} />
      </Field>
      <label className="flex min-h-11 items-center gap-3 text-[17px]">
        <input name="organizer_in" type="checkbox" defaultChecked className="h-5 w-5 accent-[var(--accent)]" />
        I&apos;m playing too
      </label>
      <label className="flex min-h-11 items-center gap-3 text-[17px]">
        <input name="repeats_weekly" type="checkbox" className="h-5 w-5 accent-[var(--accent)]" />
        Repeat every week
      </label>
      <ErrorNote message={state?.error} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Creating…" : "Create game"}
      </Button>
    </form>
  );
}
