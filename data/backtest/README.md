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

## V2.1 probability calibration

The research branch adds Platt-calibrated probabilities for totals (each line), BTTS and each team's clean-sheet probability. Calibration parameters were fitted on the first 70% of the chronological per-selection samples (5,040 samples) and evaluated on the later 30% (2,161 samples). The untouched holdout showed lower Brier score and LogLoss for the calibrated outputs across those selections. Accuracy is unchanged because calibration adjusts probabilities, not the selected outcome.

Example holdout changes:
- BTTS: Brier 0.24711 → 0.24429; LogLoss 0.68750 → 0.68166.
- Over 2.5: Brier 0.24728 → 0.24429; LogLoss 0.68802 → 0.68155.
- Home clean sheet: Brier 0.18210 → 0.18093; LogLoss 0.54517 → 0.54338.

A regularized multiclass vector-scaling diagnostic is also included for 1X2. It learns one shared log-probability slope and class-specific biases using only the chronological training partition, then reports Brier score and log loss on the untouched later partition. This is a calibration experiment, not an accuracy guarantee; it remains outside the prediction engine until it improves holdout metrics consistently.

1X2 temperature scaling was evaluated separately; it slightly improved LogLoss but worsened multiclass Brier, so it was not enabled. A regularized global vector scaler (one shared log-probability slope plus class-specific biases) was fitted on the first 70% and evaluated on the untouched final 30%. On the 2,161-match holdout it changed accuracy from 53.08% to 53.17%, multiclass Brier from 0.589416 to 0.589216, and LogLoss from 0.991011 to 0.990147. The gain is small and league-level results are mixed, so V2.2 exposes this as a separate calibrated 1X2 alternative while preserving raw home/draw/away probabilities. Double chance, draw-no-bet and correct-score probabilities remain raw.

## xG-enhanced research experiment

The model accepts optional historical xG and can blend xG-derived attack/defence strengths with goal-derived strengths. The default blend remains zero until holdout testing supports a change. The xG backtest evaluates 25%, 50% and 75% blends on the separate XG Mind archive, using strict chronological cutoffs; xG from the target fixture or any same-day/future fixture is excluded. Match statistics are retained for future experiments but are not currently used as predictive inputs.

## Per-competition validation diagnostics

The backtest now reports a separate chronological 1X2 evaluation for each competition, including raw accuracy, multiclass Brier score and log loss. Where a competition has at least 100 chronological training predictions and 50 later holdout predictions, it also fits a temperature parameter on that competition's earlier sample and reports the untouched later holdout both before and after scaling.

The parameter sensitivity report also compares two additional Dixon-Coles low-score correction settings (rho = 0 and rho = -0.12) against the baseline rho = -0.06. These are diagnostic alternatives only; the production research model default remains unchanged until a setting shows repeatable improvement on untouched chronological holdouts.

The parameter sensitivity report additionally benchmarks a bivariate-Poisson score grid with fixed shared-goal rates (0.05, 0.10, 0.15) and a pre-kickoff empirical-covariance estimate. The shared component changes score dependence while preserving each side's expected-goal marginal. These variants remain experimental and are not used by the default model unless chronological validation supports them.

Expected-goals diagnostics are calculated on the later 30% of each competition's V2 forecasts: home/away MAE, RMSE and signed bias. Positive bias means the model over-predicts goals; negative bias means it under-predicts. These diagnostics are not used to tune or change the live model. League-specific parameters must only be considered after adequate sample sizes and repeatable holdout improvements.
