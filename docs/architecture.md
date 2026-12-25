# Architecture — initial foundation

## Product rules
- Show all fixtures whose kickoff date is the current calendar date in `Africa/Algiers`.
- Publish one selected prediction per match, before kickoff only.
- Freeze the prediction at kickoff; never overwrite it after the match starts.
- Keep finished fixtures visible until the Algeria calendar day changes.
- Do not invent a prediction when the available data cannot support meaningful analysis.
- Exclude corners and cards markets.

## Runtime
- Cloudflare Worker is the single public API boundary.
- Provider credentials belong in Worker secrets, never in browser code or committed files.
- Provider ingestion is centralized and scheduled; visitors read shared cached/database results.
- Cache provider responses and retain the last valid snapshot when a provider is unavailable or rate-limited.
- Each provider has independent quotas, freshness metadata and circuit-breaker state.

## Data and prediction lifecycle
1. Scheduled ingestion updates fixtures and provider snapshots.
2. Normalization maps provider records to canonical teams, competitions and matches.
3. Feature calculation derives form, home/away strength, goals, xG (when licensed/available) and Elo.
4. Candidate markets are evaluated by calibrated models.
5. The ensemble selects one market/selection and stores probability, confidence, explanation, model version and snapshot reference.
6. At kickoff the published record becomes immutable.
7. After the final score, settlement records the outcome without changing the original prediction.

## Model evaluation
Track sample size, hit rate, Brier score and log loss overall and by competition/market. Do not present performance claims until the sample is large enough. Backtest chronologically to avoid data leakage.

## Initial competition coverage
Prioritize the five major European leagues and their second divisions, UEFA Champions League, Europa League and Conference League; then Portugal, Netherlands, Turkey, Belgium and Scotland. Add domestic cups selectively when reliable data exists.

## Next implementation stages
1. Configure database project and secrets.
2. Implement provider adapters and quota-aware ingestion.
3. Implement timezone-correct daily fixtures endpoint.
4. Implement feature pipeline and baseline Poisson/Elo models.
5. Add evaluation, settlement and administration.
