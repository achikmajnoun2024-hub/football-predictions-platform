/**
 * AI BET PLATFORM prediction engine v2.
 *
 * Isolated research model: this module is intentionally NOT wired into the
 * live site or scheduled prediction pipeline. It uses only completed results
 * strictly before each fixture kickoff. Optional historical xG is blended only when enabled; no target or future data.
 */
import type { HistoricalResult, UpcomingFixture } from "./poisson";

export const MODEL_V2_VERSION = "hybrid-poisson-elo-v2.4-xg-calibrated";

export type MarketV2 =
  | "1X2" | "DOUBLE_CHANCE" | "DRAW_NO_BET"
  | "OVER_UNDER" | "BTTS" | "CLEAN_SHEET" | "CORRECT_SCORE";

export interface PredictionV2 {
  market: MarketV2;
  selection: string;
  probability: number;
  /** Research-calibrated probability where a chronological holdout supports it; otherwise equals probability. */
  calibratedProbability?: number;
}

export interface EngineV2Result {
  matchId: string;
  modelVersion: typeof MODEL_V2_VERSION;
  expectedHomeGoals: number;
  expectedAwayGoals: number;
  homeWin: number;
  draw: number;
  awayWin: number;
  /** Global multiclass vector-scaled alternative; raw 1X2 fields remain unchanged. */
  calibrated1X2: { homeWin: number; draw: number; awayWin: number };
  predictions: PredictionV2[];
  topCorrectScores: Array<{ score: string; probability: number }>;
  sample: {
    competitionMatches: number;
    homeTeamMatches: number;
    awayTeamMatches: number;
  };
  diagnostics: {
    leagueHomeGoals: number;
    leagueAwayGoals: number;
    eloDifference: number;
    lowScoreCorrection: number;
    sharedGoalRate: number;
    xgCoverage: number;
  };
  issuedAt: string;
  warnings: string[];
}

export interface EngineV2Options {
  minCompetitionMatches?: number;
  minTeamMatches?: number;
  maxHistoryDays?: number;
  halfLifeDays?: number;
  maxGoals?: number;
  eloK?: number;
  eloGoalScale?: number;
  priorMatches?: number;
  rho?: number;
  /** Shared-goal component for a bivariate Poisson score model. */
  sharedGoalRate?: number;
  /** Estimate the shared-goal component from pre-kickoff league score covariance. */
  estimateSharedGoalRate?: boolean;
  /** Blend historical xG-derived strengths with goal-derived strengths (0–1). */
  xgBlend?: number;
}

const DEFAULTS: Required<EngineV2Options> = {
  minCompetitionMatches: 60,
  minTeamMatches: 5,
  maxHistoryDays: 730,
  halfLifeDays: 210,
  maxGoals: 8,
  eloK: 20,
  eloGoalScale: 0.0007,
  priorMatches: 5,
  rho: -0.06,
  sharedGoalRate: 0,
  estimateSharedGoalRate: false,
  // 50% xG blend is the most robust cross-league setting on the independent holdout.
  // If no historical xG is supplied, the model automatically falls back to goal-only strengths.
  xgBlend: 0.5
};

type WeightedTeam = {
  homeN: number; awayN: number;
  homeFor: number; homeAgainst: number;
  awayFor: number; awayAgainst: number;
  homeW: number; awayW: number;
  homeXgFor: number; homeXgAgainst: number;
  awayXgFor: number; awayXgAgainst: number;
  homeXgW: number; awayXgW: number;
};

const valid = (m: HistoricalResult): boolean =>
  m.status === "finished" &&
  Number.isInteger(m.homeScore) && m.homeScore! >= 0 &&
  Number.isInteger(m.awayScore) && m.awayScore! >= 0 &&
  Number.isFinite(Date.parse(m.kickoffAt));

const decay = (date: number, target: number, halfLife: number): number =>
  Math.pow(0.5, Math.max(0, target - date) / 86_400_000 / halfLife);

function poisson(lambda: number, max: number): number[] {
  const rate = Math.max(0.0001, Math.min(5.5, lambda));
  const p = [Math.exp(-rate)];
  for (let i = 1; i <= max; i++) p.push(p[i - 1] * rate / i);
  const sum = p.reduce((a, b) => a + b, 0);
  return p.map(v => v / sum);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function round(v: number): number {
  return Number(clamp(v, 0, 1).toFixed(6));
}

const ELO_CACHE_LIMIT = 128;
const eloCache = new Map<string, Map<string, number>>();

function eloRatings(history: HistoricalResult[], k: number): Map<string, number> {
  const ratings = new Map<string, number>();
  // Backtests and the production history query are normally chronological.
  // Preserve that fast path and sort only if the caller supplies unordered rows.
  let ordered = history;
  for (let i = 1; i < history.length; i++) {
    if (Date.parse(history[i - 1].kickoffAt) > Date.parse(history[i].kickoffAt)) {
      ordered = history.slice().sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt));
      break;
    }
  }
  for (const match of ordered) {
    const home = ratings.get(match.homeTeamId) ?? 1500;
    const away = ratings.get(match.awayTeamId) ?? 1500;
    const expectedHome = 1 / (1 + Math.pow(10, (away - (home + 55)) / 400));
    const actualHome = match.homeScore! > match.awayScore! ? 1 :
      match.homeScore === match.awayScore ? 0.5 : 0;
    const margin = Math.abs(match.homeScore! - match.awayScore!);
    const marginMultiplier = margin > 1 ? Math.log(margin + 1) * (2.2 / (Math.abs(home - away) * 0.001 + 2.2)) : 1;
    const change = k * marginMultiplier * (actualHome - expectedHome);
    ratings.set(match.homeTeamId, home + change);
    ratings.set(match.awayTeamId, away - change);
  }
  return ratings;
}

function makeGrid(homeRate: number, awayRate: number, max: number, rho: number, sharedRate = 0): number[][] {
  const shared = clamp(sharedRate, 0, Math.max(0, Math.min(homeRate, awayRate) - 0.05));
  let grid: number[][];
  if (shared <= 0.001) {
    const h = poisson(homeRate, max);
    const a = poisson(awayRate, max);
    grid = h.map(hp => a.map(ap => hp * ap));
  } else {
    // Bivariate Poisson: home = U + W, away = V + W.
    // W is the shared scoring component; marginal expected goals stay unchanged.
    const h = poisson(Math.max(0.01, homeRate - shared), max);
    const a = poisson(Math.max(0.01, awayRate - shared), max);
    const common = poisson(shared, max);
    grid = Array.from({ length: max + 1 }, (_, i) => Array.from({ length: max + 1 }, (_, j) => {
      let probability = 0;
      for (let k = 0; k <= Math.min(i, j); k++) probability += h[i - k] * a[j - k] * common[k];
      return probability;
    }));
  }
  grid = grid.map((row, i) => row.map((p, j) => p *
    (i === 0 && j === 0 ? 1 - homeRate * awayRate * rho :
     i === 0 && j === 1 ? 1 + homeRate * rho :
     i === 1 && j === 0 ? 1 + awayRate * rho :
     i === 1 && j === 1 ? 1 - rho : 1)));
  const total = grid.flat().reduce((sum, p) => sum + Math.max(0, p), 0);
  return grid.map(row => row.map(p => Math.max(0, p) / Math.max(total, 1e-12)));
}

type PlattCalibration = { intercept: number; slope: number };
// Platt parameters fitted on 49,378 earlier samples and evaluated on a day-blocked
// 21,254-prediction holdout from the expanded 79,397-match historical dataset.
const OVER_CALIBRATION: Record<string, PlattCalibration> = {
  "OVER_0_5": { intercept: 1.1386222411830085, slope: 0.5598154629697366 },
  "OVER_1_5": { intercept: 0.4976885670006196, slope: 0.5144857127154875 },
  "OVER_2_5": { intercept: 0.02492150885848924, slope: 0.4716571572234784 },
  "OVER_3_5": { intercept: -0.42918731241924096, slope: 0.5140059178912972 },
  "OVER_4_5": { intercept: -0.8590894736320847, slope: 0.5142700726394323 }
};
const BTTS_CALIBRATION: PlattCalibration = { intercept: 0.0739443945607606, slope: 0.42619881946928634 };
const CLEAN_SHEET_CALIBRATION: Record<string, PlattCalibration> = {
  "HOME_TEAM": { intercept: -0.3067193238959009, slope: 0.6274317803691254 },
  "AWAY_TEAM": { intercept: -0.3227185558798164, slope: 0.7493891070777134 }
};

function platt(probability: number, calibration: PlattCalibration): number {
  const p = clamp(probability, 1e-6, 1 - 1e-6);
  const logit = Math.log(p / (1 - p));
  const z = clamp(calibration.intercept + calibration.slope * logit, -25, 25);
  return 1 / (1 + Math.exp(-z));
}

// Fitted on the first 70% of the 79,397-match historical dataset using day-blocked splits.
// The untouched 21,254-prediction holdout improved accuracy, multiclass Brier and LogLoss.
const ONE_X_TWO_VECTOR_CALIBRATION = {
  slope: 0.799905456082023,
  biases: [0.06113204347002848, -0.043378734652317806, -0.01775330881771067] as const
};

function calibrateOneXTwo(probabilities: [number, number, number]): [number, number, number] {
  const logits = probabilities.map((value, index) =>
    ONE_X_TWO_VECTOR_CALIBRATION.slope * Math.log(clamp(value, 1e-12, 1)) +
    ONE_X_TWO_VECTOR_CALIBRATION.biases[index]
  );
  const max = Math.max(...logits);
  const exps = logits.map(value => Math.exp(value - max));
  const total = exps.reduce((sum, value) => sum + value, 0);
  return [round(exps[0] / total), round(exps[1] / total), round(exps[2] / total)];
}

function attachCalibratedProbabilities(predictions: PredictionV2[]): PredictionV2[] {
  const oneXTwo = predictions.filter(p => p.market === "1X2");
  const raw1X2: [number, number, number] = [
    oneXTwo.find(p => p.selection === "HOME_WIN")?.probability ?? 1 / 3,
    oneXTwo.find(p => p.selection === "DRAW")?.probability ?? 1 / 3,
    oneXTwo.find(p => p.selection === "AWAY_WIN")?.probability ?? 1 / 3
  ];
  const calibrated1X2 = calibrateOneXTwo(raw1X2);
  return predictions.map(prediction => {
    let calibratedProbability = prediction.probability;
    if (prediction.market === "1X2") {
      const index = prediction.selection === "HOME_WIN" ? 0 : prediction.selection === "DRAW" ? 1 : 2;
      calibratedProbability = calibrated1X2[index];
    } else if (prediction.market === "OVER_UNDER") {
      if (prediction.selection.startsWith("OVER_")) {
        const calibration = OVER_CALIBRATION[prediction.selection];
        if (calibration) calibratedProbability = platt(prediction.probability, calibration);
      } else if (prediction.selection.startsWith("UNDER_")) {
        const overSelection = "OVER_" + prediction.selection.slice("UNDER_".length);
        const calibration = OVER_CALIBRATION[overSelection];
        if (calibration) calibratedProbability = 1 - platt(1 - prediction.probability, calibration);
      }
    } else if (prediction.market === "BTTS") {
      const calibratedYes = platt(
        prediction.selection === "YES" ? prediction.probability : 1 - prediction.probability,
        BTTS_CALIBRATION
      );
      calibratedProbability = prediction.selection === "YES" ? calibratedYes : 1 - calibratedYes;
    } else if (prediction.market === "CLEAN_SHEET") {
      const calibration = CLEAN_SHEET_CALIBRATION[prediction.selection];
      if (calibration) calibratedProbability = platt(prediction.probability, calibration);
    }
    return { ...prediction, calibratedProbability: round(calibratedProbability) };
  });
}

function marketPredictions(grid: number[][]): PredictionV2[] {
  let hw = 0, d = 0, aw = 0, btts = 0, homeCS = 0, awayCS = 0;
  const totals = new Map<number, number>();
  for (let h = 0; h < grid.length; h++) {
    for (let a = 0; a < grid[h].length; a++) {
      const p = grid[h][a];
      if (h > a) hw += p; else if (h === a) d += p; else aw += p;
      if (h > 0 && a > 0) btts += p;
      if (a === 0) homeCS += p;
      if (h === 0) awayCS += p;
      totals.set(h + a, (totals.get(h + a) ?? 0) + p);
    }
  }
  const out: PredictionV2[] = [
    { market: "1X2", selection: "HOME_WIN", probability: round(hw) },
    { market: "1X2", selection: "DRAW", probability: round(d) },
    { market: "1X2", selection: "AWAY_WIN", probability: round(aw) },
    { market: "DOUBLE_CHANCE", selection: "HOME_OR_DRAW", probability: round(hw + d) },
    { market: "DOUBLE_CHANCE", selection: "DRAW_OR_AWAY", probability: round(d + aw) },
    { market: "DOUBLE_CHANCE", selection: "EITHER_TEAM_WIN", probability: round(hw + aw) },
    { market: "DRAW_NO_BET", selection: "HOME", probability: round(hw / Math.max(0.000001, hw + aw)) },
    { market: "DRAW_NO_BET", selection: "AWAY", probability: round(aw / Math.max(0.000001, hw + aw)) },
    { market: "BTTS", selection: "YES", probability: round(btts) },
    { market: "BTTS", selection: "NO", probability: round(1 - btts) },
    { market: "CLEAN_SHEET", selection: "HOME_TEAM", probability: round(homeCS) },
    { market: "CLEAN_SHEET", selection: "AWAY_TEAM", probability: round(awayCS) }
  ];
  for (const line of [0.5, 1.5, 2.5, 3.5, 4.5]) {
    let under = 0;
    for (const [goals, p] of totals) if (goals < line) under += p;
    const label = String(line).replace(".", "_");
    out.push({ market: "OVER_UNDER", selection: "OVER_" + label, probability: round(1 - under) });
    out.push({ market: "OVER_UNDER", selection: "UNDER_" + label, probability: round(under) });
  }
  return out;
}

/**
 * Predict a fixture using a weighted competition baseline, venue-specific
 * team attack/defence, empirical-Bayes shrinkage, Elo adjustment and a
 * low-score Dixon-Coles correction. All training kickoffs precede the fixture.
 */
export function predictMatchV2(
  fixture: UpcomingFixture,
  source: HistoricalResult[],
  issuedAt = new Date().toISOString(),
  options: EngineV2Options = {}
): EngineV2Result | null {
  const cfg = { ...DEFAULTS, ...options };
  const target = Date.parse(fixture.kickoffAt);
  if (!Number.isFinite(target) || !fixture.id || !fixture.competitionId ||
      !fixture.homeTeamId || !fixture.awayTeamId || fixture.homeTeamId === fixture.awayTeamId) return null;

  const issuedAtTime = Date.parse(issuedAt);
  const knowledgeCutoff = Number.isFinite(issuedAtTime) ? Math.min(target, issuedAtTime) : target;
  const knowledgeDay = new Date(knowledgeCutoff).toISOString().slice(0, 10);
  const cutoff = knowledgeCutoff - cfg.maxHistoryDays * 86_400_000;
  const history = source.filter(m => {
    if (m.competitionId !== fixture.competitionId || m.id === fixture.id || !valid(m)) return false;
    const kickoff = Date.parse(m.kickoffAt);
    // A final score is usable only if its match date is strictly before the
    // prediction's information cutoff (the earlier of issue time and kickoff).
    // Excluding the entire cutoff date prevents same-day and post-issue leakage.
    return kickoff >= cutoff && new Date(kickoff).toISOString().slice(0, 10) < knowledgeDay;
  });
  if (history.length < cfg.minCompetitionMatches) return null;

  let homeGoals = 0, awayGoals = 0, homeAwayProduct = 0, totalWeight = 0;
  let homeXgTotal = 0, awayXgTotal = 0, xgWeight = 0;
  const teams = new Map<string, WeightedTeam>();
  const blank = (): WeightedTeam => ({
    homeN: 0, awayN: 0, homeFor: 0, homeAgainst: 0,
    awayFor: 0, awayAgainst: 0, homeW: 0, awayW: 0,
    homeXgFor: 0, homeXgAgainst: 0, awayXgFor: 0, awayXgAgainst: 0,
    homeXgW: 0, awayXgW: 0
  });
  for (const m of history) {
    const w = decay(Date.parse(m.kickoffAt), target, cfg.halfLifeDays);
    const hs = m.homeScore!, as = m.awayScore!;
    homeGoals += hs * w; awayGoals += as * w; homeAwayProduct += hs * as * w; totalWeight += w;
    const h = teams.get(m.homeTeamId) ?? blank();
    h.homeN++; h.homeW += w; h.homeFor += hs * w; h.homeAgainst += as * w;
    const a = teams.get(m.awayTeamId) ?? blank();
    a.awayN++; a.awayW += w; a.awayFor += as * w; a.awayAgainst += hs * w;
    if (Number.isFinite(m.xgHome) && m.xgHome! >= 0 && Number.isFinite(m.xgAway) && m.xgAway! >= 0) {
      const xgh = m.xgHome!, xga = m.xgAway!;
      homeXgTotal += xgh * w; awayXgTotal += xga * w; xgWeight += w;
      h.homeXgW += w; h.homeXgFor += xgh * w; h.homeXgAgainst += xga * w;
      a.awayXgW += w; a.awayXgFor += xga * w; a.awayXgAgainst += xgh * w;
    }
    teams.set(m.homeTeamId, h);
    teams.set(m.awayTeamId, a);
  }
  const home = teams.get(fixture.homeTeamId), away = teams.get(fixture.awayTeamId);
  const homeN = home ? home.homeN + home.awayN : 0;
  const awayN = away ? away.homeN + away.awayN : 0;
  if (!home || !away || homeN < cfg.minTeamMatches || awayN < cfg.minTeamMatches) return null;

  const leagueHome = Math.max(0.25, homeGoals / Math.max(totalWeight, 0.001));
  const leagueAway = Math.max(0.25, awayGoals / Math.max(totalWeight, 0.001));
  const prior = Math.max(0.5, cfg.priorMatches);
  let homeAttack = (home.homeFor + leagueHome * prior) / (home.homeW + prior) / leagueHome;
  let awayDefence = (away.awayAgainst + leagueHome * prior) / (away.awayW + prior) / leagueHome;
  let awayAttack = (away.awayFor + leagueAway * prior) / (away.awayW + prior) / leagueAway;
  let homeDefence = (home.homeAgainst + leagueAway * prior) / (home.homeW + prior) / leagueAway;
  const xgCoverage = xgWeight / Math.max(totalWeight, 0.001);
  if (cfg.xgBlend > 0 && xgWeight > 0) {
    const leagueHomeXg = Math.max(0.25, homeXgTotal / xgWeight);
    const leagueAwayXg = Math.max(0.25, awayXgTotal / xgWeight);
    const homeAttackXg = (home.homeXgFor + leagueHomeXg * prior) / (home.homeXgW + prior) / leagueHomeXg;
    const awayDefenceXg = (away.awayXgAgainst + leagueHomeXg * prior) / (away.awayXgW + prior) / leagueHomeXg;
    const awayAttackXg = (away.awayXgFor + leagueAwayXg * prior) / (away.awayXgW + prior) / leagueAwayXg;
    const homeDefenceXg = (home.homeXgAgainst + leagueAwayXg * prior) / (home.homeXgW + prior) / leagueAwayXg;
    const blend = (weight: number) => clamp(cfg.xgBlend * weight / (weight + prior), 0, 0.85);
    const bHomeAttack = blend(home.homeXgW), bAwayDefence = blend(away.awayXgW);
    const bAwayAttack = blend(away.awayXgW), bHomeDefence = blend(home.homeXgW);
    homeAttack = homeAttack * (1 - bHomeAttack) + homeAttackXg * bHomeAttack;
    awayDefence = awayDefence * (1 - bAwayDefence) + awayDefenceXg * bAwayDefence;
    awayAttack = awayAttack * (1 - bAwayAttack) + awayAttackXg * bAwayAttack;
    homeDefence = homeDefence * (1 - bHomeDefence) + homeDefenceXg * bHomeDefence;
  }

  let expectedHome = leagueHome * homeAttack * awayDefence;
  let expectedAway = leagueAway * awayAttack * homeDefence;

  // Elo is derived chronologically from the same pre-kickoff training sample.
  // Elo history is identical for all fixtures in the same competition/date.
  // Cache the expensive chronological rating pass with a bounded LRU-like map.
  const eloKey = [
    fixture.competitionId, knowledgeDay, cfg.eloK, history.length,
    history[0]?.id ?? "", history[history.length - 1]?.id ?? ""
  ].join("|");
  let ratings = eloCache.get(eloKey);
  if (!ratings) {
    ratings = eloRatings(history, cfg.eloK);
    eloCache.set(eloKey, ratings);
    if (eloCache.size > ELO_CACHE_LIMIT) eloCache.delete(eloCache.keys().next().value!);
  }
  const eloDifference = (ratings.get(fixture.homeTeamId) ?? 1500) -
    (ratings.get(fixture.awayTeamId) ?? 1500);
  const eloFactor = clamp(eloDifference * cfg.eloGoalScale, -0.22, 0.22);
  expectedHome = clamp(expectedHome * (1 + eloFactor), 0.15, 4.5);
  expectedAway = clamp(expectedAway * (1 - eloFactor), 0.15, 4.5);

  const rho = clamp(cfg.rho, -0.15, 0.15);
  const empiricalCovariance = homeAwayProduct / Math.max(totalWeight, 0.001) - leagueHome * leagueAway;
  const estimatedShared = clamp(empiricalCovariance, 0, Math.min(0.25, expectedHome - 0.05, expectedAway - 0.05));
  const sharedGoalRate = cfg.estimateSharedGoalRate ? estimatedShared : cfg.sharedGoalRate;
  const grid = makeGrid(expectedHome, expectedAway, cfg.maxGoals, rho, sharedGoalRate);
  let homeWin = 0, draw = 0, awayWin = 0;
  for (let h = 0; h < grid.length; h++) for (let a = 0; a < grid[h].length; a++) {
    if (h > a) homeWin += grid[h][a];
    else if (h === a) draw += grid[h][a];
    else awayWin += grid[h][a];
  }
  const correctScores = grid.flatMap((row, h) => row.map((p, a) => ({
    score: h + "-" + a, probability: round(p)
  }))).sort((a, b) => b.probability - a.probability).slice(0, 5);

  const warnings: string[] = [
    "Research-only v2.4 model; not connected to the live website.",
    "No odds, lineups or injury reports are used. Historical xG is optional and only blended when enabled.",
    "Chronological Platt calibration is provided for totals, BTTS and clean-sheet markets. 1X2 includes a separate global vector-scaled alternative; raw probabilities remain available and primary."
  ];
  if (history.length < 150) warnings.push("Competition history sample is limited.");
  if (homeN < 10 || awayN < 10) warnings.push("One or both teams have limited match history.");
  if (cfg.xgBlend > 0 && xgWeight === 0) warnings.push("No historical xG is available in the pre-kickoff sample; goal-only strengths were used.");

  return {
    matchId: fixture.id,
    modelVersion: MODEL_V2_VERSION,
    expectedHomeGoals: Number(expectedHome.toFixed(3)),
    expectedAwayGoals: Number(expectedAway.toFixed(3)),
    homeWin: round(homeWin), draw: round(draw), awayWin: round(awayWin),
    calibrated1X2: (() => {
      const calibrated = calibrateOneXTwo([round(homeWin), round(draw), round(awayWin)]);
      return { homeWin: calibrated[0], draw: calibrated[1], awayWin: calibrated[2] };
    })(),
    predictions: attachCalibratedProbabilities(marketPredictions(grid)),
    topCorrectScores: correctScores,
    sample: { competitionMatches: history.length, homeTeamMatches: homeN, awayTeamMatches: awayN },
    diagnostics: {
      leagueHomeGoals: Number(leagueHome.toFixed(3)),
      leagueAwayGoals: Number(leagueAway.toFixed(3)),
      eloDifference: Math.round(eloDifference),
      lowScoreCorrection: rho,
      sharedGoalRate: Number(sharedGoalRate.toFixed(4)),
      xgCoverage: Number(xgCoverage.toFixed(4))
    },
    issuedAt,
    warnings
  };
}
