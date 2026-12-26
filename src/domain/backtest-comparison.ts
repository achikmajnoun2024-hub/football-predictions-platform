import {
  isPredictionCorrect,
  predictWithPoisson,
  type CandidatePrediction,
  type HistoricalResult,
  type PredictionMarket
} from "./poisson";
import { predictMatchV2, type PredictionV2 } from "./prediction-v2";

type BinarySample = { probability: number; won: boolean; market: PredictionMarket };
type Metrics = {
  predictions: number;
  wins: number;
  accuracy: number;
  brierScore: number;
  logLoss: number;
  meanProbability: number;
  calibrationGap: number;
};
export interface PredictionComparisonResult {
  method: "strict-chronological-no-future-data";
  dataset: { totalFinishedMatches: number; firstKickoff: string | null; lastKickoff: string | null };
  v1: { predictions: number; coverage: number; metrics: Metrics | null };
  v2: { predictions: number; coverage: number; metrics: Metrics | null };
  common: { fixtures: number; v1: Metrics | null; v2: Metrics | null };
  commonByMarket: Array<{ market: PredictionMarket; v1: Metrics | null; v2: Metrics | null }>;
  v2OneXTwo: { predictions: number; accuracy: number | null; multiclassBrier: number | null; logLoss: number | null };
}

function outcome(prediction: CandidatePrediction | PredictionV2, home: number, away: number): boolean {
  const { market, selection } = prediction;
  switch (market) {
    case "1X2":
      return selection === "HOME_WIN" ? home > away :
        selection === "DRAW" ? home === away :
        selection === "AWAY_WIN" ? home < away : false;
    case "DOUBLE_CHANCE":
      return selection === "HOME_OR_DRAW" ? home >= away :
        selection === "DRAW_OR_AWAY" ? away >= home :
        selection === "EITHER_TEAM_WIN" ? home !== away : false;
    case "OVER_UNDER": {
      const [direction, ...parts] = selection.split("_");
      const line = Number(parts.join("."));
      return direction === "OVER" ? home + away > line : home + away < line;
    }
    case "BTTS":
      return selection === "YES" ? home > 0 && away > 0 : home === 0 || away === 0;
    case "CLEAN_SHEET":
      return selection === "HOME_TEAM" ? away === 0 : selection === "AWAY_TEAM" && home === 0;
    default:
      return false;
  }
}

function metrics(samples: BinarySample[]): Metrics | null {
  if (!samples.length) return null;
  const n = samples.length;
  const wins = samples.filter(x => x.won).length;
  const accuracy = wins / n;
  const meanProbability = samples.reduce((s, x) => s + x.probability, 0) / n;
  const brierScore = samples.reduce((s, x) => s + (x.probability - Number(x.won)) ** 2, 0) / n;
  const logLoss = samples.reduce((s, x) => {
    const p = Math.min(1 - 1e-15, Math.max(1e-15, x.probability));
    return s - (x.won ? Math.log(p) : Math.log(1 - p));
  }, 0) / n;
  return { predictions: n, wins, accuracy, brierScore, logLoss, meanProbability, calibrationGap: meanProbability - accuracy };
}

const V1_MARKETS = new Set<PredictionMarket>(["1X2", "DOUBLE_CHANCE", "OVER_UNDER", "BTTS", "CLEAN_SHEET"]);
const V1_LINES = new Set(["OVER_1_5", "UNDER_1_5", "OVER_2_5", "UNDER_2_5", "OVER_3_5", "UNDER_3_5"]);

export function runPredictionComparison(source: HistoricalResult[]): PredictionComparisonResult {
  const finished = source.filter(m =>
    m.status === "finished" && Number.isInteger(m.homeScore) && m.homeScore! >= 0 &&
    Number.isInteger(m.awayScore) && m.awayScore! >= 0 && Number.isFinite(Date.parse(m.kickoffAt))
  ).slice().sort((a,b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt));
  const v1Samples: BinarySample[] = [];
  const v2Samples: BinarySample[] = [];
  const commonV1: BinarySample[] = [];
  const commonV2: BinarySample[] = [];
  const oneXTwo: Array<{ p: [number,number,number]; actual: number }> = [];

  for (const fixture of finished) {
    const target = {
      id: fixture.id, competitionId: fixture.competitionId,
      homeTeamId: fixture.homeTeamId, awayTeamId: fixture.awayTeamId,
      kickoffAt: fixture.kickoffAt
    };
    // Both production model functions receive the same immutable historical source.
    // Their own strict kickoff filters exclude this fixture and simultaneous games.
    const v1 = predictWithPoisson(target, finished);
    const v2 = predictMatchV2(target, finished);
    if (v1) {
      const sample = { probability: v1.probability, won: isPredictionCorrect(v1 as CandidatePrediction, fixture.homeScore!, fixture.awayScore!), market: v1.market };
      v1Samples.push(sample);
    }
    if (v2) {
      const probs: [number,number,number] = [v2.homeWin, v2.draw, v2.awayWin];
      const actual = fixture.homeScore! > fixture.awayScore! ? 0 : fixture.homeScore === fixture.awayScore ? 1 : 2;
      oneXTwo.push({ p: probs, actual });
      const candidates = v2.predictions.filter(p =>
        V1_MARKETS.has(p.market as PredictionMarket) &&
        (p.market !== "OVER_UNDER" || V1_LINES.has(p.selection)) &&
        p.probability >= 0.62
      ).sort((a,b) => b.probability - a.probability);
      const selected = candidates[0];
      if (selected) v2Samples.push({ probability: selected.probability, won: outcome(selected, fixture.homeScore!, fixture.awayScore!), market: selected.market as PredictionMarket });
    }
    if (v1 && v2) {
      // Compare the exact same event/market/selection from both models.
      // This avoids comparing, for example, V1's BTTS pick against V2's 1X2 pick.
      const matching = v2.predictions.find(p =>
        p.market === v1.market && p.selection === v1.selection
      );
      if (matching) {
        commonV1.push({
          probability: v1.probability,
          won: isPredictionCorrect(v1 as CandidatePrediction, fixture.homeScore!, fixture.awayScore!),
          market: v1.market
        });
        commonV2.push({
          probability: matching.probability,
          won: outcome(matching, fixture.homeScore!, fixture.awayScore!),
          market: v1.market
        });
      }
    }
  }

  const n = oneXTwo.length;
  const x2 = n ? oneXTwo.reduce((s,x) => s + x.p.reduce((t,p,i) => t + (p - Number(i === x.actual)) ** 2, 0), 0) / n : null;
  const ll = n ? oneXTwo.reduce((s,x) => s - Math.log(Math.max(1e-15, x.p[x.actual])), 0) / n : null;
  const acc = n ? oneXTwo.filter(x => x.p.indexOf(Math.max(...x.p)) === x.actual).length / n : null;
  const first = finished[0]?.kickoffAt ?? null;
  const last = finished[finished.length - 1]?.kickoffAt ?? null;
  return {
    method: "strict-chronological-no-future-data",
    dataset: { totalFinishedMatches: finished.length, firstKickoff: first, lastKickoff: last },
    v1: { predictions: v1Samples.length, coverage: finished.length ? v1Samples.length / finished.length : 0, metrics: metrics(v1Samples) },
    v2: { predictions: v2Samples.length, coverage: finished.length ? v2Samples.length / finished.length : 0, metrics: metrics(v2Samples) },
    common: { fixtures: commonV1.length, v1: metrics(commonV1), v2: metrics(commonV2) },
    commonByMarket: [...new Set(commonV1.map(x => x.market))].sort().map(market => ({
      market,
      v1: metrics(commonV1.filter(x => x.market === market)),
      v2: metrics(commonV2.filter(x => x.market === market))
    })),
    v2OneXTwo: { predictions: n, accuracy: acc, multiclassBrier: x2, logLoss: ll }
  };
}
