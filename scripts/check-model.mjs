import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync(new URL("../src/domain/poisson.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { predictWithPoisson, isPredictionCorrect } = await import(moduleUrl);

const start = Date.UTC(2026, 0, 1);
const history = Array.from({ length: 100 }, (_, index) => ({
  id: `match-${index}`,
  competitionId: "test-league",
  homeTeamId: "team-a",
  awayTeamId: "team-b",
  kickoffAt: new Date(start + index * 86_400_000).toISOString(),
  status: "finished",
  homeScore: 2,
  awayScore: 0
}));

const target = {
  id: "target-match",
  competitionId: "test-league",
  homeTeamId: "team-a",
  awayTeamId: "team-b",
  kickoffAt: new Date(start + 80 * 86_400_000 + 12 * 60 * 60 * 1000).toISOString()
};

const prediction = predictWithPoisson(target, history);
assert.ok(prediction, "A sufficiently supported synthetic fixture should receive a prediction.");
assert.equal(prediction.trainingMatches, 80, "Only the 80 strictly earlier results may be used.");
assert.ok(prediction.probability >= 0.62 && prediction.probability <= 1);
assert.ok(Number.isFinite(prediction.expectedHomeGoals));
assert.ok(Number.isFinite(prediction.expectedAwayGoals));

const futureOnly = history.map((match) => ({
  ...match,
  kickoffAt: new Date(Date.parse(target.kickoffAt) + 86_400_000).toISOString()
}));
assert.equal(
  predictWithPoisson(target, futureOnly),
  null,
  "Future results must never be used to create a prediction."
);

assert.equal(
  predictWithPoisson({ ...target, kickoffAt: "not-a-date" }, history),
  null,
  "Invalid fixture dates must be rejected."
);
assert.equal(
  isPredictionCorrect({ market: "1X2", selection: "HOME_WIN", probability: 0.8 }, 2, 0),
  true
);
assert.equal(
  isPredictionCorrect({ market: "OVER_UNDER", selection: "OVER_2_5", probability: 0.7 }, 1, 1),
  false
);

console.log("Poisson model sanity and leakage guards: OK");
