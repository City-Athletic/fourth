# Fourth

Fill this week's padel game without the WhatsApp chaos. Organizers propose a game, share one link in
the group, and friends tap **I'm in** with just their name. Spots fill in order, extras wait on the
bench, and when someone drops the next person is moved in automatically.

Web app (installable PWA): Next.js 16 + Supabase (Postgres, auth, realtime) + Vercel.

## Run it locally

Needs Node 22, pnpm and Docker.

```bash
pnpm install
pnpm db:start                 # local Supabase in Docker; prints the URL and publishable key
cp .env.example .env.local    # paste the URL and publishable key
pnpm dev                      # http://localhost:3000
```

Sign-in emails go to the local inbox at http://127.0.0.1:54324.

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test        # unit tests (vitest)
pnpm build && pnpm start &
pnpm e2e         # end-to-end (Playwright), needs the local Supabase running
```

## Deploy

1. Create a Supabase project. In **Authentication → Sign In / Providers**, turn on **Anonymous sign-ins**
   (guests join with just a name). In **URL Configuration**, set the site URL to the production URL and
   add `https://<your-domain>/**` to the redirect URLs.
2. Apply the schema and seed: `supabase link --project-ref <ref>`, then `supabase db push` and run
   `supabase/seed.sql` in the SQL editor (or connect the Supabase GitHub integration).
3. Import this repo in Vercel and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   and `NEXT_PUBLIC_SITE_URL` (or install the Supabase integration from the Vercel Marketplace, which sets
   the Supabase variables for you).

Never commit keys. `.env*` files are git-ignored except `.env.example`.

## How it works

- `supabase/migrations/` holds the whole data model. Business rules live in Postgres functions
  (`create_game`, `respond_to_game`, `join_group`, …) and every table has row-level security, so the
  browser can only see groups you belong to.
- A game's roster is a queue: `game_participants` rows ordered by `queued_at`. The first `spots` people
  with status `in` are confirmed; the rest are the bench. Backfill needs no extra code.
- Public previews for links (`group_preview`, `game_preview`) expose only what a WhatsApp link card needs.
- Game pages listen to Supabase Realtime and refresh when anyone answers.
- Reminders: `pg_cron` runs `private.cron_tick()` every 10 minutes. It posts next week's copy of weekly
  games, then calls `POST /api/cron/tick` with a single-use token (no shared secret to manage). The app
  sends due reminders (`src/lib/reminders.ts` has the rules) by web push, and by email when
  `RESEND_API_KEY` and `EMAIL_FROM` are set. `notifications_sent` makes every send happen once.
  For production, set the site URL once in SQL:
  `insert into private.app_config values ('site_url', 'https://<your-domain>') on conflict (key) do update set value = excluded.value;`
- Web push keys are generated on first use and kept in `private.app_config`.
