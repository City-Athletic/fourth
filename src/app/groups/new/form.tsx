"use client";

import { useActionState } from "react";
import { createGroup } from "@/app/actions";
import { Button, ErrorNote, Field, inputClass } from "@/components/ui";

type Club = { id: string; name: string; area: string | null };

export function CreateGroupForm({ clubs }: { clubs: Club[] }) {
  const [state, action, pending] = useActionState(createGroup, undefined);
  return (
    <form action={action} className="space-y-5">
      <Field label="Group name">
        <input name="name" required maxLength={60} placeholder="Thursday Crew" className={inputClass} />
      </Field>
      <Field label="Usual club">
        <select name="club" className={inputClass} defaultValue="">
          <option value="">Decide per game</option>
          {clubs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.area ? ` · ${c.area}` : ""}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Level from">
          <input name="level_min" type="number" step="0.25" min="0" max="7" placeholder="3.5" className={inputClass} />
        </Field>
        <Field label="Level to">
          <input name="level_max" type="number" step="0.25" min="0" max="7" placeholder="4.0" className={inputClass} />
        </Field>
      </div>
      <Field label="Price per person ($)" hint="Optional. Shown on each game so nobody has to ask.">
        <input name="price" type="number" min="0" step="0.5" placeholder="32" className={inputClass} />
      </Field>
      <ErrorNote message={state?.error} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Creating…" : "Create group"}
      </Button>
    </form>
  );
}
