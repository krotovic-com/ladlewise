# Ladlewise

A mobile-first cooking and groceries companion: it keeps track of the food at
home, suggests recipes from it with Claude, and guides you while cooking.
The app is in Czech; every text is stored as a translation.

## Stack

Next.js (App Router) + TypeScript, Postgres + Drizzle ORM, pg-boss for
background jobs, Tailwind CSS, Vitest and Playwright. One Docker image runs
the app, the worker and migrations.

## Local development

Requirements: Node 22.12+, pnpm (via `corepack enable`), Docker.

```sh
cp .env.example .env
pnpm install
pnpm db:up          # Postgres in Docker on localhost:5432
pnpm db:migrate     # apply migrations and seed UI strings
pnpm seed:owner --email you@example.com --name "Your name"
pnpm dev            # http://localhost:3000
pnpm worker         # background worker (optional for now)
```

### Checks

Run everything locally before pushing. GitHub Actions minutes are limited, so
CI is only the final gate.

```sh
pnpm check          # lint, format, types, Vitest, Playwright
```

- `pnpm test:unit`: fast tests next to the code (`src/**/*.test.ts`)
- `pnpm test:integration`: tests against a real Postgres; they recreate the
  `ladlewise_test` database (override with `TEST_DATABASE_URL`)
- `pnpm test:e2e`: Playwright on a phone viewport against a production build.
  Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an installed Chrome instead of
  `pnpm exec playwright install chromium`.

### Database changes

Edit the schema in `src/lib/db/schema/`, then run `pnpm db:generate` and
commit the generated SQL in `drizzle/`. Never edit an applied migration.

## Sign-in and households

Better Auth (`src/lib/auth`) handles sign-in, with no passwords:

- **Passkeys** are the main sign-in. They are bound to the domain in
  `APP_URL`, so set the final domain before registering real ones.
- **Magic links** are the backup: 10 minutes, single use, sent with Resend.
  Without `RESEND_API_KEY` the email is printed to the log.
- **Sign-ups are closed.** The first account and its household come from
  `pnpm seed:owner`, which also prints a one-time sign-in link (10 minutes),
  so the first sign-in does not depend on email. Later accounts can only be created for an email with a
  pending household invitation. Links are only sent to known or invited
  emails, and the form answers the same either way.
- **Households** are Better Auth organizations. Each session starts in the
  user's first household (`session.activeOrganizationId`).

Pages call `requireUser()` from `@/lib/auth` (inside `<Suspense>`). `src/proxy.ts` only
redirects visitors without a session cookie.

## Translations

Every localized text is a row in `translations(key, lang, value, origin)`.
Tables never store localized text; they derive a key from their id, such as
`recipe.<id>.title` or `ingredient.<id>.name`.

- UI strings live in `src/lib/i18n/strings/cs.ts` and are written to the
  table on every migrate run (rows edited by a person are kept).
- Server components use `const t = await getT()` from `@/lib/i18n/server`.
- Data texts are read with `getTexts(keys)`. A missing row falls back to
  Czech.

## Claude (AI)

Claude is called only from server code in `src/lib/ai`:

- `runStructured()` checks the household's API key and monthly limit, picks
  the model for the use case, asks for JSON that matches a Zod schema, and
  records tokens and cost in `ai_usage`. It uses prompt caching and
  Anthropic's server-side fallback on refusals.
- The key is entered in Settings → AI a modely, verified with Anthropic,
  stored AES-256-GCM encrypted (`AI_KEY_ENCRYPTION_KEY`, or derived from
  `BETTER_AUTH_SECRET`) and never sent back to the browser.
- Settings has four model slots (photos, recipes, cook chat, text).
  `USE_CASE_SLOT` in `src/lib/ai/models.ts` maps each use case to one.
- `AI_MODE=replay` answers from recorded responses in `tests/fixtures/ai`
  and never calls the API; tests and e2e use it. `AI_MODE=record` calls
  Claude and saves each response there.

## Inventory

`src/features/inventory/server` holds the data layer (add, list, used
some, used up, thrown away, edit). Every change writes an
`inventory_event`. Item names come from the shared ingredient catalog.
New items are typed as a note and checked on a review screen: Claude's
text model turns the note into items with a shelf-life estimate, or,
without a key or budget, the note is split by commas and lines.

Photos are the default way in (`/inventory/photo`). Each photo of the
fridge, a shelf or a receipt is uploaded to `POST /api/uploads`, stored in
`UPLOADS_DIR` (`src/lib/storage`), and read by Claude's vision model right
away. Fridge photos are deleted as soon as the items are saved, receipts
after 30 days, and unconfirmed photos after a day; the worker's hourly
`cleanup-uploads` job does the deleting. Without an API key the screen
points to the AI settings and the text entry.

Photo reconcile (`/inventory/check`, linked from the photo screen) keeps
the list honest: the person picks the fridge, freezer or pantry and takes
one or more photos, and Claude's vision model compares them with the
numbered list for that place in one call
(`src/features/inventory/server/reconcile.ts`). Each item comes back as
seen, not seen or unsure; only "not seen" proposes removing it, and the
prompt tells Claude to answer "unsure" when in doubt. The review screen
shows what is gone, what changed and what is new, each with a checkbox;
saving records used up, used some and new items as usual and deletes the
photos.

## Recipes

`src/features/recipes`. The recipe model (Sonnet by default) suggests
ideas from the inventory, soonest-to-expire first, with the person's
filters and taste profile. Ideas are stored as unsaved recipes with their
ingredients; a new round replaces the old unsaved ones. The steps
(equipment, prep, cooking) are written by a second call the first time a
recipe is opened. Titles, intros, notes and steps live in `translations`
(`recipe.<id>.*`). Saving or rating keeps a recipe in the cookbook, and
missing ingredients can be put on the shopping list. The home screen shows
what to use soon and links to the ideas.

Recipes can also be imported from a link (`/recipes/import`): the server
downloads the page (only public addresses, up to 2 MB, 10 s), prefers its
schema.org Recipe data, and the recipe model rewrites it in the app's
format. "Upravit s AI" rewrites a recipe in place ("bez lepku", "na 4
porce") and the cookbook shows what was changed.

## Shopping list

`src/features/shopping`. One list per household, grouped by where an item
came from: missing recipe ingredients, suggested staples and items typed
by hand. Staples are suggested without AI: when an item is used up or its
quantity says little is left ("trocha", "na dně"), and once a day (worker
job `suggest-staples`) for things added to the inventory on 3+ days in
six weeks that are gone now. Removed suggestions stay away for two weeks.

After shopping, `/shopping/scan` takes photos of the receipt or the
groceries. One call to the vision model reads them and matches each
purchase to a numbered copy of the open list; the person confirms, and
matched items are ticked off and added to the inventory together with new
finds. Receipt photos are kept for 30 days. Ticked items stay visible,
crossed out, for 12 hours.

## Cook mode

`src/features/cook`, route `/cook/[sessionId]`. "Začít vařit" on a recipe
starts a cook session (or resumes one from the last 12 hours). The flow is
the spec's: put everything on the table, mise en place, then one large
step per screen. The screen is kept awake with the Wake Lock API, and each
step's timer keeps running while you move between steps; running timers on
other steps show as pills in the top bar.

"Zeptat se AI" opens a chat that knows the recipe, the current step and
what is in stock, and takes a photo too. Replies are not streamed (one
structured call, `cook_chat` model); chat photos are deleted once answered.

At the end you rate the recipe and confirm what to take off the inventory.
Leftovers are worked out in code from the recipe amount and the item's
quantity when both are in grams, millilitres or pieces; otherwise the item
is marked used up. Spoon and pinch amounts are left alone unless ticked.

## Household invitations

`src/features/household`, Better Auth's organization plugin. In Settings →
"Domácnost a pozvánky" a member invites someone by email; the email links
to `/invite/<id>` (public, valid 7 days; inviting the same email again
replaces the old invitation). A new person enters their name and gets a
magic link (sign-up is allowed only for emails with a pending invitation),
then accepts and lands in the shared household. Everyone joins with the
same role (`admin`), so any member can invite others.

## Taste profile and kitchen equipment

`src/features/taste`, `src/features/equipment`. The taste profile is per
person (`user_settings`): diets and allergies are hard rules, plus
dislikes, cuisines, servings and skill. Preset choices are stored as keys
(`peanuts`, `italian`) with labels in `ui.taste.*`; the person's own
entries are stored as typed. Recipe ideas follow the profile.

Equipment is per household. One photo of an appliance or its rating plate
goes to the vision model (`equipment_photo`), which returns the type, exact
model and the features that matter for cooking; the photo is deleted
right after. Entries can be edited and then count as the person's own.
When a household has equipment, it is added to the recipe, steps and cook
chat prompts so instructions name the right oven mode, temperature or hob
level; without equipment the prompts are unchanged.

## Installable app and offline

`src/app/manifest.ts`, icons in `public/pwa`, service worker
`public/sw.js` (plain JS, registered by `src/features/pwa` in production
builds only). On a phone, "Add to Home Screen" installs Ladlewise as a
standalone app.

Offline is read-only, as in the spec: the inventory, the shopping list,
the cookbook and recipes you opened are kept. Page loads are network-first;
those pages are saved on every full load, and the app asks the worker to
refresh them in the background after soft navigations (at most every 5
minutes, or right away once a recipe's steps are written). Offline, a failed
client navigation falls back to a full page load, which the worker answers
from the saved copy; unsaved pages get `/offline`. A banner says you are
offline; changes and AI need the network. Signing out deletes the saved
pages. Bump `VERSION` in `sw.js` to drop all saved pages after a change to
what is cached.

## Deploying to the home server

Pushes to `main` build `ghcr.io/krotovic-com/ladlewise` and the backup
image `ghcr.io/krotovic-com/ladlewise-backup` (`docker/backup.Dockerfile`,
Postgres with `docker/backup.sh` as its entrypoint), both tagged with the
commit SHA and `latest`. On the server, with `docker/compose.yml` and a
`.env` based on `docker/.env.example`:

```sh
docker compose pull
docker compose up -d
```

The app container applies database migrations and seeds the UI strings
before it starts serving (`docker/start.sh`), and the worker starts only
once the app is healthy. If a migration fails, the app exits with the error
in `docker compose logs app` and nothing is served from a half-migrated
database. Set `MIGRATE_ON_START=0` to turn this off and run
`docker compose run --rm migrate` by hand instead.

Create the first account once:

```sh
docker compose run --rm migrate node dist/seed-owner.mjs --email you@example.com --name "Your name" --household "Domácnost"
```

It prints a one-time sign-in link, valid for 10 minutes. Open it, then add
a passkey in Settings. Running the command again for the same email keeps
the account and prints a new link, which also works if you lose access.

If a sign-in email does not arrive, `docker compose logs app` says why:
`[email] …` with the whole email when `RESEND_API_KEY` is empty, `Resend
failed: …` when Resend refuses it, `[auth] no sign-in link sent` when the
address has no account, and `Invalid origin` when the app is opened on a
different address than `APP_URL`.

The app listens on port 3000 (`APP_PORT`); Hearthgate handles HTTPS and
routing. Postgres is dumped nightly to the `backups` volume and dumps older
than 14 days are removed. Make a backup now with
`docker compose exec backup backup.sh --now`.
