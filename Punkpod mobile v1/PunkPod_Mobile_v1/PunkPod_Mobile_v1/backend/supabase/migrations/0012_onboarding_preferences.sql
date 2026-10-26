-- User-editable onboarding preferences and custom study goals.
-- Interface language is separate from study-language preferences.
alter table public.profiles
  add column if not exists interface_language text not null default 'en' references public.languages(code) on delete restrict,
  add column if not exists preferred_session_minutes smallint not null default 25,
  add column if not exists availability_start time,
  add column if not exists availability_end time,
  add column if not exists study_level text,
  add column if not exists reminders_enabled boolean not null default true,
  add column if not exists focus_sounds_enabled boolean not null default false;

alter table public.profiles
  add constraint profiles_preferred_session_minutes_range
    check (preferred_session_minutes between 15 and 180),
  add constraint profiles_availability_pair
    check ((availability_start is null and availability_end is null) or (availability_start is not null and availability_end is not null)),
  add constraint profiles_study_level_length
    check (study_level is null or char_length(study_level) <= 80);

create table public.profile_custom_goals (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  details text not null default '',
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_custom_goals_title_length check (char_length(title) between 1 and 120),
  constraint profile_custom_goals_details_length check (char_length(details) <= 500)
);

create unique index profile_custom_goals_one_primary_idx
  on public.profile_custom_goals (profile_id)
  where is_primary;

create index profile_custom_goals_profile_idx
  on public.profile_custom_goals (profile_id, created_at desc);

create trigger profile_custom_goals_set_updated_at
before update on public.profile_custom_goals
for each row execute function public.set_updated_at();

alter table public.profile_custom_goals enable row level security;

create policy profile_custom_goals_select_visible
on public.profile_custom_goals for select
to authenticated
using (profile_id = auth.uid() or public.is_profile_visible(profile_id));

create policy profile_custom_goals_insert_own
on public.profile_custom_goals for insert
to authenticated
with check (profile_id = auth.uid());

create policy profile_custom_goals_update_own
on public.profile_custom_goals for update
to authenticated
using (profile_id = auth.uid())
with check (profile_id = auth.uid());

create policy profile_custom_goals_delete_own
on public.profile_custom_goals for delete
to authenticated
using (profile_id = auth.uid());

comment on column public.profiles.interface_language is 'UI language selected during onboarding; not a study-language preference.';
comment on column public.profiles.preferred_session_minutes is 'Preferred focus-round duration in minutes.';
comment on table public.profile_custom_goals is 'User-authored goals for courses or examinations not in the reference taxonomy.';
