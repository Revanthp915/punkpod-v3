-- Query indexes, lifecycle triggers, and integrity checks.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_handle text;
  generated_handle text;
  display_name_value text;
begin
  requested_handle := lower(regexp_replace(coalesce(new.raw_user_meta_data ->> 'handle', 'student'), '[^a-z0-9_]+', '', 'g'));
  if requested_handle is null or requested_handle = '' then
    requested_handle := 'student';
  end if;

  generated_handle := left(requested_handle, 23) || '_' || substr(replace(new.id::text, '-', ''), 1, 8);
  display_name_value := left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), 'New student'), 80);

  insert into public.profiles (id, handle, display_name)
  values (new.id, generated_handle, display_name_value)
  on conflict (id) do nothing;

  return new;
end;
$$;

create or replace function public.prevent_profile_role_change()
returns trigger
language plpgsql
as $$
begin
  new.account_role = old.account_role;
  return new;
end;
$$;

create or replace function public.ensure_pod_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.pod_memberships (pod_id, profile_id, role, status)
  values (new.id, new.owner_id, 'owner', 'active')
  on conflict (pod_id, profile_id) do update
    set role = 'owner', status = 'active', left_at = null;
  return new;
end;
$$;

create or replace function public.enforce_pod_capacity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  member_limit smallint;
  active_count integer;
begin
  if new.status <> 'active' then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.status = 'active'
     and old.pod_id = new.pod_id
     and old.profile_id = new.profile_id then
    return new;
  end if;

  select max_members into member_limit
  from public.pods
  where id = new.pod_id and status = 'active';

  if member_limit is null then
    raise exception 'Pod % is not active or does not exist', new.pod_id
      using errcode = '23514';
  end if;

  select count(*) into active_count
  from public.pod_memberships
  where pod_id = new.pod_id and status = 'active';

  if active_count >= member_limit then
    raise exception 'Pod % is full', new.pod_id
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create or replace function public.prevent_pod_membership_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and new.role is distinct from old.role
     and not exists (
       select 1
       from public.pod_memberships manager_membership
       where manager_membership.pod_id = old.pod_id
         and manager_membership.profile_id = auth.uid()
         and manager_membership.status = 'active'
         and manager_membership.role in ('owner', 'moderator')
     )
     and not exists (
       select 1
       from public.profiles manager_profile
       where manager_profile.id = auth.uid()
         and manager_profile.account_role in ('moderator', 'admin')
     ) then
    new.role = old.role;
  end if;
  return new;
end;
$$;

create or replace function public.prevent_pod_membership_identity_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and (new.pod_id is distinct from old.pod_id or new.profile_id is distinct from old.profile_id)
     and not exists (
       select 1
       from public.pod_memberships manager_membership
       where manager_membership.pod_id = old.pod_id
         and manager_membership.profile_id = auth.uid()
         and manager_membership.status = 'active'
         and manager_membership.role in ('owner', 'moderator')
     )
     and not exists (
       select 1
       from public.profiles manager_profile
       where manager_profile.id = auth.uid()
         and manager_profile.account_role in ('moderator', 'admin')
     ) then
    raise exception 'Pod membership identity cannot change'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_session_pod_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.pod_id is not null
     and not exists (
       select 1
       from public.pod_memberships membership
       where membership.pod_id = new.pod_id
         and membership.profile_id = new.profile_id
         and membership.status = 'active'
     ) then
    raise exception 'A focus session pod requires an active membership'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.set_focus_session_state()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'completed' and new.ended_at is null then
    new.ended_at = now();
  end if;

  if new.ended_at is not null then
    new.actual_seconds = greatest(0, floor(extract(epoch from (new.ended_at - new.started_at)))::integer);
    if new.status in ('planned', 'active') then
      new.status = 'completed';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.prevent_friendship_party_change()
returns trigger
language plpgsql
as $$
begin
  if new.requester_id is distinct from old.requester_id
     or new.addressee_id is distinct from old.addressee_id then
    raise exception 'Friendship participants cannot change'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.validate_friendship_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and old.status = 'pending'
     and new.status = 'accepted'
     and auth.uid() <> old.addressee_id
     and not exists (
       select 1
       from public.profiles moderator_profile
       where moderator_profile.id = auth.uid()
         and moderator_profile.account_role in ('moderator', 'admin')
     ) then
    raise exception 'Only the addressee can accept a friendship request'
      using errcode = '42501';
  end if;

  if new.status is distinct from old.status
     and new.status in ('accepted', 'declined', 'blocked') then
    new.responded_at = coalesce(new.responded_at, now());
  end if;

  return new;
end;
$$;

create or replace function public.notify_friendship_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'pending' then
    insert into public.notifications (
      recipient_id, actor_id, notification_type, entity_type, entity_id, payload
    ) values (
      new.addressee_id,
      new.requester_id,
      'friend_request',
      'friendship',
      new.id,
      jsonb_build_object('friendship_id', new.id)
    );
  end if;
  return new;
end;
$$;

create or replace function public.notify_friendship_accepted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status is distinct from new.status and new.status = 'accepted' then
    insert into public.notifications (
      recipient_id, actor_id, notification_type, entity_type, entity_id, payload
    ) values (
      new.requester_id,
      new.addressee_id,
      'friendship_accepted',
      'friendship',
      new.id,
      jsonb_build_object('friendship_id', new.id)
    );
  end if;
  return new;
end;
$$;

create or replace function public.notify_pod_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'invited'
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    insert into public.notifications (
      recipient_id, actor_id, notification_type, entity_type, entity_id, payload
    ) values (
      new.profile_id,
      new.invited_by,
      'pod_invite',
      'pod',
      new.pod_id,
      jsonb_build_object('pod_id', new.pod_id)
    );
  end if;
  return new;
end;
$$;

-- Functional uniqueness prevents duplicate friendship pairs in either direction.
create unique index friendships_unordered_pair_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create unique index profile_language_preferences_one_primary_idx
  on public.profile_language_preferences (profile_id)
  where is_primary;

create index study_categories_active_sort_idx
  on public.study_categories (sort_order, name)
  where is_active;
create index study_goals_category_active_sort_idx
  on public.study_goals (category_id, sort_order, name)
  where is_active;
create index profile_study_goals_goal_idx
  on public.profile_study_goals (goal_id, profile_id);
create index profile_language_preferences_language_idx
  on public.profile_language_preferences (language_code, profile_id);
create index pods_discoverable_idx
  on public.pods (status, visibility, created_at desc)
  where status = 'active' and visibility = 'discoverable';
create index pod_memberships_profile_status_idx
  on public.pod_memberships (profile_id, status);
create index pod_memberships_pod_status_idx
  on public.pod_memberships (pod_id, status);
create index focus_sessions_profile_started_idx
  on public.focus_sessions (profile_id, started_at desc);
create index focus_sessions_pod_started_idx
  on public.focus_sessions (pod_id, started_at desc)
  where pod_id is not null;
create index friendships_addressee_status_idx
  on public.friendships (addressee_id, status, created_at desc);
create index friendships_requester_status_idx
  on public.friendships (requester_id, status, created_at desc);
create index notifications_recipient_unread_idx
  on public.notifications (recipient_id, created_at desc)
  where read_at is null;
create index reports_open_idx
  on public.reports (status, created_at asc)
  where status in ('open', 'in_review');
create index moderation_actions_report_idx
  on public.moderation_actions (report_id, created_at desc);
create index profile_blocks_blocked_idx
  on public.profile_blocks (blocked_id, blocker_id);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger profiles_preserve_role
before update on public.profiles
for each row execute function public.prevent_profile_role_change();

create trigger pods_set_updated_at
before update on public.pods
for each row execute function public.set_updated_at();

create trigger pods_add_owner_membership
after insert on public.pods
for each row execute function public.ensure_pod_owner_membership();

create trigger pod_memberships_capacity
before insert or update of pod_id, profile_id, status on public.pod_memberships
for each row execute function public.enforce_pod_capacity();

create trigger pod_memberships_identity_guard
before update of pod_id, profile_id on public.pod_memberships
for each row execute function public.prevent_pod_membership_identity_change();

create trigger pod_memberships_role_guard
before update of role on public.pod_memberships
for each row execute function public.prevent_pod_membership_role_escalation();

create trigger focus_sessions_membership_guard
before insert or update of profile_id, pod_id on public.focus_sessions
for each row execute function public.enforce_session_pod_membership();

create trigger focus_sessions_state
before insert or update of started_at, ended_at, status on public.focus_sessions
for each row execute function public.set_focus_session_state();

create trigger focus_sessions_set_updated_at
before update on public.focus_sessions
for each row execute function public.set_updated_at();

create trigger friendships_party_guard
before update on public.friendships
for each row execute function public.prevent_friendship_party_change();

create trigger friendships_status_guard
before update of status, responded_at on public.friendships
for each row execute function public.validate_friendship_status_change();

create trigger friendships_request_notification
after insert on public.friendships
for each row execute function public.notify_friendship_request();

create trigger friendships_accept_notification
after update of status on public.friendships
for each row execute function public.notify_friendship_accepted();

create trigger pod_memberships_invite_notification
after insert or update of status on public.pod_memberships
for each row execute function public.notify_pod_invite();

create trigger reports_set_updated_at
before update on public.reports
for each row execute function public.set_updated_at();

-- Create the profile mirror immediately after a Supabase Auth user is inserted.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
