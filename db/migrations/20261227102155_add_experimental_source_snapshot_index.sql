-- Index the private experiment's source-snapshot foreign key for efficient FK checks.
CREATE INDEX IF NOT EXISTS experimental_predictions_source_snapshot_id_idx
  ON public.experimental_predictions(source_snapshot_id);
