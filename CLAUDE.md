@AGENTS.md

# Fourth: notes for agents

- Product docs (PRD, plan, roadmap) live outside the repo; this file only covers the code.
- Stack: Next.js 16 App Router (`src/proxy.ts`, async `params`, `PageProps`/`RouteContext` from
  `next typegen`), React 19, Tailwind 4 tokens in `src/app/globals.css`, Supabase via `@supabase/ssr`.
- Schema changes go in a new file in `supabase/migrations/`; never edit an applied migration.
  Business rules belong in Postgres functions with RLS on every table.
- Server actions live in `src/app/actions.ts`. A server action's `redirect()` is followed client-side,
  so never redirect an action to a route handler (the page URL ends up on the handler and the next
  action POST gets a 405). Do follow-up work in the action instead (see `finishNext`).
- Do not call `Date.now()` in render (react-hooks/purity); use the helpers in `src/lib/time.ts`.
- All times are stored in UTC and shown in the club's timezone (default America/New_York).
- Never commit secrets. Keys go in `.env.local` locally and in Vercel project settings in production.
- Checks before pushing: `pnpm lint && pnpm typecheck && pnpm test`, and `pnpm e2e` for flows
  (needs `pnpm db:start`, a production build running on :3000, and `CHROME_PATH` if Playwright's
  browser download is blocked).
