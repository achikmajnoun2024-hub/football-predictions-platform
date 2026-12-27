export interface ProviderFixture {
  provider: string;
  providerMatchId: string;
  competitionId: string;
  competitionName: string;
  country?: string;
  homeTeamId: string;
  homeTeamName: string;
  homeTeamCrest?: string;
  awayTeamId: string;
  awayTeamName: string;
  awayTeamCrest?: string;
  kickoffAt: string;
  status: "scheduled" | "live" | "finished" | "postponed" | "suspended" | "cancelled" | "unknown";
  homeScore?: number;
  awayScore?: number;
  updatedAt?: string;
}

export interface ProviderResult<T> {
  provider: string;
  fetchedAt: string;
  fixtures: T[];
  rawFixtureCount?: number;
  rejectedFixtureCount?: number;
  quota?: { remaining?: number; limit?: number; resetAt?: string };
}
