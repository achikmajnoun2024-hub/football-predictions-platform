# Football Predictions Platform

A data-driven football prediction platform. The product rule is simple: **one best-supported prediction per match**, published before kickoff and frozen once the match starts.

## Current implementation

- Cloudflare Worker serves the public website and API.
- Supabase PostgreSQL stores competitions, teams, matches and source snapshots.
- `football-data.org` is the canonical fixture source: its match IDs, team IDs, competition IDs, kickoff times, statuses and scores define the platform's primary records.
- SportAPI.ai is a secondary source. Its fixture lists are matched to canonical fixtures only when normalized home/away names and kickoff time identify one unambiguous match. Secondary records are stored as source snapshots and do not overwrite primary fixture fields.
- SportAPI detail fan-out (H2H, team profiles and per-match detail requests) is intentionally not used by the scheduled job.
- No Sportmonks adapter or runtime integration is present.
- Snapshot hashes prevent identical provider payloads from being inserted repeatedly.
- The scheduled sync runs every 15 minutes and is designed around a fixed, bounded request budget.

## Local development

Requirements: Node.js 20+.

```bash
npm install
npm run typecheck
npm run dev
```

Health endpoint: `/api/health`.

## Configuration

Store credentials only as Cloudflare Worker secrets:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY` (public read API key used by the Worker endpoint)
- `SUPABASE_SERVICE_ROLE_KEY` (server-side ingestion only; never expose it)
- `FOOTBALL_DATA_API_KEY`
- `SPORTAPI_API_KEY` (optional secondary provider)

Do not add provider keys to GitHub, browser code, HTML, or chat messages.

## Product rules

- Display fixtures for today and tomorrow using `Africa/Algiers`.
- Keep the primary provider's fixture identity stable.
- Publish predictions before kickoff only; freeze the original prediction at kickoff.
- Show one selected market per match; exclude corners and cards.
- Treat predictions as probabilities, never guarantees.
- Do not fabricate a prediction when data is insufficient.
- Centralize provider requests in the scheduled Worker; visitors read Supabase data only.

See [docs/architecture.md](docs/architecture.md), [docs/data-sources.md](docs/data-sources.md), and [db/schema.sql](db/schema.sql).
