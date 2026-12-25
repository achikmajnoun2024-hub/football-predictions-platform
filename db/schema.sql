-- Initial schema foundation. Apply through a managed PostgreSQL migration.
create extension if not exists pgcrypto;

create table if not exists competitions (
  id text primary key,
  name text not null,
  country text,
  tier smallint not null default 3,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists teams (
  id text primary key,
  name text not null,
  country text,
  created_at timestamptz not null default now()
);

create table if not exists matches (
  id text primary key,
  competition_id text references competitions(id),
  home_team_id text not null references teams(id),
  away_team_id text not null references teams(id),
  kickoff_at timestamptz not null,
  status text not null default 'scheduled',
  home_score smallint,
  away_score smallint,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint distinct_teams check (home_team_id <> away_team_id)
);
create index if not exists matches_kickoff_idx on matches(kickoff_at);
create index if not exists matches_competition_idx on matches(competition_id);

create table if not exists data_snapshots (
  id uuid primary key default gen_random_uuid(),
  match_id text not null references matches(id),
  provider text not null,
  captured_at timestamptz not null default now(),
  payload jsonb not null,
  payload_hash text not null
);
create index if not exists data_snapshots_match_time_idx on data_snapshots(match_id, captured_at desc);

create table if not exists predictions (
  id uuid primary key default gen_random_uuid(),
  match_id text not null references matches(id),
  market text not null,
  selection text not null,
  probability numeric(6,5) not null check (probability >= 0 and probability <= 1),
  confidence text not null check (confidence in ('low','medium','high')),
  explanation jsonb not null default '[]'::jsonb,
  issued_at timestamptz not null,
  model_version text not null,
  data_snapshot_id uuid not null references data_snapshots(id),
  outcome text check (outcome in ('won','lost','void')),
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  unique(match_id)
);
create index if not exists predictions_issued_at_idx on predictions(issued_at desc);
