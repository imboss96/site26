-- Phase 11: seller earnings ledger and balance reads. Marketplace withdrawals remain deferred.

create table if not exists public.marketplace_earnings_ledger (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete restrict,
  order_id uuid not null references public.marketplace_orders(id) on delete restrict,
  payment_id uuid references public.marketplace_payments(id) on delete restrict,
  refund_event_id uuid references public.marketplace_refund_events(id) on delete restrict,
  event_key text not null unique,
  event_type text not null check (event_type in (
    'sale_pending',
    'pending_release',
    'dispute_hold',
    'cancellation_hold',
    'reserve_release',
    'sale_cleared',
    'refund_deduction'
  )),
  balance_bucket text not null check (balance_bucket in ('pending', 'cleared', 'reserved')),
  amount numeric(12, 2) not null check (amount <> 0),
  currency text not null,
  gross_amount numeric(12, 2),
  platform_fee_amount numeric(12, 2),
  created_at timestamptz not null default now()
);

create index if not exists marketplace_earnings_ledger_seller_currency_created_idx
  on public.marketplace_earnings_ledger (seller_id, currency, created_at desc);
create index if not exists marketplace_earnings_ledger_order_created_idx
  on public.marketplace_earnings_ledger (order_id, created_at desc);

alter table public.marketplace_earnings_ledger enable row level security;
revoke all on public.marketplace_earnings_ledger from anon, authenticated;
grant select on public.marketplace_earnings_ledger to authenticated;
grant all on public.marketplace_earnings_ledger to service_role;

drop policy if exists "sellers view their marketplace earnings" on public.marketplace_earnings_ledger;
create policy "sellers view their marketplace earnings"
  on public.marketplace_earnings_ledger for select to authenticated
  using (seller_id = auth.uid() or public.is_marketplace_super_admin());

create or replace function public.record_marketplace_earnings_order_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment_id uuid;
  v_has_sale boolean;
  v_has_resolved_dispute boolean;
  v_pending_balance numeric(12, 2);
  v_reserved_balance numeric(12, 2);
begin
  if new.status is not distinct from old.status
    and new.status not in ('cancelled', 'refunded') then
    return new;
  end if;

  select payment.id
  into v_payment_id
  from public.marketplace_payments as payment
  where payment.order_id = new.id
    and payment.status in ('paid', 'refunded')
  limit 1;

  if v_payment_id is null then
    return new;
  end if;

  if new.status in ('cancelled', 'refunded') then
    select exists (
      select 1
      from public.marketplace_disputes as dispute
      where dispute.order_id = new.id
        and dispute.status = 'resolved'
    )
    into v_has_resolved_dispute;

    if v_has_resolved_dispute then
      select coalesce(sum(entry.amount), 0)
      into v_reserved_balance
      from public.marketplace_earnings_ledger as entry
      where entry.order_id = new.id
        and entry.balance_bucket = 'reserved';

      if v_reserved_balance > 0 then
        insert into public.marketplace_earnings_ledger (
          seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency
        )
        values (
          new.seller_id, new.id, v_payment_id, 'dispute-resolution-reserve-release:' || new.id::text,
          'reserve_release', 'reserved', -v_reserved_balance, new.currency
        )
        on conflict (event_key) do nothing;

        insert into public.marketplace_earnings_ledger (
          seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency
        )
        values (
          new.seller_id, new.id, v_payment_id, 'dispute-resolution-cleared:' || new.id::text,
          'sale_cleared', 'cleared', v_reserved_balance, new.currency
        )
        on conflict (event_key) do nothing;
      end if;
      return new;
    end if;

    if new.status is not distinct from old.status then
      return new;
    end if;
  end if;

  if new.status = 'paid' then
    if new.seller_net_amount <= 0 then
      return new;
    end if;

    insert into public.marketplace_earnings_ledger (
      seller_id, order_id, payment_id, event_key, event_type, balance_bucket,
      amount, currency, gross_amount, platform_fee_amount
    )
    values (
      new.seller_id, new.id, v_payment_id, 'sale-pending:' || new.id::text,
      'sale_pending', 'pending', new.seller_net_amount, new.currency,
      new.subtotal_amount, new.platform_fee_amount
    )
    on conflict (event_key) do nothing;
    return new;
  end if;

  select exists (
    select 1
    from public.marketplace_earnings_ledger as entry
    where entry.order_id = new.id
      and entry.event_type = 'sale_pending'
  )
  into v_has_sale;

  if not v_has_sale then
    return new;
  end if;

  if new.status = 'completed' then
    insert into public.marketplace_earnings_ledger (
      seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency
    )
    values (
      new.seller_id, new.id, v_payment_id, 'completion-pending-release:' || new.id::text,
      'pending_release', 'pending', -new.seller_net_amount, new.currency
    )
    on conflict (event_key) do nothing;

    insert into public.marketplace_earnings_ledger (
      seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency
    )
    values (
      new.seller_id, new.id, v_payment_id, 'completion-cleared:' || new.id::text,
      'sale_cleared', 'cleared', new.seller_net_amount, new.currency
    )
    on conflict (event_key) do nothing;
    return new;
  end if;

  if new.status in ('disputed', 'cancelled', 'refunded') then
    if old.status = 'disputed' then
      return new;
    end if;

    select coalesce(sum(entry.amount), 0)
    into v_pending_balance
    from public.marketplace_earnings_ledger as entry
    where entry.order_id = new.id
      and entry.balance_bucket = 'pending';

    if v_pending_balance > 0 then
      insert into public.marketplace_earnings_ledger (
        seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency
      )
      values (
        new.seller_id, new.id, v_payment_id, 'hold-pending-release:' || new.id::text,
        'pending_release', 'pending', -v_pending_balance, new.currency
      )
      on conflict (event_key) do nothing;

      insert into public.marketplace_earnings_ledger (
        seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency
      )
      values (
        new.seller_id, new.id, v_payment_id, 'hold-reserve:' || new.id::text,
        case when new.status = 'disputed' then 'dispute_hold' else 'cancellation_hold' end,
        'reserved', v_pending_balance, new.currency
      )
      on conflict (event_key) do nothing;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.record_marketplace_earnings_refund()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.marketplace_orders;
  v_payment_id uuid;
  v_refund_share numeric(12, 2);
  v_bucket text;
begin
  if new.refund_type = 'commission_reversal' then
    return new;
  end if;

  select *
  into v_order
  from public.marketplace_orders as marketplace_order
  where marketplace_order.id = new.order_id;

  if not found or v_order.subtotal_amount <= 0 or v_order.seller_net_amount <= 0 then
    return new;
  end if;

  select payment.id
  into v_payment_id
  from public.marketplace_payments as payment
  where payment.order_id = new.order_id
  limit 1;

  v_refund_share := least(
    v_order.seller_net_amount,
    round(v_order.seller_net_amount * new.amount / v_order.subtotal_amount, 2)
  );
  if v_refund_share <= 0 then
    return new;
  end if;

  v_bucket := case
    when v_order.status = 'disputed' then 'reserved'
    when v_order.status = 'completed' then 'cleared'
    when v_order.status in ('cancelled', 'refunded') and exists (
      select 1
      from public.marketplace_disputes as dispute
      where dispute.order_id = v_order.id
        and dispute.status = 'resolved'
    ) then 'cleared'
    when v_order.status in ('cancelled', 'refunded') then 'reserved'
    else 'pending'
  end;

  insert into public.marketplace_earnings_ledger (
    seller_id, order_id, payment_id, refund_event_id, event_key, event_type,
    balance_bucket, amount, currency
  )
  values (
    v_order.seller_id, v_order.id, v_payment_id, new.id, 'refund:' || new.id::text,
    'refund_deduction', v_bucket, -v_refund_share, v_order.currency
  )
  on conflict (event_key) do nothing;

  return new;
end;
$$;

drop trigger if exists marketplace_earnings_order_transition on public.marketplace_orders;
create trigger marketplace_earnings_order_transition
  after update of status on public.marketplace_orders
  for each row execute function public.record_marketplace_earnings_order_transition();

drop trigger if exists marketplace_earnings_refund_insert on public.marketplace_refund_events;
create trigger marketplace_earnings_refund_insert
  after insert on public.marketplace_refund_events
  for each row execute function public.record_marketplace_earnings_refund();

insert into public.marketplace_earnings_ledger (
  seller_id, order_id, payment_id, event_key, event_type, balance_bucket,
  amount, currency, gross_amount, platform_fee_amount, created_at
)
select
  marketplace_order.seller_id,
  marketplace_order.id,
  payment.id,
  'sale-pending:' || marketplace_order.id::text,
  'sale_pending',
  'pending',
  marketplace_order.seller_net_amount,
  marketplace_order.currency,
  marketplace_order.subtotal_amount,
  marketplace_order.platform_fee_amount,
  coalesce(payment.paid_at, marketplace_order.paid_at, marketplace_order.created_at)
from public.marketplace_orders as marketplace_order
join public.marketplace_payments as payment on payment.order_id = marketplace_order.id
where marketplace_order.status <> 'awaiting_payment'
  and marketplace_order.seller_net_amount > 0
  and payment.status in ('paid', 'refunded')
on conflict (event_key) do nothing;

insert into public.marketplace_earnings_ledger (
  seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency, created_at
)
select
  marketplace_order.seller_id,
  marketplace_order.id,
  payment.id,
  'completion-pending-release:' || marketplace_order.id::text,
  'pending_release',
  'pending',
  -marketplace_order.seller_net_amount,
  marketplace_order.currency,
  coalesce(marketplace_order.completed_at, marketplace_order.updated_at)
from public.marketplace_orders as marketplace_order
join public.marketplace_payments as payment on payment.order_id = marketplace_order.id
where marketplace_order.status = 'completed'
  and marketplace_order.seller_net_amount > 0
  and payment.status in ('paid', 'refunded')
on conflict (event_key) do nothing;

insert into public.marketplace_earnings_ledger (
  seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency, created_at
)
select
  marketplace_order.seller_id,
  marketplace_order.id,
  payment.id,
  'completion-cleared:' || marketplace_order.id::text,
  'sale_cleared',
  'cleared',
  marketplace_order.seller_net_amount,
  marketplace_order.currency,
  coalesce(marketplace_order.completed_at, marketplace_order.updated_at)
from public.marketplace_orders as marketplace_order
join public.marketplace_payments as payment on payment.order_id = marketplace_order.id
where marketplace_order.status = 'completed'
  and marketplace_order.seller_net_amount > 0
  and payment.status in ('paid', 'refunded')
on conflict (event_key) do nothing;

insert into public.marketplace_earnings_ledger (
  seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency, created_at
)
select
  marketplace_order.seller_id,
  marketplace_order.id,
  payment.id,
  'hold-pending-release:' || marketplace_order.id::text,
  'pending_release',
  'pending',
  -marketplace_order.seller_net_amount,
  marketplace_order.currency,
  marketplace_order.updated_at
from public.marketplace_orders as marketplace_order
join public.marketplace_payments as payment on payment.order_id = marketplace_order.id
where marketplace_order.status in ('disputed', 'cancelled', 'refunded')
  and marketplace_order.seller_net_amount > 0
  and payment.status in ('paid', 'refunded')
on conflict (event_key) do nothing;

insert into public.marketplace_earnings_ledger (
  seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency, created_at
)
select
  marketplace_order.seller_id,
  marketplace_order.id,
  payment.id,
  'hold-reserve:' || marketplace_order.id::text,
  case
    when marketplace_order.status = 'disputed'
      or exists (
        select 1
        from public.marketplace_disputes as dispute
        where dispute.order_id = marketplace_order.id
      )
      then 'dispute_hold'
    else 'cancellation_hold'
  end,
  'reserved',
  marketplace_order.seller_net_amount,
  marketplace_order.currency,
  marketplace_order.updated_at
from public.marketplace_orders as marketplace_order
join public.marketplace_payments as payment on payment.order_id = marketplace_order.id
where marketplace_order.status in ('disputed', 'cancelled', 'refunded')
  and marketplace_order.seller_net_amount > 0
  and payment.status in ('paid', 'refunded')
on conflict (event_key) do nothing;

insert into public.marketplace_earnings_ledger (
  seller_id, order_id, payment_id, refund_event_id, event_key, event_type,
  balance_bucket, amount, currency, created_at
)
select
  marketplace_order.seller_id,
  marketplace_order.id,
  refund.payment_id,
  refund.id,
  'refund:' || refund.id::text,
  'refund_deduction',
  case
    when marketplace_order.status in ('disputed', 'cancelled', 'refunded') then 'reserved'
    when marketplace_order.status = 'completed' then 'cleared'
    else 'pending'
  end,
  -least(
    marketplace_order.seller_net_amount,
    round(marketplace_order.seller_net_amount * refund.amount / marketplace_order.subtotal_amount, 2)
  ),
  marketplace_order.currency,
  refund.created_at
from public.marketplace_refund_events as refund
join public.marketplace_orders as marketplace_order on marketplace_order.id = refund.order_id
where refund.refund_type <> 'commission_reversal'
  and marketplace_order.subtotal_amount > 0
  and marketplace_order.seller_net_amount > 0
on conflict (event_key) do nothing;

with resolved_reserves as (
  select
    entry.seller_id,
    entry.order_id,
    entry.currency,
    payment.id as payment_id,
    sum(entry.amount) as reserved_amount,
    coalesce(
      (
        select max(dispute.resolved_at)
        from public.marketplace_disputes as dispute
        where dispute.order_id = entry.order_id
          and dispute.status = 'resolved'
      ),
      marketplace_order.updated_at
    ) as resolved_at
  from public.marketplace_earnings_ledger as entry
  join public.marketplace_orders as marketplace_order on marketplace_order.id = entry.order_id
  join public.marketplace_payments as payment on payment.order_id = entry.order_id
  where entry.balance_bucket = 'reserved'
    and marketplace_order.status in ('cancelled', 'refunded')
    and exists (
      select 1
      from public.marketplace_disputes as dispute
      where dispute.order_id = entry.order_id
        and dispute.status = 'resolved'
    )
  group by entry.seller_id, entry.order_id, entry.currency, payment.id, marketplace_order.updated_at
  having sum(entry.amount) > 0
)
insert into public.marketplace_earnings_ledger (
  seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency, created_at
)
select
  seller_id,
  order_id,
  payment_id,
  'dispute-resolution-reserve-release:' || order_id::text,
  'reserve_release',
  'reserved',
  -reserved_amount,
  currency,
  resolved_at
from resolved_reserves
on conflict (event_key) do nothing;

insert into public.marketplace_earnings_ledger (
  seller_id, order_id, payment_id, event_key, event_type, balance_bucket, amount, currency, created_at
)
select
  reserve_release.seller_id,
  reserve_release.order_id,
  reserve_release.payment_id,
  'dispute-resolution-cleared:' || reserve_release.order_id::text,
  'sale_cleared',
  'cleared',
  -reserve_release.amount,
  reserve_release.currency,
  reserve_release.created_at
from public.marketplace_earnings_ledger as reserve_release
where reserve_release.event_type = 'reserve_release'
  and reserve_release.event_key like 'dispute-resolution-reserve-release:%'
on conflict (event_key) do nothing;

revoke all on function public.record_marketplace_earnings_order_transition() from public, anon, authenticated;
revoke all on function public.record_marketplace_earnings_refund() from public, anon, authenticated;

create or replace function public.get_my_marketplace_earnings_summary()
returns table (
  currency text,
  pending_balance numeric,
  cleared_balance numeric,
  reserved_balance numeric,
  lifetime_sales numeric,
  platform_fee_total numeric,
  refund_deductions numeric,
  lifetime_cleared numeric,
  cleared_order_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    entry.currency,
    coalesce(sum(entry.amount) filter (where entry.balance_bucket = 'pending'), 0),
    coalesce(sum(entry.amount) filter (where entry.balance_bucket = 'cleared'), 0),
    coalesce(sum(entry.amount) filter (where entry.balance_bucket = 'reserved'), 0),
    coalesce(sum(entry.gross_amount) filter (where entry.event_type = 'sale_pending'), 0),
    coalesce(sum(entry.platform_fee_amount) filter (where entry.event_type = 'sale_pending'), 0),
    coalesce(sum(-entry.amount) filter (where entry.event_type = 'refund_deduction'), 0),
    coalesce(sum(entry.amount) filter (where entry.event_type = 'sale_cleared'), 0),
    count(distinct entry.order_id) filter (where entry.event_type = 'sale_cleared')
  from public.marketplace_earnings_ledger as entry
  where entry.seller_id = auth.uid()
  group by entry.currency
  order by entry.currency;
$$;

create or replace function public.list_my_marketplace_earnings_ledger(p_limit integer default 25)
returns table (
  id uuid,
  order_id uuid,
  service_title text,
  event_type text,
  balance_bucket text,
  amount numeric,
  currency text,
  gross_amount numeric,
  platform_fee_amount numeric,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    entry.id,
    entry.order_id,
    marketplace_order.service_title,
    entry.event_type,
    entry.balance_bucket,
    entry.amount,
    entry.currency,
    entry.gross_amount,
    entry.platform_fee_amount,
    entry.created_at
  from public.marketplace_earnings_ledger as entry
  join public.marketplace_orders as marketplace_order on marketplace_order.id = entry.order_id
  where entry.seller_id = auth.uid()
  order by entry.created_at desc, entry.id desc
  limit greatest(1, least(coalesce(p_limit, 25), 100));
$$;

revoke all on function public.get_my_marketplace_earnings_summary() from public, anon, authenticated;
grant execute on function public.get_my_marketplace_earnings_summary() to authenticated;
revoke all on function public.list_my_marketplace_earnings_ledger(integer) from public, anon, authenticated;
grant execute on function public.list_my_marketplace_earnings_ledger(integer) to authenticated;
