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

export interface FootballDataProvider {
  readonly id: string;
  fetchFixtures(from: string, to: string): Promise<ProviderResult<ProviderFixture>>;
}

/** Provider adapters normalize external payloads into this contract. */
export function isValidFixture(fixture: ProviderFixture): boolean {
  return Boolean(
    fixture.provider &&
    fixture.providerMatchId &&
    fixture.competitionId &&
    fixture.homeTeamId &&
    fixture.awayTeamId &&
    fixture.homeTeamId !== fixture.awayTeamId &&
    Number.isFinite(Date.parse(fixture.kickoffAt))
  );
}
