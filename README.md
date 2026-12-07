# Sweety

A personal blood glucose journal built with React, Node.js, Express and PostgreSQL. Record one whole-number reading per meal slot, then use one date selector to explore a day, the month so far, or the entire previous month.

![Sweety's daily journal showing three sample readings, four meal slots and a trend chart](docs/screenshots/daily.png)

## Run locally

Use Node.js 22.13 or later, npm, and a PostgreSQL database. Docker Compose is an optional way to start PostgreSQL. The commands below run from the repository root.

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env`. In PowerShell use `Copy-Item .env.example .env`. On macOS or Linux use `cp .env.example .env`.
3. Run `docker compose up -d --wait db`. The example database URL matches the Compose service. For an existing PostgreSQL installation, create a dedicated database owned by your application role and set `DATABASE_URL` in `.env` to its connection string. If port 5432 is occupied, change the host port in Compose and in the URL.
4. Run the following commands in order.

```sh
npm run db:init
npm run db:seed
npm run build
npm start
```

Open **http://127.0.0.1:4317**. Sign in with **demo@sweety.example** and **JournalDemo2026**, or register a new account for an empty journal. The public demo credentials are for a local installation with fictional data. The seed fills selected dates over the last 66 days and leaves today's dinner slot open on first use.

For live development, run `npm run dev:api` and `npm run dev:client` in separate terminals. Open the URL printed by Vite. It forwards API calls to the Express port configured in `.env`.

## Try the journal

- Sign in to the seeded account. Add an after-dinner reading and watch the daily count and average update. Open **Edit** to change its value, move it to another available slot or delete it with confirmation.
- Select **Month to date** to include readings from day one through the selected date, inclusive. Choose **Previous month** for the full preceding calendar month. Select a date in either report's table to open its daily readings.
- Every report includes highest, lowest, average to one decimal and count. A missing slot has no numeric value. The line chart leaves a gap for an unlogged slot or day.

[Month-to-date screenshot](docs/screenshots/month-to-date.png) · [Mobile screenshot](docs/screenshots/mobile.png)

## Tests

Run `npm test` against the database configured in `.env`. The integration suite creates a uniquely named schema, starts Express on an ephemeral port and removes its own schema on completion. The configured role needs permission to create schemas in that database.

The suite exercises bcrypt authentication and logout, account isolation, numeric and date validation, concurrent attempts to fill the same slot, editing and deleting, pagination, empty reports, leap February and January rollover. It calls the HTTP API against real PostgreSQL.

## Implementation

| Area | Where to look |
| --- | --- |
| Data model and constraints | `db/schema.sql` |
| Sessions, authentication and API routes | `server/auth.js`, `server/journal.js` |
| Validation shared across client and server | `shared/journal.js` |
| Report selection, reading editor and chart | `client/Journal.jsx`, `client/Editor.jsx`, `client/Trend.jsx` |
| API integration tests | `tests/journal.test.js` |

### API

All paths are relative to `/api`. Authentication uses an HTTP-only session cookie. Successful registration and login set the cookie. Passwords are hashed with bcrypt and session tokens are stored as SHA-256 digests. Read and write queries use the authenticated user's ID.

| Method | Path | Input or result |
| --- | --- | --- |
| POST | `/auth/register` | `name`, `email`, `password` |
| POST | `/auth/login` | `email`, `password` |
| POST | `/auth/logout` | Revoke the current session |
| GET | `/session` | Current user and journal date |
| GET | `/readings?page=1&limit=20` | Newest dates first, with slots in meal order |
| POST | `/readings` | `{"day":"2026-10-15","slot":"fasting","value":98}` |
| PUT | `/readings/:id` | Replace the date, slot and value |
| DELETE | `/readings/:id` | Remove one reading |
| GET | `/reports?date=2026-10-15&period=mtd` | Inclusive bounds, metrics and readings. Periods are `daily`, `mtd` and `monthly`. |

## Notes

- Dates are civil dates in the configured journal time zone, initially `Asia/Kolkata`. PostgreSQL stores them as `DATE`. Changing device time zones therefore preserves the entered day.
- Morning (fasting), after breakfast, after lunch and after dinner are the four accepted slots. A unique database constraint on user, day and slot enforces the four-reading cap even if two requests arrive together. Valid values are whole numbers from 40 to 600 mg/dl inclusive.
- Period averages weight every reading equally. The monthly chart plots one mean per observed day, while the daily chart plots individual readings. An empty period has a count of zero and empty extrema and mean.
- The app serves its built client and API from one origin. For an HTTPS deployment, set `NODE_ENV=production` to enable secure cookies. The example database and public sample account are intended for local evaluation.
- With more time, the next improvements would be a per-user time zone, account recovery and automated keyboard and screen-reader checks for the editor.

