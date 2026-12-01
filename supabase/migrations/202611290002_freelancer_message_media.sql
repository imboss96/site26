alter table public.freelancer_service_messages
  alter column body drop not null;

alter table public.freelancer_service_messages
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_mime_type text,
  add column if not exists attachment_size bigint;

alter table public.freelancer_service_messages
  drop constraint if exists freelancer_service_messages_body_check;
alter table public.freelancer_service_messages
  drop constraint if exists freelancer_service_messages_content_check;
alter table public.freelancer_service_messages
  add constraint freelancer_service_messages_content_check check (
    (
      attachment_path is null
      and attachment_name is null
      and attachment_mime_type is null
      and attachment_size is null
      and body is not null
      and char_length(btrim(body)) between 1 and 5000
    )
    or (
      attachment_path is not null
      and attachment_name is not null
      and char_length(attachment_name) between 1 and 255
      and attachment_mime_type is not null
      and attachment_size is not null
      and attachment_mime_type in (
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/gif',
        'video/mp4',
        'video/webm'
      )
      and (
        (attachment_mime_type like 'image/%' and attachment_size between 1 and 10485760)
        or (attachment_mime_type like 'video/%' and attachment_size between 1 and 52428800)
      )
      and attachment_path ~ ('^' || conversation_id::text || '/' || sender_id::text || '/[^/]+$')
      and (
        body is null
        or char_length(btrim(body)) between 1 and 5000
      )
    )
  );

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'freelancer-message-media',
  'freelancer-message-media',
  false,
  52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']::text[]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "conversation participants read message media"
  on storage.objects;
create policy "conversation participants read message media"
  on storage.objects
  for select to authenticated
  using (
    bucket_id = 'freelancer-message-media'
    and array_length(storage.foldername(name), 1) = 2
    and exists (
      select 1
      from public.freelancer_service_conversations as conversation
      where conversation.id::text = (storage.foldername(name))[1]
        and auth.uid() in (conversation.buyer_id, conversation.seller_id)
    )
  );

drop policy if exists "participants upload their own message media"
  on storage.objects;
create policy "participants upload their own message media"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'freelancer-message-media'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1
      from public.freelancer_service_conversations as conversation
      where conversation.id::text = (storage.foldername(name))[1]
        and auth.uid() in (conversation.buyer_id, conversation.seller_id)
    )
  );

drop policy if exists "participants delete their own message media"
  on storage.objects;
create policy "participants delete their own message media"
  on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'freelancer-message-media'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1
      from public.freelancer_service_conversations as conversation
      where conversation.id::text = (storage.foldername(name))[1]
        and auth.uid() in (conversation.buyer_id, conversation.seller_id)
    )
  );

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
    coalesce(
      case
        when latest_message.attachment_path is not null then
          case when latest_message.attachment_mime_type like 'image/%' then 'Sent an image' else 'Sent a video' end
        else latest_message.body
      end,
      ''
    ),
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
    select message.body, message.attachment_path, message.attachment_mime_type, message.created_at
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
