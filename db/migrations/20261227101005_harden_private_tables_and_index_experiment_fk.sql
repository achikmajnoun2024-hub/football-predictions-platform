-- Restrict operational tables to the Worker service role and index the
-- experimental prediction snapshot foreign key for efficient maintenance.
create table if not exists public.team_logo_backfill (
  team_id text primary key references public.teams(id),
  status text not null check (status in ('found', 'no_logo')),
  logo_file text,
  checked_at timestamptz not null default now()
);

alter table public.team_logo_backfill enable row level security;
revoke all on table public.team_logo_backfill from public, anon, authenticated;
grant all on table public.team_logo_backfill to service_role;

revoke all on table public.data_snapshots from public, anon, authenticated;
revoke all on table public.experimental_predictions from public, anon, authenticated;
revoke all on table public.provider_sync_state from public, anon, authenticated;
grant all on table public.data_snapshots, public.experimental_predictions, public.provider_sync_state to service_role;

create index if not exists experimental_predictions_source_snapshot_id_idx
  on public.experimental_predictions(source_snapshot_id);
