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
const { runPredictionComparison } = require(resolve(build, "domain/backtest-comparison.js"));

let rows;
const inputIndex = process.argv.indexOf("--input");
if (inputIndex >= 0) {
  const inputPath = process.argv[inputIndex + 1];
  if (!inputPath) throw new Error("Usage: npm run backtest -- --input path/to/matches.json");
  rows = JSON.parse(await readFile(resolve(root, inputPath), "utf8"));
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
  ))).flat();
  // Avoid duplicating the legacy Premier League competition; retain its Championship history.
  rows = legacy.filter(match => match.competitionId !== "football-data:2016").concat(additional);
}
if (!Array.isArray(rows) || rows.some(x => !x || typeof x.id !== "string" || typeof x.competitionId !== "string")) {
  throw new Error("Input must be a JSON array of HistoricalResult rows.");
}
const result = runPredictionComparison(rows);
console.log(JSON.stringify({ input: inputIndex >= 0 ? process.argv[inputIndex + 1] : process.argv.includes("--smoke") ? "deterministic-smoke-data" : "combined-legacy-championship-and-openfootball-top-five", result }, null, 2));
