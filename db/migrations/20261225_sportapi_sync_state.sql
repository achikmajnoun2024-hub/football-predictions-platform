-- Persistent daily throttle for auxiliary data providers.
-- Apply once in the Supabase SQL Editor before deploying the SportAPI integration.

create table if not exists public.provider_sync_state (
  id text primary key,
  synced_at timestamptz not null,
  details jsonb not null default '{}'::jsonb
);

alter table public.provider_sync_state enable row level security;
revoke all on table public.provider_sync_state from anon, authenticated;
