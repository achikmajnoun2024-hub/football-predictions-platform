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
- The scheduled job queries three consecutive provider-calendar dates to cover CET/CEST versus Algeria-local day boundaries, then retains only fixtures whose UTC kickoff maps to today or tomorrow in Algeria.
- Secondary fixtures are linked to football-data.org records only by unambiguous ordered team-name and kickoff-time matching.
- SportAPI data is saved as a secondary snapshot and never overwrites canonical match records.
- The scheduled job does not call per-match H2H, events, lineup or statistics endpoints. It may make at most one team-profile lookup per 30-minute cycle for controlled logo enrichment.

## Request and storage policy
- Credentials stay in Cloudflare Worker secrets.
- Provider calls run server-side, not per website visitor. Public match reads are served through a short-lived Worker cache; public logo cache misses never call SportAPI.
- The scheduled job runs every 30 minutes.
- At most three SportAPI fixture-list requests plus one bounded team-profile lookup can occur per 30-minute cycle while logo backfill is active: a theoretical ceiling of 192 requests/day and 5,952 per 31-day month. Actual usage is lower when the optional key is absent, a fixture request fails, or logo backfill is complete. Verify the account's actual plan and quota; do not assume a free-tier allowance.
- Hashes are compared with the latest stored provider snapshot so unchanged payloads are not inserted repeatedly.
- Respect provider rate limits and do not retry quota-exhausted responses.
- Preserve football-data.org as the canonical record if the secondary provider fails.
- Never infer a fixture link from team names alone when kickoff candidates are ambiguous.

## Limitations
- Provider coverage and commercial permissions vary by plan.
- Neither provider should be assumed to supply betting odds or xG unless the exact endpoint and subscription explicitly include them.
- Unmatched SportAPI fixtures are counted and skipped rather than creating duplicate canonical matches.
