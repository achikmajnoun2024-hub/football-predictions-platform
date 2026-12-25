import type { ProviderFixture, ProviderResult } from "./contracts";

type FootballDataMatch = {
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

function normalizeStatus(value = ""): ProviderFixture["status"] {
  const status = value.toUpperCase();
  if (["SCHEDULED", "TIMED"].includes(status)) return "scheduled";
  if (["IN_PLAY", "PAUSED", "LIVE", "1H", "2H", "HT"].includes(status)) return "live";
  if (["FINISHED", "AWARDED"].includes(status)) return "finished";
  if (status === "POSTPONED") return "postponed";
  if (status === "CANCELLED") return "cancelled";
  return "unknown";
}

export async function fetchFootballDataFixtures(
  date: string,
  apiKey: string
): Promise<ProviderResult<ProviderFixture>> {
  const url = new URL("https://api.football-data.org/v4/matches");
  const [year, month, day] = date.split("-").map(Number);
  const previous = new Date(Date.UTC(year, month - 1, day - 1));
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const dateFrom = [previous.getUTCFullYear(), String(previous.getUTCMonth() + 1).padStart(2, "0"), String(previous.getUTCDate()).padStart(2, "0")].join("-");
  const dateToExclusive = [next.getUTCFullYear(), String(next.getUTCMonth() + 1).padStart(2, "0"), String(next.getUTCDate()).padStart(2, "0")].join("-");
  url.searchParams.set("dateFrom", dateFrom);
  // football-data.org treats dateTo as exclusive; include the requested local day.
  url.searchParams.set("dateTo", dateToExclusive);

  const response = await fetch(url.toString(), {
    headers: { "X-Auth-Token": apiKey, "Accept": "application/json" }
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`football-data.org request failed: HTTP ${response.status}: ${detail.slice(0, 250)}`);
  }

  const body = await response.json() as { matches?: FootballDataMatch[] };
  if (!Array.isArray(body.matches)) {
    throw new Error("football-data.org returned an unexpected matches response.");
  }

  const raw = body.matches;
  const localDay = (value: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Algiers", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
  const fixtures = raw.map((item): ProviderFixture | null => {
    const kickoffAt = item.utcDate;
    if (
      !item.id || !item.competition?.id || !item.competition.name ||
      !item.homeTeam?.id || !item.homeTeam.name ||
      !item.awayTeam?.id || !item.awayTeam.name ||
      !kickoffAt || !Number.isFinite(Date.parse(kickoffAt)) || localDay(kickoffAt) !== date
    ) return null;

    const homeScore = item.score?.fullTime?.home;
    const awayScore = item.score?.fullTime?.away;
    return {
      provider: "football-data",
      providerMatchId: String(item.id),
      competitionId: String(item.competition.id),
      competitionName: item.competition.name,
      country: item.area?.name || undefined,
      homeTeamId: String(item.homeTeam.id),
      homeTeamName: item.homeTeam.name,
      awayTeamId: String(item.awayTeam.id),
      awayTeamName: item.awayTeam.name,
      kickoffAt,
      status: normalizeStatus(item.status),
      ...(homeScore == null ? {} : { homeScore }),
      ...(awayScore == null ? {} : { awayScore }),
      updatedAt: item.lastUpdated
    };
  }).filter((item): item is ProviderFixture => item !== null);

  return {
    provider: "football-data",
    fetchedAt: new Date().toISOString(),
    fixtures,
    rawFixtureCount: raw.length,
    rejectedFixtureCount: raw.length - fixtures.length
  };
}
