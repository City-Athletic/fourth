import { ButtonLink, PageTitle } from "@/components/ui";

export default function NotFound() {
  return (
    <>
      <PageTitle title="We couldn't find that.">The link may be old, or the game was removed.</PageTitle>
      <ButtonLink href="/" variant="secondary">
        Go home
      </ButtonLink>
    </>
  );
}
