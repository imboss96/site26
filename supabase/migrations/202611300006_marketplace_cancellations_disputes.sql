-- Phase 7: cancellation, dispute, and refund workflows.

create table if not exists public.marketplace_cancellation_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.marketplace_orders(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  reason text not null check (char_length(trim(reason)) between 10 and 2000),
  status text not null default 'requested'
    check (status in ('requested', 'accepted', 'rejected', 'expired', 'cancelled')),
  counterparty_response text
    check (counterparty_response in ('accepted', 'rejected')),
  responded_by uuid references public.profiles(id) on delete set null,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists marketplace_open_cancellation_per_order_idx
  on public.marketplace_cancellation_requests(order_id)
  where status = 'requested';

create table if not exists public.marketplace_disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.marketplace_orders(id) on delete restrict,
  opened_by uuid not null references public.profiles(id) on delete restrict,
  opened_against uuid not null references public.profiles(id) on delete restrict,
  reason text not null check (char_length(trim(reason)) between 10 and 3000),
  status text not null default 'open'
    check (status in ('open', 'under_review', 'resolved', 'rejected')),
  resolution text,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists marketplace_open_dispute_per_order_idx
  on public.marketplace_disputes(order_id)
  where status in ('open', 'under_review');

create table if not exists public.marketplace_dispute_messages (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references public.marketplace_disputes(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete restrict,
  body text not null check (char_length(trim(body)) between 1 and 3000),
  created_at timestamptz not null default now()
);

create table if not exists public.marketplace_dispute_evidence (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references public.marketplace_disputes(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  file_size bigint not null check (file_size > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.marketplace_refund_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.marketplace_orders(id) on delete restrict,
  payment_id uuid references public.marketplace_payments(id) on delete restrict,
  actor_id uuid references public.profiles(id) on delete set null,
  refund_type text not null check (refund_type in ('full', 'partial', 'commission_reversal')),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null,
  reason text not null,
  created_at timestamptz not null default now()
);

alter table public.marketplace_cancellation_requests enable row level security;
alter table public.marketplace_disputes enable row level security;
alter table public.marketplace_dispute_messages enable row level security;
alter table public.marketplace_dispute_evidence enable row level security;
alter table public.marketplace_refund_events enable row level security;

revoke all on public.marketplace_cancellation_requests from anon, authenticated;
revoke all on public.marketplace_disputes from anon, authenticated;
revoke all on public.marketplace_dispute_messages from anon, authenticated;
revoke all on public.marketplace_dispute_evidence from anon, authenticated;
revoke all on public.marketplace_refund_events from anon, authenticated;

grant select on public.marketplace_cancellation_requests to authenticated;
grant select on public.marketplace_disputes to authenticated;
grant select on public.marketplace_dispute_messages to authenticated;
grant select on public.marketplace_dispute_evidence to authenticated;
grant select on public.marketplace_refund_events to authenticated;

drop policy if exists "cancellation participants read requests" on public.marketplace_cancellation_requests;
create policy "cancellation participants read requests"
  on public.marketplace_cancellation_requests for select to authenticated
  using (
    exists (
      select 1 from public.marketplace_orders o
      where o.id = order_id
        and (o.buyer_id = auth.uid() or o.seller_id = auth.uid() or public.is_marketplace_super_admin())
    )
  );

drop policy if exists "dispute participants read disputes" on public.marketplace_disputes;
create policy "dispute participants read disputes"
  on public.marketplace_disputes for select to authenticated
  using (
    exists (
      select 1 from public.marketplace_orders o
      where o.id = order_id
        and (o.buyer_id = auth.uid() or o.seller_id = auth.uid() or public.is_marketplace_super_admin())
    )
  );

drop policy if exists "dispute participants read messages" on public.marketplace_dispute_messages;
create policy "dispute participants read messages"
  on public.marketplace_dispute_messages for select to authenticated
  using (
    exists (
      select 1 from public.marketplace_disputes d
      join public.marketplace_orders o on o.id = d.order_id
      where d.id = dispute_id
        and (o.buyer_id = auth.uid() or o.seller_id = auth.uid() or public.is_marketplace_super_admin())
    )
  );

drop policy if exists "dispute participants read evidence" on public.marketplace_dispute_evidence;
create policy "dispute participants read evidence"
  on public.marketplace_dispute_evidence for select to authenticated
  using (
    exists (
      select 1 from public.marketplace_disputes d
      join public.marketplace_orders o on o.id = d.order_id
      where d.id = dispute_id
        and (o.buyer_id = auth.uid() or o.seller_id = auth.uid() or public.is_marketplace_super_admin())
    )
  );

drop policy if exists "refund participants read refund events" on public.marketplace_refund_events;
create policy "refund participants read refund events"
  on public.marketplace_refund_events for select to authenticated
  using (
    exists (
      select 1 from public.marketplace_orders o
      where o.id = order_id
        and (o.buyer_id = auth.uid() or o.seller_id = auth.uid() or public.is_marketplace_super_admin())
    )
  );

create or replace function public.request_marketplace_cancellation(
  p_order_id uuid,
  p_reason text
)
returns public.marketplace_cancellation_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_order public.marketplace_orders;
  v_request public.marketplace_cancellation_requests;
begin
  if v_user is null then raise exception using errcode='28000', message='Sign in before cancelling an order.'; end if;
  if p_reason is null or char_length(trim(p_reason)) not between 10 and 2000 then
    raise exception using errcode='22023', message='Cancellation reason must be between 10 and 2000 characters.';
  end if;
  select * into v_order from public.marketplace_orders where id=p_order_id for update;
  if not found then raise exception using errcode='P0002', message='Order not found.'; end if;
  if v_user not in (v_order.buyer_id, v_order.seller_id) then raise exception using errcode='42501', message='Only order participants can request cancellation.'; end if;
  if v_order.status in ('completed','cancelled','refunded') then raise exception using errcode='55000', message='This order cannot be cancelled.'; end if;
  insert into public.marketplace_cancellation_requests(order_id, requested_by, reason)
  values(p_order_id, v_user, trim(p_reason))
  returning * into v_request;
  insert into public.marketplace_order_events(order_id, actor_id, event_type, metadata)
  values(p_order_id, v_user, 'cancellation_requested', jsonb_build_object('reason', trim(p_reason)));
  return v_request;
end;
$$;

create or replace function public.respond_marketplace_cancellation(
  p_request_id uuid,
  p_accept boolean
)
returns public.marketplace_cancellation_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_request public.marketplace_cancellation_requests;
  v_order public.marketplace_orders;
begin
  if v_user is null then raise exception using errcode='28000', message='Sign in before responding.'; end if;
  select * into v_request from public.marketplace_cancellation_requests where id=p_request_id for update;
  if not found then raise exception using errcode='P0002', message='Cancellation request not found.'; end if;
  select * into v_order from public.marketplace_orders where id=v_request.order_id for update;
  if v_user not in (v_order.buyer_id, v_order.seller_id) or v_user=v_request.requested_by then
    raise exception using errcode='42501', message='Only the other order participant can respond.';
  end if;
  if v_request.status <> 'requested' then raise exception using errcode='55000', message='This cancellation request is already resolved.'; end if;
  update public.marketplace_cancellation_requests
  set status = case when p_accept then 'accepted' else 'rejected' end,
      counterparty_response = case when p_accept then 'accepted' else 'rejected' end,
      responded_by=v_user,
      responded_at=clock_timestamp(),
      updated_at=clock_timestamp()
  where id=p_request_id
  returning * into v_request;
  if p_accept then
    update public.marketplace_orders
    set status='cancelled', cancelled_at=clock_timestamp(), cancellation_reason=v_request.reason, updated_at=clock_timestamp()
    where id=v_request.order_id;
    insert into public.marketplace_order_events(order_id, actor_id, event_type, from_status, to_status, metadata)
    values(v_request.order_id, v_user, 'cancellation_accepted', v_order.status, 'cancelled', jsonb_build_object('reason', v_request.reason));
  else
    insert into public.marketplace_order_events(order_id, actor_id, event_type, metadata)
    values(v_request.order_id, v_user, 'cancellation_rejected', jsonb_build_object('reason', v_request.reason));
  end if;
  return v_request;
end;
$$;

create or replace function public.open_marketplace_dispute(p_order_id uuid, p_reason text)
returns public.marketplace_disputes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_order public.marketplace_orders;
  v_dispute public.marketplace_disputes;
begin
  if v_user is null then raise exception using errcode='28000', message='Sign in before opening a dispute.'; end if;
  if p_reason is null or char_length(trim(p_reason)) not between 10 and 3000 then
    raise exception using errcode='22023', message='Dispute reason must be between 10 and 3000 characters.';
  end if;
  select * into v_order from public.marketplace_orders where id=p_order_id for update;
  if not found then raise exception using errcode='P0002', message='Order not found.'; end if;
  if v_user <> v_order.buyer_id then raise exception using errcode='42501', message='Only the buyer can open a dispute.'; end if;
  if v_order.status not in ('paid','accepted','in_progress','delivered','revision_requested','disputed') then
    raise exception using errcode='55000', message='This order is not eligible for a dispute.';
  end if;
  insert into public.marketplace_disputes(order_id, opened_by, opened_against, reason)
  values(p_order_id, v_user, v_order.seller_id, trim(p_reason))
  on conflict do nothing
  returning * into v_dispute;
  if v_dispute.id is null then
    select * into v_dispute from public.marketplace_disputes where order_id=p_order_id and status in ('open','under_review');
  else
    update public.marketplace_orders set status='disputed', updated_at=clock_timestamp() where id=p_order_id;
    insert into public.marketplace_order_events(order_id, actor_id, event_type, from_status, to_status, metadata)
    values(p_order_id, v_user, 'dispute_opened', v_order.status, 'disputed', jsonb_build_object('reason', trim(p_reason)));
  end if;
  return v_dispute;
end;
$$;

create or replace function public.resolve_marketplace_dispute(
  p_dispute_id uuid,
  p_resolution text,
  p_refund_amount numeric default null
)
returns public.marketplace_disputes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_dispute public.marketplace_disputes;
  v_order public.marketplace_orders;
begin
  if not public.is_marketplace_super_admin() then raise exception using errcode='42501', message='Only administrators can resolve disputes.'; end if;
  if p_resolution is null or char_length(trim(p_resolution)) not between 10 and 3000 then
    raise exception using errcode='22023', message='Resolution must be between 10 and 3000 characters.'; end if;
  select * into v_dispute from public.marketplace_disputes where id=p_dispute_id for update;
  if not found then raise exception using errcode='P0002', message='Dispute not found.'; end if;
  if v_dispute.status in ('resolved', 'rejected') then
    raise exception using errcode='55000', message='This dispute has already been resolved.';
  end if;
  select * into v_order from public.marketplace_orders where id=v_dispute.order_id for update;
  update public.marketplace_disputes
  set status='resolved', resolution=trim(p_resolution), resolved_by=v_user, resolved_at=clock_timestamp(), updated_at=clock_timestamp()
  where id=p_dispute_id
  returning * into v_dispute;
  if p_refund_amount is not null and p_refund_amount > 0 then
    if p_refund_amount > v_order.subtotal_amount then raise exception using errcode='22003', message='Refund cannot exceed the order subtotal.'; end if;
    insert into public.marketplace_refund_events(order_id, payment_id, actor_id, refund_type, amount, currency, reason)
    select v_order.id, p.id, v_user,
      case when p_refund_amount >= v_order.subtotal_amount then 'full' else 'partial' end,
      p_refund_amount, v_order.currency, trim(p_resolution)
    from public.marketplace_payments p where p.order_id=v_order.id;
    insert into public.marketplace_ledger_entries(order_id, payment_id, owner_id, entry_type, amount, currency)
    select v_order.id, p.id, v_order.buyer_id, 'refund', -p_refund_amount, v_order.currency
    from public.marketplace_payments p where p.order_id=v_order.id
    on conflict (payment_id, entry_type) do update set amount=marketplace_ledger_entries.amount-p_refund_amount;
    update public.marketplace_orders set status='refunded', updated_at=clock_timestamp(), cancelled_at=coalesce(cancelled_at, clock_timestamp()) where id=v_order.id;
  else
    update public.marketplace_orders set status='cancelled', cancelled_at=clock_timestamp(), updated_at=clock_timestamp() where id=v_order.id;
  end if;
  insert into public.marketplace_order_events(order_id, actor_id, event_type, from_status, to_status, metadata)
  values(v_order.id, v_user, 'dispute_resolved', v_order.status,
    case when p_refund_amount is not null and p_refund_amount > 0 then 'refunded' else 'cancelled' end,
    jsonb_build_object('resolution', trim(p_resolution), 'refund_amount', p_refund_amount));
  return v_dispute;
end;
$$;

revoke all on function public.request_marketplace_cancellation(uuid, text) from public, anon, authenticated;
grant execute on function public.request_marketplace_cancellation(uuid, text) to authenticated;
revoke all on function public.respond_marketplace_cancellation(uuid, boolean) from public, anon, authenticated;
grant execute on function public.respond_marketplace_cancellation(uuid, boolean) to authenticated;
revoke all on function public.open_marketplace_dispute(uuid, text) from public, anon, authenticated;
grant execute on function public.open_marketplace_dispute(uuid, text) to authenticated;
revoke all on function public.resolve_marketplace_dispute(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.resolve_marketplace_dispute(uuid, text, numeric) to authenticated;
