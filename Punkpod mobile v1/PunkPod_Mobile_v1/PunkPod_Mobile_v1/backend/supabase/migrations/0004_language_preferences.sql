-- Supported languages and profile language-learning preferences.
create table public.languages (
  code text primary key,
  name text not null,
  native_name text,
  sort_order smallint not null default 0,
  is_active boolean not null default true,
  constraint languages_code_format check (code = lower(code) and char_length(code) between 2 and 8),
  constraint languages_name_length check (char_length(name) between 1 and 80)
);

create table public.profile_language_preferences (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  language_code text not null references public.languages(code) on delete restrict,
  proficiency text not null default 'beginner',
  is_learning boolean not null default true,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (profile_id, language_code),
  constraint profile_language_preferences_proficiency_check check (proficiency in ('beginner', 'intermediate', 'advanced', 'native'))
);

comment on table public.profile_language_preferences is 'Language intent and proficiency used for discovery and matching.';
