-- Curated study taxonomy and per-profile goal selections.
create table public.study_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  icon_name text,
  sort_order smallint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint study_categories_slug_format check (slug = lower(slug) and slug ~ '^[a-z0-9][a-z0-9-]*$'),
  constraint study_categories_name_length check (char_length(name) between 1 and 80)
);

create table public.study_goals (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.study_categories(id) on delete restrict,
  slug text not null,
  name text not null,
  description text not null default '',
  sort_order smallint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint study_goals_category_slug_unique unique (category_id, slug),
  constraint study_goals_slug_format check (slug = lower(slug) and slug ~ '^[a-z0-9][a-z0-9-]*$'),
  constraint study_goals_name_length check (char_length(name) between 1 and 100)
);

create table public.profile_study_goals (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  goal_id uuid not null references public.study_goals(id) on delete restrict,
  priority smallint not null default 3,
  created_at timestamptz not null default now(),
  primary key (profile_id, goal_id),
  constraint profile_study_goals_priority_range check (priority between 1 and 5)
);

comment on table public.profile_study_goals is 'Goals selected by a profile; lower priority values are more important.';
