# Data provider policy

## Active providers

### football-data.org — canonical source
- API v4 endpoint: `GET /v4/matches`.
- Auth header: `X-Auth-Token`.
- Supplies canonical match, competition and team IDs, UTC kickoff, status, score and last-updated timestamp.
- The adapter fetches one bounded date range and then selects fixtures whose kickoff falls on today or tomorrow in `Africa/Algiers`.
- Coverage is restricted by the account's football-data.org plan and competition permissions.

### SportAPI.ai — secondary fixture source
- Base URL: `https://sportapi.ai/api`.
- Fixture endpoint: `GET /fixtures/date/YYYY-MM-DD`.
- Auth header: `X-Api-Key`.
- Supplies an independent fixture feed and basic match status/score fields.
- The adapter uses `kickoff_utc`; it does not parse timezone-naive `datetime` as UTC.
- Secondary fixtures are linked to football-data.org records only by unambiguous ordered team-name and kickoff-time matching.
- SportAPI data is saved as a secondary snapshot and never overwrites canonical match records.
- The scheduled job does not call per-match H2H, team profile, events, lineup or statistics endpoints.

## Request and storage policy
- Credentials stay in Cloudflare Worker secrets.
- Provider calls run server-side, not per website visitor.
- The scheduled job runs every 15 minutes with a bounded number of requests.
- SportAPI's documented free plan currently states 1,000 requests/day and 7,000/month; actual account limits and terms must be checked in the provider dashboard.
- Hashes are compared with the latest stored provider snapshot so unchanged payloads are not inserted repeatedly.
- Respect provider rate limits and do not retry quota-exhausted responses.
- Preserve football-data.org as the canonical record if the secondary provider fails.
- Never infer a fixture link from team names alone when kickoff candidates are ambiguous.

## Removed / inactive providers
- Sportmonks is not part of the current source tree or ingestion pipeline. Remove the unused `SPORTMONKS_API_KEY` secret from the Cloudflare Worker settings manually if it remains configured.

## Limitations
- Provider coverage and commercial permissions vary by plan.
- Neither provider should be assumed to supply betting odds or xG unless the exact endpoint and subscription explicitly include them.
- Unmatched SportAPI fixtures are counted and skipped rather than creating duplicate canonical matches.
