import {
  isPredictionCorrect,
  predictWithPoisson,
  type CandidatePrediction,
  type HistoricalResult,
  type PredictionMarket
} from "./poisson";

export interface BacktestMetric {
  predictions: number;
  wins: number;
  hitRate: number;
  brierScore: number;
  logLoss: number;
  meanProbability: number;
  calibrationGap: number;
  baselineBrierScore?: number;
  brierSkillScore?: number;
}

export interface CalibrationBand {
  lowerBound: number;
  upperBound: number;
  predictions: number;
  meanProbability: number;
  observedHitRate: number;
}

export interface ChronologicalBacktestResult {
  method: "strict-chronological-no-future-data";
  modelVersion: "poisson-v1";
  totalFinishedMatches: number;
  predictionsIssued: number;
  skippedForInsufficientData: number;
  overall: BacktestMetric | null;
  byMarket: Partial<Record<PredictionMarket, BacktestMetric>>;
  calibrationByMarket: Partial<Record<PredictionMarket, CalibrationBand[]>>;
}

/**
 * Walk-forward evaluation. Each fixture is predicted only from matches whose
 * kickoff is strictly earlier than that fixture's kickoff. No random split.
 *
 * This evaluates the model's chosen event probabilities, not betting returns.
 */
export function runChronologicalBacktest(
  source: HistoricalResult[],
  issuedAt = new Date().toISOString()
): ChronologicalBacktestResult {
  const finished = source
    .filter((match) =>
      match.status === "finished" &&
      Number.isInteger(match.homeScore) && match.homeScore! >= 0 &&
      Number.isInteger(match.awayScore) && match.awayScore! >= 0 &&
      Number.isFinite(Date.parse(match.kickoffAt))
    )
    .slice()
    .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt));

  const samples: Array<{ market: PredictionMarket; probability: number; won: boolean }> = [];

  for (const fixture of finished) {
    const prediction = predictWithPoisson({
      id: fixture.id,
      competitionId: fixture.competitionId,
      homeTeamId: fixture.homeTeamId,
      awayTeamId: fixture.awayTeamId,
      kickoffAt: fixture.kickoffAt
    }, finished, issuedAt);

    if (!prediction) continue;
    samples.push({
      market: prediction.market,
      probability: prediction.probability,
      won: isPredictionCorrect(
        prediction as CandidatePrediction,
        fixture.homeScore!,
        fixture.awayScore!
      )
    });
  }

  const metric = (items: typeof samples, includeBaseline = false): BacktestMetric | null => {
    if (!items.length) return null;
    const count = items.length;
    const wins = items.filter((item) => item.won).length;
    const brierScore = items.reduce((sum, item) =>
      sum + Math.pow(item.probability - (item.won ? 1 : 0), 2), 0) / count;
    const meanProbability = items.reduce((sum, item) => sum + item.probability, 0) / count;
    const hitRate = wins / count;
    const logLoss = items.reduce((sum, item) => {
      const p = Math.min(1 - 1e-15, Math.max(1e-15, item.probability));
      return sum - (item.won ? Math.log(p) : Math.log(1 - p));
    }, 0) / count;
    return {
      predictions: count,
      wins,
      hitRate,
      brierScore,
      logLoss,
      meanProbability,
      calibrationGap: meanProbability - hitRate,
      ...(includeBaseline ? (() => {
        const baselineBrierScore = hitRate * (1 - hitRate);
        return {
          baselineBrierScore,
          brierSkillScore: baselineBrierScore > 0
            ? 1 - brierScore / baselineBrierScore
            : 0
        };
      })() : {})
    };
  };

  const byMarket: Partial<Record<PredictionMarket, BacktestMetric>> = {};
  const calibrationByMarket: Partial<Record<PredictionMarket, CalibrationBand[]>> = {};
  const markets: PredictionMarket[] = ["1X2", "DOUBLE_CHANCE", "OVER_UNDER", "BTTS", "CLEAN_SHEET"];
  for (const market of markets) {
    const marketSamples = samples.filter((sample) => sample.market === market);
    const result = metric(marketSamples, true);
    if (result) byMarket[market] = result;
    if (marketSamples.length) {
      const bands: CalibrationBand[] = [];
      for (let lower = 0.60; lower < 1; lower += 0.05) {
        const upper = Math.min(1, lower + 0.05);
        const items = marketSamples.filter((sample) =>
          sample.probability >= lower &&
          (upper === 1 ? sample.probability <= upper : sample.probability < upper)
        );
        if (!items.length) continue;
        bands.push({
          lowerBound: Number(lower.toFixed(2)),
          upperBound: Number(upper.toFixed(2)),
          predictions: items.length,
          meanProbability: items.reduce((sum, item) => sum + item.probability, 0) / items.length,
          observedHitRate: items.filter((item) => item.won).length / items.length
        });
      }
      calibrationByMarket[market] = bands;
    }
  }

  return {
    method: "strict-chronological-no-future-data",
    modelVersion: "poisson-v1",
    totalFinishedMatches: finished.length,
    predictionsIssued: samples.length,
    skippedForInsufficientData: finished.length - samples.length,
    overall: metric(samples),
    byMarket,
    calibrationByMarket
  };
}
