"use client";

import { useActionState } from "react";
import { continueAsGuest, saveName, savePayNote, sendMagicLink } from "@/app/actions";
import { Button, ErrorNote, Field, inputClass } from "@/components/ui";

export function MagicLinkForm({ next = "/" }: { next?: string }) {
  const [state, action, pending] = useActionState(sendMagicLink, undefined);
  if (state?.ok) return <p className="rounded-lg bg-surface border border-line p-4 text-[17px]">{state.ok}</p>;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Email">
        <input name="email" type="email" required autoComplete="email" placeholder="you@example.com" className={inputClass} />
      </Field>
      <ErrorNote message={state?.error} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Sending…" : "Email me a sign-in link"}
      </Button>
    </form>
  );
}

export function GuestForm({ next, cta = "Continue" }: { next: string; cta?: string }) {
  const [state, action, pending] = useActionState(continueAsGuest, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Your name" hint="So the group knows who's playing. No account or app needed.">
        <input name="name" required minLength={2} maxLength={60} autoComplete="name" placeholder="First and last name" className={inputClass} />
      </Field>
      <ErrorNote message={state?.error} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "One moment…" : cta}
      </Button>
    </form>
  );
}

export function NameForm({ next, current }: { next: string; current?: string }) {
  const [state, action, pending] = useActionState(saveName, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Your name">
        <input name="name" required minLength={2} maxLength={60} defaultValue={current} autoComplete="name" className={inputClass} />
      </Field>
      <ErrorNote message={state?.error} />
      <Button type="submit" disabled={pending} className="w-full">
        Continue
      </Button>
    </form>
  );
}

export function PayNoteForm({ groupId, current }: { groupId: string; current: string }) {
  const [state, action, pending] = useActionState(savePayNote, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="group_id" value={groupId} />
      <Field label="Payment details" hint="Shown on each game's cost split, e.g. Venmo @jon or Zelle 305-555-0100.">
        <input name="pay_note" maxLength={80} defaultValue={current} className={inputClass} />
      </Field>
      <ErrorNote message={state?.error} />
      {state?.ok && <p className="text-[15px] text-accent">{state.ok}</p>}
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
