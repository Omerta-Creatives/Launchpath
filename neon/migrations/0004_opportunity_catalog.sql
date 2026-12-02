-- LaunchPath Neon Opportunity Catalog Table (0004)
-- Stores curated scholarships, grants, jobs, and graduate admissions (including
-- the 2027 Master's Scholarship Directory) directly in Neon Postgres.

create table if not exists public.opportunity_catalog (
  id text primary key,
  opportunity_type text not null
    constraint opportunity_catalog_type_check
    check (opportunity_type in ('scholarship', 'grant', 'job', 'admission')),
  title text not null,
  subtitle text not null default '',
  country text not null default '',
  deadline text,
  amount text,
  coverage text,
  level text,
  duration text,
  eligibility text,
  requirements text,
  description text not null default '',
  link text not null default '',
  fields jsonb not null default '[]'::jsonb,
  extra_links jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists opportunity_catalog_type_idx
  on public.opportunity_catalog (opportunity_type);
create index if not exists opportunity_catalog_country_idx
  on public.opportunity_catalog (opportunity_type, country);
