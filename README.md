# BPK ER Command Center

Three screens in one app:

| Path | For | Data |
|---|---|---|
| `/er/live` | The whole team, on a wall TV | Real time, one screen, every bed, view only. **Simulated patients** until iMed is connected |
| `/er/incharge` | Charge nurse, on a PC or tablet | The same data, clickable: what is behind each number, bed mapping and case management |
| `/er` | ER head, morning review | Yesterday's report |

**The live board has its own guide: [`docs/live-board.md`](docs/live-board.md)**
(iMed fields needed, clinical time targets to confirm, TV setup), and so does the
charge nurse's page: [`docs/incharge.md`](docs/incharge.md) (bed mapping, PIN and
storage setup, limits). iMed is only ever read, never written to. The rest of
this file is about the morning report at `/er`.

## Morning report

Redesigned UI for the ER waiting-time command center dashboard. The frontend
(Next.js/React) renders data from **one REST endpoint**. To go live, your team
needs to make that endpoint return real data matching a documented JSON shape
— you should not need to touch any UI/component code to do that.

## Quick start (local development)

Requires Node.js 20+.

```bash
npm install
npm run dev
```

Open [http://localhost:3000/er/live](http://localhost:3000/er/live) for the live
board, or [http://localhost:3000/er](http://localhost:3000/er) for the report.
`npm test` runs the live board's clinical rule tests. The report serves mock
data from `src/mocks/er-snapshot.sample.json` — no database required to run
or preview the UI.

## Production run (on your own local server)

Installing packages needs internet once. Building and running do not.

**Plain Node:**

```bash
npm run build
npm start        # serves on port 3000; set PORT to change
```

**Docker:**

```bash
docker build -t bpk-er-dashboard .
docker run -p 3000:3000 bpk-er-dashboard
```

No external/cloud services are called by this app. Once you wire in your data
source (below), all traffic stays on your network.

## The API contract — read this first

- Endpoint: `GET /api/er-snapshot?date=YYYY-MM-DD`
- Full TypeScript shape: [`src/types/er-snapshot.ts`](src/types/er-snapshot.ts)
- Field-by-field mapping to your Postgres schema: [`docs/api-contract.md`](docs/api-contract.md)
- Example valid payload: [`src/mocks/er-snapshot.sample.json`](src/mocks/er-snapshot.sample.json)
- `date` is optional; when omitted, return the latest available snapshot.

## Where to plug in your real data (the one file to change)

```
src/lib/data/er-snapshot.repository.ts
→ function fetchErSnapshot({ date, site })
```

Replace its body with one of:

- **(a)** A Postgres query mapping `er_daily_kpi_fact` / `er_hourly_flow_fact` /
  `er_waiting_coverage_fact` / `er_encounter_fact` to the `ErSnapshot` shape —
  see the mapping table in `docs/api-contract.md`.
- **(b)** A call to an existing ETL/aggregate JSON output (file read or
  internal HTTP fetch).
- **(c)** A reverse proxy to your current `/?view=er` JSON endpoint, with a
  thin mapping layer if field names differ.

Keep the function's signature and return type (`ErSnapshot`) unchanged —
everything downstream (the route handler, the page, every component) depends
only on that type, not on how the data was produced.

## Validating your payload

```bash
npm run validate:fixture
```

Runs the sample JSON through the same Zod schema (`src/types/er-snapshot.schema.ts`)
used to validate any real payload — point it at your own query output while
developing to catch shape mismatches before they reach the UI.

## Project structure

```
src/app/er/page.tsx              main dashboard page (server component)
src/app/api/er-snapshot/route.ts REST route, calls the repository below
src/lib/data/                    data access — the one integration point
src/types/er-snapshot.ts         canonical API contract (TypeScript)
src/types/er-snapshot.schema.ts  same contract, as a runtime Zod schema
src/mocks/                       local dev fixture matching the contract
src/components/                 one folder per dashboard section
docs/api-contract.md             field-by-field DB mapping notes
```

## Design/theme notes

Dark navy/teal/amber theme tokens live in `src/app/globals.css` (`:root` /
`@theme inline` blocks). Adjust there to rebrand — components consume CSS
variables, so no per-component color edits are needed.

## Support / handoff notes

Rebuilt UI/UX for the existing "ER Morning Command Center" report. Contact the
original requester for questions on the report's intent (What / So What / Now
What structure, KPI definitions).
