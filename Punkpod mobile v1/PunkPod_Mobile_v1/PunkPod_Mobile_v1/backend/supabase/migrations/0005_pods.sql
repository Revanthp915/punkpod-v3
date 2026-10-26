-- Bounded study groups and their membership lifecycle.
create type public.pod_visibility as enum ('private', 'discoverable');
create type public.pod_status as enum ('active', 'archived');
create type public.pod_member_role as enum ('owner', 'moderator', 'member');
create type public.pod_membership_status as enum ('invited', 'active', 'left', 'removed');

create table public.pods (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  focus_category_id uuid references public.study_categories(id) on delete set null,
  name text not null,
  description text not null default '',
  visibility public.pod_visibility not null default 'discoverable',
  status public.pod_status not null default 'active',
  max_members smallint not null default 6,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pods_name_length check (char_length(name) between 1 and 80),
  constraint pods_description_length check (char_length(description) <= 500),
  constraint pods_max_members_range check (max_members between 2 and 12)
);

create table public.pod_memberships (
  pod_id uuid not null references public.pods(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role public.pod_member_role not null default 'member',
  status public.pod_membership_status not null default 'active',
  invited_by uuid references public.profiles(id) on delete set null,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  last_seen_at timestamptz,
  primary key (pod_id, profile_id)
);

comment on table public.pods is 'A focused study group with a bounded active membership.';
comment on table public.pod_memberships is 'Membership and invitation state for a pod.';
