/**
 * First transparent baseline model for pre-match football probabilities.
 *
 * Model: time-decayed, competition-specific Poisson goals.
 * No odds, xG, lineups, or future match information are used.
 * This module deliberately does not persist or publish predictions.
 */
export const POISSON_MODEL_VERSION = "poisson-v1";

export interface HistoricalResult {
  id: string;
  competitionId: string;
  homeTeamId: string;
  awayTeamId: string;
  kickoffAt: string;
  status: string;
  homeScore: number | null;
  awayScore: number | null;
  /** Optional historical xG and match statistics; never target-match inputs. */
  xgHome?: number;
  xgAway?: number;
  halfTimeHomeScore?: number;
  halfTimeAwayScore?: number;
  shotsHome?: number;
  shotsAway?: number;
  shotsOnTargetHome?: number;
  shotsOnTargetAway?: number;
  cornersHome?: number;
  cornersAway?: number;
  possessionHome?: number;
  possessionAway?: number;
}

export interface UpcomingFixture {
  id: string;
  competitionId: string;
  homeTeamId: string;
  awayTeamId: string;
  kickoffAt: string;
}

export type PredictionMarket =
  | "1X2"
  | "DOUBLE_CHANCE"
  | "OVER_UNDER"
  | "BTTS"
  | "CLEAN_SHEET";

export interface CandidatePrediction {
  market: PredictionMarket;
  selection: string;
  probability: number;
}

export interface PoissonPrediction extends CandidatePrediction {
  matchId: string;
  confidence: "low" | "medium" | "high";
  modelVersion: typeof POISSON_MODEL_VERSION;
  expectedHomeGoals: number;
  expectedAwayGoals: number;
  trainingMatches: number;
  homeTeamMatches: number;
  awayTeamMatches: number;
  issuedAt: string;
  explanation: string[];
}

export interface PredictionOptions {
  minCompetitionMatches?: number;
  minTeamMatches?: number;
  maxHistoryDays?: number;
  halfLifeDays?: number;
  minProbability?: number;
  maxGoals?: number;
}

interface WeightedStats {
  matches: number;
  homeMatches: number;
  awayMatches: number;
  homeWeight: number;
  awayWeight: number;
  homeScored: number;
  homeConceded: number;
  awayScored: number;
  awayConceded: number;
  allScored: number;
  allConceded: number;
  allMatches: number;
}

interface Rate {
  value: number;
  weight: number;
}

const DEFAULTS: Required<PredictionOptions> = {
  minCompetitionMatches: 80,
  minTeamMatches: 8,
  maxHistoryDays: 730,
  halfLifeDays: 240,
  minProbability: 0.62,
  maxGoals: 10
};

function validResult(match: HistoricalResult): boolean {
  return match.status === "finished" &&
    Number.isInteger(match.homeScore) && match.homeScore! >= 0 &&
    Number.isInteger(match.awayScore) && match.awayScore! >= 0 &&
    Number.isFinite(Date.parse(match.kickoffAt));
}

function decayWeight(matchDate: number, targetDate: number, halfLifeDays: number): number {
  const ageDays = Math.max(0, (targetDate - matchDate) / 86_400_000);
  return Math.pow(0.5, ageDays / halfLifeDays);
}

function addRate(current: Rate, value: number, weight: number): Rate {
  return { value: current.value + value * weight, weight: current.weight + weight };
}

function safeAverage(rate: Rate, fallback: number): number {
  return rate.weight > 0 ? rate.value / rate.weight : fallback;
}

function poissonDistribution(lambda: number, maxGoals: number): number[] {
  const safeLambda = Math.max(0.05, Math.min(6, lambda));
  const values = new Array<number>(maxGoals + 1);
  values[0] = Math.exp(-safeLambda);
  for (let goals = 1; goals <= maxGoals; goals++) {
    values[goals] = values[goals - 1] * safeLambda / goals;
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  return values.map((value) => value / total);
}

function buildCandidates(home: number[], away: number[]): CandidatePrediction[] {
  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;
  let over15 = 0;
  let over25 = 0;
  let over35 = 0;
  let bttsYes = 0;
  let homeCleanSheet = 0;
  let awayCleanSheet = 0;

  for (let h = 0; h < home.length; h++) {
    for (let a = 0; a < away.length; a++) {
      const probability = home[h] * away[a];
      if (h > a) homeWin += probability;
      else if (h === a) draw += probability;
      else awayWin += probability;
      if (h + a > 1) over15 += probability;
      if (h + a > 2) over25 += probability;
      if (h + a > 3) over35 += probability;
      if (h > 0 && a > 0) bttsYes += probability;
      if (a === 0) homeCleanSheet += probability;
      if (h === 0) awayCleanSheet += probability;
    }
  }

  const candidates: CandidatePrediction[] = [
    { market: "1X2", selection: "HOME_WIN", probability: homeWin },
    { market: "1X2", selection: "DRAW", probability: draw },
    { market: "1X2", selection: "AWAY_WIN", probability: awayWin },
    { market: "DOUBLE_CHANCE", selection: "HOME_OR_DRAW", probability: homeWin + draw },
    { market: "DOUBLE_CHANCE", selection: "DRAW_OR_AWAY", probability: draw + awayWin },
    { market: "DOUBLE_CHANCE", selection: "EITHER_TEAM_WIN", probability: homeWin + awayWin },
    { market: "OVER_UNDER", selection: "OVER_1_5", probability: over15 },
    { market: "OVER_UNDER", selection: "UNDER_1_5", probability: 1 - over15 },
    { market: "OVER_UNDER", selection: "OVER_2_5", probability: over25 },
    { market: "OVER_UNDER", selection: "UNDER_2_5", probability: 1 - over25 },
    { market: "OVER_UNDER", selection: "OVER_3_5", probability: over35 },
    { market: "OVER_UNDER", selection: "UNDER_3_5", probability: 1 - over35 },
    { market: "BTTS", selection: "YES", probability: bttsYes },
    { market: "BTTS", selection: "NO", probability: 1 - bttsYes },
    { market: "CLEAN_SHEET", selection: "HOME_TEAM", probability: homeCleanSheet },
    { market: "CLEAN_SHEET", selection: "AWAY_TEAM", probability: awayCleanSheet }
  ];
  return candidates.filter((candidate) => Number.isFinite(candidate.probability));
}

/**
 * Predict one fixture using only completed matches from the same competition
 * whose kickoff is strictly earlier than the fixture's kickoff.
 */
export function predictWithPoisson(
  fixture: UpcomingFixture,
  history: HistoricalResult[],
  issuedAt = new Date().toISOString(),
  options: PredictionOptions = {}
): PoissonPrediction | null {
  const config = { ...DEFAULTS, ...options };
  const targetTime = Date.parse(fixture.kickoffAt);
  if (!Number.isFinite(targetTime) || !fixture.id ||
      !fixture.competitionId || !fixture.homeTeamId || !fixture.awayTeamId ||
      fixture.homeTeamId === fixture.awayTeamId) return null;

  const cutoff = targetTime - config.maxHistoryDays * 86_400_000;
  const training = history.filter((match) =>
    match.competitionId === fixture.competitionId &&
    match.id !== fixture.id &&
    validResult(match) &&
    Date.parse(match.kickoffAt) < targetTime &&
    Date.parse(match.kickoffAt) >= cutoff
  );
  if (training.length < config.minCompetitionMatches) return null;

  const stats = new Map<string, WeightedStats>();
  const emptyStats = (): WeightedStats => ({
    matches: 0, homeMatches: 0, awayMatches: 0, homeWeight: 0, awayWeight: 0,
    homeScored: 0, homeConceded: 0, awayScored: 0, awayConceded: 0,
    allScored: 0, allConceded: 0, allMatches: 0
  });

  let leagueHome = 0;
  let leagueAway = 0;
  let leagueWeight = 0;

  for (const match of training) {
    const weight = decayWeight(Date.parse(match.kickoffAt), targetTime, config.halfLifeDays);
    const homeGoals = match.homeScore!;
    const awayGoals = match.awayScore!;
    leagueHome += homeGoals * weight;
    leagueAway += awayGoals * weight;
    leagueWeight += weight;

    const home = stats.get(match.homeTeamId) ?? emptyStats();
    home.matches++;
    home.homeMatches++;
    home.homeWeight += weight;
    home.homeScored += homeGoals * weight;
    home.homeConceded += awayGoals * weight;
    home.allScored += homeGoals * weight;
    home.allConceded += awayGoals * weight;
    home.allMatches += weight;
    stats.set(match.homeTeamId, home);

    const away = stats.get(match.awayTeamId) ?? emptyStats();
    away.matches++;
    away.awayMatches++;
    away.awayWeight += weight;
    away.awayScored += awayGoals * weight;
    away.awayConceded += homeGoals * weight;
    away.allScored += awayGoals * weight;
    away.allConceded += homeGoals * weight;
    away.allMatches += weight;
    stats.set(match.awayTeamId, away);
  }

  const homeTeam = stats.get(fixture.homeTeamId);
  const awayTeam = stats.get(fixture.awayTeamId);
  if (!homeTeam || !awayTeam ||
      homeTeam.matches < config.minTeamMatches ||
      awayTeam.matches < config.minTeamMatches) return null;

  const leagueHomeAverage = Math.max(0.2, leagueHome / Math.max(leagueWeight, 0.001));
  const leagueAwayAverage = Math.max(0.2, leagueAway / Math.max(leagueWeight, 0.001));
  const priorMatches = 6;

  const homeAttackRate = (homeTeam.homeScored + leagueHomeAverage * priorMatches) /
    (homeTeam.homeWeight + priorMatches) / leagueHomeAverage;
  const awayDefenseRate = (awayTeam.awayConceded + leagueHomeAverage * priorMatches) /
    (awayTeam.awayWeight + priorMatches) / leagueHomeAverage;
  const awayAttackRate = (awayTeam.awayScored + leagueAwayAverage * priorMatches) /
    (awayTeam.awayWeight + priorMatches) / leagueAwayAverage;
  const homeDefenseRate = (homeTeam.homeConceded + leagueAwayAverage * priorMatches) /
    (homeTeam.homeWeight + priorMatches) / leagueAwayAverage;

  const expectedHomeGoals = Math.max(0.15, Math.min(4.5,
    leagueHomeAverage * homeAttackRate * awayDefenseRate));
  const expectedAwayGoals = Math.max(0.15, Math.min(4.5,
    leagueAwayAverage * awayAttackRate * homeDefenseRate));

  const homeDistribution = poissonDistribution(expectedHomeGoals, config.maxGoals);
  const awayDistribution = poissonDistribution(expectedAwayGoals, config.maxGoals);
  const best = buildCandidates(homeDistribution, awayDistribution)
    .filter((candidate) => candidate.probability >= config.minProbability)
    .sort((a, b) => b.probability - a.probability)[0];

  if (!best) return null;

  const confidence = best.probability >= 0.78 ? "high" :
    best.probability >= 0.70 ? "medium" : "low";

  return {
    ...best,
    matchId: fixture.id,
    confidence,
    modelVersion: POISSON_MODEL_VERSION,
    expectedHomeGoals: Number(expectedHomeGoals.toFixed(3)),
    expectedAwayGoals: Number(expectedAwayGoals.toFixed(3)),
    trainingMatches: training.length,
    homeTeamMatches: homeTeam.matches,
    awayTeamMatches: awayTeam.matches,
    issuedAt,
    explanation: [
      "Competition-specific Poisson goal model with time-decayed historical results.",
      "Only completed matches before this fixture's kickoff were used.",
      "No odds, xG, lineups, or live information were available to this model.",
      "Confidence thresholds are provisional and are not calibrated until out-of-sample testing."
    ]
  };
}

/** Resolves the selected market against a completed match for backtesting. */
export function isPredictionCorrect(
  prediction: CandidatePrediction,
  homeScore: number,
  awayScore: number
): boolean {
  switch (prediction.market) {
    case "1X2":
      if (prediction.selection === "HOME_WIN") return homeScore > awayScore;
      if (prediction.selection === "DRAW") return homeScore === awayScore;
      if (prediction.selection === "AWAY_WIN") return homeScore < awayScore;
      return false;
    case "DOUBLE_CHANCE":
      if (prediction.selection === "HOME_OR_DRAW") return homeScore >= awayScore;
      if (prediction.selection === "DRAW_OR_AWAY") return awayScore >= homeScore;
      if (prediction.selection === "EITHER_TEAM_WIN") return homeScore !== awayScore;
      return false;
    case "OVER_UNDER": {
      const total = homeScore + awayScore;
      const [direction, ...lineParts] = prediction.selection.split("_");
      const line = Number(lineParts.join("."));
      if (!Number.isFinite(line)) return false;
      return direction === "OVER" ? total > line : total < line;
    }
    case "BTTS":
      return prediction.selection === "YES"
        ? homeScore > 0 && awayScore > 0
        : homeScore === 0 || awayScore === 0;
    case "CLEAN_SHEET":
      return prediction.selection === "HOME_TEAM"
        ? awayScore === 0
        : prediction.selection === "AWAY_TEAM" && homeScore === 0;
  }
}
