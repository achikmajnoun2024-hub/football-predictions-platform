import type { ProviderFixture, ProviderResult } from "./contracts";

type FootballDataMatch = {
  id: number;
  utcDate: string;
  status?: string;
  lastUpdated?: string;
  competition?: { id?: number; name?: string };
  area?: { name?: string };
  homeTeam?: { id?: number; name?: string; crest?: string };
  awayTeam?: { id?: number; name?: string; crest?: string };
  score?: { fullTime?: { home?: number | null; away?: number | null } };
};

function normalizeStatus(value = ""): ProviderFixture["status"] {
  const status = value.toUpperCase();
  if (["SCHEDULED", "TIMED"].includes(status)) return "scheduled";
  if (["IN_PLAY", "PAUSED", "LIVE", "1H", "2H", "HT"].includes(status)) return "live";
  if (["FINISHED", "AWARDED"].includes(status)) return "finished";
  if (status === "POSTPONED") return "postponed";
  if (status === "SUSPENDED") return "suspended";
  if (status === "CANCELLED" || status === "CANCELED") return "cancelled";
  return "unknown";
}

function shiftDate(date: string, amount: number): string {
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

/**
 * Fetch one inclusive UTC-calendar range for all requested Algeria-local dates.
 * football-data.org dateTo is inclusive; the surrounding dates protect UTC+1
 * local-day boundaries, then exact local dates are selected after parsing.
 */
export async function fetchFootballDataFixturesForDates(
  dates: string[],
  apiKey: string
): Promise<ProviderResult<ProviderFixture>> {
  if (!dates.length) {
    return { provider: "football-data", fetchedAt: new Date().toISOString(), fixtures: [], rawFixtureCount: 0, rejectedFixtureCount: 0 };
  }
  const sortedDates = [...new Set(dates)].sort();
  const first = sortedDates[0];
  const last = sortedDates[sortedDates.length - 1];
  const url = new URL("https://api.football-data.org/v4/matches");
  url.searchParams.set("dateFrom", shiftDate(first, -1));
  url.searchParams.set("dateTo", shiftDate(last, 1));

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
  const requestedDates = new Set(sortedDates);
  const fixtures = raw.map((item): ProviderFixture | null => {
    const kickoffAt = item.utcDate;
    if (
      !Number.isInteger(item.id) || !Number.isInteger(item.competition?.id) ||
      !item.competition?.name || !Number.isInteger(item.homeTeam?.id) ||
      !item.homeTeam?.name || !Number.isInteger(item.awayTeam?.id) ||
      !item.awayTeam?.name || !kickoffAt ||
      !Number.isFinite(Date.parse(kickoffAt)) ||
      item.homeTeam.id === item.awayTeam.id ||
      !requestedDates.has(localDate(kickoffAt))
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
      homeTeamCrest: item.homeTeam.crest,
      awayTeamId: String(item.awayTeam.id),
      awayTeamName: item.awayTeam.name,
      awayTeamCrest: item.awayTeam.crest,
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

/** Backwards-compatible single-day adapter. */
export async function fetchFootballDataFixtures(
  date: string,
  apiKey: string
): Promise<ProviderResult<ProviderFixture>> {
  return fetchFootballDataFixturesForDates([date], apiKey);
}
