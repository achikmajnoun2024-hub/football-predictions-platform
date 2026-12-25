# Data provider policy

No provider is activated by default. Add an adapter only after checking its current free-tier quota, permitted commercial use, attribution requirements, coverage and caching restrictions.

## Adapter requirements
- Server-side credentials only, stored as Worker secrets.
- Normalize responses to `src/providers/contracts.ts`.
- Record fetch time, provider quota metadata and payload snapshot.
- Respect provider rate limits and retry guidance.
- Use bounded retries with backoff; do not retry quota-exhausted responses.
- Deduplicate fixtures by canonical match identity.
- Preserve the last known valid snapshot if a provider fails.
- Never let each browser visitor trigger a provider request.

## Initial candidate providers
Evaluate the user's existing accounts for football-data.org, Sportmonks and SportAPI/SportAPI.ai. Confirm exact product/API host, plan limits and commercial terms before enabling any adapter. API-Football is a candidate only if an account and usable key are confirmed.

Do not assume that a free plan permits a commercial public website. Keep provider-specific code isolated so sources can be replaced without changing the prediction engine.
