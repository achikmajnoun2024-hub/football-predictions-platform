import type { ProviderFixture, ProviderResult } from "./contracts";

type SportApiFixture = {
  id: number | string;
  league_id: number | string;
  league_name: string;
  league_zone?: string;
  league_geo?: string;
  home_id: number | string;
  away_id: number | string;
  home_team: string;
  away_team: string;
  kickoff_utc?: string;
  status?: string;
  home_score?: number | null;
  away_score?: number | null;
  updated_at?: string;
};

function normalizeStatus(value = ""): ProviderFixture["status"] {
  const status = value.toLowerCase();
  if (["scheduled", "not started", "ns"].includes(status)) return "scheduled";
  if (["live", "1h", "2h", "ht", "in play"].includes(status)) return "live";
  if (["ft", "aet", "pens", "finished"].includes(status)) return "finished";
  if (status.includes("postpon")) return "postponed";
  if (status.includes("suspend")) return "suspended";
  if (status.includes("cancel")) return "cancelled";
  return "unknown";
}

export async function fetchSportApiFixtures(
  date: string,
  apiKey: string
): Promise<ProviderResult<ProviderFixture>> {
  const response = await fetch(`https://sportapi.ai/api/fixtures/date/${encodeURIComponent(date)}`, {
    headers: { "X-Api-Key": apiKey, "Accept": "application/json" }
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`SportAPI fixtures for ${date} failed: HTTP ${response.status}: ${detail.slice(0, 200)}`);
  }

  const body = await response.json() as {
    success?: boolean;
    error?: string;
    data?: SportApiFixture[];
  };
  if (body.success !== true || !Array.isArray(body.data)) {
    throw new Error(body.error || "SportAPI returned an unexpected fixtures response.");
  }

  const raw = body.data;
  const fixtures = raw.map((item): ProviderFixture | null => {
    const kickoffAt = item.kickoff_utc || "";
    if (
      item.id == null || item.league_id == null || !item.league_name ||
      item.home_id == null || item.away_id == null ||
      !item.home_team || !item.away_team ||
      String(item.home_id) === String(item.away_id) ||
      !kickoffAt || !Number.isFinite(Date.parse(kickoffAt))
    ) return null;

    return {
      provider: "sportapi",
      providerMatchId: String(item.id),
      competitionId: String(item.league_id),
      competitionName: item.league_name,
      country: item.league_zone || item.league_geo || undefined,
      homeTeamId: String(item.home_id),
      homeTeamName: item.home_team,
      awayTeamId: String(item.away_id),
      awayTeamName: item.away_team,
      // Do not parse the timezone-naive "datetime" field as UTC.
      kickoffAt,
      status: normalizeStatus(item.status),
      ...(item.home_score == null ? {} : { homeScore: item.home_score }),
      ...(item.away_score == null ? {} : { awayScore: item.away_score }),
      updatedAt: item.updated_at
    };
  }).filter((item): item is ProviderFixture => item !== null);

  return {
    provider: "sportapi",
    fetchedAt: new Date().toISOString(),
    fixtures,
    rawFixtureCount: raw.length,
    rejectedFixtureCount: raw.length - fixtures.length
  };
}
