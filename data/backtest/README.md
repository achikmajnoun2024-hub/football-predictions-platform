# Historical backtest fixtures

The offline backtest combines two sources:

- `league-history.json`: 1,892 completed English Premier League and Championship matches sourced from the project's Supabase `public.matches` table. The duplicate Premier League portion is excluded from the combined run; Championship history is retained.
- `openfootball-*.json`: completed results from the English Premier League, German Bundesliga, Spanish La Liga, Italian Serie A and French Ligue 1 for seasons 2022/23 through 2025/26. These files contain 6,958 matches in total and are derived from the OpenFootball `football.json` project, which dedicates its data and schema to the public domain under CC0 1.0.

Source: https://github.com/openfootball/football.json

For conservative chronological evaluation, imported fixtures use date-only timestamps at 12:00 UTC. This deliberately treats all matches on the same calendar date within a competition as simultaneous, preventing one result from leaking into another same-day prediction when reliable kickoff time zones are unavailable. Matches without a full-time score are excluded.

These fixed fixtures are used only for reproducible offline model evaluation. They are not read by the live Worker and do not modify Supabase production data. The OpenFootball source is volunteer-maintained; coverage and completeness can vary by league and season.
