-- Realtime-safe pod conversation messages. Messages remain bounded to active pod members.
create table public.pod_messages (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references public.pods(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pod_messages_body_length check (char_length(body) between 1 and 2000)
);

create index pod_messages_pod_created_idx
  on public.pod_messages (pod_id, created_at desc);

create index pod_messages_author_created_idx
  on public.pod_messages (author_id, created_at desc);

create trigger pod_messages_set_updated_at
before update on public.pod_messages
for each row execute function public.set_updated_at();

alter table public.pod_messages enable row level security;

create policy pod_messages_select_member
on public.pod_messages for select
to authenticated
using (public.is_pod_member(pod_id));

create policy pod_messages_insert_member
on public.pod_messages for insert
to authenticated
with check (author_id = auth.uid() and public.is_pod_member(pod_id));

create policy pod_messages_update_author_or_manager
on public.pod_messages for update
to authenticated
using (author_id = auth.uid() or public.is_pod_manager(pod_id))
with check (author_id = auth.uid() or public.is_pod_manager(pod_id));

create policy pod_messages_delete_author_or_manager
on public.pod_messages for delete
to authenticated
using (author_id = auth.uid() or public.is_pod_manager(pod_id));

-- The local Supabase project creates this publication when Realtime is enabled.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pods') then
      alter publication supabase_realtime add table public.pods;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pod_memberships') then
      alter publication supabase_realtime add table public.pod_memberships;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'focus_sessions') then
      alter publication supabase_realtime add table public.focus_sessions;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
      alter publication supabase_realtime add table public.notifications;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pod_messages') then
      alter publication supabase_realtime add table public.pod_messages;
    end if;
  end if;
end;
$$;

alter table public.pod_messages replica identity full;
