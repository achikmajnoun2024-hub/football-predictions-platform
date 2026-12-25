# Prediction model v1 — transparent Poisson baseline

## Status

This is an experimental model implementation. It is not yet connected to the public prediction feed and does not write rows to `public.predictions`.

## Inputs

- Completed matches in the same competition.
- Home and away team identities.
- Kickoff timestamps and full-time scores.

The model does not currently receive historical xG, lineups, injuries, odds, possession, or detailed match events. It must not claim to use those inputs.

## Method

1. Keep only completed matches in the same competition.
2. Exclude every match whose kickoff is at or after the fixture being predicted.
3. Limit history to the previous 730 days.
4. Apply exponential time decay with a 240-day half-life.
5. Estimate competition home/away scoring averages.
6. Estimate home attack, home defence, away attack, and away defence with a six-match league-average prior to reduce small-sample extremes.
7. Calculate expected home and away goals with independent Poisson distributions.
8. Generate candidate probabilities for 1X2, double chance, totals 1.5/2.5/3.5, BTTS, and clean sheet.
9. Select at most one candidate, and abstain if no candidate reaches 62%.

## Data sufficiency rules

- At least 80 earlier completed matches in the same competition.
- At least 8 earlier completed matches for each participating team.
- A maximum lookback window of 730 days.
- No prediction is returned when these conditions are not met.

## Backtesting

`src/domain/backtest.ts` provides a chronological walk-forward evaluator. Every historical fixture is evaluated using only matches with an earlier kickoff. It reports coverage, hit rate, Brier score, and log loss overall and by selected market.

The backtest is a diagnostic, not proof of future performance. It must be run and reviewed before enabling public predictions. Because the model chooses among different markets, aggregate hit rate alone is not enough; inspect Brier score, log loss, sample size, market mix, and calibration by probability band.

## Important limitations

- The model is a baseline, not machine learning or an ensemble.
- Its raw probabilities are not calibrated yet. Confidence labels are provisional.
- It does not estimate betting value because no odds are supplied.
- The current historical dataset covers only the Premier League and Championship in the imported seasons.
- The model is connected only to a private prospective experiment, not the public predictions table or public UI.
- The forward test writes one immutable pre-kickoff record per eligible match to `experimental_predictions`, links the fixture's football-data snapshot, and settles results after completion.
- Do not publish predictions until the chronological backtest and prospective test have been reviewed, followed by calibration and operational safeguards.
