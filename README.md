# Football Predictions Platform

A data-driven football prediction platform. The product rule is simple: **one best-supported prediction per match**, published before kickoff and frozen once the match starts.

## Current status

This repository contains the first project foundation:
- Cloudflare Worker entry point and responsive landing page.
- TypeScript configuration and Wrangler setup.
- Initial prediction domain model with audit fields.
- PostgreSQL schema for competitions, teams, matches, provider snapshots and immutable prediction records.
- Architecture notes documenting the product rules and next stages.

## Local development

Requirements: Node.js 20+.

```bash
npm install
npm run dev
```

Health endpoint: `/api/health`.

## Configuration

Provider API keys must be stored as Cloudflare Worker secrets (for example with `wrangler secret put PROVIDER_API_KEY`). Never commit real credentials or expose them in browser code.

## Product rules

- Daily fixtures use the `Africa/Algiers` calendar date.
- Keep all matches from today visible, including finished matches, until the local date changes.
- Publish predictions before kickoff only; freeze the original prediction at kickoff.
- Show one selected market per match; exclude corners and cards.
- Treat predictions as probabilities, never guarantees.
- Use centralized ingestion, shared caching and quota-aware provider scheduling.

See [docs/architecture.md](docs/architecture.md) and [db/schema.sql](db/schema.sql).


## Supabase connection

The Worker reads public match and prediction data from Supabase through the REST Data API.
The database keeps row-level security enabled; browser clients cannot write to any table.

Before deploying the Worker, configure these Worker secrets from a trusted terminal:

```bash
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_PUBLISHABLE_KEY
```

Enter the project API URL and the project's publishable key when prompted. Do not use a Supabase secret/service-role key here. Then deploy:

```bash
npx wrangler deploy
```

The `/api/matches/today` endpoint requests only the current Algeria calendar day (`Africa/Algiers`) and returns all matches for that day, including scheduled, live, and finished matches. Responses use short-lived cache headers to reduce repeated database reads.

The application code is in `src/index.ts`. The database schema and public read policies are in `db/schema.sql`.
