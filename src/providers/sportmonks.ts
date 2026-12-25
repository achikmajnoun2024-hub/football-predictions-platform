import type { ProviderFixture } from "./contracts";

type SportmonksParticipant = {
  id?: number | string;
  name?: string;
  meta?: { location?: string };
};

type SportmonksFixture = {
  id?: number | string;
  starting_at?: string;
  starting_at_timestamp?: number;
  league_id?: number | string;
  league?: { id?: number | string; name?: string; country?: { name?: string } };
  participants?: SportmonksParticipant[];
  state?: { name?: string; short_name?: string };
  scores?: Array<{ score?: { goals?: number }; description?: string }>;
};

function normalizeStatus(value = ""): ProviderFixture["status"] {
  const status = value.toLowerCase();
  if (["ns", "not started", "scheduled"].includes(status)) return "scheduled";
  if (["1h", "2h", "ht", "live", "inplay", "in play"].includes(status)) return "live";
  if (["ft", "aet", "pen", "pens", "finished"].includes(status)) return "finished";
  if (status.includes("postpon")) return "postponed";
  if (status.includes("cancel")) return "cancelled";
  return "unknown";
}

async function request<T>(path: string, apiKey: string): Promise<T> {
  const response = await fetch(`https://api.sportmonks.com/v3/football/${path}`, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" }
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Sportmonks request failed (HTTP ${response.status}): ${detail.slice(0, 250)}`);
  }
  const body = await response.json() as { data?: T; message?: string };
  if (body.data === undefined) throw new Error(body.message || "Sportmonks returned an unexpected response.");
  return body.data;
}

export async function fetchSportmonksFixtures(date: string, apiKey: string): Promise<ProviderFixture[]> {
  const params = new URLSearchParams({ include: "participants;league;state" });
  const data = await request<SportmonksFixture[]>(`fixtures/date/${date}?${params.toString()}`, apiKey);
  if (!Array.isArray(data)) throw new Error("Sportmonks fixtures response is not an array.");

  return data.map((item): ProviderFixture | null => {
    const participants = item.participants || [];
    const home = participants.find((team) => team.meta?.location === "home") || participants[0];
    const away = participants.find((team) => team.meta?.location === "away") || participants[1];
    const kickoffAt = item.starting_at || (item.starting_at_timestamp
      ? new Date(item.starting_at_timestamp * 1000).toISOString()
      : "");
    if (!item.id || !home?.id || !away?.id || !home.name || !away.name || !Number.isFinite(Date.parse(kickoffAt))) return null;

    return {
      provider: "sportmonks",
      providerMatchId: String(item.id),
      competitionId: String(item.league?.id ?? item.league_id ?? "unknown"),
      competitionName: item.league?.name || "Unknown competition",
      country: item.league?.country?.name,
      homeTeamId: String(home.id),
      homeTeamName: home.name,
      awayTeamId: String(away.id),
      awayTeamName: away.name,
      kickoffAt,
      status: normalizeStatus(item.state?.short_name || item.state?.name),
      updatedAt: undefined
    };
  }).filter((item): item is ProviderFixture => item !== null);
}

export async function fetchSportmonksFixtureDetails(
  fixtureId: string,
  apiKey: string
): Promise<Record<string, unknown>> {
  const params = new URLSearchParams({
    include: "participants;league;state;scores;events.type;lineups.details.type;statistics.type"
  });
  return request<Record<string, unknown>>(`fixtures/${encodeURIComponent(fixtureId)}?${params.toString()}`, apiKey);
}
