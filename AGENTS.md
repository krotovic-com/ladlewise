<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Ladlewise conventions

- Read `README.md` first. Feature code goes in `src/features/<feature>/`,
  shared code in `src/lib/{db,ai,i18n,storage,auth}`.
- Never hard-code user-facing text: add a `ui.*` key to
  `src/lib/i18n/strings/cs.ts` and use `getT()`. Shared texts that may be
  localized later (ingredient names, recipe texts) go in `translations`.
- With `cacheComponents`, anything that reads the database must run at
  request time (`getT()` already calls `connection()`) and sit inside
  `<Suspense>`; the build must work without a database.
- Claude is called only from server code in `src/lib/ai`; tests replay
  recorded responses and never call the API.
- Run `pnpm check` locally before pushing. CI minutes are limited: batch
  fixes into one push.
