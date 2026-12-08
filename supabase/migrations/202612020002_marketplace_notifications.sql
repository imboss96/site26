-- Phase 10: marketplace in-app notifications and retryable email delivery.

alter table public.notifications
  add column if not exists marketplace_entity_type text,
  add column if not exists marketplace_entity_id uuid,
  add column if not exists action_url text,
  add column if not exists dedupe_key text;

create unique index if not exists notifications_user_dedupe_key_idx
  on public.notifications(user_id, dedupe_key)
  where dedupe_key is not null;

create table if not exists public.marketplace_notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.marketplace_notification_preferences enable row level security;
revoke all on public.marketplace_notification_preferences from anon, authenticated;
grant select, insert, update on public.marketplace_notification_preferences to authenticated;

drop policy if exists "users manage their marketplace notification preferences"
  on public.marketplace_notification_preferences;
create policy "users manage their marketplace notification preferences"
  on public.marketplace_notification_preferences
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create table if not exists public.marketplace_notification_email_outbox (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid references public.notifications(id) on delete set null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  dedupe_key text not null unique,
  recipient_email text not null,
  recipient_name text not null,
  subject text not null,
  message text not null,
  action_url text not null,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'failed')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists marketplace_notification_email_pending_idx
  on public.marketplace_notification_email_outbox(next_attempt_at, created_at)
  where status = 'pending';
create index if not exists marketplace_notification_email_lease_idx
  on public.marketplace_notification_email_outbox(locked_until)
  where status = 'processing';

alter table public.marketplace_notification_email_outbox enable row level security;
revoke all on public.marketplace_notification_email_outbox from public, anon, authenticated;
grant all on public.marketplace_notification_email_outbox to service_role;

create or replace function public.enqueue_marketplace_notification(
  p_user_id uuid,
  p_dedupe_key text,
  p_type text,
  p_title text,
  p_message text,
  p_entity_type text,
  p_entity_id uuid,
  p_action_url text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_name text;
  v_role public.user_role;
  v_in_app_enabled boolean;
  v_email_enabled boolean;
  v_notification_id uuid;
begin
  if p_user_id is null or nullif(btrim(p_dedupe_key), '') is null then
    return;
  end if;

  select profile.email, profile.name, profile.role,
         coalesce(preference.in_app_enabled, true),
         coalesce(preference.email_enabled, true)
    into v_email, v_name, v_role, v_in_app_enabled, v_email_enabled
  from public.profiles profile
  left join public.marketplace_notification_preferences preference
    on preference.user_id = profile.id
  where profile.id = p_user_id;

  if not found then
    return;
  end if;

  if v_in_app_enabled then
    insert into public.notifications (
      user_id, target_role, title, message, type, read,
      marketplace_entity_type, marketplace_entity_id, action_url, dedupe_key
    )
    values (
      p_user_id, v_role, p_title, p_message, p_type, false,
      p_entity_type, p_entity_id, p_action_url, p_dedupe_key
    )
    on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;

    select notification.id
      into v_notification_id
    from public.notifications notification
    where notification.user_id = p_user_id
      and notification.dedupe_key = p_dedupe_key;
  end if;

  if v_email_enabled and nullif(btrim(coalesce(v_email, '')), '') is not null then
    insert into public.marketplace_notification_email_outbox (
      notification_id, user_id, dedupe_key, recipient_email, recipient_name,
      subject, message, action_url
    )
    values (
      v_notification_id, p_user_id, p_dedupe_key,
      btrim(v_email), coalesce(nullif(btrim(v_name), ''), split_part(btrim(v_email), '@', 1)),
      p_title, p_message, p_action_url
    )
    on conflict (dedupe_key) do nothing;
  end if;
end;
$$;

create or replace function public.notify_marketplace_message_recipient()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversation public.freelancer_service_conversations%rowtype;
  v_recipient_id uuid;
begin
  select * into v_conversation
  from public.freelancer_service_conversations
  where id = new.conversation_id;

  if not found then
    return new;
  end if;

  if new.sender_id = v_conversation.buyer_id then
    v_recipient_id := v_conversation.seller_id;
  elsif new.sender_id = v_conversation.seller_id then
    v_recipient_id := v_conversation.buyer_id;
  else
    return new;
  end if;

  perform public.enqueue_marketplace_notification(
    v_recipient_id,
    'message:' || new.id::text,
    'marketplace_message',
    'New marketplace message',
    'You have a new message about ' || v_conversation.service_title || '.',
    'conversation',
    v_conversation.id,
    '/?marketplace=1&marketplaceView=orders'
  );
  return new;
end;
$$;

create or replace function public.notify_marketplace_order_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from new.status then
    if old.status = 'awaiting_payment' and new.status = 'paid' then
      perform public.enqueue_marketplace_notification(
        new.seller_id, 'order:' || new.id::text || ':paid:seller',
        'marketplace_new_order', 'New marketplace order',
        'A buyer has paid for ' || new.service_title || '.',
        'order', new.id, '/?marketplace=1&marketplaceView=orders'
      );
      perform public.enqueue_marketplace_notification(
        new.buyer_id, 'order:' || new.id::text || ':paid:buyer',
        'marketplace_payment_confirmed', 'Payment confirmed',
        'Your payment for ' || new.service_title || ' was confirmed.',
        'order', new.id, '/?marketplace=1&marketplaceView=orders'
      );
    elsif new.status = 'accepted' then
      perform public.enqueue_marketplace_notification(
        new.buyer_id, 'order:' || new.id::text || ':accepted',
        'marketplace_order_accepted', 'Order accepted',
        'The freelancer accepted your order for ' || new.service_title || '.',
        'order', new.id, '/?marketplace=1&marketplaceView=orders'
      );
    elsif new.status = 'completed' then
      perform public.enqueue_marketplace_notification(
        new.buyer_id, 'order:' || new.id::text || ':completed:buyer',
        'marketplace_order_completed', 'Order completed',
        'Your order for ' || new.service_title || ' is complete.',
        'order', new.id, '/?marketplace=1&marketplaceView=orders'
      );
      perform public.enqueue_marketplace_notification(
        new.seller_id, 'order:' || new.id::text || ':completed:seller',
        'marketplace_order_completed', 'Order completed',
        'The order for ' || new.service_title || ' is complete.',
        'order', new.id, '/?marketplace=1&marketplaceView=orders'
      );
    elsif new.status = 'cancelled' then
      perform public.enqueue_marketplace_notification(
        new.buyer_id, 'order:' || new.id::text || ':cancelled:buyer',
        'marketplace_cancellation', 'Order cancelled',
        'The order for ' || new.service_title || ' was cancelled.',
        'order', new.id, '/?marketplace=1&marketplaceView=orders'
      );
      perform public.enqueue_marketplace_notification(
        new.seller_id, 'order:' || new.id::text || ':cancelled:seller',
        'marketplace_cancellation', 'Order cancelled',
        'The order for ' || new.service_title || ' was cancelled.',
        'order', new.id, '/?marketplace=1&marketplaceView=orders'
      );
    elsif new.status = 'refunded' then
      perform public.enqueue_marketplace_notification(
        new.buyer_id, 'order:' || new.id::text || ':refunded:buyer',
        'marketplace_refund_completed', 'Refund completed',
        'A refund for your order, ' || new.service_title || ', has been recorded.',
        'order', new.id, '/?marketplace=1&marketplaceView=orders'
      );
      perform public.enqueue_marketplace_notification(
        new.seller_id, 'order:' || new.id::text || ':refunded:seller',
        'marketplace_refund_completed', 'Refund completed',
        'A refund was recorded for the order, ' || new.service_title || '.',
        'order', new.id, '/?marketplace=1&marketplaceView=orders'
      );
    end if;
  end if;

  if old.requirements is distinct from new.requirements then
    perform public.enqueue_marketplace_notification(
      new.seller_id, 'order:' || new.id::text || ':requirements:' || extract(epoch from new.updated_at)::bigint::text,
      'marketplace_requirements_submitted', 'Order requirements updated',
      'The buyer updated requirements for ' || new.service_title || '.',
      'order', new.id, '/?marketplace=1&marketplaceView=orders'
    );
  end if;

  return new;
end;
$$;

create or replace function public.notify_marketplace_delivery_submitted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.marketplace_orders%rowtype;
begin
  select * into v_order from public.marketplace_orders where id = new.order_id;
  if not found then
    return new;
  end if;

  perform public.enqueue_marketplace_notification(
    v_order.buyer_id, 'delivery:' || new.id::text,
    'marketplace_delivery_submitted', 'Work delivered',
    'The freelancer submitted a delivery for ' || v_order.service_title || '.',
    'order', v_order.id, '/?marketplace=1&marketplaceView=orders'
  );
  return new;
end;
$$;

create or replace function public.notify_marketplace_revision_requested()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.marketplace_orders%rowtype;
begin
  select * into v_order from public.marketplace_orders where id = new.order_id;
  if not found then
    return new;
  end if;

  perform public.enqueue_marketplace_notification(
    v_order.seller_id, 'revision:' || new.id::text,
    'marketplace_revision_requested', 'Revision requested',
    'The buyer requested a revision for ' || v_order.service_title || '.',
    'order', v_order.id, '/?marketplace=1&marketplaceView=orders'
  );
  return new;
end;
$$;

create or replace function public.notify_marketplace_cancellation_requested()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.marketplace_orders%rowtype;
  v_recipient_id uuid;
begin
  select * into v_order from public.marketplace_orders where id = new.order_id;
  if not found then
    return new;
  end if;

  if new.requested_by = v_order.buyer_id then
    v_recipient_id := v_order.seller_id;
  else
    v_recipient_id := v_order.buyer_id;
  end if;

  perform public.enqueue_marketplace_notification(
    v_recipient_id, 'cancellation:' || new.id::text,
    'marketplace_cancellation_requested', 'Cancellation requested',
    'A cancellation was requested for ' || v_order.service_title || '.',
    'order', v_order.id, '/?marketplace=1&marketplaceView=orders'
  );
  return new;
end;
$$;

create or replace function public.notify_marketplace_offer_received()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'sent' then
    perform public.enqueue_marketplace_notification(
      new.buyer_id, 'offer:' || new.id::text,
      'marketplace_custom_offer', 'You received a custom offer',
      'A freelancer sent you a custom offer: ' || new.title || '.',
      'offer', new.id, '/?marketplace=1&marketplaceView=orders'
    );
  end if;
  return new;
end;
$$;

create or replace function public.notify_marketplace_review_received()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.marketplace_orders%rowtype;
begin
  if new.status <> 'published' then
    return new;
  end if;

  select * into v_order from public.marketplace_orders where id = new.order_id;
  if not found then
    return new;
  end if;

  perform public.enqueue_marketplace_notification(
    new.seller_id, 'review:' || new.id::text,
    'marketplace_review_received', 'New service review',
    'A buyer left a review for ' || v_order.service_title || '.',
    'review', new.id, '/?marketplace=1&marketplaceView=my-services'
  );
  return new;
end;
$$;

create or replace function public.notify_marketplace_payout_completed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from new.status then
    perform public.enqueue_marketplace_notification(
      new.tester_id, 'payout:' || new.id::text || ':completed',
      'payout_completed', 'Payout completed',
      'Your Connectfy payout has been completed.',
      'payout', new.id, '/?marketplace=1&marketplaceView=dashboard'
    );
  end if;
  return new;
end;
$$;

create or replace function public.queue_marketplace_deadline_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.marketplace_orders%rowtype;
  v_count integer := 0;
  v_inserted_count integer;
begin
  for v_order in
    select *
    from public.marketplace_orders
    where status in ('paid', 'accepted', 'in_progress')
      and delivery_deadline > now()
      and delivery_deadline <= now() + interval '24 hours'
  loop
    perform public.enqueue_marketplace_notification(
      v_order.seller_id,
      'deadline:' || v_order.id::text || ':' || extract(epoch from v_order.delivery_deadline)::bigint::text,
      'marketplace_deadline_approaching',
      'Order deadline approaching',
      'The delivery deadline for ' || v_order.service_title || ' is within 24 hours.',
      'order', v_order.id, '/?marketplace=1&marketplaceView=orders'
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.claim_marketplace_notification_email()
returns table (
  id uuid,
  recipient_email text,
  recipient_name text,
  subject text,
  message text,
  action_url text,
  attempt_count integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.marketplace_notification_email_outbox as expired
  set status = 'failed',
      locked_until = null,
      last_error = coalesce(expired.last_error, 'Email delivery lease expired after the final attempt.'),
      updated_at = now()
  where expired.status = 'processing'
    and expired.locked_until < now()
    and expired.attempt_count >= 8;

  return query
  with next_email as (
    select outbox.id
    from public.marketplace_notification_email_outbox as outbox
    where (
      (outbox.status = 'pending' and outbox.next_attempt_at <= now())
      or (outbox.status = 'processing' and outbox.locked_until < now())
    )
      and outbox.attempt_count < 8
    order by outbox.next_attempt_at, outbox.created_at
    limit 1
    for update skip locked
  )
  update public.marketplace_notification_email_outbox as outbox
  set status = 'processing',
      attempt_count = outbox.attempt_count + 1,
      locked_until = now() + interval '5 minutes',
      updated_at = now()
  from next_email
  where outbox.id = next_email.id
  returning outbox.id, outbox.recipient_email, outbox.recipient_name,
    outbox.subject, outbox.message, outbox.action_url, outbox.attempt_count;
end;
$$;

create or replace function public.complete_marketplace_notification_email(
  p_outbox_id uuid,
  p_succeeded boolean,
  p_provider_message_id text default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt_count integer;
begin
  select attempt_count into v_attempt_count
  from public.marketplace_notification_email_outbox
  where id = p_outbox_id and status = 'processing'
  for update;

  if not found then
    raise exception 'Marketplace notification email is not currently processing.';
  end if;

  update public.marketplace_notification_email_outbox
  set status = case
        when p_succeeded then 'sent'
        when v_attempt_count >= 8 then 'failed'
        else 'pending'
      end,
      provider_message_id = case when p_succeeded then p_provider_message_id else provider_message_id end,
      last_error = case when p_succeeded then null else left(coalesce(p_error, 'Email delivery failed.'), 2000) end,
      next_attempt_at = case
        when p_succeeded or v_attempt_count >= 8 then next_attempt_at
        else now() + make_interval(secs => least(3600, 15 * (2 ^ greatest(v_attempt_count - 1, 0))::integer))
      end,
      locked_until = null,
      sent_at = case when p_succeeded then now() else null end,
      updated_at = now()
  where id = p_outbox_id;
end;
$$;

drop trigger if exists marketplace_message_notify_recipient on public.freelancer_service_messages;
create trigger marketplace_message_notify_recipient
  after insert on public.freelancer_service_messages
  for each row execute function public.notify_marketplace_message_recipient();

drop trigger if exists marketplace_order_notify_participants on public.marketplace_orders;
create trigger marketplace_order_notify_participants
  after update of status, requirements on public.marketplace_orders
  for each row execute function public.notify_marketplace_order_changes();

drop trigger if exists marketplace_delivery_notify_buyer on public.marketplace_order_deliveries;
create trigger marketplace_delivery_notify_buyer
  after insert on public.marketplace_order_deliveries
  for each row execute function public.notify_marketplace_delivery_submitted();

drop trigger if exists marketplace_revision_notify_seller on public.marketplace_revision_requests;
create trigger marketplace_revision_notify_seller
  after insert on public.marketplace_revision_requests
  for each row execute function public.notify_marketplace_revision_requested();

do $$
begin
  if to_regclass('public.marketplace_cancellation_requests') is not null then
    execute 'drop trigger if exists marketplace_cancellation_notify_other_party on public.marketplace_cancellation_requests';
    execute 'create trigger marketplace_cancellation_notify_other_party
      after insert on public.marketplace_cancellation_requests
      for each row execute function public.notify_marketplace_cancellation_requested()';
  else
    raise notice 'Skipping cancellation notification trigger: apply the marketplace cancellations migration, then rerun this migration.';
  end if;
end;
$$;

drop trigger if exists marketplace_offer_notify_buyer on public.marketplace_custom_offers;
create trigger marketplace_offer_notify_buyer
  after insert on public.marketplace_custom_offers
  for each row execute function public.notify_marketplace_offer_received();

drop trigger if exists marketplace_review_notify_seller on public.marketplace_reviews;
create trigger marketplace_review_notify_seller
  after insert on public.marketplace_reviews
  for each row execute function public.notify_marketplace_review_received();

drop trigger if exists marketplace_payout_notify_recipient on public.payout_requests;
create trigger marketplace_payout_notify_recipient
  after update of status on public.payout_requests
  for each row execute function public.notify_marketplace_payout_completed();

revoke all on function public.enqueue_marketplace_notification(uuid, text, text, text, text, text, uuid, text) from public, anon, authenticated;
revoke all on function public.notify_marketplace_message_recipient() from public, anon, authenticated;
revoke all on function public.notify_marketplace_order_changes() from public, anon, authenticated;
revoke all on function public.notify_marketplace_delivery_submitted() from public, anon, authenticated;
revoke all on function public.notify_marketplace_revision_requested() from public, anon, authenticated;
revoke all on function public.notify_marketplace_cancellation_requested() from public, anon, authenticated;
revoke all on function public.notify_marketplace_offer_received() from public, anon, authenticated;
revoke all on function public.notify_marketplace_review_received() from public, anon, authenticated;
revoke all on function public.notify_marketplace_payout_completed() from public, anon, authenticated;
revoke all on function public.queue_marketplace_deadline_notifications() from public, anon, authenticated;
revoke all on function public.claim_marketplace_notification_email() from public, anon, authenticated;
revoke all on function public.complete_marketplace_notification_email(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function public.queue_marketplace_deadline_notifications() to service_role;
grant execute on function public.claim_marketplace_notification_email() to service_role;
grant execute on function public.complete_marketplace_notification_email(uuid, boolean, text, text) to service_role;

notify pgrst, 'reload schema';
