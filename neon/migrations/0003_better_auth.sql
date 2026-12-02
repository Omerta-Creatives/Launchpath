-- LaunchPath Better Auth + Neon Postgres Migration (0003)
-- Creates Better Auth core + 2FA tables, seamlessly migrates existing accounts
-- and passwords from legacy `public.users`, repoints domain foreign keys to
-- `public."user"(id)`, and drops obsolete legacy auth tables.
-- Safe to run multiple times (idempotent).

create extension if not exists "pgcrypto";

-- 1) Better Auth Core & Two-Factor Tables
create table if not exists public."user" (
  id text primary key,
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null default false,
  image text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "twoFactorEnabled" boolean default false,
  role text not null default 'user'
    constraint user_role_check check (role in ('user', 'admin', 'superadmin')),
  plan text not null default 'starter'
    constraint user_plan_check check (plan in ('starter', 'pro', 'team')),
  "stripeCustomerId" text,
  "stripeSubscriptionId" text
);

create index if not exists better_auth_user_email_idx on public."user" (lower(email));

create table if not exists public."session" (
  id text primary key,
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references public."user"(id) on delete cascade
);

create index if not exists better_auth_session_user_idx on public."session" ("userId");

create table if not exists public."account" (
  id text primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references public."user"(id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create index if not exists better_auth_account_user_idx on public."account" ("userId");

create table if not exists public."verification" (
  id text primary key,
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create index if not exists better_auth_verification_identifier_idx on public."verification" (identifier);

create table if not exists public."twoFactor" (
  id text primary key,
  secret text not null,
  "backupCodes" text not null,
  "userId" text not null references public."user"(id) on delete cascade,
  verified boolean default true,
  "failedVerificationCount" integer default 0,
  "lockedUntil" timestamptz
);

create index if not exists better_auth_two_factor_user_idx on public."twoFactor" ("userId");
create index if not exists better_auth_two_factor_secret_idx on public."twoFactor" (secret);

-- 2) Migrate existing users & credential passwords from legacy `public.users` base table (if present)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'users' and table_type = 'BASE TABLE'
  ) then
    insert into public."user" (
      id,
      name,
      email,
      "emailVerified",
      "createdAt",
      "updatedAt",
      "twoFactorEnabled",
      role,
      plan,
      "stripeCustomerId",
      "stripeSubscriptionId"
    )
    select
      u.id::text,
      coalesce(
        nullif(trim(u.user_metadata->>'name'), ''),
        nullif(trim(u.user_metadata->>'full_name'), ''),
        split_part(u.email, '@', 1)
      ),
      lower(trim(u.email)),
      true,
      u.created_at,
      coalesce(u.updated_at, u.created_at),
      false,
      case when u.role in ('user', 'admin', 'superadmin') then u.role else 'user' end,
      case
        when u.role = 'superadmin' then 'team'
        when (u.app_metadata->>'plan') in ('pro', 'team') then u.app_metadata->>'plan'
        else 'starter'
      end,
      nullif(u.app_metadata->>'stripe_customer_id', ''),
      nullif(u.app_metadata->>'stripe_subscription_id', '')
    from public.users u
    on conflict (id) do nothing;

    insert into public."account" (
      id,
      "accountId",
      "providerId",
      "userId",
      password,
      "createdAt",
      "updatedAt"
    )
    select
      gen_random_uuid()::text,
      u.id::text,
      'credential',
      u.id::text,
      u.password_hash,
      u.created_at,
      coalesce(u.updated_at, u.created_at)
    from public.users u
    where not exists (
      select 1 from public."account" a
      where a."userId" = u.id::text and a."providerId" = 'credential'
    );
  end if;
end $$;

-- 3) Convert domain `user_id` columns to `text` and repoint foreign keys to `public."user"(id)`
do $$
declare
  tbl text;
  con record;
begin
  foreach tbl in array array[
    'user_settings',
    'resumes',
    'cover_letters',
    'applications',
    'interviews',
    'saved_opportunities',
    'essays',
    'recommenders',
    'contact_messages'
  ]
  loop
    if exists (
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = tbl
    ) then
      -- Drop existing foreign keys on user_id
      for con in
        select tc.constraint_name
        from information_schema.table_constraints tc
        join information_schema.key_column_usage kcu
          on tc.constraint_name = kcu.constraint_name
          and tc.table_schema = kcu.table_schema
        where tc.table_schema = 'public'
          and tc.table_name = tbl
          and tc.constraint_type = 'FOREIGN KEY'
          and kcu.column_name = 'user_id'
      loop
        execute format('alter table public.%I drop constraint if exists %I', tbl, con.constraint_name);
      end loop;

      -- Ensure user_id is text
      execute format('alter table public.%I alter column user_id type text using user_id::text', tbl);

      -- Add foreign key to Better Auth `public."user"(id)`
      if tbl = 'contact_messages' then
        execute format(
          'alter table public.%I add constraint %I foreign key (user_id) references public."user"(id) on delete set null',
          tbl,
          tbl || '_user_id_fkey'
        );
      else
        execute format(
          'alter table public.%I add constraint %I foreign key (user_id) references public."user"(id) on delete cascade',
          tbl,
          tbl || '_user_id_fkey'
        );
      end if;
    end if;
  end loop;
end $$;

-- 4) Drop obsolete legacy pre-Better-Auth base tables and expose zero-downtime compatibility views
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'user_mfa_factors' and table_type = 'BASE TABLE'
  ) then
    drop table public.user_mfa_factors cascade;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'password_reset_tokens' and table_type = 'BASE TABLE'
  ) then
    drop table public.password_reset_tokens cascade;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'users' and table_type = 'BASE TABLE'
  ) then
    drop table public.users cascade;
  end if;
end $$;

create or replace view public.users as
select
  u.id,
  u.email,
  coalesce(a.password, '') as password_hash,
  u.role,
  jsonb_build_object(
    'plan', u.plan,
    'stripe_customer_id', u."stripeCustomerId",
    'stripe_subscription_id', u."stripeSubscriptionId"
  ) as app_metadata,
  jsonb_build_object(
    'name', u.name,
    'full_name', u.name
  ) as user_metadata,
  u."createdAt" as created_at,
  u."updatedAt" as updated_at
from public."user" u
left join lateral (
  select acc.password
  from public."account" acc
  where acc."userId" = u.id and acc."providerId" = 'credential'
  limit 1
) a on true;

create or replace view public.user_mfa_factors as
select
  tf.id,
  tf."userId" as user_id,
  'Authenticator App'::text as friendly_name,
  tf.secret as secret_encrypted,
  coalesce(tf.verified, true) as verified,
  null::bigint as last_used_step,
  now() as created_at,
  now() as updated_at
from public."twoFactor" tf
where false;
