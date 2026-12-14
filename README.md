# LHQ Hub

The operations app of LHQ Learning Solutions (Lilongwe): quotes, invoices and receipts, tuition cards,
session logging, the Learn and Study System (ARS and SRA reviews), pay, money, coordinators, Marathon,
and student and parent accounts.

**Full description:** `SPEC.md` (kept outside the repository; ask the Director).

## How it runs
- `site/` — the app: plain HTML, CSS and JavaScript, no build step. `index.html` is the single-page app (hash routes);
  `doc.html` edits documents; `marathon.html` and `checklist.html` are public.
- `netlify/functions/hub.mjs` — the API entry (`/api/hub/*`); the server code is split by area in `netlify/lib/hub/` (core, people, tutors, data, team, tc, lists, features, pay with the router, push). `v2.mjs` — shared records (`/api/v2/*`, mostly unused).
  `send-email.mjs`, `send-whatsapp.mjs`, `push-schedule.mjs` (every 15 minutes).
- `netlify/lib/` — database (`db.mjs`, `pgstore.mjs`, `schema.mjs`), sign-in (`auth.mjs`), access rules (`access.mjs`).
- Data: Postgres (Supabase) through `DATABASE_URL`. The live Hub refuses to start without it.

## Environment variables (Netlify, never in the repository)
| Name | Needed | What |
|---|---|---|
| `LHQ_SECRET` | yes | signs sign-ins; its first 8 characters are the first-time setup code |
| `DATABASE_URL` | yes | Supabase Session pooler address |
| `LHQ_VAPID_PUBLIC`, `LHQ_VAPID_PRIVATE` | for phone notifications | |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `FROM_NAME` | for email | |
| `WA_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_BUSINESS_ACCOUNT_ID` | for WhatsApp | |
| `LHQ_TZ_HOURS` | no | hours ahead of UTC; default 2 (Lilongwe) |
| `LHQ_TICK_KEY` | no | key for an outside timer calling `/api/hub/tick` |

Never add `NETLIFY_DB…`, `NETLIFY_DATABASE…` or `LHQ_TEST` to the live project.

## Deploys
- Live: commits marked `[deploy]` (project name starting `lhq-hub`). Test copy: commits marked `[preview]`.
- First time: open the Hub and enter the setup code to become the Director.
- The Director's forgotten password: one-time **recovery codes** (Settings › My account). Until they're made, the setup code works.

## Tests
```
DATABASE_URL=postgres://lhq:lhq@localhost/lhq_test npm test
```
End-to-end checks: `test/e2e/run.mjs` (local server in `test/e2e/server.mjs`).
