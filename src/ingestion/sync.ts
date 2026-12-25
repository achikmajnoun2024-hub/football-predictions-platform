import { algeriaDateKey } from "../domain/daily-fixtures";
import { fetchFootballDataFixtures } from "../providers/football-data";

export interface SyncEnv {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  FOOTBALL_DATA_API_KEY?: string;
  SPORTAPI_API_KEY?: string;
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

  return {
    date,
    tomorrow,
    rawReceived: results.reduce((sum, result) => sum + (result.rawFixtureCount ?? result.fixtures.length), 0),
    normalized: fixtures.length,
    rejected: results.reduce((sum, result) => sum + (result.rejectedFixtureCount ?? 0), 0),
    saved: matches.length
  };
}
