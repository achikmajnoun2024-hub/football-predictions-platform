import { algeriaDateKey } from "../domain/daily-fixtures";
import { fetchFootballDataFixtures } from "../providers/football-data";
import { fetchSportApiFixtures } from "../providers/sportapi";
import { fetchSportmonksFixtures, fetchSportmonksFixtureDetails } from "../providers/sportmonks";

export interface SyncEnv {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  FOOTBALL_DATA_API_KEY?: string;
  SPORTAPI_API_KEY?: string;
  SPORTMONKS_API_KEY?: string;
}

async function upsert(env: SyncEnv, table: string, rows: unknown[]): Promise<void> {
  if (!rows.length) return;
  const url = new URL(`/rest/v1/${table}`, env.SUPABASE_URL);
  url.searchParams.set("on_conflict", "id");
  const response = await fetch(url.toString(), {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY!,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal"
    },
    body: JSON.stringify(rows)
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Supabase upsert ${table} failed (${response.status}): ${detail.slice(0, 300)}`);
  }
}

async function insertSnapshots(env: SyncEnv, rows: unknown[]): Promise<void> {
  if (!rows.length) return;
  const response = await fetch(new URL("/rest/v1/data_snapshots", env.SUPABASE_URL), {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY!,
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify(rows)
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Supabase snapshot insert failed (${response.status}): ${detail.slice(0, 300)}`);
  }
}


async function fetchSportApiJson(path: string, apiKey: string): Promise<Record<string, unknown>> {
  const response = await fetch(`https://sportapi.ai/api/${path}`, {
    headers: { "X-Api-Key": apiKey, "Accept": "application/json" }
  });
  if (!response.ok) {
    throw new Error(`SportAPI ${path} failed: HTTP ${response.status}`);
  }
  const body = await response.json() as Record<string, unknown>;
  if (body.success === false) {
    throw new Error(typeof body.error === "string" ? body.error : `SportAPI ${path} returned an error`);
  }
  return body;
}

function normalizeTeamName(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/\b(fc|cf|afc|sc|ac|club)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

async function syncSportApiSupplement(
  env: SyncEnv,
  dates: string[],
  footballDataFixtures: Awaited<ReturnType<typeof fetchFootballDataFixtures>>["fixtures"],
  capturedAt: string
): Promise<{ fetchedDates: number; matchedFixtures: number; skippedDates: number; enrichedFixtures: number; h2hFetched: number; teamProfilesFetched: number }> {
  if (!env.SPORTAPI_API_KEY) return { fetchedDates: 0, matchedFixtures: 0, skippedDates: dates.length, enrichedFixtures: 0, h2hFetched: 0, teamProfilesFetched: 0 };

  const stateUrl = new URL("/rest/v1/provider_sync_state", env.SUPABASE_URL);
  stateUrl.searchParams.set("select", "id,synced_at");
  stateUrl.searchParams.set("id", `in.(${dates.map((d) => `sportapi-fixtures-v2-${d}`).join(",")})`);
  const stateResponse = await fetch(stateUrl.toString(), {
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY!, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` }
  });
  if (!stateResponse.ok) {
    throw new Error("SportAPI sync-state table is unavailable. Apply db/migrations/20261225_sportapi_sync_state.sql first.");
  }
  const stateRows = await stateResponse.json() as Array<{ id: string; synced_at: string }>;
  const recent = new Set(stateRows.filter((row) =>
    Date.now() - Date.parse(row.synced_at) < 20 * 60 * 60 * 1000
  ).map((row) => row.id));

  let fetchedDates = 0;
  let matchedFixtures = 0;
  let skippedDates = 0;
  let enrichedFixtures = 0;
  let h2hFetched = 0;
  let teamProfilesFetched = 0;
  const teamProfileCache = new Map<string, Record<string, unknown>>();

  for (const date of dates) {
    const stateId = `sportapi-fixtures-v2-${date}`;
    if (recent.has(stateId)) {
      skippedDates++;
      continue;
    }

    const result = await fetchSportApiFixtures(date, env.SPORTAPI_API_KEY);
    fetchedDates++;
    const sportSnapshots: Array<Record<string, unknown>> = [];
    const enrichmentSnapshots: Array<Record<string, unknown>> = [];

    for (const sportFixture of result.fixtures) {
      const home = normalizeTeamName(sportFixture.homeTeamName);
      const away = normalizeTeamName(sportFixture.awayTeamName);
      const kickoff = Date.parse(sportFixture.kickoffAt);
      const candidates = footballDataFixtures
        .filter((fixture) =>
          normalizeTeamName(fixture.homeTeamName) === home &&
          normalizeTeamName(fixture.awayTeamName) === away &&
          Math.abs(Date.parse(fixture.kickoffAt) - kickoff) <= 4 * 60 * 60 * 1000
        )
        .sort((a, b) =>
          Math.abs(Date.parse(a.kickoffAt) - kickoff) - Math.abs(Date.parse(b.kickoffAt) - kickoff)
        );

      if (!candidates.length) continue;
      const bestDelta = Math.abs(Date.parse(candidates[0].kickoffAt) - kickoff);
      const secondDelta = candidates[1] ? Math.abs(Date.parse(candidates[1].kickoffAt) - kickoff) : Infinity;
      if (secondDelta - bestDelta < 5 * 60 * 1000) continue;

      const matched = candidates[0];
      const payload = {
        provider: "sportapi",
        providerMatchId: sportFixture.providerMatchId,
        fixture: sportFixture,
        matchedBy: "normalized-home-away-teams-and-kickoff"
      };
      const matchId = `football-data:${matched.providerMatchId}`;
      sportSnapshots.push({
        match_id: matchId,
        provider: "sportapi",
        captured_at: capturedAt,
        payload,
        payload_hash: await sha256(JSON.stringify(payload))
      });

      // Limit expensive per-fixture enrichment to two matches per Worker invocation.
      // Base fixture snapshots are still saved for every confidently matched fixture.
      if (enrichedFixtures < 2) {
      // Historical head-to-head is useful before kickoff and is fetched once per fixture.
      try {
        const h2h = await fetchSportApiJson(
          `fixtures/h2h/${sportFixture.homeTeamId}/${sportFixture.awayTeamId}`,
          env.SPORTAPI_API_KEY
        );
        const h2hPayload = {
          provider: "sportapi",
          resource: "head_to_head",
          providerMatchId: sportFixture.providerMatchId,
          data: h2h
        };
        enrichmentSnapshots.push({
          match_id: matchId,
          provider: "sportapi-h2h",
          captured_at: capturedAt,
          payload: h2hPayload,
          payload_hash: await sha256(JSON.stringify(h2hPayload))
        });
        h2hFetched++;
      } catch (error) {
        console.error("SportAPI H2H enrichment failed", {
          matchId,
          message: error instanceof Error ? error.message : String(error)
        });
      }

      // Team profiles include recent matches and league context; cache each team per run.
      for (const teamId of [sportFixture.homeTeamId, sportFixture.awayTeamId]) {
        let profile = teamProfileCache.get(teamId);
        if (!profile) {
          try {
            profile = await fetchSportApiJson(`teams/${teamId}`, env.SPORTAPI_API_KEY);
            teamProfileCache.set(teamId, profile);
            teamProfilesFetched++;
          } catch (error) {
            console.error("SportAPI team profile enrichment failed", {
              teamId,
              message: error instanceof Error ? error.message : String(error)
            });
            continue;
          }
        }
        const teamPayload = {
          provider: "sportapi",
          resource: "team_profile",
          teamId,
          data: profile
        };
        enrichmentSnapshots.push({
          match_id: matchId,
          provider: "sportapi-team",
          captured_at: capturedAt,
          payload: teamPayload,
          payload_hash: await sha256(JSON.stringify(teamPayload))
        });
      }
      enrichedFixtures++;
      }
    }

    await insertSnapshots(env, sportSnapshots);
    await insertSnapshots(env, enrichmentSnapshots);
    matchedFixtures += sportSnapshots.length;

    await upsert(env, "provider_sync_state", [{
      id: stateId,
      synced_at: capturedAt,
      details: {
        provider: "sportapi",
        requestedDate: date,
        received: result.fixtures.length,
        matched: sportSnapshots.length,
        enrichedFixtures,
        h2hFetched,
        teamProfilesFetched
      }
    }]);
  }

  return { fetchedDates, matchedFixtures, skippedDates, enrichedFixtures, h2hFetched, teamProfilesFetched };
}

async function syncSportmonksSupplement(
  env: SyncEnv,
  dates: string[],
  footballDataFixtures: Awaited<ReturnType<typeof fetchFootballDataFixtures>>["fixtures"],
  capturedAt: string
): Promise<{ fetchedDates: number; matchedFixtures: number; detailRequests: number; skippedDates: number }> {
  if (!env.SPORTMONKS_API_KEY) {
    return { fetchedDates: 0, matchedFixtures: 0, detailRequests: 0, skippedDates: dates.length };
  }

  const stateIds = dates.map((date) => `sportmonks-fixtures-${date}`);
  const stateUrl = new URL("/rest/v1/provider_sync_state", env.SUPABASE_URL);
  stateUrl.searchParams.set("select", "id,synced_at");
  stateUrl.searchParams.set("id", `in.(${stateIds.join(",")})`);
  const stateResponse = await fetch(stateUrl.toString(), {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY!,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`
    }
  });
  if (!stateResponse.ok) throw new Error("Sportmonks sync-state lookup failed.");
  const stateRows = await stateResponse.json() as Array<{ id: string; synced_at: string }>;
  const recent = new Set(stateRows.filter((row) =>
    Date.now() - Date.parse(row.synced_at) < 20 * 60 * 60 * 1000
  ).map((row) => row.id));

  const normalize = (value: string) => value.normalize("NFD").replace(/\\p{M}/gu, "")
    .toLowerCase().replace(/\\b(fc|cf|afc|sc|ac|club)\\b/g, "").replace(/[^a-z0-9]/g, "");
  let fetchedDates = 0;
  let matchedFixtures = 0;
  let detailRequests = 0;
  let detailAttempts = 0;
  let skippedDates = 0;

  for (const date of dates) {
    const stateId = `sportmonks-fixtures-${date}`;
    if (recent.has(stateId)) {
      skippedDates++;
      continue;
    }

    // Only fixtures inside the user's Sportmonks league access are returned here.
    const providerFixtures = await fetchSportmonksFixtures(date, env.SPORTMONKS_API_KEY);
    fetchedDates++;
    const snapshots: Array<Record<string, unknown>> = [];

    for (const providerFixture of providerFixtures) {
      const home = normalize(providerFixture.homeTeamName);
      const away = normalize(providerFixture.awayTeamName);
      const kickoff = Date.parse(providerFixture.kickoffAt);
      const candidates = footballDataFixtures.filter((fixture) =>
        normalize(fixture.homeTeamName) === home &&
        normalize(fixture.awayTeamName) === away &&
        Math.abs(Date.parse(fixture.kickoffAt) - kickoff) <= 4 * 60 * 60 * 1000
      ).sort((a, b) =>
        Math.abs(Date.parse(a.kickoffAt) - kickoff) - Math.abs(Date.parse(b.kickoffAt) - kickoff)
      );

      if (!candidates.length) continue;
      const bestDelta = Math.abs(Date.parse(candidates[0].kickoffAt) - kickoff);
      const secondDelta = candidates[1]
        ? Math.abs(Date.parse(candidates[1].kickoffAt) - kickoff)
        : Infinity;
      if (secondDelta - bestDelta < 5 * 60 * 1000) continue;

      const matched = candidates[0];
      // Cap detail calls per run to protect Cloudflare subrequest limits and free API quotas.
      if (detailAttempts >= 2) continue;
      detailAttempts++;
      try {
        const details = await fetchSportmonksFixtureDetails(
          providerFixture.providerMatchId,
          env.SPORTMONKS_API_KEY
        );
        detailRequests++;
        const payload = {
          provider: "sportmonks",
          resource: "fixture_enrichment",
          providerFixture,
          matchedBy: "normalized-home-away-teams-and-kickoff",
          data: details
        };
        snapshots.push({
          match_id: `football-data:${matched.providerMatchId}`,
          provider: "sportmonks",
          captured_at: capturedAt,
          payload,
          payload_hash: await sha256(JSON.stringify(payload))
        });
        matchedFixtures++;
      } catch (error) {
        console.error("Sportmonks fixture enrichment failed", {
          providerMatchId: providerFixture.providerMatchId,
          message: error instanceof Error ? error.message : String(error)
        });
      }
    }

    await insertSnapshots(env, snapshots);
    // A successful date-list response is cached for 20 hours to protect the free quota.
    await upsert(env, "provider_sync_state", [{
      id: stateId,
      synced_at: capturedAt,
      details: {
        provider: "sportmonks",
        requestedDate: date,
        received: providerFixtures.length,
        matched: snapshots.length,
        detailRequests
      }
    }]);
  }

  return { fetchedDates, matchedFixtures, detailRequests, skippedDates };
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function addDays(date: string, amount: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day + amount));
  return [value.getUTCFullYear(), String(value.getUTCMonth() + 1).padStart(2, "0"), String(value.getUTCDate()).padStart(2, "0")].join("-");
}

export async function syncTodaysFixtures(env: SyncEnv): Promise<{
  date: string;
  tomorrow: string;
  rawReceived: number;
  normalized: number;
  rejected: number;
  saved: number;
  sportApiFetchedDates: number;
  sportApiMatchedFixtures: number;
  sportApiSkippedDates: number;
  sportApiEnrichedFixtures: number;
  sportApiH2hFetched: number;
  sportApiTeamProfilesFetched: number;
  sportmonksFetchedDates: number;
  sportmonksMatchedFixtures: number;
  sportmonksDetailRequests: number;
  sportmonksSkippedDates: number;
}> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.FOOTBALL_DATA_API_KEY) {
    throw new Error("Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or FOOTBALL_DATA_API_KEY Worker secrets.");
  }

  const date = algeriaDateKey();
  const tomorrow = addDays(date, 1);
  const results = await Promise.all([
    fetchFootballDataFixtures(date, env.FOOTBALL_DATA_API_KEY),
    fetchFootballDataFixtures(tomorrow, env.FOOTBALL_DATA_API_KEY)
  ]);
  const fixtures = [...results[0].fixtures, ...results[1].fixtures];
  const fetchedAt = new Date().toISOString();

  const competitions = [...new Map(fixtures.map((f) => [f.competitionId, {
    id: `football-data:${f.competitionId}`, name: f.competitionName,
    country: f.country ?? null, tier: 3, active: true
  }])).values()];
  const teams = [...new Map(fixtures.flatMap((f) => [
    [f.homeTeamId, { id: `football-data:${f.homeTeamId}`, name: f.homeTeamName }],
    [f.awayTeamId, { id: `football-data:${f.awayTeamId}`, name: f.awayTeamName }]
  ])).values()].map((team) => ({ ...team, country: null }));

  await upsert(env, "competitions", competitions);
  await upsert(env, "teams", teams);

  const matches = fixtures.map((f) => ({
    id: `football-data:${f.providerMatchId}`,
    competition_id: `football-data:${f.competitionId}`,
    home_team_id: `football-data:${f.homeTeamId}`,
    away_team_id: `football-data:${f.awayTeamId}`,
    kickoff_at: f.kickoffAt,
    status: f.status,
    home_score: f.homeScore ?? null,
    away_score: f.awayScore ?? null,
    source_updated_at: f.updatedAt ?? fetchedAt
  }));
  await upsert(env, "matches", matches);

  const snapshots = await Promise.all(fixtures.map(async (fixture) => {
    const payload = JSON.stringify(fixture);
    return {
      match_id: `football-data:${fixture.providerMatchId}`,
      provider: "football-data",
      captured_at: fetchedAt,
      payload: fixture,
      payload_hash: await sha256(payload)
    };
  }));
  await insertSnapshots(env, snapshots);

  let sportApi = { fetchedDates: 0, matchedFixtures: 0, skippedDates: 0, enrichedFixtures: 0, h2hFetched: 0, teamProfilesFetched: 0 };
  if (env.SPORTAPI_API_KEY) {
    try {
      sportApi = await syncSportApiSupplement(env, [date, tomorrow], fixtures, fetchedAt);
    } catch (error) {
      console.error("SportAPI supplemental sync failed; football-data fixtures remain available.", {
        message: error instanceof Error ? error.message : String(error)
      });
    }
  }

  let sportmonks = { fetchedDates: 0, matchedFixtures: 0, detailRequests: 0, skippedDates: 0 };
  if (env.SPORTMONKS_API_KEY) {
    try {
      sportmonks = await syncSportmonksSupplement(env, [date, tomorrow], fixtures, fetchedAt);
    } catch (error) {
      console.error("Sportmonks supplemental sync failed; primary fixtures remain available.", {
        message: error instanceof Error ? error.message : String(error)
      });
    }
  }

  return {
    date,
    tomorrow,
    rawReceived: results.reduce((sum, result) => sum + (result.rawFixtureCount ?? result.fixtures.length), 0),
    normalized: fixtures.length,
    rejected: results.reduce((sum, result) => sum + (result.rejectedFixtureCount ?? 0), 0),
    saved: matches.length,
    sportApiFetchedDates: sportApi.fetchedDates,
    sportApiMatchedFixtures: sportApi.matchedFixtures,
    sportApiSkippedDates: sportApi.skippedDates,
    sportApiEnrichedFixtures: sportApi.enrichedFixtures,
    sportApiH2hFetched: sportApi.h2hFetched,
    sportApiTeamProfilesFetched: sportApi.teamProfilesFetched,
    sportmonksFetchedDates: sportmonks.fetchedDates,
    sportmonksMatchedFixtures: sportmonks.matchedFixtures,
    sportmonksDetailRequests: sportmonks.detailRequests,
    sportmonksSkippedDates: sportmonks.skippedDates
  };
}
