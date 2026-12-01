create table if not exists public.freelancer_service_conversations (
  id uuid primary key default uuid_generate_v4(),
  service_id uuid references public.freelancer_services(id) on delete set null,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  service_title text not null,
  buyer_last_read_at timestamptz not null default now(),
  seller_last_read_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint freelancer_service_conversations_participants_check check (buyer_id <> seller_id)
);

create unique index if not exists freelancer_service_conversations_pair_service_idx
  on public.freelancer_service_conversations (service_id, buyer_id, seller_id)
  where service_id is not null;
create index if not exists freelancer_service_conversations_buyer_latest_idx
  on public.freelancer_service_conversations (buyer_id, last_message_at desc);
create index if not exists freelancer_service_conversations_seller_latest_idx
  on public.freelancer_service_conversations (seller_id, last_message_at desc);

create table if not exists public.freelancer_service_messages (
  id uuid primary key default uuid_generate_v4(),
  conversation_id uuid not null references public.freelancer_service_conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index if not exists freelancer_service_messages_conversation_created_idx
  on public.freelancer_service_messages (conversation_id, created_at desc);

alter table public.freelancer_service_conversations enable row level security;
alter table public.freelancer_service_messages enable row level security;

revoke all on public.freelancer_service_conversations from anon, authenticated;
grant select on public.freelancer_service_conversations to authenticated;
revoke all on public.freelancer_service_messages from anon, authenticated;
grant select, insert on public.freelancer_service_messages to authenticated;

drop policy if exists "conversation participants read their conversations"
  on public.freelancer_service_conversations;
create policy "conversation participants read their conversations"
  on public.freelancer_service_conversations
  for select to authenticated
  using (buyer_id = auth.uid() or seller_id = auth.uid());

drop policy if exists "conversation participants read messages"
  on public.freelancer_service_messages;
create policy "conversation participants read messages"
  on public.freelancer_service_messages
  for select to authenticated
  using (
    exists (
      select 1
      from public.freelancer_service_conversations conversation
      where conversation.id = freelancer_service_messages.conversation_id
        and (conversation.buyer_id = auth.uid() or conversation.seller_id = auth.uid())
    )
  );

drop policy if exists "participants send messages as themselves"
  on public.freelancer_service_messages;
create policy "participants send messages as themselves"
  on public.freelancer_service_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1
      from public.freelancer_service_conversations conversation
      where conversation.id = freelancer_service_messages.conversation_id
        and (conversation.buyer_id = auth.uid() or conversation.seller_id = auth.uid())
    )
  );

create or replace function public.start_freelancer_service_conversation(
  p_service_id uuid,
  p_buyer_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_seller_id uuid;
  v_buyer_id uuid;
  v_service_title text;
  v_service_status text;
  v_conversation_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before starting a conversation.';
  end if;

  select service.seller_id, service.title, service.status
    into v_seller_id, v_service_title, v_service_status
  from public.freelancer_services as service
  where service.id = p_service_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'This service is no longer available.';
  end if;

  if v_user_id = v_seller_id then
    if p_buyer_id is null or not exists (
      select 1
      from public.freelancer_service_order_requests as request
      where request.service_id = p_service_id
        and request.buyer_id = p_buyer_id
        and request.seller_id = v_seller_id
    ) then
      raise exception using errcode = '42501', message = 'You can only message a buyer who has requested this service.';
    end if;
    v_buyer_id := p_buyer_id;
  else
    if p_buyer_id is not null and p_buyer_id <> v_user_id then
      raise exception using errcode = '42501', message = 'You can only start a conversation for your own account.';
    end if;
    if v_service_status <> 'published' and not exists (
      select 1
      from public.freelancer_service_order_requests as request
      where request.service_id = p_service_id
        and request.buyer_id = v_user_id
        and request.seller_id = v_seller_id
    ) then
      raise exception using errcode = 'P0002', message = 'This service is no longer available for new conversations.';
    end if;
    v_buyer_id := v_user_id;
  end if;

  if v_buyer_id = v_seller_id then
    raise exception using errcode = '22023', message = 'You cannot message yourself.';
  end if;

  insert into public.freelancer_service_conversations (
    service_id,
    buyer_id,
    seller_id,
    service_title
  )
  values (
    p_service_id,
    v_buyer_id,
    v_seller_id,
    v_service_title
  )
  on conflict (service_id, buyer_id, seller_id) where service_id is not null
  do update set service_title = excluded.service_title
  returning id into v_conversation_id;

  return v_conversation_id;
end;
$$;

revoke all on function public.start_freelancer_service_conversation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.start_freelancer_service_conversation(uuid, uuid) to authenticated;

create or replace function public.list_my_freelancer_service_conversations()
returns table (
  id uuid,
  service_id uuid,
  service_title text,
  buyer_id uuid,
  seller_id uuid,
  viewer_role text,
  other_user_id uuid,
  other_name text,
  other_avatar text,
  last_message_body text,
  last_message_at timestamptz,
  unread_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    conversation.id,
    conversation.service_id,
    conversation.service_title,
    conversation.buyer_id,
    conversation.seller_id,
    case when conversation.buyer_id = auth.uid() then 'buyer' else 'seller' end,
    case when conversation.buyer_id = auth.uid() then seller.id else buyer.id end,
    coalesce(
      nullif(pg_catalog.btrim(case when conversation.buyer_id = auth.uid()
        then seller.profile_data -> 'testerProfile' ->> 'name'
        else buyer.name end), ''),
      case when conversation.buyer_id = auth.uid() then 'Freelancer' else 'Client' end
    ),
    coalesce(
      nullif(pg_catalog.btrim(case when conversation.buyer_id = auth.uid()
        then seller.avatar_url
        else buyer.avatar_url end), ''),
      nullif(pg_catalog.btrim(case when conversation.buyer_id = auth.uid()
        then seller.profile_data -> 'testerProfile' ->> 'avatar'
        else buyer.profile_data -> 'clientProfile' ->> 'avatar' end), '')
    ),
    coalesce(latest_message.body, ''),
    coalesce(latest_message.created_at, conversation.created_at),
    (
      select pg_catalog.count(*)
      from public.freelancer_service_messages as message
      where message.conversation_id = conversation.id
        and message.sender_id <> auth.uid()
        and message.created_at > case
          when conversation.buyer_id = auth.uid() then conversation.buyer_last_read_at
          else conversation.seller_last_read_at
        end
    )
  from public.freelancer_service_conversations as conversation
  join public.profiles as buyer on buyer.id = conversation.buyer_id
  join public.profiles as seller on seller.id = conversation.seller_id
  left join lateral (
    select message.body, message.created_at
    from public.freelancer_service_messages as message
    where message.conversation_id = conversation.id
    order by message.created_at desc, message.id desc
    limit 1
  ) as latest_message on true
  where auth.uid() in (conversation.buyer_id, conversation.seller_id)
  order by coalesce(latest_message.created_at, conversation.created_at) desc;
$$;

revoke all on function public.list_my_freelancer_service_conversations() from public, anon, authenticated;
grant execute on function public.list_my_freelancer_service_conversations() to authenticated;

create or replace function public.mark_freelancer_service_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in to update message status.';
  end if;

  update public.freelancer_service_conversations as conversation
  set
    buyer_last_read_at = case
      when conversation.buyer_id = v_user_id then pg_catalog.clock_timestamp()
      else conversation.buyer_last_read_at
    end,
    seller_last_read_at = case
      when conversation.seller_id = v_user_id then pg_catalog.clock_timestamp()
      else conversation.seller_last_read_at
    end
  where conversation.id = p_conversation_id
    and v_user_id in (conversation.buyer_id, conversation.seller_id);

  if not found then
    raise exception using errcode = '42501', message = 'Conversation not found or access denied.';
  end if;
end;
$$;

revoke all on function public.mark_freelancer_service_conversation_read(uuid) from public, anon, authenticated;
grant execute on function public.mark_freelancer_service_conversation_read(uuid) to authenticated;

create or replace function public.update_freelancer_conversation_after_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.freelancer_service_conversations
  set
    last_message_at = greatest(last_message_at, new.created_at),
    updated_at = pg_catalog.clock_timestamp()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists freelancer_service_message_updates_conversation
  on public.freelancer_service_messages;
create trigger freelancer_service_message_updates_conversation
  after insert on public.freelancer_service_messages
  for each row execute function public.update_freelancer_conversation_after_message();

revoke all on function public.update_freelancer_conversation_after_message() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1
      from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'freelancer_service_messages'
    ) then
    execute 'alter publication supabase_realtime add table public.freelancer_service_messages';
  end if;
end;
$$;
