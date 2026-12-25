export type PredictionMarket =
  | "1X2" | "DOUBLE_CHANCE" | "DRAW_NO_BET" | "OVER_UNDER"
  | "BTTS" | "FIRST_HALF" | "SECOND_HALF" | "CORRECT_SCORE"
  | "FIRST_TEAM_TO_SCORE" | "LAST_TEAM_TO_SCORE" | "CLEAN_SHEET"
  | "WIN_MARGIN";

export type Confidence = "low" | "medium" | "high";

export interface MatchPrediction {
  matchId: string;
  market: PredictionMarket;
  selection: string;
  probability: number;
  confidence: Confidence;
  issuedAt: string;
  modelVersion: string;
  dataSnapshotId: string;
  explanation: string[];
}

export function validatePrediction(value: MatchPrediction): void {
  if (!value.matchId.trim()) throw new Error("matchId is required");
  if (!Number.isFinite(value.probability) || value.probability < 0 || value.probability > 1) {
    throw new Error("probability must be between 0 and 1");
  }
  if (!value.issuedAt || !value.modelVersion || !value.dataSnapshotId) {
    throw new Error("Prediction audit fields are required");
  }
}
