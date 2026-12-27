-- Indexes for match joins and deduplicated provider snapshot lookups.
create index if not exists matches_home_team_id_idx on public.matches(home_team_id);
create index if not exists matches_away_team_id_idx on public.matches(away_team_id);
create index if not exists predictions_data_snapshot_id_idx on public.predictions(data_snapshot_id);
create index if not exists data_snapshots_match_provider_time_idx on public.data_snapshots(match_id, provider, captured_at desc);
