-- Focus sessions are owned by a profile and may be shared with an active pod.
create type public.focus_session_status as enum ('planned', 'active', 'completed', 'cancelled');

create table public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  pod_id uuid references public.pods(id) on delete set null,
  category_id uuid references public.study_categories(id) on delete set null,
  goal_id uuid references public.study_goals(id) on delete set null,
  title text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  planned_minutes smallint not null default 25,
  actual_seconds integer,
  status public.focus_session_status not null default 'planned',
  is_shared boolean not null default false,
  notes text,
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint focus_sessions_title_length check (title is null or char_length(title) <= 120),
  constraint focus_sessions_planned_minutes_range check (planned_minutes between 1 and 240),
  constraint focus_sessions_actual_seconds_nonnegative check (actual_seconds is null or actual_seconds >= 0),
  constraint focus_sessions_time_order check (ended_at is null or ended_at >= started_at),
  constraint focus_sessions_completed_has_end check (status <> 'completed' or ended_at is not null),
  constraint focus_sessions_shared_requires_pod check (not is_shared or pod_id is not null),
  constraint focus_sessions_notes_length check (notes is null or char_length(notes) <= 4000)
);

comment on column public.focus_sessions.summary is 'Deterministic summary payload produced by the session-summary Edge Function.';
