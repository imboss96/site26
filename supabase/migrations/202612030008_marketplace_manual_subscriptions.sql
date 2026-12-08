-- Phase 13: seller-enabled weekly/monthly subscriptions with buyer-paid renewals.

alter table public.freelancer_services
  add column if not exists weekly_subscription_enabled boolean not null default false,
  add column if not exists monthly_subscription_enabled boolean not null default false;

create table if not exists public.marketplace_subscriptions (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  service_id uuid references public.freelancer_services(id) on delete set null,
  service_title text not null,
  package_tier text not null check (package_tier in ('basic', 'standard', 'premium')),
  period_unit text not null check (period_unit in ('week', 'month')),
  price_amount numeric(12, 2) not null check (price_amount > 0 and price_amount <= 1000000),
  currency text not null check (currency = 'KES'),
  package_description text not null,
  package_delivery_days integer not null check (package_delivery_days between 1 and 365),
  revisions_allowed integer not null default 1 check (revisions_allowed between 0 and 10),
  status text not null default 'pending_payment' check (status in (
    'pending_payment', 'active', 'past_due', 'cancel_at_period_end', 'cancelled', 'expired'
  )),
  current_period_start timestamptz,
  current_period_end timestamptz,
  next_renewal_at timestamptz,
  grace_period_end timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id)
);

create unique index if not exists marketplace_subscriptions_one_current_plan_idx
  on public.marketplace_subscriptions(buyer_id, service_id, package_tier, period_unit)
  where status in ('pending_payment', 'active', 'past_due', 'cancel_at_period_end');

create index if not exists marketplace_subscriptions_buyer_created_idx
  on public.marketplace_subscriptions(buyer_id, created_at desc);

create table if not exists public.marketplace_subscription_cycles (
  subscription_id uuid not null references public.marketplace_subscriptions(id) on delete restrict,
  order_id uuid not null unique references public.marketplace_orders(id) on delete restrict,
  cycle_number integer not null check (cycle_number > 0),
  period_start timestamptz,
  period_end timestamptz,
  created_at timestamptz not null default now(),
  primary key (subscription_id, cycle_number)
);

create table if not exists public.marketplace_subscription_events (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.marketplace_subscriptions(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (event_type in (
    'created', 'initial_payment_confirmed', 'renewal_created', 'renewal_payment_confirmed',
    'cancel_scheduled', 'cancelled', 'expired'
  )),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.marketplace_subscriptions enable row level security;
alter table public.marketplace_subscription_cycles enable row level security;
alter table public.marketplace_subscription_events enable row level security;
revoke all on public.marketplace_subscriptions from public, anon, authenticated;
revoke all on public.marketplace_subscription_cycles from public, anon, authenticated;
revoke all on public.marketplace_subscription_events from public, anon, authenticated;

create or replace function public.list_marketplace_service_subscription_options(p_service_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(options.period_unit order by options.period_unit), '{}'::text[])
  from (
    select 'week'::text as period_unit
    from public.freelancer_services as service
    where service.id = p_service_id
      and service.status = 'published'
      and service.currency = 'KES'
      and service.weekly_subscription_enabled
      and public.marketplace_seller_is_active(service.seller_id)
    union all
    select 'month'::text
    from public.freelancer_services as service
    where service.id = p_service_id
      and service.status = 'published'
      and service.currency = 'KES'
      and service.monthly_subscription_enabled
      and public.marketplace_seller_is_active(service.seller_id)
  ) as options;
$$;

create or replace function public.create_marketplace_subscription(
  p_service_id uuid,
  p_package_tier text,
  p_period_unit text,
  p_requirements text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buyer_id uuid := auth.uid();
  v_service public.freelancer_services%rowtype;
  v_order_id uuid;
  v_order public.marketplace_orders%rowtype;
  v_subscription_id uuid;
  v_price numeric(12, 2);
  v_delivery_days integer;
begin
  if v_buyer_id is null then
    raise exception using errcode = '28000', message = 'Sign in before starting a subscription.';
  end if;
  if p_period_unit is null or p_period_unit not in ('week', 'month') then
    raise exception using errcode = '22023', message = 'Choose a weekly or monthly subscription.';
  end if;
  if p_package_tier is null or p_package_tier not in ('basic', 'standard', 'premium') then
    raise exception using errcode = '22023', message = 'Choose a valid service package.';
  end if;
  if char_length(trim(coalesce(p_requirements, ''))) not between 10 and 3000 then
    raise exception using errcode = '22023', message = 'Requirements must be between 10 and 3,000 characters.';
  end if;

  select * into v_service
  from public.freelancer_services
  where id = p_service_id
  for update;
  if not found or v_service.status <> 'published' then
    raise exception using errcode = 'P0002', message = 'This service is no longer available.';
  end if;
  if v_service.seller_id = v_buyer_id then
    raise exception using errcode = '22023', message = 'You cannot subscribe to your own service.';
  end if;
  if v_service.currency <> 'KES' then
    raise exception using errcode = '22023', message = 'Subscriptions currently support KES services only.';
  end if;
  if (p_period_unit = 'week' and not v_service.weekly_subscription_enabled)
    or (p_period_unit = 'month' and not v_service.monthly_subscription_enabled) then
    raise exception using errcode = '22023', message = 'This freelancer has not enabled that subscription period.';
  end if;

  if p_package_tier = 'basic' then
    v_price := v_service.price_amount;
    v_delivery_days := v_service.delivery_days;
  elsif p_package_tier = 'standard' then
    v_price := v_service.standard_price_amount;
    v_delivery_days := v_service.standard_delivery_days;
  else
    v_price := v_service.premium_price_amount;
    v_delivery_days := v_service.premium_delivery_days;
  end if;
  if v_price is null or v_delivery_days is null then
    raise exception using errcode = '22023', message = 'That service package is not available.';
  end if;
  if v_price <> round(v_price, 0) then
    raise exception using errcode = '22023', message = 'KES subscriptions must use whole-shilling prices.';
  end if;
  if (p_period_unit = 'week' and v_delivery_days > 7)
    or (p_period_unit = 'month' and v_delivery_days > 28) then
    raise exception using errcode = '22023', message = 'Choose a package whose delivery time fits within the subscription period.';
  end if;
  if exists (
    select 1
    from public.marketplace_subscriptions as subscription
    where subscription.buyer_id = v_buyer_id
      and subscription.service_id = p_service_id
      and subscription.package_tier = p_package_tier
      and subscription.period_unit = p_period_unit
      and subscription.status in ('pending_payment', 'active', 'past_due', 'cancel_at_period_end')
  ) then
    raise exception using errcode = '23505', message = 'You already have a current subscription for this package.';
  end if;

  v_order_id := public.create_marketplace_order(
    p_service_id,
    p_package_tier,
    1,
    p_requirements
  );
  select * into v_order from public.marketplace_orders where id = v_order_id;

  insert into public.marketplace_subscriptions (
    buyer_id, seller_id, service_id, service_title, package_tier, period_unit,
    price_amount, currency, package_description, package_delivery_days, revisions_allowed
  ) values (
    v_buyer_id, v_order.seller_id, v_order.service_id, v_order.service_title, v_order.package_tier,
    p_period_unit, v_order.price_amount, v_order.currency, v_order.package_description,
    v_order.package_delivery_days, v_order.revisions_allowed
  ) returning id into v_subscription_id;

  insert into public.marketplace_subscription_cycles (subscription_id, order_id, cycle_number)
  values (v_subscription_id, v_order_id, 1);
  insert into public.marketplace_subscription_events (subscription_id, actor_id, event_type, metadata)
  values (v_subscription_id, v_buyer_id, 'created', jsonb_build_object('order_id', v_order_id));

  return jsonb_build_object('subscription_id', v_subscription_id, 'order_id', v_order_id);
end;
$$;

create or replace function public.record_marketplace_subscription_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cycle public.marketplace_subscription_cycles%rowtype;
  v_subscription public.marketplace_subscriptions%rowtype;
  v_period_start timestamptz;
  v_period_end timestamptz;
begin
  if old.status is not distinct from new.status then
    return new;
  end if;

  select * into v_cycle
  from public.marketplace_subscription_cycles
  where order_id = new.id;
  if not found then
    return new;
  end if;

  if new.status = 'cancelled' and v_cycle.cycle_number = 1 then
    update public.marketplace_subscriptions
    set status = 'cancelled', cancelled_at = clock_timestamp(), updated_at = clock_timestamp()
    where id = v_cycle.subscription_id and status = 'pending_payment'
    returning * into v_subscription;
    if found then
      insert into public.marketplace_subscription_events (subscription_id, actor_id, event_type, metadata)
      values (
        v_subscription.id,
        null,
        'cancelled',
        jsonb_build_object('order_id', new.id, 'reason', 'initial_order_cancelled')
      );
    end if;
    return new;
  end if;
  if new.status <> 'paid' then
    return new;
  end if;

  select * into v_subscription
  from public.marketplace_subscriptions
  where id = v_cycle.subscription_id
  for update;
  if not found or v_subscription.status in ('cancel_at_period_end', 'cancelled', 'expired') then
    return new;
  end if;
  if v_subscription.status not in ('pending_payment', 'past_due') then
    return new;
  end if;

  v_period_start := case
    when v_cycle.cycle_number = 1 then coalesce(new.paid_at, clock_timestamp())
    else coalesce(v_subscription.current_period_end, new.paid_at, clock_timestamp())
  end;
  v_period_end := case
    when v_subscription.period_unit = 'week' then v_period_start + interval '7 days'
    else v_period_start + interval '1 month'
  end;

  update public.marketplace_subscription_cycles
  set period_start = v_period_start, period_end = v_period_end
  where order_id = new.id;

  update public.marketplace_subscriptions
  set status = 'active',
      current_period_start = v_period_start,
      current_period_end = v_period_end,
      next_renewal_at = v_period_end,
      grace_period_end = v_period_end + interval '7 days',
      updated_at = clock_timestamp()
  where id = v_subscription.id;

  insert into public.marketplace_subscription_events (subscription_id, actor_id, event_type, metadata)
  values (
    v_subscription.id,
    null,
    case when v_cycle.cycle_number = 1 then 'initial_payment_confirmed' else 'renewal_payment_confirmed' end,
    jsonb_build_object('order_id', new.id, 'cycle_number', v_cycle.cycle_number)
  );
  return new;
end;
$$;

drop trigger if exists marketplace_subscription_payment on public.marketplace_orders;
create trigger marketplace_subscription_payment
  after update of status on public.marketplace_orders
  for each row execute function public.record_marketplace_subscription_payment();

create or replace function public.renew_marketplace_subscription(
  p_subscription_id uuid,
  p_requirements text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_subscription public.marketplace_subscriptions%rowtype;
  v_order_id uuid;
  v_existing_order_id uuid;
  v_fee_percent numeric(5, 2);
  v_fee numeric(12, 2);
  v_cycle_number integer;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before renewing a subscription.';
  end if;
  if char_length(trim(coalesce(p_requirements, ''))) not between 10 and 3000 then
    raise exception using errcode = '22023', message = 'Requirements must be between 10 and 3,000 characters.';
  end if;
  select * into v_subscription
  from public.marketplace_subscriptions
  where id = p_subscription_id and buyer_id = v_user_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Subscription not found.';
  end if;
  if v_subscription.status = 'pending_payment' then
    select cycle.order_id into v_existing_order_id
    from public.marketplace_subscription_cycles as cycle
    join public.marketplace_orders as marketplace_order on marketplace_order.id = cycle.order_id
    where cycle.subscription_id = v_subscription.id and marketplace_order.status = 'awaiting_payment'
    order by cycle.cycle_number desc
    limit 1;
    if v_existing_order_id is not null then
      return jsonb_build_object('subscription_id', v_subscription.id, 'order_id', v_existing_order_id, 'status', 'pending_payment');
    end if;
    raise exception using errcode = '55000', message = 'The initial subscription payment must be completed before renewal.';
  end if;
  if v_subscription.status = 'cancel_at_period_end' or v_subscription.status in ('cancelled', 'expired') then
    raise exception using errcode = '55000', message = 'This subscription is not eligible for renewal.';
  end if;
  if v_subscription.current_period_end is null or now() < v_subscription.current_period_end then
    raise exception using errcode = '55000', message = 'Renewal is available when the current paid period ends.';
  end if;
  select cycle.order_id into v_existing_order_id
  from public.marketplace_subscription_cycles as cycle
  join public.marketplace_orders as marketplace_order on marketplace_order.id = cycle.order_id
  where cycle.subscription_id = v_subscription.id
    and cycle.cycle_number > 1
    and marketplace_order.status = 'awaiting_payment'
  order by cycle.cycle_number desc
  limit 1;
  if v_existing_order_id is not null then
    return jsonb_build_object('subscription_id', v_subscription.id, 'order_id', v_existing_order_id, 'status', 'past_due');
  end if;
  if v_subscription.grace_period_end is null or now() > v_subscription.grace_period_end then
    update public.marketplace_subscriptions
    set status = 'expired', updated_at = clock_timestamp()
    where id = v_subscription.id;
    insert into public.marketplace_subscription_events (subscription_id, actor_id, event_type)
    values (v_subscription.id, v_user_id, 'expired');
    return jsonb_build_object('subscription_id', v_subscription.id, 'order_id', null, 'status', 'expired');
  end if;
  if v_subscription.status not in ('active', 'past_due') then
    raise exception using errcode = '55000', message = 'This subscription is not eligible for renewal.';
  end if;
  if not public.marketplace_seller_is_active(v_subscription.seller_id) then
    raise exception using errcode = '55000', message = 'The freelancer is currently unavailable for subscription renewals.';
  end if;

  select platform_fee_percent into v_fee_percent
  from public.marketplace_settings
  where singleton = true;
  v_fee := round(v_subscription.price_amount * coalesce(v_fee_percent, 0) / 100, 2);
  insert into public.marketplace_orders (
    service_id, buyer_id, seller_id, service_title, package_tier,
    package_description, package_delivery_days, price_amount, currency,
    quantity, subtotal_amount, platform_fee_amount, seller_net_amount,
    requirements, revisions_allowed, delivery_deadline
  ) values (
    v_subscription.service_id, v_subscription.buyer_id, v_subscription.seller_id,
    v_subscription.service_title, v_subscription.package_tier,
    v_subscription.package_description, v_subscription.package_delivery_days,
    v_subscription.price_amount, v_subscription.currency,
    1, v_subscription.price_amount, v_fee, v_subscription.price_amount - v_fee,
    trim(p_requirements), v_subscription.revisions_allowed,
    clock_timestamp() + make_interval(days => v_subscription.package_delivery_days)
  ) returning id into v_order_id;

  select coalesce(max(cycle_number), 0) + 1 into v_cycle_number
  from public.marketplace_subscription_cycles
  where subscription_id = v_subscription.id;
  insert into public.marketplace_subscription_cycles (subscription_id, order_id, cycle_number)
  values (v_subscription.id, v_order_id, v_cycle_number);
  insert into public.marketplace_order_events (order_id, actor_id, event_type, to_status, metadata)
  values (v_order_id, v_user_id, 'subscription_renewal_created', 'awaiting_payment', jsonb_build_object('subscription_id', v_subscription.id));
  insert into public.marketplace_subscription_events (subscription_id, actor_id, event_type, metadata)
  values (v_subscription.id, v_user_id, 'renewal_created', jsonb_build_object('order_id', v_order_id, 'cycle_number', v_cycle_number));
  update public.marketplace_subscriptions
  set status = 'past_due', updated_at = clock_timestamp()
  where id = v_subscription.id;

  return jsonb_build_object('subscription_id', v_subscription.id, 'order_id', v_order_id, 'status', 'past_due');
end;
$$;

create or replace function public.cancel_marketplace_subscription(p_subscription_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_subscription public.marketplace_subscriptions%rowtype;
  v_pending_order_id uuid;
  v_pending_order_status text;
  v_payment_status text;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before cancelling a subscription.';
  end if;

  select id, buyer_id into v_subscription.id, v_subscription.buyer_id
  from public.marketplace_subscriptions
  where id = p_subscription_id and buyer_id = v_user_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Subscription not found.';
  end if;

  if v_subscription.id is not null then
    select cycle.order_id into v_pending_order_id
    from public.marketplace_subscription_cycles as cycle
    join public.marketplace_orders as marketplace_order on marketplace_order.id = cycle.order_id
    where cycle.subscription_id = p_subscription_id and marketplace_order.status = 'awaiting_payment'
    order by cycle.cycle_number
    limit 1;
  end if;

  if v_pending_order_id is not null then
    select status into v_pending_order_status
    from public.marketplace_orders where id = v_pending_order_id for update;
    select payment.status into v_payment_status
    from public.marketplace_payments as payment
    where payment.order_id = v_pending_order_id;
    if v_pending_order_status = 'awaiting_payment'
      and v_payment_status in ('pending', 'initiating') then
      raise exception using errcode = '55000', message = 'A payment is in progress. Wait for its result before cancelling this subscription.';
    end if;
  end if;

  select * into v_subscription
  from public.marketplace_subscriptions
  where id = p_subscription_id and buyer_id = v_user_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Subscription not found.';
  end if;
  if v_subscription.status in ('cancelled', 'expired') then
    return v_subscription.status;
  end if;
  if v_subscription.status = 'pending_payment' then
    if v_pending_order_id is not null and v_pending_order_status = 'awaiting_payment' then
      perform public.transition_marketplace_order(v_pending_order_id, 'cancelled', 'Subscription cancelled before first payment.');
    end if;
    update public.marketplace_subscriptions
    set status = 'cancelled', cancelled_at = clock_timestamp(), updated_at = clock_timestamp()
    where id = v_subscription.id and status = 'pending_payment';
    if found then
      insert into public.marketplace_subscription_events (subscription_id, actor_id, event_type)
      values (v_subscription.id, v_user_id, 'cancelled');
    end if;
    return 'cancelled';
  end if;
  if v_subscription.status in ('active', 'past_due')
    and v_subscription.current_period_end > now()
    and v_subscription.status = 'active' then
    update public.marketplace_subscriptions
    set status = 'cancel_at_period_end', updated_at = clock_timestamp()
    where id = v_subscription.id;
    insert into public.marketplace_subscription_events (subscription_id, actor_id, event_type)
    values (v_subscription.id, v_user_id, 'cancel_scheduled');
    return 'cancel_at_period_end';
  end if;

  update public.marketplace_subscriptions
  set status = 'cancelled', cancelled_at = clock_timestamp(), updated_at = clock_timestamp()
  where id = v_subscription.id;
  insert into public.marketplace_subscription_events (subscription_id, actor_id, event_type)
  values (v_subscription.id, v_user_id, 'cancelled');
  return 'cancelled';
end;
$$;

create or replace function public.get_my_marketplace_subscriptions()
returns table (
  id uuid,
  service_title text,
  package_tier text,
  period_unit text,
  price_amount numeric,
  currency text,
  status text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  next_renewal_at timestamptz,
  grace_period_end timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in to view your subscriptions.';
  end if;
  update public.marketplace_subscriptions as subscription
  set status = 'past_due', updated_at = clock_timestamp()
  where subscription.buyer_id = v_user_id
    and subscription.status = 'active'
    and subscription.current_period_end <= now();
  update public.marketplace_subscriptions as subscription
  set status = 'expired', updated_at = clock_timestamp()
  where subscription.buyer_id = v_user_id
    and subscription.status = 'past_due'
    and subscription.grace_period_end < now()
    and not exists (
      select 1
      from public.marketplace_subscription_cycles as cycle
      join public.marketplace_orders as marketplace_order on marketplace_order.id = cycle.order_id
      where cycle.subscription_id = subscription.id
        and cycle.cycle_number > 1
        and marketplace_order.status = 'awaiting_payment'
    );
  update public.marketplace_subscriptions as subscription
  set status = 'cancelled', cancelled_at = clock_timestamp(), updated_at = clock_timestamp()
  where subscription.buyer_id = v_user_id
    and subscription.status = 'cancel_at_period_end'
    and subscription.current_period_end <= now();

  return query
  select subscription.id, subscription.service_title, subscription.package_tier,
    subscription.period_unit, subscription.price_amount, subscription.currency,
    subscription.status, subscription.current_period_start, subscription.current_period_end,
    subscription.next_renewal_at, subscription.grace_period_end, subscription.created_at
  from public.marketplace_subscriptions as subscription
  where subscription.buyer_id = v_user_id
  order by subscription.created_at desc;
end;
$$;

revoke all on function public.list_marketplace_service_subscription_options(uuid) from public;
grant execute on function public.list_marketplace_service_subscription_options(uuid) to anon, authenticated;
revoke all on function public.create_marketplace_subscription(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.create_marketplace_subscription(uuid, text, text, text) to authenticated;
revoke all on function public.record_marketplace_subscription_payment() from public, anon, authenticated;
revoke all on function public.renew_marketplace_subscription(uuid, text) from public, anon, authenticated;
grant execute on function public.renew_marketplace_subscription(uuid, text) to authenticated;
revoke all on function public.cancel_marketplace_subscription(uuid) from public, anon, authenticated;
grant execute on function public.cancel_marketplace_subscription(uuid) to authenticated;
revoke all on function public.get_my_marketplace_subscriptions() from public, anon, authenticated;
grant execute on function public.get_my_marketplace_subscriptions() to authenticated;

notify pgrst, 'reload schema';
