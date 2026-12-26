import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const build = resolve(root, ".backtest-build");
await rm(build, { recursive: true, force: true });
await mkdir(build, { recursive: true });
execFileSync("npx", [
  "tsc", "--target", "ES2022", "--module", "commonjs", "--moduleResolution", "node",
  "--strict", "--skipLibCheck", "--outDir", build, "--rootDir", resolve(root, "src"),
  "src/domain/poisson.ts", "src/domain/prediction-v2.ts", "src/domain/backtest-comparison.ts"
], { cwd: root, stdio: "inherit" });
await writeFile(resolve(build, "package.json"), '{"type":"commonjs"}');
const require = createRequire(import.meta.url);
const { runPredictionComparison, splitChronologicallyByDay } = require(resolve(build, "domain/backtest-comparison.js"));
const { predictMatchV2 } = require(resolve(build, "domain/prediction-v2.js"));

function assert(condition, message) {
  if (!condition) throw new Error("Prediction-engine smoke test failed: " + message);
}

// Deterministic invariant tests run on every CI backtest, without external data.
const smokeTeams = Array.from({ length: 12 }, (_, i) => "smoke-team-" + i);
const smokeHistory = [];
for (let i = 0; i < 180; i++) {
  const home = i % smokeTeams.length;
  const away = (i * 5 + 3) % smokeTeams.length;
  if (home === away) continue;
  smokeHistory.push({
    id: "smoke-history-" + i, competitionId: "smoke-competition",
    homeTeamId: smokeTeams[home], awayTeamId: smokeTeams[away],
    kickoffAt: new Date(Date.UTC(2025, 0, 1 + i)).toISOString(),
    status: "finished", homeScore: (i * 7 + home) % 4, awayScore: (i * 3 + away) % 3
  });
}
const smokeFixture = {
  id: "smoke-target", competitionId: "smoke-competition",
  homeTeamId: smokeTeams[0], awayTeamId: smokeTeams[1],
  kickoffAt: "2025-07-01T12:00:00.000Z"
};
const issuedAt = "2025-07-01T00:00:00.000Z";
const smokeBase = predictMatchV2(smokeFixture, smokeHistory, issuedAt);
assert(smokeBase, "baseline fixture should produce a prediction");
assert(Math.abs(smokeBase.homeWin + smokeBase.draw + smokeBase.awayWin - 1) < 2e-6, "raw 1X2 probabilities must sum to one");
assert(Math.abs(smokeBase.calibrated1X2.homeWin + smokeBase.calibrated1X2.draw + smokeBase.calibrated1X2.awayWin - 1) < 2e-6, "calibrated 1X2 probabilities must sum to one");
assert(smokeBase.predictions.filter(p => p.market === "1X2").every(p => Number.isFinite(p.calibratedProbability)), "each 1X2 market must expose calibrated probability");
assert(smokeBase.predictions.every(p => Number.isFinite(p.probability) && p.probability >= 0 && p.probability <= 1), "all market probabilities must be finite and bounded");
assert(Math.abs(smokeBase.predictions.find(p => p.market === "BTTS" && p.selection === "YES").probability + smokeBase.predictions.find(p => p.market === "BTTS" && p.selection === "NO").probability - 1) < 1e-6, "BTTS probabilities must complement");
const futureAndSameDay = smokeHistory.concat([
  { id: "same-day-leak", competitionId: "smoke-competition", homeTeamId: smokeTeams[2], awayTeamId: smokeTeams[3], kickoffAt: "2025-07-01T06:00:00.000Z", status: "finished", homeScore: 20, awayScore: 0 },
  { id: "future-leak", competitionId: "smoke-competition", homeTeamId: smokeTeams[4], awayTeamId: smokeTeams[5], kickoffAt: "2025-07-02T12:00:00.000Z", status: "finished", homeScore: 0, awayScore: 20 }
]);
const smokeNoLeak = predictMatchV2(smokeFixture, futureAndSameDay, issuedAt);
assert(JSON.stringify(smokeBase) === JSON.stringify(smokeNoLeak), "same-day and future results must not leak into predictions");
const earlyIssue = "2025-06-30T12:00:00.000Z";
const beforeIssue = predictMatchV2(smokeFixture, smokeHistory, earlyIssue);
const afterIssueHistory = smokeHistory.concat([
  { id: "post-issue-leak", competitionId: "smoke-competition", homeTeamId: smokeTeams[6], awayTeamId: smokeTeams[7], kickoffAt: "2025-06-30T18:00:00.000Z", status: "finished", homeScore: 0, awayScore: 20 }
]);
const afterIssue = predictMatchV2(smokeFixture, afterIssueHistory, earlyIssue);
assert(JSON.stringify(beforeIssue) === JSON.stringify(afterIssue), "results after prediction issue time must not leak into predictions");
const smokeXgHistory = smokeHistory.map(match => ({
  ...match,
  xgHome: Math.max(0, match.homeScore * 0.85 + 0.2),
  xgAway: Math.max(0, match.awayScore * 0.85 + 0.1)
}));
const smokeXg = predictMatchV2(smokeFixture, smokeXgHistory, issuedAt, { xgBlend: 0.5 });
assert(smokeXg && smokeXg.diagnostics.xgCoverage > 0.9, "historical xG should be detected and blended when available");
const sameDayXgLeak = {
  id: "same-day-xg-leak", competitionId: "smoke-competition",
  homeTeamId: smokeTeams[2], awayTeamId: smokeTeams[3],
  kickoffAt: "2025-07-01T06:00:00.000Z", status: "finished",
  homeScore: 10, awayScore: 0, xgHome: 10, xgAway: 0
};
const smokeXgNoLeak = predictMatchV2(smokeFixture, smokeXgHistory.concat(sameDayXgLeak), issuedAt, { xgBlend: 0.5 });
const predictionSummary = result => ({
  expectedHomeGoals: result.expectedHomeGoals,
  expectedAwayGoals: result.expectedAwayGoals,
  homeWin: result.homeWin,
  draw: result.draw,
  awayWin: result.awayWin,
  calibrated1X2: result.calibrated1X2,
  xgCoverage: result.diagnostics.xgCoverage,
  markets: result.predictions.map(p => [p.market, p.selection, p.probability, p.calibratedProbability])
});
if (JSON.stringify(predictionSummary(smokeXg)) !== JSON.stringify(predictionSummary(smokeXgNoLeak))) {
  console.error("xG same-day leakage guard diagnostics", {
    baseline: { summary: predictionSummary(smokeXg), diagnostics: smokeXg.diagnostics },
    withSameDay: { summary: predictionSummary(smokeXgNoLeak), diagnostics: smokeXgNoLeak.diagnostics }
  });
}
assert(JSON.stringify(predictionSummary(smokeXg)) === JSON.stringify(predictionSummary(smokeXgNoLeak)), "same-day xG and score data must not leak into predictions");
const smokeBivariate = predictMatchV2(smokeFixture, smokeHistory, issuedAt, { sharedGoalRate: 0.1, rho: 0 });
assert(smokeBivariate, "bivariate Poisson fixture should produce a prediction");
assert(Math.abs(smokeBivariate.homeWin + smokeBivariate.draw + smokeBivariate.awayWin - 1) < 2e-6, "bivariate 1X2 probabilities must sum to one");
assert(Number.isFinite(smokeBivariate.diagnostics.sharedGoalRate), "bivariate shared-goal diagnostic must be finite");
const splitSamples = [
  { id: "split-3", kickoffAt: "2025-01-03T23:59:59.999Z" },
  { id: "split-1a", kickoffAt: "2025-01-01T23:59:59.999Z" },
  { id: "split-2b", kickoffAt: "2025-01-02T23:59:59.999Z" },
  { id: "split-1b", kickoffAt: "2025-01-01T23:59:59.999Z" },
  { id: "split-2a", kickoffAt: "2025-01-02T23:59:59.999Z" }
];
const [splitTraining, splitHoldout] = splitChronologicallyByDay(splitSamples, 0.6);
assert(splitTraining.length + splitHoldout.length === splitSamples.length, "chronological split must retain every sample");
assert(splitTraining.length > 0 && splitHoldout.length > 0, "chronological split should produce both partitions when dates allow");
assert(
  new Date(splitTraining[splitTraining.length - 1].kickoffAt).toISOString().slice(0, 10) <
  new Date(splitHoldout[0].kickoffAt).toISOString().slice(0, 10),
  "same-day fixtures must never cross the calibration/holdout boundary"
);
const [singleDayTraining, singleDayHoldout] = splitChronologicallyByDay([
  { id: "same-day-1", kickoffAt: "2025-02-01T10:00:00.000Z" },
  { id: "same-day-2", kickoffAt: "2025-02-01T20:00:00.000Z" }
]);
assert(singleDayTraining.length === 0 && singleDayHoldout.length === 2, "a single UTC date must not be split into train and holdout");
console.log("Prediction-engine smoke tests passed: probability invariants, bivariate grid, temporal leakage, and day-blocked calibration splits.");

let rows;
const inputIndex = process.argv.indexOf("--input");
let inputPaths = [];
if (inputIndex >= 0) {
  inputPaths = process.argv.slice(inputIndex + 1).filter(value => !value.startsWith("--"));
  if (!inputPaths.length) throw new Error("Usage: npm run backtest -- --input path/to/one.json path/to/two.json");
  rows = (await Promise.all(inputPaths.map(path => readFile(resolve(root, path), "utf8").then(JSON.parse)))).flat();
} else if (process.argv.includes("--smoke")) {
  rows = [];
  const teams = Array.from({ length: 12 }, (_, i) => "team-" + i);
  for (let i = 0; i < 180; i++) {
    const h = i % teams.length;
    const a = (i * 5 + 3) % teams.length;
    if (h === a) continue;
    rows.push({
      id: "smoke-" + i, competitionId: "smoke-league",
      homeTeamId: teams[h], awayTeamId: teams[a],
      kickoffAt: new Date(Date.UTC(2025, 0, 1 + i)).toISOString(),
      status: "finished",
      homeScore: (i * 7 + h) % 4,
      awayScore: (i * 3 + a) % 3
    });
  }
} else {
  const legacy = JSON.parse(await readFile(resolve(root, "data/backtest/league-history.json"), "utf8"));
  const additionalFiles = [
    "data/backtest/openfootball-en-1.json",
    "data/backtest/openfootball-de-1.json",
    "data/backtest/openfootball-es-1.json",
    "data/backtest/openfootball-it-1.json",
    "data/backtest/openfootball-fr-1.json"
  ];
  const additional = (await Promise.all(additionalFiles.map(path =>
    readFile(resolve(root, path), "utf8").then(JSON.parse)
  ))).flat().filter(match => match.kickoffAt.slice(0, 10) < "2023-07-01");
  // The 92-league CC BY source covers 2023/24 onward, so OpenFootball contributes
  // only the non-overlapping 2022/23 season for the five major leagues.
  // Avoid duplicating the legacy Premier League competition; retain its Championship history.
  const footballChartsFiles = [
    "data/backtest/footballcharts-secondary-and-regional.json",
    "data/backtest/footballcharts-global-02.json",
    "data/backtest/footballcharts-global-03.json",
    "data/backtest/footballcharts-global-04.json",
    "data/backtest/footballcharts-global-05.json",
    "data/backtest/footballcharts-global-06.json",
    "data/backtest/footballcharts-global-07.json",
    "data/backtest/footballcharts-global-08.json"
  ];
  const footballCharts = (await Promise.all(footballChartsFiles.map(path => readFile(resolve(root, path), "utf8").then(JSON.parse)))).flat();
  // Date-only historical records are placed at day-end to prevent same-day result leakage.
  const normalizeDateOnly = match => match.kickoffAt.endsWith("T12:00:00.000Z")
    ? { ...match, kickoffAt: match.kickoffAt.slice(0, 10) + "T23:59:59.999Z" }
    : match;
  const combined = legacy.filter(match => match.competitionId !== "football-data:2016").concat(additional, footballCharts).map(normalizeDateOnly);
  const competitionAliases = new Map([
    ["openfootball:en.1", "footballcharts:premier"],
    ["openfootball:de.1", "footballcharts:germany1"],
    ["openfootball:es.1", "footballcharts:spain1"],
    ["openfootball:it.1", "footballcharts:italy1"],
    ["openfootball:fr.1", "footballcharts:france1"],
    ["football-data:2021", "footballcharts:cha"]
  ]);
  // Deduplicate only within the same canonical competition; identical club names
  // on the same date in different leagues must never erase one another.
  const fixtureKey = match => [
    competitionAliases.get(match.competitionId) ?? match.competitionId,
    match.kickoffAt.slice(0, 10),
    match.homeTeamId.split(":").at(-1),
    match.awayTeamId.split(":").at(-1)
  ].join("|");
  const deduplicated = new Map();
  for (const match of combined) if (!deduplicated.has(fixtureKey(match))) deduplicated.set(fixtureKey(match), match);
  rows = [...deduplicated.values()].sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt));
  const invalidRows = rows.filter(match =>
    match.status !== "finished" ||
    !Number.isInteger(match.homeScore) || match.homeScore < 0 ||
    !Number.isInteger(match.awayScore) || match.awayScore < 0 ||
    !Number.isFinite(Date.parse(match.kickoffAt))
  );
  if (invalidRows.length) throw new Error(`Historical dataset contains ${invalidRows.length} invalid completed fixtures.`);
  const duplicateIds = rows.length - new Set(rows.map(match => match.id)).size;
  if (duplicateIds) throw new Error(`Historical dataset contains ${duplicateIds} duplicate fixture IDs.`);
}
if (!Array.isArray(rows) || rows.some(x => !x || typeof x.id !== "string" || typeof x.competitionId !== "string")) {
  throw new Error("Input must be a JSON array of HistoricalResult rows.");
}
const result = runPredictionComparison(rows);
const isXgArchive = inputPaths.some(path => path.includes("xgmind-xg-history"));
let xgArchiveAudit;
if (isXgArchive) {
  const xgRows = rows.filter(match =>
    Number.isFinite(match.xgHome) && match.xgHome >= 0 &&
    Number.isFinite(match.xgAway) && match.xgAway >= 0
  );
  if (!xgRows.length) throw new Error("Independent xG backtest contains no valid paired xG observations.");
  const variants = ["baseline", "xgBlend25", "xgBlend50", "xgBlend75"].map(variant => {
    const entries = result.parameterSensitivity.filter(row => row.variant === variant);
    return {
      variant,
      competitions: entries.length,
      trainingSamples: entries.reduce((sum, row) => sum + row.trainingSamples, 0),
      holdoutSamples: entries.reduce((sum, row) => sum + row.holdoutSamples, 0),
      holdoutBrier: entries.reduce((sum, row) => sum + (row.holdout.multiclassBrier ?? 0) * row.holdoutSamples, 0) /
        Math.max(1, entries.reduce((sum, row) => sum + (row.holdout.multiclassBrier === null ? 0 : row.holdoutSamples), 0)),
      holdoutLogLoss: entries.reduce((sum, row) => sum + (row.holdout.logLoss ?? 0) * row.holdoutSamples, 0) /
        Math.max(1, entries.reduce((sum, row) => sum + (row.holdout.logLoss === null ? 0 : row.holdoutSamples), 0))
    };
  });
  if (variants.some(row => row.holdoutSamples === 0)) {
    throw new Error("Independent xG backtest did not produce non-empty chronological holdouts for baseline and every xG blend variant.");
  }
  xgArchiveAudit = {
    inputMatches: rows.length,
    validPairedXgMatches: xgRows.length,
    xgDataCoverage: xgRows.length / Math.max(1, rows.length),
    variants
  };
}
console.log(JSON.stringify({
  input: inputIndex >= 0 ? inputPaths.join(",") : process.argv.includes("--smoke") ? "deterministic-smoke-data" : "combined-legacy-openfootball-and-footballcharts-92-league-fixtures",
  ...(xgArchiveAudit ? { xgArchiveAudit } : {}),
  result
}, null, 2));
