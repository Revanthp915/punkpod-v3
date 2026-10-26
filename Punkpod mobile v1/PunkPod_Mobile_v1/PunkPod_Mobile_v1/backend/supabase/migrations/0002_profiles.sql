-- Identity mirror for auth.users. Account roles are trusted server-managed values.
create type public.account_role as enum ('member', 'moderator', 'admin');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique,
  display_name text not null,
  bio text,
  avatar_url text,
  timezone text not null default 'UTC',
  is_public boolean not null default true,
  onboarding_completed boolean not null default false,
  account_role public.account_role not null default 'member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_handle_format check (handle ~ '^[a-z0-9][a-z0-9_]{2,31}$'),
  constraint profiles_display_name_length check (char_length(display_name) between 1 and 80),
  constraint profiles_bio_length check (bio is null or char_length(bio) <= 500)
);

comment on table public.profiles is 'Public-facing profile data for an auth.users record.';
comment on column public.profiles.account_role is 'Trusted role; normal profile updates cannot change this value.';
