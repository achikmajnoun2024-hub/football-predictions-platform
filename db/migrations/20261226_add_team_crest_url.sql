alter table public.teams
  add column if not exists crest_url text;

comment on column public.teams.crest_url is
  'Official team crest URL supplied by the primary football-data.org provider.';
