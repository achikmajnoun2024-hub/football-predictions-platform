# Architecture

## Product rules
- Display fixtures whose kickoff date is today or tomorrow in `Africa/Algiers`.
- Publish one selected prediction per match, before kickoff only.
- Freeze the original prediction at kickoff; never overwrite it after the match starts.
- Do not invent a prediction when the available data cannot support meaningful analysis.
- Exclude corners and cards markets.

## Runtime
- Cloudflare Worker is the single public API boundary.
- Provider credentials belong in Worker secrets, never in browser code or committed files.
- Provider ingestion is centralized in the scheduled handler; visitors read shared Supabase data.
- The scheduled trigger runs every 30 minutes.
- The ingestion path uses one football-data.org request, up to three SportAPI fixture-list requests, three bounded table upserts, one snapshot-hash lookup, and at most one snapshot insert.
- No per-fixture H2H/team-profile fan-out is performed.
- Failed SportAPI calls are isolated; football-data.org remains the canonical fixture source.
- Identical snapshots are skipped by comparing SHA-256 payload hashes with the latest stored hash.

## Provider relationship
1. football-data.org supplies canonical match, competition and team IDs.
2. SportAPI.ai supplies secondary fixture data only.
3. Secondary fixtures are linked only when normalized home-team and away-team names match in the same order and kickoff times are within two hours.
4. Ambiguous candidates are rejected rather than guessed.
5. SportAPI snapshots are stored against the canonical football-data match ID and retain the SportAPI fixture ID and linkage method.
6. SportAPI does not overwrite canonical kickoff, status, score, team or competition records.

## Data and prediction lifecycle
1. Scheduled ingestion fetches and normalizes fixtures.
2. Canonical competitions, teams and matches are upserted.
3. Changed provider snapshots are persisted with capture time and content hash.
4. Feature calculation may derive form, home/away strength, goals, xG (only when licensed/available) and Elo.
5. Candidate markets are evaluated by calibrated models.
6. The engine selects one market/selection and stores probability, confidence, explanation, model version and snapshot reference.
7. At kickoff the published record becomes immutable.
8. After the final score, settlement records the outcome without changing the original prediction.

## Model evaluation
Track sample size, hit rate, Brier score and log loss overall and by competition/market. Do not present performance claims until the sample is large enough. Backtest chronologically to avoid data leakage.

## Initial competition coverage
Prioritize the five major European leagues and their second divisions, UEFA Champions League, Europa League and Conference League; then Portugal, Netherlands, Turkey, Belgium and Scotland. Actual coverage is limited by each provider's subscription and competition permissions.

## Current limitations
- No prediction-generation engine or settlement pipeline is implemented yet.
- SportAPI team aliases may differ from football-data.org names; unmatched fixtures are deliberately skipped until a reviewed alias map is introduced.
- SportAPI coverage and field availability vary by competition.
- The current sync is fixture-oriented; it does not claim to provide xG, odds, lineups or advanced statistics.
