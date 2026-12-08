create table if not exists public.support_conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  customer_role text not null check (customer_role in ('client', 'freelancer')),
  customer_name text not null default '',
  customer_email text not null default '',
  assigned_admin_id uuid references public.profiles(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'pending', 'resolved')),
  last_message_preview text not null default '',
  last_message_role text check (last_message_role in ('customer', 'admin')),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists support_conversations_one_active_per_channel_idx
  on public.support_conversations (customer_id, customer_role)
  where status <> 'resolved';
create index if not exists support_conversations_inbox_latest_idx
  on public.support_conversations (status, last_message_at desc);
create index if not exists support_conversations_assigned_latest_idx
  on public.support_conversations (assigned_admin_id, status, last_message_at desc);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.support_conversations(id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  sender_role text not null check (sender_role in ('customer', 'admin')),
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index if not exists support_messages_conversation_created_idx
  on public.support_messages (conversation_id, created_at);

alter table public.support_conversations enable row level security;
alter table public.support_messages enable row level security;

revoke all on public.support_conversations from anon, authenticated;
grant select on public.support_conversations to authenticated;
revoke all on public.support_messages from anon, authenticated;
grant select, insert on public.support_messages to authenticated;

create or replace function public.can_manage_support()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as profile
    where profile.id = auth.uid()
      and profile.role = 'admin'
      and profile.admin_access_level in ('super_admin', 'project_manager', 'reviewer')
  );
$$;

revoke all on function public.can_manage_support() from public, anon;
grant execute on function public.can_manage_support() to authenticated;

drop policy if exists "customers and support admins read support conversations"
  on public.support_conversations;
create policy "customers and support admins read support conversations"
  on public.support_conversations
  for select to authenticated
  using (customer_id = auth.uid() or public.can_manage_support());

drop policy if exists "customers and support admins read support messages"
  on public.support_messages;
create policy "customers and support admins read support messages"
  on public.support_messages
  for select to authenticated
  using (
    exists (
      select 1
      from public.support_conversations as conversation
      where conversation.id = support_messages.conversation_id
        and (conversation.customer_id = auth.uid() or public.can_manage_support())
    )
  );

drop policy if exists "customers send messages to their active support conversations"
  on public.support_messages;
create policy "customers send messages to their active support conversations"
  on public.support_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and sender_role = 'customer'
    and exists (
      select 1
      from public.support_conversations as conversation
      where conversation.id = support_messages.conversation_id
        and conversation.customer_id = auth.uid()
        and conversation.status <> 'resolved'
    )
  );

drop policy if exists "support admins send messages to active conversations"
  on public.support_messages;

create or replace function public.start_support_conversation(p_customer_role text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid := auth.uid();
  v_profile_role text;
  v_customer_name text;
  v_customer_email text;
  v_conversation_id uuid;
begin
  if v_customer_id is null then
    raise exception using errcode = '28000', message = 'Sign in before starting a support chat.';
  end if;

  if p_customer_role is null or p_customer_role not in ('client', 'freelancer') then
    raise exception using errcode = '22023', message = 'Choose a valid support channel.';
  end if;

  select profile.role::text, coalesce(nullif(btrim(profile.name), ''), ''),
         coalesce(nullif(btrim(profile.email), ''), '')
    into v_profile_role, v_customer_name, v_customer_email
  from public.profiles as profile
  where profile.id = v_customer_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'Your Trainluna profile is not ready for support chat.';
  end if;

  if (p_customer_role = 'client' and v_profile_role <> 'client')
    or (p_customer_role = 'freelancer' and v_profile_role <> 'tester') then
    raise exception using errcode = '42501', message = 'Choose the support channel for your signed-in account.';
  end if;

  insert into public.support_conversations (
    customer_id, customer_role, customer_name, customer_email
  )
  values (
    v_customer_id, p_customer_role, v_customer_name, v_customer_email
  )
  on conflict (customer_id, customer_role) where status <> 'resolved'
  do update set
    customer_name = excluded.customer_name,
    customer_email = excluded.customer_email,
    updated_at = pg_catalog.clock_timestamp()
  returning id into v_conversation_id;

  return v_conversation_id;
end;
$$;

revoke all on function public.start_support_conversation(text) from public, anon, authenticated;
grant execute on function public.start_support_conversation(text) to authenticated;

create or replace function public.list_support_admins()
returns table (id uuid, name text, admin_access_level text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_support() then
    raise exception using errcode = '42501', message = 'Only support administrators may list the support team.';
  end if;

  return query
  select profile.id, coalesce(nullif(btrim(profile.name), ''), 'Trainluna admin'),
         profile.admin_access_level
  from public.profiles as profile
  where profile.role = 'admin'
    and profile.admin_access_level in ('super_admin', 'project_manager', 'reviewer')
  order by profile.name, profile.id;
end;
$$;

revoke all on function public.list_support_admins() from public, anon, authenticated;
grant execute on function public.list_support_admins() to authenticated;

create or replace function public.assign_support_conversation(
  p_conversation_id uuid,
  p_admin_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_support() then
    raise exception using errcode = '42501', message = 'Only support administrators may assign conversations.';
  end if;

  if p_admin_id is not null and not exists (
    select 1
    from public.profiles as profile
    where profile.id = p_admin_id
      and profile.role = 'admin'
      and profile.admin_access_level in ('super_admin', 'project_manager', 'reviewer')
  ) then
    raise exception using errcode = '22023', message = 'Choose an active support administrator.';
  end if;

  update public.support_conversations
  set assigned_admin_id = p_admin_id,
      updated_at = pg_catalog.clock_timestamp()
  where id = p_conversation_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'Support conversation not found.';
  end if;
end;
$$;

revoke all on function public.assign_support_conversation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.assign_support_conversation(uuid, uuid) to authenticated;

create or replace function public.set_support_conversation_status(
  p_conversation_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_support() then
    raise exception using errcode = '42501', message = 'Only support administrators may update conversation status.';
  end if;

  if p_status is null or p_status not in ('open', 'pending', 'resolved') then
    raise exception using errcode = '22023', message = 'Choose a valid support status.';
  end if;

  update public.support_conversations
  set status = p_status,
      updated_at = pg_catalog.clock_timestamp()
  where id = p_conversation_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'Support conversation not found.';
  end if;
end;
$$;

revoke all on function public.set_support_conversation_status(uuid, text) from public, anon, authenticated;
grant execute on function public.set_support_conversation_status(uuid, text) to authenticated;

create or replace function public.send_support_admin_message(
  p_conversation_id uuid,
  p_body text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := auth.uid();
  v_assigned_admin_id uuid;
  v_status text;
  v_body text := btrim(p_body);
  v_message_id uuid;
begin
  if v_admin_id is null or not public.can_manage_support() then
    raise exception using errcode = '42501', message = 'Only support administrators may reply to chats.';
  end if;

  if v_body is null or char_length(v_body) < 1 or char_length(v_body) > 5000 then
    raise exception using errcode = '22023', message = 'Messages must be between 1 and 5,000 characters.';
  end if;

  select conversation.assigned_admin_id, conversation.status
    into v_assigned_admin_id, v_status
  from public.support_conversations as conversation
  where conversation.id = p_conversation_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Support conversation not found.';
  end if;
  if v_status = 'resolved' then
    raise exception using errcode = '22023', message = 'Reopen this conversation before replying.';
  end if;
  if v_assigned_admin_id is not null and v_assigned_admin_id <> v_admin_id then
    raise exception using errcode = '42501', message = 'This conversation is assigned to another support administrator.';
  end if;

  insert into public.support_messages (conversation_id, sender_id, sender_role, body)
  values (p_conversation_id, v_admin_id, 'admin', v_body)
  returning id into v_message_id;

  return v_message_id;
end;
$$;

revoke all on function public.send_support_admin_message(uuid, text) from public, anon, authenticated;
grant execute on function public.send_support_admin_message(uuid, text) to authenticated;

create or replace function public.update_support_conversation_after_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.support_conversations
  set last_message_preview = left(new.body, 180),
      last_message_role = new.sender_role,
      last_message_at = new.created_at,
      updated_at = pg_catalog.clock_timestamp(),
      status = case when new.sender_role = 'customer' then 'open' else 'pending' end,
      assigned_admin_id = case
        when new.sender_role = 'admin' then new.sender_id
        else assigned_admin_id
      end
  where id = new.conversation_id;
  return new;
end;
$$;

revoke all on function public.update_support_conversation_after_message() from public, anon, authenticated;

drop trigger if exists support_message_updates_conversation
  on public.support_messages;
create trigger support_message_updates_conversation
  after insert on public.support_messages
  for each row execute function public.update_support_conversation_after_message();

do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_conversations'
    ) then
      execute 'alter publication supabase_realtime add table public.support_conversations';
    end if;
    if not exists (
      select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_messages'
    ) then
      execute 'alter publication supabase_realtime add table public.support_messages';
    end if;
  end if;
end;
$$;

notify pgrst, 'reload schema';
