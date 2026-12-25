import type { ProviderFixture, ProviderResult } from "./contracts";

type SportApiFixture = {
  id: number | string;
  league_id: number | string;
  league_name: string;
  league_zone?: string;
  home_id: number | string;
  away_id: number | string;
  home_team: string;
  away_team: string;
  kickoff_utc?: string;
  datetime?: string;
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
  if (status.includes("cancel")) return "cancelled";
  return "unknown";
}

export async function fetchSportApiFixtures(
  date: string,
  apiKey: string
): Promise<ProviderResult<ProviderFixture>> {
  const response = await fetch(`https://sportapi.ai/api/fixtures/date/${date}`, {
    headers: { "X-Api-Key": apiKey, "Accept": "application/json" }
  });
  if (!response.ok) {
    throw new Error(`SportAPI request failed: HTTP ${response.status}`);
  }

  const body = await response.json() as {
    success?: boolean;
    error?: string;
    data?: SportApiFixture[];
  };
  if (!body.success || !Array.isArray(body.data)) {
    throw new Error(body.error || "SportAPI returned an unexpected fixtures response.");
  }

  const fixtures = body.data.map((item): ProviderFixture => ({
    provider: "sportapi",
    providerMatchId: String(item.id),
    competitionId: String(item.league_id),
    competitionName: item.league_name,
    country: item.league_zone || undefined,
    homeTeamId: String(item.home_id),
    homeTeamName: item.home_team,
    awayTeamId: String(item.away_id),
    awayTeamName: item.away_team,
    kickoffAt: item.kickoff_utc || new Date(item.datetime || "").toISOString(),
    status: normalizeStatus(item.status),
    ...(item.home_score == null ? {} : { homeScore: item.home_score }),
    ...(item.away_score == null ? {} : { awayScore: item.away_score }),
    updatedAt: item.updated_at
  })).filter((item) =>
    item.competitionId && item.homeTeamId && item.awayTeamId &&
    item.homeTeamId !== item.awayTeamId && Number.isFinite(Date.parse(item.kickoffAt))
  );

  return { provider: "sportapi", fetchedAt: new Date().toISOString(), fixtures };
}
