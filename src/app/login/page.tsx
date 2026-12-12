import { MagicLinkForm } from "@/components/forms";
import { ErrorNote, PageTitle } from "@/components/ui";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/";
  return (
    <>
      <PageTitle eyebrow="Organizers" title="Sign in">
        We&apos;ll email you a link. No password needed.
      </PageTitle>
      {sp.error && <ErrorNote message="That link has expired or was already used. Please request a new one." />}
      <MagicLinkForm next={next} />
    </>
  );
}
