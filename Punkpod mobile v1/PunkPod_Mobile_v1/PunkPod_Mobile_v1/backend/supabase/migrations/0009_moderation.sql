-- Safety controls: reports, moderator action history, and bilateral profile blocks.
create type public.report_reason as enum (
  'spam',
  'harassment',
  'hate',
  'sexual_content',
  'unsafe',
  'self_harm',
  'other'
);

create type public.moderation_case_status as enum ('open', 'in_review', 'resolved', 'dismissed');
create type public.moderation_action_type as enum ('warn', 'hide', 'remove', 'suspend', 'dismiss');

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_profile_id uuid,
  target_pod_id uuid,
  target_session_id uuid,
  reason public.report_reason not null,
  details text,
  status public.moderation_case_status not null default 'open',
  moderator_notes text,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reports_one_target check (num_nonnulls(target_profile_id, target_pod_id, target_session_id) = 1),
  constraint reports_details_length check (details is null or char_length(details) <= 2000),
  constraint reports_moderator_notes_length check (moderator_notes is null or char_length(moderator_notes) <= 4000)
);

create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  moderator_id uuid not null references public.profiles(id) on delete restrict,
  action_type public.moderation_action_type not null,
  notes text,
  created_at timestamptz not null default now(),
  constraint moderation_actions_notes_length check (notes is null or char_length(notes) <= 2000)
);

create table public.profile_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint profile_blocks_not_self check (blocker_id <> blocked_id)
);

comment on table public.reports is 'User-submitted safety reports with exactly one target.';
comment on table public.moderation_actions is 'Append-only moderation history visible to moderators/admins.';
comment on table public.profile_blocks is 'A block hides the relationship from profile visibility and matching.';
