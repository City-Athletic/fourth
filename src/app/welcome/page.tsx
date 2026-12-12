import { redirect } from "next/navigation";
import { NameForm } from "@/components/forms";
import { PageTitle } from "@/components/ui";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Welcome" };

export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/";
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
  const current = profile?.display_name;
  return (
    <>
      <PageTitle eyebrow="Welcome" title="What should we call you?">
        This is how you&apos;ll appear on game cards.
      </PageTitle>
      <NameForm next={next} current={current ?? ""} />
    </>
  );
}
