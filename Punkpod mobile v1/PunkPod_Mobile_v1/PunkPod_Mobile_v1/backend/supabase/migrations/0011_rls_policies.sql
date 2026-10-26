-- RLS helper functions and policies. Every application table is protected.

create or replace function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and account_role in ('moderator', 'admin')
  );
$$;

create or replace function public.is_pod_member(target_pod_id uuid, target_profile_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.pod_memberships
    where pod_id = target_pod_id
      and profile_id = target_profile_id
      and status = 'active'
  );
$$;

create or replace function public.is_pod_manager(target_pod_id uuid, target_profile_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.pod_memberships
    where pod_id = target_pod_id
      and profile_id = target_profile_id
      and status = 'active'
      and role in ('owner', 'moderator')
  );
$$;

create or replace function public.is_friend_with(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.friendships
    where status = 'accepted'
      and ((requester_id = auth.uid() and addressee_id = target_profile_id)
        or (addressee_id = auth.uid() and requester_id = target_profile_id))
  );
$$;

create or replace function public.is_profile_visible(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles profile_row
    where profile_row.id = target_profile_id
      and (profile_row.id = auth.uid() or profile_row.is_public or public.is_friend_with(profile_row.id))
  )
  and not exists (
    select 1
    from public.profile_blocks block_row
    where (block_row.blocker_id = auth.uid() and block_row.blocked_id = target_profile_id)
       or (block_row.blocker_id = target_profile_id and block_row.blocked_id = auth.uid())
  );
$$;

alter table public.profiles enable row level security;
alter table public.study_categories enable row level security;
alter table public.study_goals enable row level security;
alter table public.profile_study_goals enable row level security;
alter table public.languages enable row level security;
alter table public.profile_language_preferences enable row level security;
alter table public.pods enable row level security;
alter table public.pod_memberships enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.friendships enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_actions enable row level security;
alter table public.profile_blocks enable row level security;

create policy profiles_select_authenticated
on public.profiles for select
to authenticated
using (id = auth.uid() or public.is_profile_visible(id));

create policy profiles_insert_own
on public.profiles for insert
to authenticated
with check (id = auth.uid() and account_role = 'member');

create policy profiles_update_own
on public.profiles for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy profiles_delete_own
on public.profiles for delete
to authenticated
using (id = auth.uid());

create policy study_categories_read_authenticated
on public.study_categories for select
to authenticated
using (is_active);

create policy study_goals_read_authenticated
on public.study_goals for select
to authenticated
using (is_active);

create policy profile_study_goals_select_visible
on public.profile_study_goals for select
to authenticated
using (public.is_profile_visible(profile_id));

create policy profile_study_goals_insert_own
on public.profile_study_goals for insert
to authenticated
with check (profile_id = auth.uid());

create policy profile_study_goals_update_own
on public.profile_study_goals for update
to authenticated
using (profile_id = auth.uid())
with check (profile_id = auth.uid());

create policy profile_study_goals_delete_own
on public.profile_study_goals for delete
to authenticated
using (profile_id = auth.uid());

create policy languages_read_authenticated
on public.languages for select
to authenticated
using (is_active);

create policy profile_language_preferences_select_visible
on public.profile_language_preferences for select
to authenticated
using (public.is_profile_visible(profile_id));

create policy profile_language_preferences_insert_own
on public.profile_language_preferences for insert
to authenticated
with check (profile_id = auth.uid());

create policy profile_language_preferences_update_own
on public.profile_language_preferences for update
to authenticated
using (profile_id = auth.uid())
with check (profile_id = auth.uid());

create policy profile_language_preferences_delete_own
on public.profile_language_preferences for delete
to authenticated
using (profile_id = auth.uid());

create policy pods_select_authenticated
on public.pods for select
to authenticated
using (
  owner_id = auth.uid()
  or public.is_pod_member(id)
  or (status = 'active' and visibility = 'discoverable')
);

create policy pods_insert_own
on public.pods for insert
to authenticated
with check (owner_id = auth.uid());

create policy pods_update_owner
on public.pods for update
to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

create policy pods_delete_owner
on public.pods for delete
to authenticated
using (owner_id = auth.uid());

create policy pod_memberships_select_related
on public.pod_memberships for select
to authenticated
using (
  profile_id = auth.uid()
  or public.is_pod_member(pod_id)
  or public.is_pod_manager(pod_id)
);

create policy pod_memberships_insert_self_or_manager
on public.pod_memberships for insert
to authenticated
with check (
  (
    profile_id = auth.uid()
    and status in ('active', 'invited')
    and exists (
      select 1
      from public.pods pod_row
      where pod_row.id = pod_id
        and pod_row.status = 'active'
        and (pod_row.visibility = 'discoverable' or pod_row.owner_id = auth.uid())
    )
  )
  or public.is_pod_manager(pod_id)
);

create policy pod_memberships_update_self_or_manager
on public.pod_memberships for update
to authenticated
using (profile_id = auth.uid() or public.is_pod_manager(pod_id))
with check (
  public.is_pod_manager(pod_id)
  or (
    profile_id = auth.uid()
    and status in ('invited', 'active', 'left', 'removed')
    and exists (
      select 1
      from public.pods pod_row
      where pod_row.id = pod_id
        and pod_row.status = 'active'
        and (
          pod_row.visibility = 'discoverable'
          or pod_row.owner_id = auth.uid()
          or public.is_pod_member(pod_row.id)
        )
    )
  )
);

create policy pod_memberships_delete_self_or_manager
on public.pod_memberships for delete
to authenticated
using (profile_id = auth.uid() or public.is_pod_manager(pod_id));

create policy focus_sessions_select_owner_or_shared_member
on public.focus_sessions for select
to authenticated
using (
  profile_id = auth.uid()
  or (is_shared and pod_id is not null and public.is_pod_member(pod_id))
);

create policy focus_sessions_insert_own
on public.focus_sessions for insert
to authenticated
with check (profile_id = auth.uid());

create policy focus_sessions_update_own
on public.focus_sessions for update
to authenticated
using (profile_id = auth.uid())
with check (profile_id = auth.uid());

create policy focus_sessions_delete_own
on public.focus_sessions for delete
to authenticated
using (profile_id = auth.uid());

create policy friendships_select_participant
on public.friendships for select
to authenticated
using (requester_id = auth.uid() or addressee_id = auth.uid());

create policy friendships_insert_requester
on public.friendships for insert
to authenticated
with check (requester_id = auth.uid() and requester_id <> addressee_id);

create policy friendships_update_participant
on public.friendships for update
to authenticated
using (requester_id = auth.uid() or addressee_id = auth.uid())
with check (requester_id = auth.uid() or addressee_id = auth.uid());

create policy friendships_delete_participant
on public.friendships for delete
to authenticated
using (requester_id = auth.uid() or addressee_id = auth.uid());

create policy notifications_select_recipient
on public.notifications for select
to authenticated
using (recipient_id = auth.uid());

create policy notifications_update_recipient
on public.notifications for update
to authenticated
using (recipient_id = auth.uid())
with check (recipient_id = auth.uid());

create policy notifications_delete_recipient
on public.notifications for delete
to authenticated
using (recipient_id = auth.uid());

create policy reports_select_reporter_or_moderator
on public.reports for select
to authenticated
using (reporter_id = auth.uid() or public.is_moderator());

create policy reports_insert_reporter
on public.reports for insert
to authenticated
with check (reporter_id = auth.uid());

create policy reports_update_moderator
on public.reports for update
to authenticated
using (public.is_moderator())
with check (public.is_moderator());

create policy moderation_actions_select_moderator
on public.moderation_actions for select
to authenticated
using (public.is_moderator());

create policy moderation_actions_insert_moderator
on public.moderation_actions for insert
to authenticated
with check (public.is_moderator() and moderator_id = auth.uid());

create policy profile_blocks_select_own
on public.profile_blocks for select
to authenticated
using (blocker_id = auth.uid());

create policy profile_blocks_insert_own
on public.profile_blocks for insert
to authenticated
with check (blocker_id = auth.uid() and blocked_id <> auth.uid());

create policy profile_blocks_delete_own
on public.profile_blocks for delete
to authenticated
using (blocker_id = auth.uid());

-- These helpers are for policy evaluation, not public RPC endpoints.
revoke execute on function public.is_moderator() from public;
revoke execute on function public.is_pod_member(uuid, uuid) from public;
revoke execute on function public.is_pod_manager(uuid, uuid) from public;
revoke execute on function public.is_friend_with(uuid) from public;
revoke execute on function public.is_profile_visible(uuid) from public;

grant execute on function public.is_moderator() to authenticated;
grant execute on function public.is_pod_member(uuid, uuid) to authenticated;
grant execute on function public.is_pod_manager(uuid, uuid) to authenticated;
grant execute on function public.is_friend_with(uuid) to authenticated;
grant execute on function public.is_profile_visible(uuid) to authenticated;
