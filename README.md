# Football Predictions Platform

A data-driven football prediction platform. The product rule is simple: **one best-supported prediction per match**, published before kickoff and frozen once the match starts.

## Current implementation

- Cloudflare Worker serves the public website and API.
- Supabase PostgreSQL stores competitions, teams, matches and source snapshots.
- `football-data.org` is the canonical fixture source: its match IDs, team IDs, competition IDs, kickoff times, statuses and scores define the platform's primary records.
- SportAPI.ai is a secondary source. Its fixture lists are matched to canonical fixtures only when normalized home/away names and kickoff time identify one unambiguous match. Secondary records are stored as source snapshots and do not overwrite primary fixture fields.
- SportAPI detail fan-out (H2H, team profiles, events, lineups and per-match detail requests) is intentionally disabled. SportAPI is used only for bounded fixture-list requests.
- Public logo requests never call SportAPI; uncached logos use the built-in team-initial fallback. Automated team-profile logo backfill is disabled to preserve the provider quota.
- The public matches API reads only the approved `predictions` table. The private `experimental_predictions` forward test is not exposed to visitors.
- Snapshot hashes prevent identical provider payloads from being inserted repeatedly.
- The scheduled sync runs every 30 minutes and makes at most three SportAPI fixture-list requests per cycle (144/day at the configured schedule).

## Local development

Requirements: Node.js 20+.

```bash
npm install
npm run check:page
npm run check:model
npm run typecheck
npm run check:deploy
npm run dev
```

Health endpoint: `/api/health`.

## Configuration

Store credentials only as Cloudflare Worker secrets:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side ingestion only; never expose it)
- `FOOTBALL_DATA_API_KEY`
- `SPORTAPI_API_KEY` (optional secondary provider)
- `HISTORICAL_SYNC_TOKEN` (protects the manual historical-results backfill endpoint)

Do not add provider keys to GitHub, browser code, HTML, or chat messages.

## Historical results backfill

Historical results are imported one competition and one season per request from the football-data.org competition matches endpoint. Only completed fixtures with full-time scores are saved. The endpoint is protected by the `HISTORICAL_SYNC_TOKEN` secret and records completed work in `provider_sync_state` to avoid repeating successful imports.

The first configured seasons are 2024 and 2025 (the 2024/25 and 2025/26 seasons). The requested competition must already exist in the canonical `competitions` table. Invoke the endpoint with an authenticated **POST** request:

`/api/admin/historical/backfill?competition=2016&season=2024`

Send `Authorization: Bearer <HISTORICAL_SYNC_TOKEN>` as a request header. Never put the token in a URL, browser page, Git commit, or chat. Each request performs one provider season lookup; do not loop or automate requests until coverage and quota have been verified. A response with fewer than 50 completed, scored fixtures is rejected and is not marked complete.


## Private Poisson forward test

The scheduled Worker records a private prospective evaluation under the experiment key `2026-27-poisson-v1`. It runs after the fixture/data sync, considers scheduled fixtures in the next 48 hours, and uses only completed same-competition results from the preceding 730 days. It stores one immutable pre-kickoff record per match and links the exact football-data source snapshot used for that fixture.

These records are written only to `experimental_predictions`, never to the public `predictions` table. The table has RLS enabled and no browser-role grants. A database function settles records after matches finish; cancelled matches are marked void. The public website does not display this experiment.

Do not change the Poisson settings or overwrite an issued experiment record during the test. Review sample size, hit rate, Brier score, log loss, and calibration after a meaningful prospective sample has accumulated. This is a model-monitoring experiment, not a betting recommendation or a guarantee of performance.

## Product rules

- Display fixtures for today and tomorrow using `Africa/Algiers`.
- Keep the primary provider's fixture identity stable.
- Publish predictions before kickoff only; freeze the original prediction at kickoff.
- Show one selected market per match; exclude corners and cards.
- Treat predictions as probabilities, never guarantees.
- Do not fabricate a prediction when data is insufficient.
- Centralize provider requests in the scheduled Worker; visitors read Supabase data only.

See [docs/architecture.md](docs/architecture.md), [docs/data-sources.md](docs/data-sources.md), and [db/schema.sql](db/schema.sql).
