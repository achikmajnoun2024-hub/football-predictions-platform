import {
  isPredictionCorrect,
  predictWithPoisson,
  type CandidatePrediction,
  type HistoricalResult,
  type PredictionMarket
} from "./poisson";
import { predictMatchV2, type PredictionV2 } from "./prediction-v2";

type BinarySample = { probability: number; won: boolean; market: PredictionMarket; kickoffAt: string; calibratedProbability?: number };
/**
 * Split chronologically without placing fixtures from the same UTC date on
 * opposite sides of a calibration/validation boundary. Date-only sources are
 * intentionally treated as simultaneous by the prediction engine.
 */
export function splitChronologicallyByDay<T extends { kickoffAt: string }>(
  source: T[],
  fraction = 0.7
): [T[], T[]] {
  const ordered = source.slice().sort((a, b) =>
    Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt)
  );
  if (ordered.length < 2) return [[], ordered];
  const target = Math.max(1, Math.min(ordered.length - 1, Math.floor(ordered.length * fraction)));
  let splitIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 1; index < ordered.length; index++) {
    const previousDay = new Date(ordered[index - 1].kickoffAt).toISOString().slice(0, 10);
    const currentDay = new Date(ordered[index].kickoffAt).toISOString().slice(0, 10);
    if (previousDay === currentDay) continue;
    const distance = Math.abs(index - target);
    if (distance < bestDistance) {
      bestDistance = distance;
      splitIndex = index;
    }
  }
  // If all samples fall on one UTC date, do not fabricate an independent
  // holdout by splitting simultaneous fixtures.
  if (splitIndex === 0) return [[], ordered];
  return [ordered.slice(0, splitIndex), ordered.slice(splitIndex)];
}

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
  calibrationHoldoutByMarket: Array<{ market: PredictionMarket; trainingSamples: number; holdoutSamples: number; v1Raw: Metrics | null; v2Raw: Metrics | null; v2PlattCalibrated: Metrics | null; calibration: { intercept: number; slope: number } | null }>;
  v2SelectionHoldout: Array<{ market: PredictionMarket; selection: string; trainingSamples: number; holdoutSamples: number; raw: Metrics | null; calibrated: Metrics | null; engineCalibrated: Metrics | null; calibration: { intercept: number; slope: number } | null }>;
  v2OneXTwoHoldout: { trainingSamples: number; holdoutSamples: number; temperature: number | null; raw: { accuracy: number | null; multiclassBrier: number | null; logLoss: number | null }; engineCalibrated: { accuracy: number | null; multiclassBrier: number | null; logLoss: number | null }; calibrated: { accuracy: number | null; multiclassBrier: number | null; logLoss: number | null } | null; vectorCalibration: { slope: number; biases: [number, number, number] } | null; vectorScaled: { accuracy: number | null; multiclassBrier: number | null; logLoss: number | null } | null };
  v2OneXTwo: { predictions: number; accuracy: number | null; multiclassBrier: number | null; logLoss: number | null };
  parameterSensitivity: Array<{ competitionId: string; variant: string; trainingSamples: number; holdoutSamples: number; training: { accuracy: number | null; multiclassBrier: number | null; logLoss: number | null }; holdout: { accuracy: number | null; multiclassBrier: number | null; logLoss: number | null }; homeGoalsMae: number | null; awayGoalsMae: number | null }>;
  byCompetition: Array<{
    competitionId: string;
    fixtures: number;
    oneXTwo: {
      predictions: number;
      accuracy: number | null;
      multiclassBrier: number | null;
      logLoss: number | null;
      trainingSamples: number;
      holdoutSamples: number;
      temperature: number | null;
      holdoutRaw: { accuracy: number | null; multiclassBrier: number | null; logLoss: number | null };
      holdoutCalibrated: { accuracy: number | null; multiclassBrier: number | null; logLoss: number | null } | null;
      vectorCalibration: { slope: number; biases: [number, number, number] } | null;
      holdoutVectorScaled: { accuracy: number | null; multiclassBrier: number | null; logLoss: number | null } | null;
    };
    goals: {
      predictions: number;
      homeMae: number | null;
      awayMae: number | null;
      homeRmse: number | null;
      awayRmse: number | null;
      homeBias: number | null;
      awayBias: number | null;
    };
  }>;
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

type VectorCalibration = { slope: number; biases: [number, number, number] };

function vectorScale(p: [number, number, number], calibration: VectorCalibration): [number, number, number] {
  const logits = p.map((value, index) => calibration.slope * Math.log(Math.max(1e-12, value)) + calibration.biases[index]);
  const max = Math.max(...logits);
  const exps = logits.map(value => Math.exp(value - max));
  const total = exps.reduce((sum, value) => sum + value, 0);
  return [exps[0] / total, exps[1] / total, exps[2] / total];
}

/** Fit a regularized multiclass vector scaler on training rows only. */
function fitVectorCalibration(samples: Array<{ p: [number, number, number]; actual: number }>): VectorCalibration | null {
  if (samples.length < 150) return null;
  let slope = 1;
  const biases: [number, number, number] = [0, 0, 0];
  let mSlope = 0, vSlope = 0;
  const mBias: [number, number, number] = [0, 0, 0];
  const vBias: [number, number, number] = [0, 0, 0];
  const beta1 = 0.9, beta2 = 0.999, rate = 0.025;
  for (let iteration = 1; iteration <= 1200; iteration++) {
    let gSlope = 0;
    const gBias: [number, number, number] = [0, 0, 0];
    for (const sample of samples) {
      const logs = sample.p.map(value => Math.log(Math.max(1e-12, value))) as [number, number, number];
      const q = vectorScale(sample.p, { slope, biases });
      for (let k = 0; k < 3; k++) {
        const error = q[k] - Number(sample.actual === k);
        gBias[k] += error;
        gSlope += error * logs[k];
      }
    }
    gSlope = gSlope / samples.length + 0.01 * (slope - 1);
    for (let k = 0; k < 3; k++) gBias[k] = gBias[k] / samples.length + 0.02 * biases[k];
    mSlope = beta1 * mSlope + (1 - beta1) * gSlope;
    vSlope = beta2 * vSlope + (1 - beta2) * gSlope * gSlope;
    const ms = mSlope / (1 - Math.pow(beta1, iteration));
    const vs = vSlope / (1 - Math.pow(beta2, iteration));
    slope = Math.max(0.25, Math.min(2.5, slope - rate * ms / (Math.sqrt(vs) + 1e-8)));
    for (let k = 0; k < 3; k++) {
      mBias[k] = beta1 * mBias[k] + (1 - beta1) * gBias[k];
      vBias[k] = beta2 * vBias[k] + (1 - beta2) * gBias[k] * gBias[k];
      const mb = mBias[k] / (1 - Math.pow(beta1, iteration));
      const vb = vBias[k] / (1 - Math.pow(beta2, iteration));
      biases[k] = Math.max(-1, Math.min(1, biases[k] - rate * mb / (Math.sqrt(vb) + 1e-8)));
    }
    const center = (biases[0] + biases[1] + biases[2]) / 3;
    for (let k = 0; k < 3; k++) biases[k] -= center;
  }
  return { slope, biases };
}

function temperatureScale(p: [number, number, number], temperature: number): [number, number, number] {
  const logits = p.map(value => Math.log(Math.max(1e-12, value)) / temperature);
  const max = Math.max(...logits);
  const exps = logits.map(value => Math.exp(value - max));
  const total = exps.reduce((sum, value) => sum + value, 0);
  return [exps[0] / total, exps[1] / total, exps[2] / total];
}

function multiclassMetrics(samples: Array<{ p: [number, number, number]; actual: number }>, temperature = 1, vectorCalibration?: VectorCalibration) {
  if (!samples.length) return { accuracy: null, multiclassBrier: null, logLoss: null };
  let correct = 0, brier = 0, loss = 0;
  for (const sample of samples) {
    const p = vectorCalibration ? vectorScale(sample.p, vectorCalibration) : temperatureScale(sample.p, temperature);
    if (p.indexOf(Math.max(...p)) === sample.actual) correct++;
    brier += p.reduce((sum, value, index) => sum + (value - Number(index === sample.actual)) ** 2, 0);
    loss -= Math.log(Math.max(1e-15, p[sample.actual]));
  }
  return { accuracy: correct / samples.length, multiclassBrier: brier / samples.length, logLoss: loss / samples.length };
}

function fitPlatt(samples: BinarySample[]): { intercept: number; slope: number } | null {
  if (samples.length < 100) return null;
  const xs = samples.map(s => { const p = Math.min(1 - 1e-6, Math.max(1e-6, s.probability)); return Math.log(p / (1 - p)); });
  let intercept = 0, slope = 1;
  for (let iteration = 0; iteration < 60; iteration++) {
    let g0 = 0, g1 = 0, h00 = 1e-4, h01 = 0, h11 = 1e-4;
    for (let i = 0; i < samples.length; i++) {
      const z = Math.max(-25, Math.min(25, intercept + slope * xs[i]));
      const q = 1 / (1 + Math.exp(-z)), y = Number(samples[i].won), w = q * (1 - q);
      g0 += y - q; g1 += (y - q) * xs[i]; h00 += w; h01 += w * xs[i]; h11 += w * xs[i] * xs[i];
    }
    const determinant = h00 * h11 - h01 * h01;
    if (!Number.isFinite(determinant) || determinant < 1e-12) break;
    const d0 = (g0 * h11 - g1 * h01) / determinant, d1 = (g1 * h00 - g0 * h01) / determinant;
    intercept += Math.max(-2, Math.min(2, d0)); slope += Math.max(-1, Math.min(1, d1));
    if (Math.abs(d0) + Math.abs(d1) < 1e-7) break;
  }
  return Number.isFinite(intercept) && Number.isFinite(slope) ? { intercept, slope } : null;
}
function applyPlatt(probability: number, calibration: { intercept: number; slope: number }): number {
  const p = Math.min(1 - 1e-6, Math.max(1e-6, probability));
  const x = Math.log(p / (1 - p)), z = Math.max(-25, Math.min(25, calibration.intercept + calibration.slope * x));
  return 1 / (1 + Math.exp(-z));
}

const V1_MARKETS = new Set<PredictionMarket>(["1X2", "DOUBLE_CHANCE", "OVER_UNDER", "BTTS", "CLEAN_SHEET"]);
const V1_LINES = new Set(["OVER_1_5", "UNDER_1_5", "OVER_2_5", "UNDER_2_5", "OVER_3_5", "UNDER_3_5"]);

export function runPredictionComparison(source: HistoricalResult[]): PredictionComparisonResult {
  const finished = source.filter(m =>
    m.status === "finished" && Number.isInteger(m.homeScore) && m.homeScore! >= 0 &&
    Number.isInteger(m.awayScore) && m.awayScore! >= 0 && Number.isFinite(Date.parse(m.kickoffAt))
  ).slice().sort((a,b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt));
  const finishedByCompetition = new Map<string, HistoricalResult[]>();
  for (const match of finished) {
    const competitionRows = finishedByCompetition.get(match.competitionId) ?? [];
    competitionRows.push(match);
    finishedByCompetition.set(match.competitionId, competitionRows);
  }
  // Determine xG availability once per competition, not once per fixture.
  // This avoids a quadratic scan on the goal-only 92-league archive.
  const xgCompetitions = new Set(
    [...finishedByCompetition.entries()]
      .filter(([, history]) => history.some(match => Number.isFinite(match.xgHome) && Number.isFinite(match.xgAway)))
      .map(([competitionId]) => competitionId)
  );
  const v1Samples: BinarySample[] = [];
  const v2Samples: BinarySample[] = [];
  const commonV1: BinarySample[] = [];
  const commonV2: BinarySample[] = [];
  const oneXTwo: Array<{ p: [number,number,number]; engineCalibratedP: [number,number,number]; actual: number; kickoffAt: string; competitionId: string }> = [];
  const goalSamples = new Map<string, Array<{ expectedHome: number; expectedAway: number; actualHome: number; actualAway: number; kickoffAt: string }>>();
  const competitionFixtures = new Map<string, number>();
  const parameterSamples = new Map<string, Map<string, Array<{ p: [number,number,number]; actual: number; expectedHome: number; expectedAway: number; actualHome: number; actualAway: number; kickoffAt: string }>>>();
  const parameterVariants = [
    { key: "baseline", options: {} },
    { key: "halfLife120", options: { halfLifeDays: 120 } },
    { key: "halfLife365", options: { halfLifeDays: 365 } },
    { key: "eloNeutral", options: { eloGoalScale: 0 } },
    { key: "shrinkage3", options: { priorMatches: 3 } },
    { key: "rhoNeutral", options: { rho: 0 } },
    { key: "rhoStrong", options: { rho: -0.12 } },
    { key: "bivariate05", options: { sharedGoalRate: 0.05, rho: 0 } },
    { key: "bivariate10", options: { sharedGoalRate: 0.10, rho: 0 } },
    { key: "bivariate15", options: { sharedGoalRate: 0.15, rho: 0 } },
    { key: "bivariateAuto", options: { estimateSharedGoalRate: true, rho: 0 } },
    { key: "goalOnly", options: { xgBlend: 0 } },
    { key: "xgBlend25", options: { xgBlend: 0.25 } },
    { key: "xgBlend75", options: { xgBlend: 0.75 } }
  ] as const;
  const v2SelectionSamples = new Map<string, BinarySample[]>();
  const diagnosticCompetitions = new Set([
    "footballcharts:algir1", "footballcharts:premier", "footballcharts:cha",
    "footballcharts:germany1", "footballcharts:germany2", "footballcharts:spain1", "footballcharts:spain2",
    "footballcharts:france1", "footballcharts:france2", "footballcharts:italy1", "footballcharts:italy2",
    "footballcharts:portugal2", "footballcharts:holland1", "footballcharts:turkey1", "footballcharts:saudi1"
  ]);

  for (const fixture of finished) {
    competitionFixtures.set(fixture.competitionId, (competitionFixtures.get(fixture.competitionId) ?? 0) + 1);
    const target = {
      id: fixture.id, competitionId: fixture.competitionId,
      homeTeamId: fixture.homeTeamId, awayTeamId: fixture.awayTeamId,
      kickoffAt: fixture.kickoffAt
    };
    // Pre-partitioning avoids rescanning unrelated leagues for every fixture.
    // Both model functions still apply their own strict temporal and competition filters.
    const competitionHistory = finishedByCompetition.get(fixture.competitionId) ?? [];
    const v1 = predictWithPoisson(target, competitionHistory);
    const v2 = predictMatchV2(target, competitionHistory);
    if (v1) {
      const sample = { probability: v1.probability, won: isPredictionCorrect(v1 as CandidatePrediction, fixture.homeScore!, fixture.awayScore!), market: v1.market };
      v1Samples.push({ ...sample, kickoffAt: fixture.kickoffAt });
    }
    if (v2) {
      for (const candidate of v2.predictions) {
        if (!V1_MARKETS.has(candidate.market as PredictionMarket)) continue;
        const market = candidate.market as PredictionMarket;
        const key = market + ":" + candidate.selection;
        const samples = v2SelectionSamples.get(key) ?? [];
        samples.push({
          probability: candidate.probability,
          won: outcome(candidate, fixture.homeScore!, fixture.awayScore!),
          market,
          kickoffAt: fixture.kickoffAt,
          calibratedProbability: candidate.calibratedProbability
        });
        v2SelectionSamples.set(key, samples);
      }
      const probs: [number,number,number] = [v2.homeWin, v2.draw, v2.awayWin];
      const actual = fixture.homeScore! > fixture.awayScore! ? 0 : fixture.homeScore === fixture.awayScore ? 1 : 2;
      const hasXgHistory = xgCompetitions.has(fixture.competitionId);
      for (const variant of parameterVariants) {
        const isXgVariant = variant.key === "goalOnly" || variant.key.startsWith("xgBlend");
        if (variant.key !== "baseline" &&
            (isXgVariant ? !hasXgHistory : !diagnosticCompetitions.has(fixture.competitionId))) continue;
        const model = variant.key === "baseline" ? v2 : predictMatchV2(target, competitionHistory, undefined, variant.options);
        if (!model) continue;
        const byVariant = parameterSamples.get(fixture.competitionId) ?? new Map();
        const rows = byVariant.get(variant.key) ?? [];
        rows.push({
          p: [model.homeWin, model.draw, model.awayWin],
          actual,
          expectedHome: model.expectedHomeGoals,
          expectedAway: model.expectedAwayGoals,
          actualHome: fixture.homeScore!,
          actualAway: fixture.awayScore!,
          kickoffAt: fixture.kickoffAt
        });
        byVariant.set(variant.key, rows);
        parameterSamples.set(fixture.competitionId, byVariant);
      }
      oneXTwo.push({
        p: probs,
        engineCalibratedP: [v2.calibrated1X2.homeWin, v2.calibrated1X2.draw, v2.calibrated1X2.awayWin],
        actual,
        kickoffAt: fixture.kickoffAt,
        competitionId: fixture.competitionId
      });
      const goals = goalSamples.get(fixture.competitionId) ?? [];
      goals.push({
        expectedHome: v2.expectedHomeGoals,
        expectedAway: v2.expectedAwayGoals,
        actualHome: fixture.homeScore!,
        actualAway: fixture.awayScore!,
        kickoffAt: fixture.kickoffAt
      });
      goalSamples.set(fixture.competitionId, goals);
      const candidates = v2.predictions.filter(p =>
        V1_MARKETS.has(p.market as PredictionMarket) &&
        (p.market !== "OVER_UNDER" || V1_LINES.has(p.selection)) &&
        p.probability >= 0.62
      ).sort((a,b) => b.probability - a.probability);
      const selected = candidates[0];
      if (selected) v2Samples.push({ probability: selected.probability, won: outcome(selected, fixture.homeScore!, fixture.awayScore!), market: selected.market as PredictionMarket, kickoffAt: fixture.kickoffAt });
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
          market: v1.market,
          kickoffAt: fixture.kickoffAt
        });
        commonV2.push({
          probability: matching.probability,
          won: outcome(matching, fixture.homeScore!, fixture.awayScore!),
          market: v1.market,
          kickoffAt: fixture.kickoffAt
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
  const [oneXTwoTraining, oneXTwoHoldout] = splitChronologicallyByDay(oneXTwo);
  let bestTemperature: number | null = null, bestTemperatureLoss = Number.POSITIVE_INFINITY;
  for (let temperature = 0.5; temperature <= 2.5001; temperature += 0.02) {
    const score = multiclassMetrics(oneXTwoTraining, temperature);
    if (score.logLoss !== null && score.logLoss < bestTemperatureLoss) {
      bestTemperatureLoss = score.logLoss;
      bestTemperature = Number(temperature.toFixed(2));
    }
  }
  const vectorCalibration = fitVectorCalibration(oneXTwoTraining);
  const v2OneXTwoHoldout = {
    trainingSamples: oneXTwoTraining.length,
    holdoutSamples: oneXTwoHoldout.length,
    temperature: bestTemperature,
    raw: multiclassMetrics(oneXTwoHoldout),
    engineCalibrated: multiclassMetrics(oneXTwoHoldout.map(sample => ({ p: sample.engineCalibratedP, actual: sample.actual }))),
    calibrated: bestTemperature === null ? null : multiclassMetrics(oneXTwoHoldout, bestTemperature),
    vectorCalibration,
    vectorScaled: vectorCalibration ? multiclassMetrics(oneXTwoHoldout, 1, vectorCalibration) : null
  };


  const sensitivityCompetitions = new Set([
    ...diagnosticCompetitions,
    ...[...competitionFixtures.keys()].filter(competitionId => competitionId.startsWith("xgmind:"))
  ]);
  const parameterSensitivity = [...sensitivityCompetitions].filter(competitionId => competitionFixtures.has(competitionId)).sort().flatMap(competitionId => {
    const byVariant = parameterSamples.get(competitionId) ?? new Map<string, Array<{ p: [number,number,number]; actual: number; expectedHome: number; expectedAway: number; actualHome: number; actualAway: number; kickoffAt: string }>>();
    const applicableVariants = competitionId.startsWith("xgmind:")
      ? parameterVariants.filter(variant => variant.key === "baseline" || variant.key === "goalOnly" || variant.key.startsWith("xgBlend"))
      : parameterVariants.filter(variant => variant.key !== "goalOnly" && !variant.key.startsWith("xgBlend"));
    return applicableVariants.map(variant => {
      const rows = byVariant.get(variant.key) ?? [];
      const [training, holdout] = splitChronologicallyByDay(rows);
      const toMulti = (items: typeof rows) => items.map(row => ({ p: row.p, actual: row.actual }));
      const mae = (items: typeof rows, key: "expectedHome" | "expectedAway", actual: "actualHome" | "actualAway") =>
        items.length ? items.reduce((sum, row) => sum + Math.abs(row[key] - row[actual]), 0) / items.length : null;
      return {
        competitionId,
        variant: variant.key,
        trainingSamples: training.length,
        holdoutSamples: holdout.length,
        training: multiclassMetrics(toMulti(training)),
        holdout: multiclassMetrics(toMulti(holdout)),
        homeGoalsMae: mae(holdout, "expectedHome", "actualHome"),
        awayGoalsMae: mae(holdout, "expectedAway", "actualAway")
      };
    });
  });
  const byCompetition = [...competitionFixtures.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([competitionId, fixtures]) => {
    const samples = oneXTwo.filter(sample => sample.competitionId === competitionId);
    const [training, holdout] = splitChronologicallyByDay(samples);
    let temperature: number | null = null;
    let bestLoss = Number.POSITIVE_INFINITY;
    if (training.length >= 100 && holdout.length >= 50) {
      for (let value = 0.5; value <= 2.5001; value += 0.02) {
        const score = multiclassMetrics(training, value);
        if (score.logLoss !== null && score.logLoss < bestLoss) {
          bestLoss = score.logLoss;
          temperature = Number(value.toFixed(2));
        }
      }
    }
    const competitionVectorCalibration = fitVectorCalibration(training);
    const goalRows = goalSamples.get(competitionId) ?? [];
    const [, goalHoldout] = splitChronologicallyByDay(goalRows);
    const goalError = (key: "expectedHome" | "expectedAway", actual: "actualHome" | "actualAway", kind: "mae" | "rmse" | "bias") => {
      if (!goalHoldout.length) return null;
      const errors = goalHoldout.map(row => row[key] - row[actual]);
      const value = errors.reduce((sum, error) => sum + (kind === "mae" ? Math.abs(error) : kind === "rmse" ? error * error : error), 0) / errors.length;
      return kind === "rmse" ? Math.sqrt(value) : value;
    };
    return {
      competitionId,
      fixtures,
      oneXTwo: {
        predictions: samples.length,
        accuracy: multiclassMetrics(samples).accuracy,
        multiclassBrier: multiclassMetrics(samples).multiclassBrier,
        logLoss: multiclassMetrics(samples).logLoss,
        trainingSamples: training.length,
        holdoutSamples: holdout.length,
        temperature,
        holdoutRaw: multiclassMetrics(holdout),
        holdoutCalibrated: temperature === null ? null : multiclassMetrics(holdout, temperature),
        vectorCalibration: competitionVectorCalibration,
        holdoutVectorScaled: competitionVectorCalibration ? multiclassMetrics(holdout, 1, competitionVectorCalibration) : null
      },
      goals: {
        predictions: goalHoldout.length,
        homeMae: goalError("expectedHome", "actualHome", "mae"),
        awayMae: goalError("expectedAway", "actualAway", "mae"),
        homeRmse: goalError("expectedHome", "actualHome", "rmse"),
        awayRmse: goalError("expectedAway", "actualAway", "rmse"),
        homeBias: goalError("expectedHome", "actualHome", "bias"),
        awayBias: goalError("expectedAway", "actualAway", "bias")
      }
    };
  });
  const v2SelectionHoldout = [...v2SelectionSamples.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, samples]) => {
    const [training, holdout] = splitChronologicallyByDay(samples);
    const calibration = fitPlatt(training);
    return {
      market: samples[0].market,
      selection: key.slice(key.indexOf(":") + 1),
      trainingSamples: training.length,
      holdoutSamples: holdout.length,
      raw: metrics(holdout),
      calibrated: calibration
        ? metrics(holdout.map(sample => ({ ...sample, probability: applyPlatt(sample.probability, calibration) })))
        : null,
      engineCalibrated: metrics(holdout.map(sample => ({ ...sample, probability: sample.calibratedProbability ?? sample.probability }))),
      calibration
    };
  });
  const calibrationHoldoutByMarket = [...new Set(commonV1.map(x => x.market))].sort().map(market => {
    const paired = commonV1.map((v1, index) => ({ v1, v2: commonV2[index], kickoffAt: v1.kickoffAt })).filter(pair => pair.v1.market === market && pair.v2.market === market);
    const [training, holdout] = splitChronologicallyByDay(paired, 0.7);
    const calibration = fitPlatt(training.map(pair => pair.v2));
    return {
      market, trainingSamples: training.length, holdoutSamples: holdout.length,
      v1Raw: metrics(holdout.map(pair => pair.v1)), v2Raw: metrics(holdout.map(pair => pair.v2)),
      v2PlattCalibrated: calibration ? metrics(holdout.map(pair => ({ ...pair.v2, probability: applyPlatt(pair.v2.probability, calibration) }))) : null,
      calibration
    };
  });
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
    calibrationHoldoutByMarket,
    v2SelectionHoldout,
    v2OneXTwoHoldout,
    v2OneXTwo: { predictions: n, accuracy: acc, multiclassBrier: x2, logLoss: ll },
    parameterSensitivity,
    byCompetition
  };
}
