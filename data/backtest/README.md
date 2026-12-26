# Historical backtest fixtures

The offline backtest combines three sources:

- `league-history.json`: 1,892 completed English Premier League and Championship matches sourced from the project's Supabase `public.matches` table. The duplicate Premier League portion is excluded from the combined run; Championship history is retained.
- `openfootball-*.json`: completed results from the English Premier League, German Bundesliga, Spanish La Liga, Italian Serie A and French Ligue 1. Only the non-overlapping 2022/23 season (1,826 fixtures) is included; 2023/24 onward is supplied by the 92-league CC BY dataset to avoid duplicate weighting. The files are derived from the OpenFootball `football.json` project, which dedicates its data and schema to the public domain under CC0 1.0.

Source: https://github.com/openfootball/football.json

- `footballcharts-secondary-and-regional.json` and `footballcharts-global-02.json` through `footballcharts-global-08.json`: the complete 76,805-match dataset across 92 leagues in 42 countries (2023–2026), including Algeria, Morocco, Egypt, Europe, Asia, the Americas and women's leagues. The upstream CSV includes UTC kickoffs, half-time/full-time scores and goal-minute data; the normalized fixtures retain final scores and competition/team IDs. Licensed CC BY 4.0; attribution: Damir Devetak / football-charts.com, "Football Match Results and Goal Timing, 92 Leagues (2023–2026)", `https://github.com/ddevetak/football-results-dataset`, `https://creativecommons.org/licenses/by/4.0/`.

- `xgmind-xg-history-01.json` through `xgmind-xg-history-04.json`: 26,329 completed matches across 95 competitions (2023-01-18 through 2026-11-26), with full-time and half-time scores, xG for both teams, shots, shots on target, corners and possession. Source: XG Mind open historical xG archive, `https://github.com/ddzyx/xgmind-football-xg-dataset`, DOI `10.7910/DVN/IJ84J8`. The source repository states CC BY 4.0; attribution: XG Mind Research / XG Mind. Its public archive uses an approximately 30-day lag. This dataset is evaluated separately from the 92-league results set because competition and team naming systems are not fully interchangeable.

For conservative chronological evaluation, date-only imports are normalized to 23:59:59.999 UTC, so no match result from the same calendar day can enter a prediction. This deliberately treats all matches on the same calendar date within a competition as simultaneous. The V2 engine additionally excludes every match on the UTC date of the information cutoff, where the cutoff is the earlier of prediction issue time and scheduled kickoff. This prevents same-day leakage and prevents a result that occurs after a prediction was issued from entering that prediction's history. Matches without a full-time score are excluded.

The backtest command also runs deterministic engine smoke checks on every CI run: probability bounds and sums, BTTS complementarity, bivariate-grid validity, and invariance to same-day/future results (a direct guard against temporal leakage).

## Current-season source audit (2026/27)

On 2026-12-26, the OpenFootball 2026/27 files for the five major leagues contained only 33–64 completed results per league, with the latest scored match dated 2026-09-20. The remaining scheduled fixtures had no full-time score. These partial files were deliberately excluded from the model dataset so that an incomplete season snapshot could not distort training or evaluation. The current backtest therefore remains a fixed, reproducible multi-source historical set rather than claiming complete 2026/27 coverage.

These fixed fixtures are used only for reproducible offline model evaluation. They are not read by the live Worker and do not modify Supabase production data. The OpenFootball source is volunteer-maintained; coverage and completeness can vary by league and season.

## V2.4 probability calibration

Platt calibration for totals, BTTS and clean-sheet markets was refitted on the first 70% of the expanded 79,397-match dataset (49,378 training samples) and evaluated on a later 21,254-prediction holdout. Splits are blocked by calendar day, so fixtures on the same date cannot cross between training and holdout. Accuracy is unchanged by Platt calibration; it adjusts probabilities, not the selected outcome.

Example holdout changes:
- BTTS: Brier 0.249269 → 0.246575; LogLoss 0.691879 → 0.686251.
- Over 2.5: Brier 0.246536 → 0.244283; LogLoss 0.686733 → 0.681579.
- Home clean sheet: Brier 0.206276 → 0.204783; LogLoss 0.600990 → 0.597622.
- Away clean sheet: Brier 0.170607 → 0.169423; LogLoss 0.520158 → 0.517691.

A regularized multiclass vector scaler is also exposed as a separate 1X2 alternative. It learns one shared log-probability slope and class-specific biases using only the earlier training partition, then reports metrics on the untouched later holdout. Raw 1X2 probabilities remain available and primary.

1X2 temperature scaling was evaluated separately; it improved LogLoss but did not improve all multiclass metrics consistently. A regularized global vector scaler was fitted on the first 70% of the 79,397-match dataset using day-blocked chronological splits, then evaluated on an untouched 21,254-prediction holdout. Raw 1X2 changed from 48.47% accuracy / 0.616327 Brier / 1.027126 LogLoss to 48.64% / 0.614725 / 1.024569 after vector scaling. The gain is modest and league-level results are mixed, so V2.4 exposes calibrated 1X2 as a separate alternative while preserving raw home/draw/away probabilities. Double chance, draw-no-bet and correct-score probabilities remain raw.

## xG-enhanced research experiment

The model accepts optional historical xG and can blend xG-derived attack/defence strengths with goal-derived strengths. The default remains goal-only (`xgBlend=0`) until an additional untouched validation period and a live-compatible xG feed are available. On the 26,329-match XG Mind archive, the day-blocked holdout contained 6,138 scored predictions. The 50% blend achieved 49.56% 1X2 accuracy, 0.607663 multiclass Brier and 1.015235 LogLoss, versus 48.86%, 0.611931 and 1.021800 for goal-only. It improved Brier in 28/32 sufficiently sampled competitions, LogLoss in 29/32 and combined home/away goal MAE in 30/32. A 75% blend had slightly better aggregate metrics but was less consistent across competitions. The 50% blend remains the leading candidate, not the production default. All xG features are historical only; target-match and same-day/future xG are excluded. Shots, corners, possession and half-time scores are retained for future experiments but are not currently predictive inputs.

## Per-competition validation diagnostics

The backtest now reports day-blocked chronological holdouts for each competition, including raw accuracy, multiclass Brier score and log loss. All fixtures on a calendar date remain in the same split to prevent same-day training/holdout contamination. Where a competition has at least 100 chronological training predictions and 50 later holdout predictions, it also fits a temperature parameter on that competition's earlier sample and reports the untouched later holdout both before and after scaling.

The parameter sensitivity report also compares two additional Dixon-Coles low-score correction settings (rho = 0 and rho = -0.12) against the baseline rho = -0.06. These are diagnostic alternatives only; the production research model default remains unchanged until a setting shows repeatable improvement on untouched chronological holdouts.

The parameter sensitivity report additionally benchmarks a bivariate-Poisson score grid with fixed shared-goal rates (0.05, 0.10, 0.15) and a pre-kickoff empirical-covariance estimate. The shared component changes score dependence while preserving each side's expected-goal marginal. These variants remain experimental and are not used by the default model unless chronological validation supports them.

Expected-goals diagnostics are calculated on the later 30% of each competition's V2 forecasts: home/away MAE, RMSE and signed bias. Positive bias means the model over-predicts goals; negative bias means it under-predicts. These diagnostics are not used to tune or change the live model. League-specific parameters must only be considered after adequate sample sizes and repeatable holdout improvements.
