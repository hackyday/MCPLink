create table if not exists public.zeroscript_presence_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  last_seen timestamptz not null default now(),
  primary key (user_id, session_id)
);

create index if not exists zeroscript_presence_last_seen_idx
  on public.zeroscript_presence_sessions (last_seen desc);

create table if not exists public.zeroscript_founders (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.zeroscript_presence_sessions enable row level security;
alter table public.zeroscript_founders enable row level security;

revoke all on table public.zeroscript_presence_sessions from public, anon, authenticated;
revoke all on table public.zeroscript_founders from public, anon, authenticated;
grant all on table public.zeroscript_presence_sessions to service_role;
grant all on table public.zeroscript_founders to service_role;

create or replace function public.zeroscript_count_online_accounts(p_since timestamptz)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  account_count integer;
begin
  delete from public.zeroscript_presence_sessions
    where last_seen < now() - interval '24 hours';
  select count(distinct user_id)::integer into account_count
    from public.zeroscript_presence_sessions
    where last_seen >= p_since;
  return coalesce(account_count, 0);
end;
$$;

revoke all on function public.zeroscript_count_online_accounts(timestamptz) from public, anon, authenticated;
grant execute on function public.zeroscript_count_online_accounts(timestamptz) to service_role;
