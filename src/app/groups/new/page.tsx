import { redirect } from "next/navigation";
import { CreateGroupForm } from "./form";
import { PageTitle } from "@/components/ui";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "New group" };

export default async function NewGroupPage() {
  const { supabase, user } = await getUser();
  if (!user || user.is_anonymous) redirect("/login?next=/groups/new");
  const { data: clubs } = await supabase.from("clubs").select("id, name, area").order("name");
  return (
    <>
      <PageTitle eyebrow="New group" title="Set up your group">
        These are defaults for new games. You can change them per game.
      </PageTitle>
      <CreateGroupForm clubs={clubs ?? []} />
    </>
  );
}
