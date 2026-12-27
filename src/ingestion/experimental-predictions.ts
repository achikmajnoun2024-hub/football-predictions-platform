import {
  predictWithPoisson,
  type HistoricalResult,
  type UpcomingFixture
} from "../domain/poisson";

export interface ExperimentalPredictionEnv {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}


type UpcomingRow = UpcomingFixture & { status: string };

function database(env: ExperimentalPredictionEnv): { url: string; key: string } {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Experimental prediction database credentials are missing.");
  }
  return { url: env.SUPABASE_URL.replace(/\/$/, ""), key: env.SUPABASE_SERVICE_ROLE_KEY };
}

async function dbRequest(
  env: ExperimentalPredictionEnv,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const { url, key } = database(env);
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("Authorization", `Bearer ${key}`);
  headers.set("Accept", "application/json");
  return fetch(`${url}/rest/v1/${path}`, { ...init, headers });
}

async function readRows<T>(env: ExperimentalPredictionEnv, path: string): Promise<T[]> {
  const response = await dbRequest(env, path);
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Experimental data query failed (${response.status}): ${detail.slice(0, 250)}`);
  }
  return await response.json() as T[];
}

async function readHistory(
  env: ExperimentalPredictionEnv,
  competitionId: string,
  cutoff: string
): Promise<HistoricalResult[]> {
  const rows: HistoricalResult[] = [];
  for (let offset = 0; offset < 5000; offset += 1000) {
    const query = new URLSearchParams({
      select: "id,competition_id,home_team_id,away_team_id,kickoff_at,status,home_score,away_score",
      competition_id: `eq.${competitionId}`,
      status: "eq.finished",
      kickoff_at: `gte.${cutoff}`,
      order: "kickoff_at.asc"
    });
    const response = await dbRequest(env, `matches?${query.toString()}`, {
      headers: { Range: `${offset}-${offset + 999}` }
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Historical experiment query failed (${response.status}): ${detail.slice(0, 250)}`);
    }
    const page = await response.json() as Array<{
      id: string; competition_id: string; home_team_id: string; away_team_id: string;
      kickoff_at: string; status: string; home_score: number | null; away_score: number | null;
    }>;
    rows.push(...page.map((row) => ({
      id: row.id, competitionId: row.competition_id, homeTeamId: row.home_team_id,
      awayTeamId: row.away_team_id, kickoffAt: row.kickoff_at, status: row.status,
      homeScore: row.home_score, awayScore: row.away_score
    })));
    if (page.length < 1000) break;
  }
  return rows;
}

/**
 * Creates a private, immutable forward-test record. These rows are never
 * written to the public predictions table and therefore never reach the site.
 */
export async function runExperimentalPredictions(
  env: ExperimentalPredictionEnv,
  now = new Date()
): Promise<{ fixturesChecked: number; predictionsInserted: number; skippedExisting: number; skippedNoModel: number; settled: number }> {
  database(env);
  const issuedAt = now.toISOString();
  const cutoff = new Date(now.getTime() - 730 * 86_400_000).toISOString();
  const horizon = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();

  const fixtureQuery = new URLSearchParams({
    select: "id,competition_id,home_team_id,away_team_id,kickoff_at,status",
    status: "eq.scheduled",
    kickoff_at: `gte.${issuedAt}`,
    order: "kickoff_at.asc",
    limit: "200"
  });
  fixtureQuery.set("and", `(kickoff_at.lt.${horizon})`);
  const fixturesRaw = await readRows<{
    id: string; competition_id: string; home_team_id: string; away_team_id: string;
    kickoff_at: string; status: string;
  }>(env, `matches?${fixtureQuery.toString()}`);
  const fixtures: UpcomingRow[] = fixturesRaw.map((row) => ({
    id: row.id, competitionId: row.competition_id, homeTeamId: row.home_team_id,
    awayTeamId: row.away_team_id, kickoffAt: row.kickoff_at, status: row.status
  }));

  let predictionsInserted = 0;
  let skippedExisting = 0;
  let skippedNoModel = 0;

  for (const competitionId of [...new Set(fixtures.map((fixture) => fixture.competitionId))]) {
    if (!competitionId) continue;
    const competitionFixtures = fixtures.filter((fixture) => fixture.competitionId === competitionId);
    const ids = competitionFixtures.map((fixture) => fixture.id);
    if (!ids.length) continue;
    const idFilter = `in.(${ids.join(",")})`;
    const existingQuery = new URLSearchParams({
      select: "match_id",
      match_id: idFilter,
      experiment_key: "eq.2026-27-poisson-v1"
    });
    const existing = await readRows<{ match_id: string }>(
      env, `experimental_predictions?${existingQuery.toString()}`
    );
    const existingIds = new Set(existing.map((row) => row.match_id));
    const pendingFixtures = competitionFixtures.filter((fixture) => {
      if (existingIds.has(fixture.id)) {
        skippedExisting++;
        return false;
      }
      return true;
    });

    // Most scheduled cycles have no new fixtures. Avoid downloading thousands
    // of historical rows and source snapshots when every fixture is already
    // covered by an immutable forward-test record.
    if (!pendingFixtures.length) continue;
    const pendingIds = pendingFixtures.map((fixture) => fixture.id);
    const pendingIdFilter = `in.(${pendingIds.join(",")})`;
    const snapshotQuery = new URLSearchParams({
      select: "id,match_id",
      match_id: pendingIdFilter,
      provider: "eq.football-data",
      order: "captured_at.desc",
      limit: "500"
    });
    const snapshots = await readRows<{ id: string; match_id: string }>(
      env, `data_snapshots?${snapshotQuery.toString()}`
    );
    const latestSnapshot = new Map<string, string>();
    for (const snapshot of snapshots) {
      if (!latestSnapshot.has(snapshot.match_id)) latestSnapshot.set(snapshot.match_id, snapshot.id);
    }
    const fixturesWithSnapshot = pendingFixtures.filter((fixture) => latestSnapshot.has(fixture.id));
    skippedNoModel += pendingFixtures.length - fixturesWithSnapshot.length;
    if (!fixturesWithSnapshot.length) continue;

    // Avoid downloading historical match rows unless at least one pending
    // fixture has a canonical source snapshot and can actually be evaluated.
    const history = await readHistory(env, competitionId, cutoff);
    const inserts: Array<Record<string, unknown>> = [];
    for (const fixture of fixturesWithSnapshot) {
      const snapshotId = latestSnapshot.get(fixture.id);
      if (!snapshotId) {
        skippedNoModel++;
        continue;
      }
      const prediction = predictWithPoisson(fixture, history, issuedAt);
      if (!prediction) {
        skippedNoModel++;
        continue;
      }
      inserts.push({
        match_id: fixture.id,
        experiment_key: "2026-27-poisson-v1",
        market: prediction.market,
        selection: prediction.selection,
        probability: prediction.probability,
        confidence: prediction.confidence,
        expected_home_goals: prediction.expectedHomeGoals,
        expected_away_goals: prediction.expectedAwayGoals,
        training_matches: prediction.trainingMatches,
        home_team_matches: prediction.homeTeamMatches,
        away_team_matches: prediction.awayTeamMatches,
        explanation: prediction.explanation,
        issued_at: prediction.issuedAt,
        model_version: prediction.modelVersion,
        source_snapshot_id: snapshotId
      });
    }

    if (inserts.length) {
      const insertQuery = new URLSearchParams({ on_conflict: "match_id,experiment_key" });
      const response = await dbRequest(env, `experimental_predictions?${insertQuery.toString()}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Prefer: "resolution=ignore-duplicates,return=minimal"
        },
        body: JSON.stringify(inserts)
      });
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(`Experimental prediction insert failed (${response.status}): ${detail.slice(0, 250)}`);
      }
      predictionsInserted += inserts.length;
    }
  }

  let settled = 0;
  const settlement = await dbRequest(env, "rpc/settle_experimental_predictions", { method: "POST" });
  if (settlement.ok) {
    const value = await settlement.json() as number;
    settled = Number.isFinite(value) ? value : 0;
  } else {
    console.error("Experimental prediction settlement failed", {
      status: settlement.status,
      detail: (await settlement.text()).slice(0, 250)
    });
  }

  return {
    fixturesChecked: fixtures.length,
    predictionsInserted,
    skippedExisting,
    skippedNoModel,
    settled
  };
}
