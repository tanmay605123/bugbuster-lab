-- BugBuster Lab — Supabase Postgres Schema & RLS Policies
-- Run this in Supabase Dashboard -> SQL Editor (or via `supabase db push` / `psql`).

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.saved_sites (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  domain text not null,
  latest_score integer not null check (latest_score >= 0 and latest_score <= 100),
  uptime_status text not null default 'up',
  score_history integer[] not null default '{}',
  last_tested_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, domain)
);

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  share_token text unique not null,
  domain text not null,
  overall_score integer not null check (overall_score >= 0 and overall_score <= 100),
  category_scores jsonb not null,
  issues jsonb not null,
  metrics jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.daily_usage (
  subject_key text not null,
  usage_date date not null default (now() at time zone 'utc')::date,
  checks_used integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (subject_key, usage_date)
);

-- Indexes for fast user dashboard & report share lookups
create index if not exists idx_saved_sites_user_tested
  on public.saved_sites (user_id, last_tested_at desc);

create index if not exists idx_reports_user_created
  on public.reports (user_id, created_at desc);

-- Enable Row Level Security on every exposed table
alter table public.profiles enable row level security;
alter table public.saved_sites enable row level security;
alter table public.reports enable row level security;
alter table public.daily_usage enable row level security;

-- Profiles RLS
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Saved Sites RLS
drop policy if exists "saved_sites_select_own" on public.saved_sites;
create policy "saved_sites_select_own"
  on public.saved_sites for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "saved_sites_insert_own" on public.saved_sites;
create policy "saved_sites_insert_own"
  on public.saved_sites for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "saved_sites_update_own" on public.saved_sites;
create policy "saved_sites_update_own"
  on public.saved_sites for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "saved_sites_delete_own" on public.saved_sites;
create policy "saved_sites_delete_own"
  on public.saved_sites for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Reports RLS (users read/create/update their own reports; share-token access handled by backend)
drop policy if exists "reports_select_own" on public.reports;
create policy "reports_select_own"
  on public.reports for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "reports_insert_own" on public.reports;
create policy "reports_insert_own"
  on public.reports for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "reports_update_own" on public.reports;
create policy "reports_update_own"
  on public.reports for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- daily_usage has RLS enabled with no anon/authenticated policies (service/secret key only)

-- Atomic quota increment RPC restricted strictly to service_role (backend admin client)
create or replace function public.consume_daily_check(p_subject_key text)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_used integer;
begin
  insert into public.daily_usage (subject_key, usage_date, checks_used, updated_at)
  values (p_subject_key, v_today, 1, now())
  on conflict (subject_key, usage_date)
  do update set
    checks_used = public.daily_usage.checks_used + 1,
    updated_at = now()
  returning checks_used into v_used;

  return v_used;
end;
$$;

revoke all on function public.consume_daily_check(text) from public, anon, authenticated;
grant execute on function public.consume_daily_check(text) to service_role;

-- Explicit schema, table, and sequence grants (required when auto-grant is disabled)
grant usage on schema public to anon, authenticated, service_role;
grant all on table public.profiles, public.saved_sites, public.reports, public.daily_usage to service_role;
grant usage, select on all sequences in schema public to service_role, authenticated;

grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.saved_sites to authenticated;
grant select, insert, update on table public.reports to authenticated;

