# Architecture

## Product rules
- Display fixtures for today and tomorrow using the `Africa/Algiers` timezone.
- Publish at most one supported prediction per match, before kickoff only.
- Never overwrite a prediction after kickoff.
- Abstain when the available data is insufficient.
- Exclude corners and cards markets.

## Runtime and public traffic
- Cloudflare Worker is the single public API boundary.
- Provider credentials stay in Worker secrets and are never sent to browsers.
- Visitors read shared Supabase data; browser traffic never calls football-data.org or SportAPI.ai.
- Native Cloudflare Workers Caching is enabled in Wrangler, placing a tiered cache in front of the Worker. The public matches endpoint is cached for 15 seconds in browsers and 30 seconds at the shared edge to reduce repeated Supabase reads.
- Public match responses read only the published `predictions` table. The private `experimental_predictions` table is never exposed through the public API.
- Missing team crests use the UI's initials fallback. Public logo requests serve only a stored R2 object and never trigger SportAPI requests.

## Scheduled ingestion
- The scheduled trigger runs every 30 minutes.
- Each cycle makes one football-data.org fixture request and, when configured, up to three SportAPI fixture-list requests.
- While unprocessed SportAPI team records remain, the job performs at most one additional SportAPI team-profile lookup per cycle.
- No per-match H2H, events, lineups, statistics, or other detail fan-out is performed.
- Upstream SportAPI fixture-list failures are isolated; football-data.org remains the canonical source.
- Canonical competitions, teams and matches are upserted before source snapshots are written. Team rows are split into two uniform payloads so a missing provider crest cannot overwrite a previously stored crest.
- Snapshot SHA-256 hashes prevent unchanged provider payloads from being inserted repeatedly.
- Logo enrichment failures are non-fatal and cannot interrupt fixture ingestion.

## Provider relationship
1. football-data.org supplies canonical match, competition and team IDs.
2. SportAPI.ai supplies secondary fixture data and a bounded team-logo enrichment lookup.
3. Secondary fixtures are linked only when ordered normalized home/away names and kickoff time identify an unambiguous primary fixture.
4. Ambiguous candidates are rejected rather than guessed.
5. SportAPI snapshots linked to a canonical fixture retain the secondary fixture ID and linkage method.
6. SportAPI does not overwrite canonical kickoff, status, score, team or competition records.

## Data and prediction lifecycle
1. Scheduled ingestion fetches and normalizes fixtures.
2. Canonical competitions, teams and matches are upserted.
3. Changed provider snapshots are persisted with capture time and content hash.
4. The current baseline model is a time-decayed, competition-specific Poisson experiment using completed results only; it does not claim to use xG, odds, lineups or injuries.
5. The experiment evaluates fixtures within a 48-hour horizon using at most 730 days of earlier results, with minimum history thresholds and a probability abstention threshold.
6. Experimental records are written only to `experimental_predictions`, linked to the exact source snapshot, and settled after the match.
7. Experimental records remain private. They are not published on the website until the model has passed chronological and prospective validation, calibration review, and an explicit release decision.
8. The public site reads only approved records from `predictions`.

## Model evaluation
Track sample size, hit rate, Brier score, log loss and calibration by competition and market. Backtest chronologically to avoid data leakage. A small prospective sample is not sufficient evidence of predictive performance.

## Initial competition coverage
Prioritize the five major European leagues and their second divisions, UEFA Champions League, Europa League and Conference League; then Portugal, Netherlands, Turkey, Belgium and Scotland. Actual coverage is limited by each provider's subscription and competition permissions.

## Current limitations
- The Poisson engine is a baseline experiment, not a calibrated production model or betting-value model.
- The experiment currently has a small prospective sample and must not be advertised as proven.
- SportAPI team aliases may differ from football-data.org names; unmatched fixtures are deliberately kept separate unless a reviewed alias map establishes identity.
- SportAPI coverage and field availability vary by competition.
- The fixture feed does not imply that xG, odds, lineups or advanced statistics are available.
