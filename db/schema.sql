-- Football predictions platform: initial database schema.
-- Public clients can read the published football data only.
-- All writes and provider snapshots remain server-side.

create table if not exists public.competitions (
  id text primary key,
  name text not null,
  country text,
  tier smallint not null default 3,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.teams (
  id text primary key,
  name text not null,
  country text,
  crest_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.team_logo_backfill (
  team_id text primary key references public.teams(id),
  status text not null check (status in ('found', 'no_logo')),
  logo_file text,
  checked_at timestamptz not null default now()
);
alter table public.team_logo_backfill enable row level security;
revoke all on table public.team_logo_backfill from public, anon, authenticated;
grant all on table public.team_logo_backfill to service_role;

create table if not exists public.provider_sync_state (
  id text primary key,
  synced_at timestamptz not null,
  details jsonb not null default '{}'::jsonb
);
alter table public.provider_sync_state enable row level security;
revoke all on table public.provider_sync_state from public, anon, authenticated;
grant all on table public.provider_sync_state to service_role;

create table if not exists public.matches (
  id text primary key,
  competition_id text references public.competitions(id),
  home_team_id text not null references public.teams(id),
  away_team_id text not null references public.teams(id),
  kickoff_at timestamptz not null,
  status text not null default 'scheduled',
  home_score smallint,
  away_score smallint,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint distinct_teams check (home_team_id <> away_team_id)
);
create index if not exists matches_kickoff_idx on public.matches(kickoff_at);
create index if not exists matches_competition_idx on public.matches(competition_id);
create index if not exists matches_home_team_id_idx on public.matches(home_team_id);
create index if not exists matches_away_team_id_idx on public.matches(away_team_id);

create table if not exists public.data_snapshots (
  id uuid primary key default gen_random_uuid(),
  match_id text not null references public.matches(id),
  provider text not null,
  captured_at timestamptz not null default now(),
  payload jsonb not null,
  payload_hash text not null
);
create index if not exists data_snapshots_match_time_idx
  on public.data_snapshots(match_id, captured_at desc);
create index if not exists data_snapshots_match_provider_time_idx
  on public.data_snapshots(match_id, provider, captured_at desc);

create table if not exists public.predictions (
  id uuid primary key default gen_random_uuid(),
  match_id text not null references public.matches(id),
  market text not null,
  selection text not null,
  probability numeric(6,5) not null check (probability >= 0 and probability <= 1),
  confidence text not null check (confidence in ('low','medium','high')),
  explanation jsonb not null default '[]'::jsonb,
  issued_at timestamptz not null,
  model_version text not null,
  data_snapshot_id uuid not null references public.data_snapshots(id),
  outcome text check (outcome in ('won','lost','void')),
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  constraint one_prediction_per_match unique(match_id)
);
create index if not exists predictions_issued_at_idx
  on public.predictions(issued_at desc);
create index if not exists predictions_data_snapshot_id_idx
  on public.predictions(data_snapshot_id);


-- Private prospective model evaluation. Never granted to browser roles.
create table if not exists public.experimental_predictions (
  id uuid primary key default gen_random_uuid(),
  match_id text not null references public.matches(id),
  experiment_key text not null,
  market text not null,
  selection text not null,
  probability numeric(6,5) not null check (probability >= 0 and probability <= 1),
  confidence text not null check (confidence in ('low','medium','high')),
  expected_home_goals numeric(5,3) not null,
  expected_away_goals numeric(5,3) not null,
  training_matches integer not null check (training_matches >= 0),
  home_team_matches integer not null check (home_team_matches >= 0),
  away_team_matches integer not null check (away_team_matches >= 0),
  explanation jsonb not null default '[]'::jsonb,
  issued_at timestamptz not null,
  model_version text not null,
  source_snapshot_id uuid not null references public.data_snapshots(id),
  outcome text check (outcome in ('won','lost','void')),
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  constraint experimental_one_per_match unique(match_id, experiment_key)
);
create index if not exists experimental_predictions_issued_idx on public.experimental_predictions(issued_at desc);
create index if not exists experimental_predictions_outcome_idx on public.experimental_predictions(outcome, issued_at desc);
create index if not exists experimental_predictions_source_snapshot_id_idx
  on public.experimental_predictions(source_snapshot_id);
alter table public.experimental_predictions enable row level security;
revoke all on table public.experimental_predictions from public, anon, authenticated;
grant all on table public.experimental_predictions to service_role;


-- Settlement is executed only by the scheduled server using service_role.
create or replace function public.settle_experimental_predictions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare updated_count integer;
begin
  update public.experimental_predictions as p
  set outcome = case
    when m.status = 'cancelled' then 'void'
    when m.status = 'finished' and m.home_score is not null and m.away_score is not null and (
      (p.market = '1X2' and (
        (p.selection = 'HOME_WIN' and m.home_score > m.away_score) or
        (p.selection = 'DRAW' and m.home_score = m.away_score) or
        (p.selection = 'AWAY_WIN' and m.home_score < m.away_score)
      )) or
      (p.market = 'DOUBLE_CHANCE' and (
        (p.selection = 'HOME_OR_DRAW' and m.home_score >= m.away_score) or
        (p.selection = 'DRAW_OR_AWAY' and m.away_score >= m.home_score) or
        (p.selection = 'EITHER_TEAM_WIN' and m.home_score <> m.away_score)
      )) or
      (p.market = 'OVER_UNDER' and (
        (p.selection like 'OVER_%' and m.home_score + m.away_score >
          split_part(p.selection, '_', 2)::numeric + split_part(p.selection, '_', 3)::numeric / 10) or
        (p.selection like 'UNDER_%' and m.home_score + m.away_score <
          split_part(p.selection, '_', 2)::numeric + split_part(p.selection, '_', 3)::numeric / 10)
      )) or
      (p.market = 'BTTS' and (
        (p.selection = 'YES' and m.home_score > 0 and m.away_score > 0) or
        (p.selection = 'NO' and (m.home_score = 0 or m.away_score = 0))
      )) or
      (p.market = 'CLEAN_SHEET' and (
        (p.selection = 'HOME_TEAM' and m.away_score = 0) or
        (p.selection = 'AWAY_TEAM' and m.home_score = 0)
      ))
    ) then 'won'
    when m.status = 'finished' and m.home_score is not null and m.away_score is not null then 'lost'
    else null
  end,
  settled_at = now()
  from public.matches as m
  where p.match_id = m.id and p.outcome is null and (
    m.status = 'cancelled' or
    (m.status = 'finished' and m.home_score is not null and m.away_score is not null)
  );
  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;
revoke all on function public.settle_experimental_predictions() from public, anon, authenticated;
grant execute on function public.settle_experimental_predictions() to service_role;

-- Enable RLS on every exposed table.
alter table public.competitions enable row level security;
alter table public.teams enable row level security;
alter table public.matches enable row level security;
alter table public.data_snapshots enable row level security;
alter table public.predictions enable row level security;

-- No browser writes. The server uses its private service credential.
revoke all on table
  public.competitions, public.teams, public.matches,
  public.data_snapshots, public.predictions
from public, anon, authenticated;
grant all on table
  public.competitions, public.teams, public.matches,
  public.data_snapshots, public.predictions
to service_role;

grant select on table
  public.competitions, public.teams, public.matches, public.predictions
to anon, authenticated;

create policy "Public can read active competitions"
  on public.competitions for select to anon, authenticated
  using (active = true);
create policy "Public can read teams"
  on public.teams for select to anon, authenticated
  using (true);
create policy "Public can read matches"
  on public.matches for select to anon, authenticated
  using (true);
create policy "Public can read predictions"
  on public.predictions for select to anon, authenticated
  using (true);

-- data_snapshots intentionally has no client grants or policies.
