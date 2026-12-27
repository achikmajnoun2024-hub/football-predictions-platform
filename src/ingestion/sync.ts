import { algeriaDateKey } from "../domain/daily-fixtures";
import { fetchFootballDataFixturesForDates } from "../providers/football-data";
import { fetchSportApiFixtures } from "../providers/sportapi";
import type { ProviderFixture } from "../providers/contracts";

export interface SyncEnv {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  FOOTBALL_DATA_API_KEY?: string;
  SPORTAPI_API_KEY?: string;
}

type SnapshotRow = {
  match_id: string;
  provider: string;
  captured_at: string;
  payload: unknown;
  payload_hash: string;
};

function requireDatabase(env: SyncEnv): { url: string; key: string } {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase server credentials are not configured.");
  }
  return { url: env.SUPABASE_URL.replace(/\/$/, ""), key: env.SUPABASE_SERVICE_ROLE_KEY };
}

async function supabaseFetch(env: SyncEnv, path: string, init: RequestInit = {}): Promise<Response> {
  const { url, key } = requireDatabase(env);
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("Authorization", `Bearer ${key}`);
  headers.set("Accept", "application/json");
  return fetch(`${url}/rest/v1/${path}`, { ...init, headers });
}

async function upsert(env: SyncEnv, table: string, rows: unknown[]): Promise<void> {
  if (!rows.length) return;
  const response = await supabaseFetch(env, `${table}?on_conflict=id`, {
    method: "POST",
    headers: {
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

type TeamLogoBackfillResult = { checked: boolean; found: boolean };

async function backfillOneTeamLogo(env: SyncEnv, onProfileRequest?: () => void): Promise<TeamLogoBackfillResult> {
  if (!env.SPORTAPI_API_KEY) return { checked: false, found: false };

  const teamsResponse = await supabaseFetch(
    env,
    "teams?select=id,name&crest_url=is.null&id=like.sportapi%3A*&order=name.asc&limit=1000"
  );
  if (!teamsResponse.ok) throw new Error("Could not read teams for logo backfill.");
  const teams = await teamsResponse.json() as Array<{ id: string; name: string }>;
  if (!teams.length) return { checked: false, found: false };

  const checkedResponse = await supabaseFetch(env, "team_logo_backfill?select=team_id&limit=1000");
  if (!checkedResponse.ok) throw new Error("Could not read team logo backfill progress.");
  const checkedRows = await checkedResponse.json() as Array<{ team_id: string }>;
  const checkedIds = new Set(checkedRows.map((row) => row.team_id));
  const candidate = teams.find((team) => !checkedIds.has(team.id));
  if (!candidate) return { checked: false, found: false };

  const providerTeamId = candidate.id.slice("sportapi:".length);
  if (!/^\d+$/.test(providerTeamId)) return { checked: false, found: false };

  // One profile lookup per sync cycle. This is deliberately separate from
  // fixture polling and capped at one team to protect the provider quota.
  onProfileRequest?.();
  const profileResponse = await fetch(
    `https://sportapi.ai/api/teams/${encodeURIComponent(providerTeamId)}`,
    { headers: { "X-Api-Key": env.SPORTAPI_API_KEY, "Accept": "application/json" } }
  );
  if (!profileResponse.ok) {
    if (profileResponse.status === 404) {
      const missingResponse = await supabaseFetch(env, "team_logo_backfill?on_conflict=team_id", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal"
        },
        body: JSON.stringify({
          team_id: candidate.id,
          status: "no_logo",
          logo_file: null,
          checked_at: new Date().toISOString()
        })
      });
      if (!missingResponse.ok) throw new Error("Could not save missing team profile status.");
      return { checked: true, found: false };
    }
    // Do not mark transient failures as completed; the next scheduled cycle can retry.
    throw new Error(`SportAPI team profile lookup failed (${profileResponse.status}).`);
  }

  const body = await profileResponse.json() as {
    success?: boolean;
    team?: { logo_file?: string | null };
  };
  if (body.success !== true || !body.team) {
    throw new Error("SportAPI returned an unexpected team profile response.");
  }

  const logoMatch = String(body.team.logo_file ?? "").match(/^espn-(\d+)\.png$/i);
  let crestUrl: string | null = null;
  if (logoMatch) {
    const candidateUrl = `https://a.espncdn.com/i/teamlogos/soccer/500/${logoMatch[1]}.png`;
    const imageResponse = await fetch(candidateUrl, { method: "HEAD" });
    const contentType = imageResponse.headers.get("content-type") ?? "";
    if (imageResponse.ok && contentType.toLowerCase().startsWith("image/")) {
      crestUrl = candidateUrl;
    }
  }

  if (crestUrl) {
    const updateResponse = await supabaseFetch(
      env,
      `teams?id=eq.${encodeURIComponent(candidate.id)}&crest_url=is.null`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ crest_url: crestUrl })
      }
    );
    if (!updateResponse.ok) {
      throw new Error("Could not save the team crest URL.");
    }
  }

  const progressResponse = await supabaseFetch(env, "team_logo_backfill?on_conflict=team_id", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal"
    },
    body: JSON.stringify({
      team_id: candidate.id,
      status: crestUrl ? "found" : "no_logo",
      logo_file: body.team.logo_file ?? null,
      checked_at: new Date().toISOString()
    })
  });
  if (!progressResponse.ok) {
    throw new Error("Could not save team logo backfill progress.");
  }

  return { checked: true, found: Boolean(crestUrl) };
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function addDays(date: string, amount: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day + amount));
  return [value.getUTCFullYear(), String(value.getUTCMonth() + 1).padStart(2, "0"), String(value.getUTCDate()).padStart(2, "0")].join("-");
}

function localDate(value: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Algiers",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(value));
}

function normalizeTeamName(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\b(the|fc|cf|afc|sc|ac|club|football|futebol)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// Explicit aliases only: fuzzy matching can incorrectly merge different clubs.
const TEAM_ALIASES: Record<string, string> = {
  santaclara: "cdsantaclara",
  cdsantaclara: "cdsantaclara",
  cdsantaclarafutebol: "cdsantaclara",
  estrela: "cfestreladaamadora",
  estrelaamadora: "cfestreladaamadora",
  estreladaamadora: "cfestreladaamadora",
  cfestrela: "cfestreladaamadora",
  cfestreladaamadora: "cfestreladaamadora"
};

function canonicalTeamName(value: string): string {
  const normalized = normalizeTeamName(value);
  return TEAM_ALIASES[normalized] ?? normalized;
}

function normalizeCountry(value?: string): string {
  return (value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Link only when both canonical team identities, country (when known), and kickoff agree. */
function matchSecondaryFixture(
  secondary: ProviderFixture,
  primaryFixtures: ProviderFixture[]
): ProviderFixture | null {
  const home = canonicalTeamName(secondary.homeTeamName);
  const away = canonicalTeamName(secondary.awayTeamName);
  const kickoff = Date.parse(secondary.kickoffAt);
  if (!home || !away || !Number.isFinite(kickoff)) return null;

  const secondaryCountry = normalizeCountry(secondary.country);
  const candidates = primaryFixtures
    .filter((primary) => {
      const primaryCountry = normalizeCountry(primary.country);
      const countryAgrees = !secondaryCountry || !primaryCountry || secondaryCountry === primaryCountry;
      return countryAgrees &&
        canonicalTeamName(primary.homeTeamName) === home &&
        canonicalTeamName(primary.awayTeamName) === away &&
        Math.abs(Date.parse(primary.kickoffAt) - kickoff) <= 2 * 60 * 60 * 1000;
    })
    .map((fixture) => ({
      fixture,
      delta: Math.abs(Date.parse(fixture.kickoffAt) - kickoff)
    }))
    .sort((a, b) => a.delta - b.delta);

  if (!candidates.length) return null;
  if (candidates.length > 1 && candidates[1].delta - candidates[0].delta < 10 * 60 * 1000) return null;
  return candidates[0].fixture;
}

async function buildSnapshot(
  matchId: string,
  provider: "football-data" | "sportapi",
  payload: unknown,
  capturedAt: string
): Promise<SnapshotRow> {
  return {
    match_id: matchId,
    provider,
    captured_at: capturedAt,
    payload,
    payload_hash: await sha256(JSON.stringify(payload))
  };
}

/** Read the latest known hashes in one bounded query to avoid inserting identical snapshots every run. */
async function insertChangedSnapshots(env: SyncEnv, rows: SnapshotRow[]): Promise<number> {
  if (!rows.length) return 0;

  const matchIds = [...new Set(rows.map((row) => row.match_id))];
  const query = new URLSearchParams();
  query.set("select", "match_id,provider,payload_hash,captured_at");
  query.set("match_id", `in.(${matchIds.join(",")})`);
  query.set("provider", "in.(football-data,sportapi)");
  query.set("order", "captured_at.desc");
  query.set("limit", "1000");

  const existingResponse = await supabaseFetch(env, `data_snapshots?${query.toString()}`);
  if (!existingResponse.ok) {
    const detail = await existingResponse.text();
    throw new Error(`Supabase snapshot lookup failed (${existingResponse.status}): ${detail.slice(0, 300)}`);
  }

  const existing = await existingResponse.json() as Array<{
    match_id: string;
    provider: string;
    payload_hash: string;
  }>;
  const latest = new Map<string, string>();
  for (const row of existing) {
    const key = `${row.match_id}| ${row.provider}`;
    if (!latest.has(key)) latest.set(key, row.payload_hash);
  }

  const changed = rows.filter((row) =>
    latest.get(`${row.match_id}| ${row.provider}`) !== row.payload_hash
  );
  if (!changed.length) return 0;

  const response = await supabaseFetch(env, "data_snapshots", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify(changed)
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Supabase snapshot insert failed (${response.status}): ${detail.slice(0, 300)}`);
  }
  return changed.length;
}

export async function syncTodaysFixtures(env: SyncEnv): Promise<{
  date: string;
  tomorrow: string;
  footballDataRequests: number;
  sportApiRequests: number;
  sportApiLogoRequests: number;
  sportApiTotalRequests: number;
  rawReceived: number;
  normalized: number;
  rejected: number;
  saved: number;
  sportApiMatchedFixtures: number;
  sportApiUnmatchedFixtures: number;
  teamLogoChecked: number;
  teamLogoFound: number;
  snapshotsInserted: number;
  snapshotsUnchanged: number;
}> {
  requireDatabase(env);
  if (!env.FOOTBALL_DATA_API_KEY) throw new Error("FOOTBALL_DATA_API_KEY is not configured.");

  const date = algeriaDateKey();
  const tomorrow = addDays(date, 1);
  const targetDates = [date, tomorrow];
  // SportAPI's calendar uses CET/CEST, while the platform uses Algeria time.
  // Query the following provider-calendar date too, then filter by UTC kickoff
  // back into the two official Algeria dates.
  const sportApiQueryDates = [date, tomorrow, addDays(tomorrow, 1)];
  const capturedAt = new Date().toISOString();

  // One primary-provider request covers both local dates.
  const primaryResult = await fetchFootballDataFixturesForDates(targetDates, env.FOOTBALL_DATA_API_KEY);
  const primaryFixtures = primaryResult.fixtures;

  // SportAPI fixture-list calls are bounded to three calendar dates per cycle.
  // A separate logo enrichment step below can add at most one team-profile call.
  // At a 30-minute cron the combined SportAPI ceiling is 192 requests/day while
  // logo backfill is active; no per-match H2H/events/lineup/statistics fan-out occurs.
  let sportApiFixtures: ProviderFixture[] = [];
  let sportApiRequests = 0;
  if (env.SPORTAPI_API_KEY) {
    const results = await Promise.allSettled(
      sportApiQueryDates.map((queryDate) => fetchSportApiFixtures(queryDate, env.SPORTAPI_API_KEY!))
    );
    sportApiRequests = sportApiQueryDates.length;
    for (const result of results) {
      if (result.status === "fulfilled") {
        sportApiFixtures.push(...result.value.fixtures.filter((fixture) =>
          targetDates.includes(localDate(fixture.kickoffAt))
        ));
      } else {
        console.error("SportAPI fixture-list request failed; football-data remains authoritative.", {
          message: result.reason instanceof Error ? result.reason.message : String(result.reason)
        });
      }
    }
  }

  sportApiFixtures = [...new Map(sportApiFixtures.map((fixture) => [fixture.providerMatchId, fixture])).values()];

  // Keep primary-provider fixtures authoritative, but add SportAPI-only fixtures
  // so the secondary source genuinely expands the public match list.
  const sportApiOnlyFixtures = sportApiFixtures.filter((fixture) =>
    !matchSecondaryFixture(fixture, primaryFixtures)
  );
  const allFixtures = [...primaryFixtures, ...sportApiOnlyFixtures];
  const competitions = [...new Map(allFixtures.map((fixture) => {
    const id = `${fixture.provider}:${fixture.competitionId}`;
    return [id, {
      id,
      name: fixture.competitionName,
      country: fixture.country ?? null,
      tier: 3,
      active: true
    }];
  })).values()];

  // Preserve a known team crest when another fixture from the same provider
  // omits it. A later null value must never erase a previously available logo.
  const teamMap = new Map<string, {
    id: string;
    name: string;
    crest_url: string | null;
  }>();
  for (const fixture of allFixtures) {
    const sourceTeams = [
      {
        id: `${fixture.provider}:${fixture.homeTeamId}`,
        name: fixture.homeTeamName,
        crest: fixture.homeTeamCrest
      },
      {
        id: `${fixture.provider}:${fixture.awayTeamId}`,
        name: fixture.awayTeamName,
        crest: fixture.awayTeamCrest
      }
    ];
    for (const sourceTeam of sourceTeams) {
      const existing = teamMap.get(sourceTeam.id);
      teamMap.set(sourceTeam.id, {
        id: sourceTeam.id,
        name: sourceTeam.name || existing?.name || sourceTeam.id,
        crest_url: sourceTeam.crest || existing?.crest_url || null
      });
    }
  }
  const teamRows = [...teamMap.values()];
  // Keep each PostgREST payload's columns uniform. Rows without a crest omit
  // the crest column entirely, so merge-duplicates preserves a saved URL.
  const teamsWithoutCrest = teamRows
    .filter((team) => !team.crest_url)
    .map((team) => ({ id: team.id, name: team.name, country: null }));
  const teamsWithCrest = teamRows
    .filter((team) => Boolean(team.crest_url))
    .map((team) => ({
      id: team.id,
      name: team.name,
      country: null,
      crest_url: team.crest_url!
    }));

  const matches = allFixtures.map((fixture) => ({
    id: `${fixture.provider}:${fixture.providerMatchId}`,
    competition_id: `${fixture.provider}:${fixture.competitionId}`,
    home_team_id: `${fixture.provider}:${fixture.homeTeamId}`,
    away_team_id: `${fixture.provider}:${fixture.awayTeamId}`,
    kickoff_at: fixture.kickoffAt,
    status: fixture.status,
    home_score: fixture.homeScore ?? null,
    away_score: fixture.awayScore ?? null,
    source_updated_at: fixture.updatedAt ?? capturedAt
  }));

  // Stable order: parent rows first, then matches, then immutable source snapshots.
  await upsert(env, "competitions", competitions);
  await upsert(env, "teams", teamsWithoutCrest);
  await upsert(env, "teams", teamsWithCrest);
  await upsert(env, "matches", matches);

  let teamLogoBackfill: TeamLogoBackfillResult = { checked: false, found: false };
  let sportApiLogoRequests = 0;
  try {
    teamLogoBackfill = await backfillOneTeamLogo(env, () => { sportApiLogoRequests++; });
  } catch (error) {
    // Logo enrichment must never interrupt fixture sync, snapshots, or predictions.
    console.error("Team logo backfill failed; the next cycle can retry.", {
      message: error instanceof Error ? error.message : String(error)
    });
  }

  const snapshots: SnapshotRow[] = [];
  for (const fixture of primaryFixtures) {
    snapshots.push(await buildSnapshot(
      `football-data:${fixture.providerMatchId}`,
      "football-data",
      fixture,
      capturedAt
    ));
  }

  let sportApiMatchedFixtures = 0;
  for (const fixture of sportApiFixtures) {
    const primary = matchSecondaryFixture(fixture, primaryFixtures);
    if (primary) {
      sportApiMatchedFixtures++;
      snapshots.push(await buildSnapshot(
        `football-data:${primary.providerMatchId}`,
        "sportapi",
        {
          provider: "sportapi",
          providerMatchId: fixture.providerMatchId,
          linkedPrimaryProvider: "football-data",
          linkedPrimaryMatchId: primary.providerMatchId,
          linkedBy: "normalized-home-away-team-names-and-kickoff-within-2-hours",
          fixture
        },
        capturedAt
      ));
    } else {
      snapshots.push(await buildSnapshot(
        `sportapi:${fixture.providerMatchId}`,
        "sportapi",
        fixture,
        capturedAt
      ));
    }
  }

  const snapshotsInserted = await insertChangedSnapshots(env, snapshots);
  return {
    date,
    tomorrow,
    footballDataRequests: 1,
    sportApiRequests,
    sportApiLogoRequests,
    sportApiTotalRequests: sportApiRequests + sportApiLogoRequests,
    rawReceived: primaryResult.rawFixtureCount ?? primaryFixtures.length,
    normalized: primaryFixtures.length,
    rejected: primaryResult.rejectedFixtureCount ?? 0,
    saved: matches.length,
    sportApiMatchedFixtures,
    sportApiUnmatchedFixtures: Math.max(0, sportApiFixtures.length - sportApiMatchedFixtures),
    teamLogoChecked: teamLogoBackfill.checked ? 1 : 0,
    teamLogoFound: teamLogoBackfill.found ? 1 : 0,
    snapshotsInserted,
    snapshotsUnchanged: snapshots.length - snapshotsInserted
  };
}
