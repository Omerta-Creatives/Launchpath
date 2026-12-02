-- LaunchPath Neon Postgres Workspace Upgrades (0002)
-- Idempotent enhancements for richer Interview Prep AI kits and Contact form persistence.

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'user_mfa_factors' and table_type = 'BASE TABLE'
  ) then
    alter table public.user_mfa_factors
      add column if not exists last_used_step bigint;
  end if;
end $$;

alter table if exists public.interviews
  add column if not exists interviewer text not null default '',
  add column if not exists round_type text not null default 'Behavioral',
  add column if not exists prep_questions jsonb not null default '[]'::jsonb;

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  topic text not null default 'General',
  message text not null,
  user_id text,
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_created_at_idx
  on public.contact_messages (created_at desc);
