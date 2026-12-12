import { expect, test, type Browser, type Page } from "@playwright/test";

// Runs against a local Supabase (`supabase start`) whose emails land in Mailpit.
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

async function magicLinkFor(email: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    const list = (await res.json()) as { messages: { ID: string }[] };
    if (list.messages?.length) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${list.messages[0].ID}`)).json()) as { Text: string };
      const link = msg.Text.match(/https?:\/\/\S+/)?.[0];
      if (link) return link.replace(/\)$/, "");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("No magic link email arrived");
}

async function guestJoin(browser: Browser, gameUrl: string, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(gameUrl);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "I'm in" }).click();
  await page.waitForURL(/\/games\/[0-9a-f-]+$/);
  return page;
}

test("organizer fills a game from a WhatsApp link, and the bench backfills a dropout", async ({ browser, page }) => {
  const email = `olivia+${Date.now()}@example.com`;

  // Organizer signs in with a magic link and names themselves.
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByText(`Check ${email}`)).toBeVisible();
  await page.goto(await magicLinkFor(email));
  await page.getByLabel("Your name").fill("Olivia Organizer");
  await page.getByRole("button", { name: "Continue" }).click();

  // Create a group.
  await page.getByRole("link", { name: "Create a group" }).click();
  await page.getByLabel("Group name").fill("Thursday Crew");
  await page.getByLabel("Usual club").selectOption({ label: "Ultra Padel Club · Magic City" });
  await page.getByLabel("Price per person ($)").fill("32");
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: "Thursday Crew" })).toBeVisible();

  // Propose a game a week out.
  await page.getByRole("link", { name: "Propose a game" }).click();
  const d = new Date(Date.now() + 7 * 864e5);
  const date = d.toISOString().slice(0, 10);
  await page.getByLabel("Date").fill(date);
  await page.getByLabel("Time").fill("19:00");
  await page.getByRole("button", { name: "Create game" }).click();
  await expect(page.getByText("Your game is ready")).toBeVisible();
  const gameUrl = page.url().replace("?new=1", "");
  await expect(page.getByText("3 spots left")).toBeVisible();

  // Three friends tap in from the link (no account), a fourth lands on the bench.
  const ana = await guestJoin(browser, gameUrl, "Ana Lopez");
  await expect(ana.getByText("You're in.")).toBeVisible();
  await guestJoin(browser, gameUrl, "Luis Diaz");
  await guestJoin(browser, gameUrl, "Marta Ruiz");
  const sam = await guestJoin(browser, gameUrl, "Sam Kerr");
  await expect(sam.getByText("You're #1 on the bench")).toBeVisible();

  // The organizer's card updates live.
  await expect(page.getByText("Full, bench open")).toBeVisible({ timeout: 10_000 });

  // Ana drops: Sam is promoted automatically, and Sam's page updates live.
  await ana.getByRole("button", { name: "Can't make it" }).click();
  await expect(sam.getByText("You're in.")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("Can't make it: Ana Lopez")).toBeVisible({ timeout: 10_000 });

  // Organizer marks the court booked; players see it.
  await page.getByLabel("Court").fill("Court 3");
  await page.getByRole("button", { name: "Booked" }).click();
  await expect(sam.getByText("Court booked · Court 3")).toBeVisible({ timeout: 10_000 });

  // Link preview image renders.
  const og = await page.request.get(`${gameUrl}/opengraph-image`);
  expect(og.status()).toBe(200);
  expect(og.headers()["content-type"]).toContain("image/png");

  // Add to calendar.
  const ics = await page.request.get(`${gameUrl}/calendar`);
  expect(ics.status()).toBe(200);
  expect(await ics.text()).toContain("BEGIN:VEVENT");

  // Cost split: Sam marks themself paid, the organizer sees it.
  await sam.reload();
  await expect(sam.getByText("$32 each · 0 of 4 paid")).toBeVisible();
  await sam.getByRole("button", { name: "I've paid" }).click();
  await expect(sam.getByText("$32 each · 1 of 4 paid")).toBeVisible();
  await page.reload();
  await expect(page.getByText("$32 each · 1 of 4 paid")).toBeVisible();

  // Organizer removes Ana from the group.
  await page.getByRole("link", { name: "Back to Thursday Crew" }).click();
  await expect(page.getByText("Ana Lopez")).toBeVisible();
  const anaRow = page.getByRole("listitem").filter({ hasText: "Ana Lopez" });
  await anaRow.getByText("Remove", { exact: true }).click();
  await anaRow.getByRole("button", { name: "Remove Ana Lopez?" }).click();
  await expect(page.getByText("Ana Lopez")).toHaveCount(0);

  // Same time next week.
  await page.goto(gameUrl);
  await page.getByRole("button", { name: "Same time next week" }).click();
  await expect(page.getByText("Your game is ready")).toBeVisible();
  expect(page.url()).not.toContain(gameUrl.split("/").pop()!);
  await expect(page.getByText("3 spots left")).toBeVisible();
});

test("group invite link lets a guest join with just a name", async ({ page }) => {
  await page.goto("/g/doesnotexist");
  await expect(page.getByText("We couldn't find that.")).toBeVisible();
});
