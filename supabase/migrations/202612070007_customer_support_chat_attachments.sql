alter table public.support_messages
  add column if not exists attachments jsonb not null default '[]'::jsonb;

alter table public.support_messages
  drop constraint if exists support_messages_body_check;
alter table public.support_messages
  drop constraint if exists support_messages_content_check;
alter table public.support_messages
  add constraint support_messages_content_check check (
    char_length(body) <= 5000
    and case
      when pg_catalog.jsonb_typeof(attachments) = 'array' then
        pg_catalog.jsonb_array_length(attachments) between 0 and 5
        and (
          char_length(pg_catalog.btrim(body)) between 1 and 5000
          or pg_catalog.jsonb_array_length(attachments) > 0
        )
      else false
    end
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'customer-support-media',
  'customer-support-media',
  false,
  52428800,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/webm',
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain', 'text/csv'
  ]::text[]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "support participants read support media" on storage.objects;
create policy "support participants read support media"
  on storage.objects
  for select to authenticated
  using (
    bucket_id = 'customer-support-media'
    and pg_catalog.array_length(storage.foldername(name), 1) = 2
    and exists (
      select 1
      from public.support_conversations as conversation
      where conversation.id::text = (storage.foldername(name))[1]
        and (conversation.customer_id = auth.uid() or public.can_manage_support())
    )
  );

drop policy if exists "support participants upload their own support media" on storage.objects;
create policy "support participants upload their own support media"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'customer-support-media'
    and pg_catalog.array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[2] = auth.uid()::text
    and case
      when metadata ->> 'mimetype' in ('video/mp4', 'video/webm') then
        case
          when metadata ->> 'size' ~ '^[0-9]+$'
            then (metadata ->> 'size')::bigint between 1 and 52428800
          else false
        end
      when metadata ->> 'mimetype' in (
        'image/jpeg', 'image/png', 'image/webp', 'image/gif',
        'application/pdf', 'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'text/plain', 'text/csv'
      ) then
        case
          when metadata ->> 'size' ~ '^[0-9]+$'
            then (metadata ->> 'size')::bigint between 1 and 10485760
          else false
        end
      else false
    end
    and exists (
      select 1
      from public.support_conversations as conversation
      where conversation.id::text = (storage.foldername(name))[1]
        and conversation.status <> 'resolved'
        and (
          conversation.customer_id = auth.uid()
          or (
            public.can_manage_support()
            and (conversation.assigned_admin_id is null or conversation.assigned_admin_id = auth.uid())
          )
        )
    )
  );

drop policy if exists "support participants delete their own support media" on storage.objects;
create policy "support participants delete their own support media"
  on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'customer-support-media'
    and pg_catalog.array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1
      from public.support_conversations as conversation
      where conversation.id::text = (storage.foldername(name))[1]
        and (
          conversation.customer_id = auth.uid()
          or public.can_manage_support()
        )
    )
  );

create or replace function public.send_support_message(
  p_conversation_id uuid,
  p_sender_role text,
  p_body text,
  p_attachments jsonb default '[]'::jsonb
)
returns setof public.support_messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sender_id uuid := auth.uid();
  v_customer_id uuid;
  v_assigned_admin_id uuid;
  v_status text;
  v_body text := pg_catalog.btrim(coalesce(p_body, ''));
  v_attachment jsonb;
  v_path text;
  v_name text;
  v_mime_type text;
  v_size_text text;
  v_actual_size_text text;
  v_actual_mime_type text;
  v_size bigint;
  v_actual_size bigint;
  v_total_size bigint := 0;
  v_extension text;
begin
  if v_sender_id is null then
    raise exception using errcode = '28000', message = 'Sign in before sending a support message.';
  end if;
  if p_sender_role is null or p_sender_role not in ('customer', 'admin') then
    raise exception using errcode = '22023', message = 'Choose a valid support message sender.';
  end if;
  if p_attachments is null or pg_catalog.jsonb_typeof(p_attachments) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Support attachments must be a list of files.';
  end if;
  if pg_catalog.jsonb_array_length(p_attachments) > 5 then
    raise exception using errcode = '22023', message = 'Attach no more than five files to a message.';
  end if;
  if pg_catalog.char_length(v_body) > 5000 then
    raise exception using errcode = '22023', message = 'Messages cannot exceed 5,000 characters.';
  end if;
  if pg_catalog.char_length(v_body) = 0 and pg_catalog.jsonb_array_length(p_attachments) = 0 then
    raise exception using errcode = '22023', message = 'Write a message or attach a file.';
  end if;
  if exists (
    select item.value ->> 'storage_path'
    from pg_catalog.jsonb_array_elements(p_attachments) as item(value)
    group by item.value ->> 'storage_path'
    having pg_catalog.count(*) > 1
  ) then
    raise exception using errcode = '22023', message = 'Each support attachment must use a unique storage path.';
  end if;

  select conversation.customer_id, conversation.assigned_admin_id, conversation.status
    into v_customer_id, v_assigned_admin_id, v_status
  from public.support_conversations as conversation
  where conversation.id = p_conversation_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Support conversation not found.';
  end if;
  if v_status = 'resolved' then
    raise exception using errcode = '22023', message = 'Reopen this conversation before sending a message.';
  end if;
  if p_sender_role = 'customer' and v_customer_id <> v_sender_id then
    raise exception using errcode = '42501', message = 'You can only reply to your own support conversation.';
  end if;
  if p_sender_role = 'admin' then
    if not public.can_manage_support() then
      raise exception using errcode = '42501', message = 'Only support administrators may reply to chats.';
    end if;
    if v_assigned_admin_id is not null and v_assigned_admin_id <> v_sender_id then
      raise exception using errcode = '42501', message = 'This conversation is assigned to another support administrator.';
    end if;
  end if;

  for v_attachment in
    select value from pg_catalog.jsonb_array_elements(p_attachments)
  loop
    if pg_catalog.jsonb_typeof(v_attachment) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'Invalid support attachment metadata.';
    end if;
    if pg_catalog.jsonb_object_length(v_attachment) <> 4
      or not (v_attachment ?& array['storage_path', 'file_name', 'mime_type', 'file_size']) then
      raise exception using errcode = '22023', message = 'Invalid support attachment metadata.';
    end if;

    v_path := v_attachment ->> 'storage_path';
    v_name := v_attachment ->> 'file_name';
    v_mime_type := v_attachment ->> 'mime_type';
    v_size_text := v_attachment ->> 'file_size';

    if v_name is null or pg_catalog.char_length(pg_catalog.btrim(v_name)) not between 1 and 255
      or v_name ~ '[[:cntrl:]]' then
      raise exception using errcode = '22023', message = 'Support attachment names must be between 1 and 255 characters.';
    end if;
    if v_size_text is null or v_size_text !~ '^[0-9]+$' then
      raise exception using errcode = '22023', message = 'Invalid support attachment size.';
    end if;
    v_size := v_size_text::bigint;

    v_extension := case v_mime_type
      when 'image/jpeg' then 'jpg'
      when 'image/png' then 'png'
      when 'image/webp' then 'webp'
      when 'image/gif' then 'gif'
      when 'video/mp4' then 'mp4'
      when 'video/webm' then 'webm'
      when 'application/pdf' then 'pdf'
      when 'application/msword' then 'doc'
      when 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' then 'docx'
      when 'application/vnd.ms-excel' then 'xls'
      when 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' then 'xlsx'
      when 'application/vnd.ms-powerpoint' then 'ppt'
      when 'application/vnd.openxmlformats-officedocument.presentationml.presentation' then 'pptx'
      when 'text/plain' then 'txt'
      when 'text/csv' then 'csv'
      else null
    end;

    if v_extension is null or v_size < 1
      or (v_mime_type like 'video/%' and v_size > 52428800)
      or (v_mime_type not like 'video/%' and v_size > 10485760) then
      raise exception using errcode = '22023', message = 'This file type or size is not allowed in support chat.';
    end if;
    if v_path is null or v_path !~ (
      '^' || p_conversation_id::text || '/' || v_sender_id::text
      || '/[0-9a-f-]{36}[.]' || v_extension || '$'
    ) then
      raise exception using errcode = '22023', message = 'Support attachment path does not match this conversation.';
    end if;

    select stored_file.metadata ->> 'size', stored_file.metadata ->> 'mimetype'
      into v_actual_size_text, v_actual_mime_type
    from storage.objects as stored_file
    where stored_file.bucket_id = 'customer-support-media'
      and stored_file.name = v_path;
    if not found or v_actual_size_text is null or v_actual_size_text !~ '^[0-9]+$'
      or v_actual_mime_type is distinct from v_mime_type then
      raise exception using errcode = '22023', message = 'Uploaded support file metadata could not be verified.';
    end if;

    v_actual_size := v_actual_size_text::bigint;
    if v_actual_size <> v_size then
      raise exception using errcode = '22023', message = 'Uploaded support file size does not match its message metadata.';
    end if;

    v_total_size := v_total_size + v_size;
    if v_total_size > 52428800 then
      raise exception using errcode = '22023', message = 'Attachments must total 50 MB or less per message.';
    end if;
  end loop;

  return query
  insert into public.support_messages (conversation_id, sender_id, sender_role, body, attachments)
  values (p_conversation_id, v_sender_id, p_sender_role, v_body, p_attachments)
  returning *;
  return;
end;
$$;

revoke all on function public.send_support_message(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.send_support_message(uuid, text, text, jsonb) to authenticated;

create or replace function public.update_support_conversation_after_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_preview text := nullif(pg_catalog.btrim(new.body), '');
  v_attachment_count integer := pg_catalog.jsonb_array_length(new.attachments);
begin
  if v_preview is null and v_attachment_count > 0 then
    v_preview := case
      when v_attachment_count = 1 then 'Shared an attachment'
      else 'Shared ' || v_attachment_count::text || ' attachments'
    end;
  end if;

  update public.support_conversations
  set last_message_preview = pg_catalog.left(coalesce(v_preview, ''), 180),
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

drop policy if exists "customers send messages to their active support conversations"
  on public.support_messages;
revoke insert on public.support_messages from anon, authenticated;
