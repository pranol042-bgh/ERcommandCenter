# ER Snapshot API contract

This is the contract between the frontend and whatever produces the data (your
warehouse, an ETL job, or a proxy to an existing feed). The frontend and the
`/api/er-snapshot` route never change once your data source returns a payload
matching this shape — read [README.md](../README.md) for where to plug it in.

## Endpoint

```
GET /api/er-snapshot?date=YYYY-MM-DD&site=<optional>
```

- `date` — optional, ISO date. Omit for "latest available snapshot" (mirrors the
  original dashboard's "browser refresh reloads the latest ER file" behavior).
- `site` — optional, defaults to the single configured site. Present now because
  the source data already carries a site code, not because multi-site UI exists.

| Status | When |
|---|---|
| `200` | Body is `ErSnapshot` (see `src/types/er-snapshot.ts`), JSON, `Cache-Control: no-store`. |
| `400` | `date` is not a valid `YYYY-MM-DD` string. |
| `404` | No snapshot exists for the requested date. |
| `503` | Data source unreachable (DB down, file missing, etc). |

## Where to implement your data source

**The only file to change is `src/lib/data/er-snapshot.repository.ts`.** It
exports one function, `fetchErSnapshot({ date, site })`, returning `ErSnapshot |
null`. Replace its body with a query or file read; keep the signature and
return type identical. Nothing else in the app (the route handler, the page,
every component) needs to change.

## Field mapping — dashboard JSON ← your Postgres schema

Based on the `er_encounter_fact` / `er_hourly_flow_fact` / `er_daily_kpi_fact` /
`er_waiting_coverage_fact` schema. Most daily KPI and acuity-mix fields are a
**direct column read**. Several "vs baseline" and per-shift fields are **derived
aggregations** — there's no dedicated baseline/per-shift table yet, so these
need a small query (grouping or a rolling historical average) rather than a
1:1 column read. That distinction is called out explicitly below so it isn't
assumed to be simpler than it is.

| Dashboard field | Source | Notes |
|---|---|---|
| `meta.dataAsOfDate` | `er_daily_kpi_fact.service_date` | direct |
| `meta.retrievedAt` | `MAX(source_refresh_ts)` across facts | direct |
| `what.kpiCards.waitingTimeInEr.valueMinutes` | `er_daily_kpi_fact.avg_total_er_min` | direct — `total_er_time` is the primary/fallback-safe KPI rule (see `definitionNote`) |
| `.p90Minutes` | `er_daily_kpi_fact.p90_total_er_min` | direct |
| `.vsBaselineMinutes` | same-weekday rolling average of `avg_total_er_min` over prior weeks | **derived** |
| `esi2Load.caseCount` / `.sharePct` | `er_daily_kpi_fact.esi2_cases` / `.esi2_share_pct` | direct |
| `esi2Load.shareVsBaselinePpt` | rolling baseline of `esi2_share_pct` | **derived** |
| `esi2Within2Hrs.*`, `esi2Monitor.*` | aggregate `er_encounter_fact` where `is_esi2 = true`, comparing `total_er_minutes` (or `before_doctor_min` when `waiting_feed_available`) against a 120-minute threshold | **derived** — consider materializing `esi2_within_2h_pct` on `er_daily_kpi_fact` if queried often |
| `over4hCases.caseCount` | `er_daily_kpi_fact.gt_4h_pct` × `valid_total_er_cases` | derived from existing columns, or add a dedicated count column |
| `acuityMix[]` | `er_daily_kpi_fact.esi1_cases` … `esi5_cases`, `no_esi_cases` | direct |
| `shiftBreakdown[]` | `er_encounter_fact` grouped by `er_shift` (visit count, median `total_er_minutes`, count where `is_long_stay_4h`) | **derived** — no per-shift fact table exists yet |
| `soWhatArrivals.hourly[].arrivals` | `er_hourly_flow_fact.hourly_arrivals` for the date, by `bucket_hour` | direct |
| `.baseline` | rolling same-hour-of-day historical average from `er_hourly_flow_fact` | **derived** |
| `leadingIndicators[]` | `er_daily_kpi_fact.er_visits`, `.peak_hourly_arrivals`, `.peak_active_census_hour`, `.esi2_share_pct`; "repeat shift pressure" = shift with the highest breach count from the same grouping as `shiftBreakdown` | mostly **derived** |
| `laggingTrend.series[]` | `er_daily_kpi_fact` rows for the week-to-date range (`median_total_er_min`, `er_visits`) | direct, one row per day |
| `exceptions.items[]` ("Diagnostics flow") | `er_waiting_coverage_fact.coverage_status` (`missing`/`partial` → `blocked`); note text from `before_doctor_coverage_pct` | direct table, mapped status |
| `definitionNote.shiftRule` | `dim_shift.start_time` / `end_time`, or hardcode: Day 07:00–17:00 · Afternoon 17:00–24:00 · Night 24:00–07:00 (schema calls the first one "Morning" — same window, different label) | |
| `definitionNote.primaryKpiRule` | fixed value `"total_er_time"` — the fallback rule used when `before_doctor_coverage_pct` is low | business rule, not a column |

## Validating a real payload

`npm run validate:fixture` runs the bundled mock JSON through the Zod schema in
`src/types/er-snapshot.schema.ts`. Point the same schema at your real query
result during development to catch shape mismatches before they reach the UI.
