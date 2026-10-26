-- Recipient-owned in-app notifications.
create type public.notification_type as enum (
  'friend_request',
  'friendship_accepted',
  'pod_invite',
  'focus_reminder',
  'moderation_update',
  'system'
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  notification_type public.notification_type not null,
  entity_type text,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_entity_type_check check (entity_type is null or entity_type in ('friendship', 'pod', 'focus_session', 'report', 'system'))
);

comment on table public.notifications is 'Notifications are readable and markable only by their recipient.';
