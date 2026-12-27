-- Private, immutable forward-test records; never exposed through public predictions.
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
create index if not exists experimental_predictions_issued_idx
  on public.experimental_predictions(issued_at desc);
create index if not exists experimental_predictions_outcome_idx
  on public.experimental_predictions(outcome, issued_at desc);

alter table public.experimental_predictions enable row level security;
revoke all on table public.experimental_predictions from public, anon, authenticated;
grant all on table public.experimental_predictions to service_role;

create or replace function public.settle_experimental_predictions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_count integer;
begin
  update public.experimental_predictions as p
  set
    outcome = case
      when m.status = 'cancelled' then 'void'
      when m.status = 'finished' and m.home_score is not null and m.away_score is not null
        and (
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
      when m.status = 'finished' and m.home_score is not null and m.away_score is not null
        then 'lost'
      else null
    end,
    settled_at = now()
  from public.matches as m
  where p.match_id = m.id
    and p.outcome is null
    and (
      m.status = 'cancelled' or
      (m.status = 'finished' and m.home_score is not null and m.away_score is not null)
    );
  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

revoke all on function public.settle_experimental_predictions() from public, anon, authenticated;
grant execute on function public.settle_experimental_predictions() to service_role;
