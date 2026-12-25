type HistoricalEnv = {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  FOOTBALL_DATA_API_KEY?: string;
};

type HistoricalMatch = {
  id: number;
  utcDate: string;
  status?: string;
  lastUpdated?: string;
  competition?: { id?: number; name?: string };
  area?: { name?: string };
  homeTeam?: { id?: number; name?: string };
  awayTeam?: { id?: number; name?: string };
  score?: { fullTime?: { home?: number | null; away?: number | null } };
};

type HistoricalResponse = {
  ok: boolean;
  skipped?: boolean;
  competitionId: string;
  season: number;
  rawReceived?: number;
  saved?: number;
  rejected?: number;
  reason?: string;
};

function database(env: HistoricalEnv): { url: string; key: string } {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase server credentials are not configured.");
  }
  return { url: env.SUPABASE_URL.replace(/\/$/, ""), key: env.SUPABASE_SERVICE_ROLE_KEY };
}

async function dbRequest(env: HistoricalEnv, path: string, init: RequestInit = {}): Promise<Response> {
  const { url, key } = database(env);
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("Authorization", `Bearer ${key}`);
  headers.set("Accept", "application/json");
  return fetch(`${url}/rest/v1/${path}`, { ...init, headers });
}

async function upsertRows(env: HistoricalEnv, table: string, rows: unknown[]): Promise<void> {
  if (!rows.length) return;
  const response = await dbRequest(env, `${table}?on_conflict=id`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal"
    },
    body: JSON.stringify(rows)
  });
  if (!response.ok) {
    throw new Error(`Historical ${table} upsert failed (${response.status}): ${(await response.text()).slice(0, 250)}`);
  }
}

export async function backfillHistoricalSeason(
  env: HistoricalEnv,
  competitionId: string,
  season: number
): Promise<HistoricalResponse> {
  database(env);
  if (!env.FOOTBALL_DATA_API_KEY) throw new Error("FOOTBALL_DATA_API_KEY is not configured.");

  // Only the two agreed seasons are accepted; each invocation processes one competition-season.
  if (![2024, 2025].includes(season)) throw new Error("Only seasons 2024 and 2025 are enabled.");
  if (!/^\d{1,4}$/.test(competitionId)) throw new Error("Invalid competition id.");

  const stateId = `historical:football-data:${competitionId}:${season}`;
  const stateUrl = new URL("/rest/v1/provider_sync_state", env.SUPABASE_URL);
  stateUrl.searchParams.set("select", "id,details");
  stateUrl.searchParams.set("id", `eq.${stateId}`);
  stateUrl.searchParams.set("limit", "1");
  const stateResponse = await dbRequest(env, stateUrl.pathname + stateUrl.search);
  if (!stateResponse.ok) throw new Error(`Historical sync state lookup failed (${stateResponse.status}).`);
  const stateRows = await stateResponse.json() as Array<{ id: string; details: Record<string, unknown> }>;
  if (stateRows[0]?.details?.complete === true) {
    return { ok: true, skipped: true, competitionId, season, reason: "already_completed" };
  }

  // Restrict backfill to competitions already present in the platform's canonical catalog.
  const competitionKey = `football-data:${competitionId}`;
  const competitionUrl = new URL("/rest/v1/competitions", env.SUPABASE_URL);
  competitionUrl.searchParams.set("select", "id,name,country,tier,active");
  competitionUrl.searchParams.set("id", `eq.${competitionKey}`);
  competitionUrl.searchParams.set("limit", "1");
  const competitionResponse = await dbRequest(env, competitionUrl.pathname + competitionUrl.search);
  if (!competitionResponse.ok) throw new Error(`Competition lookup failed (${competitionResponse.status}).`);
  const competitions = await competitionResponse.json() as Array<{
    id: string; name: string; country: string | null; tier: number; active: boolean;
  }>;
  const competition = competitions[0];
  if (!competition) throw new Error("Competition is not in the platform's canonical catalog.");

  const url = new URL(`https://api.football-data.org/v4/competitions/${competitionId}/matches`);
  url.searchParams.set("season", String(season));
  const response = await fetch(url.toString(), {
    headers: { "X-Auth-Token": env.FOOTBALL_DATA_API_KEY, "Accept": "application/json" }
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 250);
    throw new Error(`football-data.org historical request failed (HTTP ${response.status}): ${detail}`);
  }
  const body = await response.json() as { matches?: HistoricalMatch[] };
  if (!Array.isArray(body.matches)) throw new Error("Unexpected historical matches response.");

  const raw = body.matches;
  const valid = raw.filter((m) =>
    Number.isInteger(m.id) &&
    Number.isInteger(m.homeTeam?.id) && Number.isInteger(m.awayTeam?.id) &&
    m.homeTeam?.name && m.awayTeam?.name && m.utcDate &&
    Number.isFinite(Date.parse(m.utcDate)) &&
    m.status === "FINISHED" &&
    Number.isInteger(m.score?.fullTime?.home) &&
    Number.isInteger(m.score?.fullTime?.away) &&
    m.homeTeam.id !== m.awayTeam.id
  );

  const teamMap = new Map<string, { id: string; name: string; country: null }>();
  for (const match of valid) {
    const homeId = String(match.homeTeam!.id);
    const awayId = String(match.awayTeam!.id);
    teamMap.set(homeId, { id: `football-data:${homeId}`, name: match.homeTeam!.name!, country: null });
    teamMap.set(awayId, { id: `football-data:${awayId}`, name: match.awayTeam!.name!, country: null });
  }
  const teams = [...teamMap.values()];

  if (raw.length < 50 || valid.length < 50) {
    throw new Error(`Historical response is incomplete or unavailable (received ${raw.length}, completed with scores ${valid.length}); progress was not marked complete.`);
  }

  const matches = valid.map((m) => ({
    id: `football-data:${m.id}`,
    competition_id: competitionKey,
    home_team_id: `football-data:${m.homeTeam!.id}`,
    away_team_id: `football-data:${m.awayTeam!.id}`,
    kickoff_at: m.utcDate,
    status: "finished",
    home_score: m.score!.fullTime!.home,
    away_score: m.score!.fullTime!.away,
    source_updated_at: m.lastUpdated ?? new Date().toISOString()
  }));

  // Parent records first; only completed fixtures with verified full-time scores are inserted.
  await upsertRows(env, "teams", teams);
  await upsertRows(env, "matches", matches);

  await upsertRows(env, "provider_sync_state", [{
    id: stateId,
    synced_at: new Date().toISOString(),
    details: {
      provider: "football-data",
      competitionId,
      competitionName: competition.name,
      season,
      complete: true,
      rawReceived: raw.length,
      saved: matches.length,
      rejected: raw.length - matches.length
    }
  }]);

  return {
    ok: true,
    competitionId,
    season,
    rawReceived: raw.length,
    saved: matches.length,
    rejected: raw.length - matches.length
  };
}
