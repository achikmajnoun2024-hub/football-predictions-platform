-- Speed up the Poisson training query over completed competition results.
CREATE INDEX IF NOT EXISTS matches_finished_competition_kickoff_idx
  ON public.matches (competition_id, kickoff_at)
  WHERE status = 'finished';
