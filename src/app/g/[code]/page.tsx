import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { joinGroup } from "@/app/actions";
import { GuestForm } from "@/components/forms";
import { Button, Card, PageTitle } from "@/components/ui";
import { createClient, getUser } from "@/lib/supabase/server";

type Preview = { id: string; name: string; club: string | null; members: number; organizer: string };

async function preview(code: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("group_preview", { p_code: code });
  return data as Preview | null;
}

export async function generateMetadata({ params }: PageProps<"/g/[code]">): Promise<Metadata> {
  const p = await preview((await params).code);
  if (!p) return { title: "Invite" };
  return {
    title: `Join ${p.name}`,
    description: `${p.organizer} invited you to ${p.name}${p.club ? ` at ${p.club}` : ""}. Tap to join, no app needed.`,
  };
}

export default async function InvitePage({ params }: PageProps<"/g/[code]">) {
  const { code } = await params;
  const p = await preview(code);
  if (!p) notFound();
  const { user } = await getUser();

  return (
    <>
      <PageTitle eyebrow="You're invited" title={p.name}>
        {p.organizer} runs this group{p.club ? ` at ${p.club}` : ""}. {p.members} {p.members === 1 ? "player" : "players"} so far.
      </PageTitle>
      <Card>
        {user ? (
          <form action={joinGroup.bind(null, code)}>
            <Button type="submit" className="w-full">
              Join {p.name}
            </Button>
          </form>
        ) : (
          <GuestForm next={`/g/${code}/join`} cta={`Join ${p.name}`} />
        )}
      </Card>
    </>
  );
}
