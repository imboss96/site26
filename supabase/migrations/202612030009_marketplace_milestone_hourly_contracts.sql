-- Phase 13: individually paid milestones and buyer-approved hourly invoices.

create table if not exists public.marketplace_contracts (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.freelancer_service_conversations(id) on delete restrict,
  service_id uuid references public.freelancer_services(id) on delete set null,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(trim(title)) between 5 and 120),
  scope text not null check (char_length(trim(scope)) between 10 and 3000),
  contract_type text not null check (contract_type in ('milestone', 'hourly')),
  currency text not null default 'KES' check (currency = 'KES'),
  hourly_rate_kes integer,
  status text not null default 'sent' check (status in ('sent', 'active', 'rejected', 'expired', 'completed', 'cancelled')),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id),
  check (
    (contract_type = 'hourly' and hourly_rate_kes between 1 and 100000)
    or (contract_type = 'milestone' and hourly_rate_kes is null)
  )
);

create index if not exists marketplace_contracts_conversation_created_idx
  on public.marketplace_contracts(conversation_id, created_at desc);
create index if not exists marketplace_contracts_buyer_status_idx
  on public.marketplace_contracts(buyer_id, status, created_at desc);
create index if not exists marketplace_contracts_seller_status_idx
  on public.marketplace_contracts(seller_id, status, created_at desc);

create table if not exists public.marketplace_contract_milestones (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.marketplace_contracts(id) on delete restrict,
  position integer not null check (position between 1 and 10),
  title text not null check (char_length(trim(title)) between 3 and 120),
  description text not null check (char_length(trim(description)) between 10 and 3000),
  amount_kes integer not null check (amount_kes between 1 and 1000000),
  delivery_days integer not null check (delivery_days between 1 and 365),
  status text not null default 'pending' check (status in ('pending', 'awaiting_payment', 'paid', 'completed')),
  order_id uuid unique references public.marketplace_orders(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (contract_id, position)
);

create table if not exists public.marketplace_contract_time_entries (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.marketplace_contracts(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  hours numeric(5, 2) not null check (hours > 0 and hours <= 24 and hours * 4 = trunc(hours * 4)),
  description text not null check (char_length(trim(description)) between 10 and 1000),
  amount_kes integer not null check (amount_kes between 1 and 1000000),
  status text not null default 'submitted' check (status in ('submitted', 'rejected', 'approved', 'invoiced', 'paid', 'completed')),
  order_id uuid unique references public.marketplace_orders(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists marketplace_contract_milestones_contract_position_idx
  on public.marketplace_contract_milestones(contract_id, position);
create index if not exists marketplace_contract_time_entries_contract_created_idx
  on public.marketplace_contract_time_entries(contract_id, created_at desc);

create table if not exists public.marketplace_contract_events (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.marketplace_contracts(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (event_type in (
    'created', 'accepted', 'rejected', 'milestone_order_created', 'milestone_paid',
    'milestone_completed', 'time_submitted', 'time_approved', 'time_rejected',
    'hourly_invoice_created', 'hourly_invoice_paid', 'hourly_invoice_completed',
    'hourly_contract_completed', 'order_cancelled', 'cancelled'
  )),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.marketplace_contracts enable row level security;
alter table public.marketplace_contract_milestones enable row level security;
alter table public.marketplace_contract_time_entries enable row level security;
alter table public.marketplace_contract_events enable row level security;
revoke all on public.marketplace_contracts, public.marketplace_contract_milestones,
  public.marketplace_contract_time_entries, public.marketplace_contract_events
  from public, anon, authenticated;
grant select on public.marketplace_contracts, public.marketplace_contract_milestones,
  public.marketplace_contract_time_entries, public.marketplace_contract_events
  to authenticated;

drop policy if exists "contract participants read contracts" on public.marketplace_contracts;
create policy "contract participants read contracts"
  on public.marketplace_contracts for select to authenticated
  using (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_marketplace_super_admin());

drop policy if exists "contract participants read milestones" on public.marketplace_contract_milestones;
create policy "contract participants read milestones"
  on public.marketplace_contract_milestones for select to authenticated
  using (exists (
    select 1 from public.marketplace_contracts as contract
    where contract.id = contract_id
      and (contract.buyer_id = auth.uid() or contract.seller_id = auth.uid() or public.is_marketplace_super_admin())
  ));

drop policy if exists "contract participants read time entries" on public.marketplace_contract_time_entries;
create policy "contract participants read time entries"
  on public.marketplace_contract_time_entries for select to authenticated
  using (exists (
    select 1 from public.marketplace_contracts as contract
    where contract.id = contract_id
      and (contract.buyer_id = auth.uid() or contract.seller_id = auth.uid() or public.is_marketplace_super_admin())
  ));

drop policy if exists "contract participants read contract events" on public.marketplace_contract_events;
create policy "contract participants read contract events"
  on public.marketplace_contract_events for select to authenticated
  using (exists (
    select 1 from public.marketplace_contracts as contract
    where contract.id = contract_id
      and (contract.buyer_id = auth.uid() or contract.seller_id = auth.uid() or public.is_marketplace_super_admin())
  ));

create or replace function public.create_marketplace_contract(
  p_conversation_id uuid,
  p_title text,
  p_scope text,
  p_contract_type text,
  p_hourly_rate_kes integer,
  p_milestones jsonb,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_conversation public.freelancer_service_conversations%rowtype;
  v_contract_id uuid;
  v_item jsonb;
  v_index integer;
  v_title text;
  v_description text;
  v_amount integer;
  v_delivery_days integer;
  v_total bigint := 0;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before creating a contract.';
  end if;
  if char_length(trim(coalesce(p_title, ''))) not between 5 and 120
    or char_length(trim(coalesce(p_scope, ''))) not between 10 and 3000 then
    raise exception using errcode = '22023', message = 'Enter a contract title and scope within the allowed lengths.';
  end if;
  if p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '30 days' then
    raise exception using errcode = '22023', message = 'Contract offers must expire within the next 30 days.';
  end if;
  if p_contract_type is null or p_contract_type not in ('milestone', 'hourly') then
    raise exception using errcode = '22023', message = 'Choose a milestone or hourly contract.';
  end if;
  if p_contract_type = 'hourly' and (p_hourly_rate_kes is null or p_hourly_rate_kes not between 1 and 100000) then
    raise exception using errcode = '22023', message = 'Enter a valid KES hourly rate.';
  end if;
  if p_contract_type = 'milestone' and coalesce(jsonb_typeof(p_milestones), '') <> 'array' then
    raise exception using errcode = '22023', message = 'Add milestone details to this contract.';
  end if;
  if p_contract_type = 'milestone' and jsonb_array_length(p_milestones) not between 1 and 10 then
    raise exception using errcode = '22023', message = 'A milestone contract must contain 1 to 10 milestones.';
  end if;
  if p_contract_type = 'hourly' and p_milestones is not null and p_milestones <> '[]'::jsonb then
    raise exception using errcode = '22023', message = 'Hourly contracts cannot include fixed-price milestones.';
  end if;

  select * into v_conversation
  from public.freelancer_service_conversations
  where id = p_conversation_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Conversation not found.';
  end if;
  if v_conversation.seller_id <> v_user_id then
    raise exception using errcode = '42501', message = 'Only the freelancer can send a contract proposal.';
  end if;
  if not public.marketplace_seller_is_active(v_conversation.seller_id) then
    raise exception using errcode = '55000', message = 'The freelancer is not currently accepting contracts.';
  end if;

  insert into public.marketplace_contracts (
    conversation_id, service_id, buyer_id, seller_id, title, scope,
    contract_type, hourly_rate_kes, expires_at
  ) values (
    p_conversation_id, v_conversation.service_id, v_conversation.buyer_id, v_conversation.seller_id,
    trim(p_title), trim(p_scope), p_contract_type,
    case when p_contract_type = 'hourly' then p_hourly_rate_kes else null end,
    p_expires_at
  ) returning id into v_contract_id;

  if p_contract_type = 'milestone' then
    for v_index in 0..jsonb_array_length(p_milestones) - 1 loop
      v_item := p_milestones -> v_index;
      v_title := trim(coalesce(v_item ->> 'title', ''));
      v_description := trim(coalesce(v_item ->> 'description', ''));
      v_amount := nullif(v_item ->> 'amount_kes', '')::integer;
      v_delivery_days := nullif(v_item ->> 'delivery_days', '')::integer;
      if char_length(v_title) not between 3 and 120
        or char_length(v_description) not between 10 and 3000
        or v_amount is null or v_amount not between 1 and 1000000
        or v_delivery_days is null or v_delivery_days not between 1 and 365 then
        raise exception using errcode = '22023', message = 'Each milestone needs a title, scope, whole-shilling price, and delivery time.';
      end if;
      v_total := v_total + v_amount;
      if v_total > 1000000 then
        raise exception using errcode = '22023', message = 'The total milestone contract cannot exceed KES 1,000,000.';
      end if;
      insert into public.marketplace_contract_milestones (
        contract_id, position, title, description, amount_kes, delivery_days
      ) values (
        v_contract_id, v_index + 1, v_title, v_description, v_amount, v_delivery_days
      );
    end loop;
  end if;

  insert into public.marketplace_contract_events (contract_id, actor_id, event_type, metadata)
  values (
    v_contract_id,
    v_user_id,
    'created',
    jsonb_build_object('contract_type', p_contract_type, 'title', trim(p_title))
  );
  perform public.enqueue_marketplace_notification(
    v_conversation.buyer_id,
    'contract:' || v_contract_id::text || ':proposal',
    'marketplace_contract',
    'New contract proposal',
    'A freelancer sent you a ' || p_contract_type || ' contract: ' || trim(p_title) || '.',
    'contract',
    v_contract_id,
    '/?conversationId=' || p_conversation_id::text
  );
  return v_contract_id;
end;
$$;

create or replace function public.respond_to_marketplace_contract(p_contract_id uuid, p_action text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_contract public.marketplace_contracts%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before responding to a contract.';
  end if;
  select * into v_contract
  from public.marketplace_contracts
  where id = p_contract_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Contract not found.';
  end if;
  if v_contract.buyer_id <> v_user_id then
    raise exception using errcode = '42501', message = 'Only the buyer can respond to this contract.';
  end if;
  if v_contract.status <> 'sent' then
    raise exception using errcode = '55000', message = 'This contract offer is no longer available.';
  end if;
  if v_contract.expires_at <= now() then
    update public.marketplace_contracts
    set status = 'expired', updated_at = clock_timestamp()
    where id = v_contract.id;
    return 'expired';
  end if;
  if p_action is null or p_action not in ('accept', 'reject') then
    raise exception using errcode = '22023', message = 'Choose accept or reject.';
  end if;
  if p_action = 'accept' and not public.marketplace_seller_is_active(v_contract.seller_id) then
    raise exception using errcode = '55000', message = 'The freelancer is not currently accepting contracts.';
  end if;

  update public.marketplace_contracts
  set status = case when p_action = 'accept' then 'active' else 'rejected' end,
      accepted_at = case when p_action = 'accept' then clock_timestamp() else null end,
      updated_at = clock_timestamp()
  where id = v_contract.id;
  insert into public.marketplace_contract_events (contract_id, actor_id, event_type)
  values (v_contract.id, v_user_id, case when p_action = 'accept' then 'accepted' else 'rejected' end);
  perform public.enqueue_marketplace_notification(
    v_contract.seller_id,
    'contract:' || v_contract.id::text || ':response:' || p_action,
    'marketplace_contract',
    case when p_action = 'accept' then 'Contract accepted' else 'Contract declined' end,
    'The buyer ' || case when p_action = 'accept' then 'accepted' else 'declined' end || ' your contract: ' || v_contract.title || '.',
    'contract',
    v_contract.id,
    '/?conversationId=' || v_contract.conversation_id::text
  );
  return case when p_action = 'accept' then 'active' else 'rejected' end;
end;
$$;

create or replace function public.cancel_marketplace_contract(p_contract_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_contract public.marketplace_contracts%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before cancelling a contract.';
  end if;
  select * into v_contract
  from public.marketplace_contracts
  where id = p_contract_id and (buyer_id = v_user_id or seller_id = v_user_id)
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Contract not found.';
  end if;
  if v_contract.status in ('completed', 'rejected', 'expired', 'cancelled') then
    return v_contract.status;
  end if;
  if exists (
    select 1 from public.marketplace_contract_milestones as milestone
    where milestone.contract_id = v_contract.id
      and milestone.status in ('awaiting_payment', 'paid')
  ) or exists (
    select 1 from public.marketplace_contract_time_entries as entry
    where entry.contract_id = v_contract.id
      and entry.status in ('submitted', 'approved', 'invoiced', 'paid')
  ) then
    raise exception using errcode = '55000', message = 'Resolve current milestone work or hourly entries before cancelling this contract.';
  end if;
  update public.marketplace_contracts
  set status = 'cancelled', updated_at = clock_timestamp()
  where id = v_contract.id;
  insert into public.marketplace_contract_events (contract_id, actor_id, event_type)
  values (v_contract.id, v_user_id, 'cancelled');
  perform public.enqueue_marketplace_notification(
    case when v_user_id = v_contract.buyer_id then v_contract.seller_id else v_contract.buyer_id end,
    'contract:' || v_contract.id::text || ':cancelled',
    'marketplace_contract',
    'Contract cancelled',
    'The other participant cancelled the contract: ' || v_contract.title || '.',
    'contract',
    v_contract.id,
    '/?conversationId=' || v_contract.conversation_id::text
  );
  return 'cancelled';
end;
$$;

create or replace function public.create_marketplace_contract_milestone_order(
  p_contract_id uuid,
  p_milestone_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_contract public.marketplace_contracts%rowtype;
  v_milestone public.marketplace_contract_milestones%rowtype;
  v_existing_order public.marketplace_orders%rowtype;
  v_order_id uuid;
  v_fee_percent numeric(5, 2);
  v_fee numeric(12, 2);
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before funding a milestone.';
  end if;
  select * into v_contract
  from public.marketplace_contracts
  where id = p_contract_id and buyer_id = v_user_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Contract not found.';
  end if;
  if v_contract.status <> 'active' or v_contract.contract_type <> 'milestone' then
    raise exception using errcode = '55000', message = 'This contract is not ready for milestone payments.';
  end if;
  select * into v_milestone
  from public.marketplace_contract_milestones
  where id = p_milestone_id and contract_id = v_contract.id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Milestone not found.';
  end if;
  if v_milestone.status = 'awaiting_payment' and v_milestone.order_id is not null then
    return v_milestone.order_id;
  end if;
  if v_milestone.status <> 'pending' or v_milestone.order_id is not null then
    raise exception using errcode = '55000', message = 'This milestone is not ready for payment.';
  end if;
  if exists (
    select 1 from public.marketplace_contract_milestones as earlier
    where earlier.contract_id = v_contract.id
      and earlier.position < v_milestone.position
      and earlier.status <> 'completed'
  ) then
    raise exception using errcode = '55000', message = 'Complete the earlier milestone before funding this one.';
  end if;
  if not public.marketplace_seller_is_active(v_contract.seller_id) then
    raise exception using errcode = '55000', message = 'The freelancer is not currently accepting milestone payments.';
  end if;

  select platform_fee_percent into v_fee_percent
  from public.marketplace_settings where singleton = true;
  v_fee := round(v_milestone.amount_kes * coalesce(v_fee_percent, 0) / 100, 2);
  insert into public.marketplace_orders (
    service_id, buyer_id, seller_id, service_title, package_tier, package_description,
    package_delivery_days, price_amount, currency, quantity, subtotal_amount,
    platform_fee_amount, seller_net_amount, requirements, revisions_allowed, delivery_deadline
  ) values (
    v_contract.service_id, v_contract.buyer_id, v_contract.seller_id,
    v_contract.title || ' - ' || v_milestone.title, 'basic', v_milestone.description,
    v_milestone.delivery_days, v_milestone.amount_kes, 'KES', 1, v_milestone.amount_kes,
    v_fee, v_milestone.amount_kes - v_fee, v_milestone.description, 0,
    clock_timestamp() + make_interval(days => v_milestone.delivery_days)
  ) returning id into v_order_id;

  update public.marketplace_contract_milestones
  set status = 'awaiting_payment', order_id = v_order_id, updated_at = clock_timestamp()
  where id = v_milestone.id;
  insert into public.marketplace_order_events (order_id, actor_id, event_type, to_status, metadata)
  values (v_order_id, v_user_id, 'contract_milestone_order_created', 'awaiting_payment',
    jsonb_build_object('contract_id', v_contract.id, 'milestone_id', v_milestone.id));
  insert into public.marketplace_contract_events (contract_id, actor_id, event_type, metadata)
  values (v_contract.id, v_user_id, 'milestone_order_created',
    jsonb_build_object('milestone_id', v_milestone.id, 'order_id', v_order_id));
  return v_order_id;
end;
$$;

create or replace function public.submit_marketplace_contract_time_entry(
  p_contract_id uuid,
  p_hours numeric,
  p_description text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_contract public.marketplace_contracts%rowtype;
  v_amount integer;
  v_entry_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before submitting time.';
  end if;
  if p_hours is null or p_hours <= 0 or p_hours > 24 or p_hours * 4 <> trunc(p_hours * 4) then
    raise exception using errcode = '22023', message = 'Enter time in 15-minute increments, up to 24 hours per entry.';
  end if;
  if char_length(trim(coalesce(p_description, ''))) not between 10 and 1000 then
    raise exception using errcode = '22023', message = 'Describe the work in 10 to 1,000 characters.';
  end if;
  select * into v_contract
  from public.marketplace_contracts
  where id = p_contract_id and seller_id = v_user_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Contract not found.';
  end if;
  if v_contract.status <> 'active' or v_contract.contract_type <> 'hourly' then
    raise exception using errcode = '55000', message = 'This hourly contract is not active.';
  end if;
  if not public.marketplace_seller_is_active(v_contract.seller_id) then
    raise exception using errcode = '55000', message = 'The freelancer is not currently accepting new time entries.';
  end if;
  v_amount := round(p_hours * v_contract.hourly_rate_kes);
  if v_amount < 1 or v_amount > 1000000 then
    raise exception using errcode = '22023', message = 'This time entry is outside the supported KES invoice amount.';
  end if;

  insert into public.marketplace_contract_time_entries (
    contract_id, seller_id, hours, description, amount_kes
  ) values (
    v_contract.id, v_user_id, p_hours, trim(p_description), v_amount
  ) returning id into v_entry_id;
  insert into public.marketplace_contract_events (contract_id, actor_id, event_type, metadata)
  values (v_contract.id, v_user_id, 'time_submitted',
    jsonb_build_object('time_entry_id', v_entry_id, 'hours', p_hours, 'amount_kes', v_amount));
  perform public.enqueue_marketplace_notification(
    v_contract.buyer_id,
    'contract-time:' || v_entry_id::text || ':submitted',
    'marketplace_contract_time',
    'Hourly time needs review',
    'A freelancer submitted ' || p_hours::text || ' hours for your review on ' || v_contract.title || '.',
    'contract',
    v_contract.id,
    '/?conversationId=' || v_contract.conversation_id::text
  );
  return v_entry_id;
end;
$$;

create or replace function public.review_marketplace_contract_time_entry(
  p_entry_id uuid,
  p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_entry public.marketplace_contract_time_entries%rowtype;
  v_contract public.marketplace_contracts%rowtype;
  v_order_id uuid;
  v_fee_percent numeric(5, 2);
  v_fee numeric(12, 2);
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before reviewing time.';
  end if;
  select * into v_entry
  from public.marketplace_contract_time_entries
  where id = p_entry_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Time entry not found.';
  end if;
  select * into v_contract
  from public.marketplace_contracts
  where id = v_entry.contract_id and buyer_id = v_user_id
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Only the buyer can review this time entry.';
  end if;
  if v_contract.status <> 'active' or v_contract.contract_type <> 'hourly' then
    raise exception using errcode = '55000', message = 'This hourly contract is not active.';
  end if;
  if p_action = 'reject' then
    if v_entry.status <> 'submitted' then
      raise exception using errcode = '55000', message = 'Only submitted time can be rejected.';
    end if;
    update public.marketplace_contract_time_entries
    set status = 'rejected', reviewed_by = v_user_id, reviewed_at = clock_timestamp(), updated_at = clock_timestamp()
    where id = v_entry.id;
    insert into public.marketplace_contract_events (contract_id, actor_id, event_type, metadata)
    values (v_contract.id, v_user_id, 'time_rejected', jsonb_build_object('time_entry_id', v_entry.id));
    perform public.enqueue_marketplace_notification(
      v_contract.seller_id,
      'contract-time:' || v_entry.id::text || ':rejected',
      'marketplace_contract_time',
      'Hourly time entry declined',
      'The buyer declined a time entry on ' || v_contract.title || '.',
      'contract',
      v_contract.id,
      '/?conversationId=' || v_contract.conversation_id::text
    );
    return jsonb_build_object('time_entry_id', v_entry.id, 'order_id', null, 'status', 'rejected');
  end if;
  if p_action is null or p_action not in ('approve', 'invoice') then
    raise exception using errcode = '22023', message = 'Choose approve, invoice, or reject.';
  end if;
  if p_action = 'approve' then
    if v_entry.status <> 'submitted' then
      raise exception using errcode = '55000', message = 'Only submitted time can be approved.';
    end if;
    update public.marketplace_contract_time_entries
    set status = 'approved', reviewed_by = v_user_id, reviewed_at = clock_timestamp(), updated_at = clock_timestamp()
    where id = v_entry.id
    returning * into v_entry;
    insert into public.marketplace_contract_events (contract_id, actor_id, event_type, metadata)
    values (v_contract.id, v_user_id, 'time_approved', jsonb_build_object('time_entry_id', v_entry.id));
  elsif v_entry.status <> 'approved' then
    raise exception using errcode = '55000', message = 'Only approved time can be invoiced.';
  end if;

  if v_entry.status <> 'approved' or v_entry.order_id is not null then
    raise exception using errcode = '55000', message = 'This time entry already has an invoice.';
  end if;
  if not public.marketplace_seller_is_active(v_contract.seller_id) then
    raise exception using errcode = '55000', message = 'The freelancer is not currently accepting invoices.';
  end if;
  select platform_fee_percent into v_fee_percent
  from public.marketplace_settings where singleton = true;
  v_fee := round(v_entry.amount_kes * coalesce(v_fee_percent, 0) / 100, 2);
  insert into public.marketplace_orders (
    service_id, buyer_id, seller_id, service_title, package_tier, package_description,
    package_delivery_days, price_amount, currency, quantity, subtotal_amount,
    platform_fee_amount, seller_net_amount, requirements, revisions_allowed, delivery_deadline
  ) values (
    v_contract.service_id, v_contract.buyer_id, v_contract.seller_id,
    v_contract.title || ' - hourly work', 'basic', v_entry.description,
    1, v_entry.amount_kes, 'KES', 1, v_entry.amount_kes,
    v_fee, v_entry.amount_kes - v_fee,
    format('Approved time entry: %s hours. %s', v_entry.hours, v_entry.description),
    0, clock_timestamp() + interval '1 day'
  ) returning id into v_order_id;

  update public.marketplace_contract_time_entries
  set status = 'invoiced', order_id = v_order_id, updated_at = clock_timestamp()
  where id = v_entry.id;
  insert into public.marketplace_order_events (order_id, actor_id, event_type, to_status, metadata)
  values (v_order_id, v_user_id, 'contract_hourly_invoice_created', 'awaiting_payment',
    jsonb_build_object('contract_id', v_contract.id, 'time_entry_id', v_entry.id));
  insert into public.marketplace_contract_events (contract_id, actor_id, event_type, metadata)
  values (v_contract.id, v_user_id, 'hourly_invoice_created',
    jsonb_build_object('time_entry_id', v_entry.id, 'order_id', v_order_id));
  perform public.enqueue_marketplace_notification(
    v_contract.seller_id,
    'contract-time:' || v_entry.id::text || ':invoice',
    'marketplace_contract_invoice',
    'Hourly invoice ready',
    'The buyer approved your time entry. A one-time KES order is ready for payment.',
    'order',
    v_order_id,
    '/?marketplace=1&marketplaceView=orders'
  );
  return jsonb_build_object('time_entry_id', v_entry.id, 'order_id', v_order_id, 'status', 'invoiced');
end;
$$;

create or replace function public.complete_marketplace_hourly_contract(p_contract_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_contract public.marketplace_contracts%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before closing a contract.';
  end if;
  select * into v_contract
  from public.marketplace_contracts
  where id = p_contract_id and (buyer_id = v_user_id or seller_id = v_user_id)
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Contract not found.';
  end if;
  if v_contract.contract_type <> 'hourly' or v_contract.status <> 'active' then
    raise exception using errcode = '55000', message = 'Only active hourly contracts can be completed here.';
  end if;
  if exists (
    select 1 from public.marketplace_contract_time_entries as entry
    where entry.contract_id = v_contract.id
      and entry.status in ('submitted', 'approved', 'invoiced', 'paid')
  ) then
    raise exception using errcode = '55000', message = 'Resolve all submitted time and open invoices before completing this contract.';
  end if;
  update public.marketplace_contracts
  set status = 'completed', completed_at = clock_timestamp(), updated_at = clock_timestamp()
  where id = v_contract.id;
  insert into public.marketplace_contract_events (contract_id, actor_id, event_type)
  values (v_contract.id, v_user_id, 'hourly_contract_completed');
  return 'completed';
end;
$$;

create or replace function public.sync_marketplace_contract_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_milestone public.marketplace_contract_milestones%rowtype;
  v_entry public.marketplace_contract_time_entries%rowtype;
  v_contract_id uuid;
  v_milestone_status text;
  v_event_type text;
begin
  if old.status is not distinct from new.status then
    return new;
  end if;

  select * into v_milestone
  from public.marketplace_contract_milestones
  where order_id = new.id
  for update;
  if found then
    v_contract_id := v_milestone.contract_id;
    if new.status = 'paid' then
      v_milestone_status := 'paid';
      v_event_type := 'milestone_paid';
    elsif new.status = 'completed' then
      v_milestone_status := 'completed';
      v_event_type := 'milestone_completed';
    elsif new.status in ('cancelled', 'refunded') then
      v_milestone_status := 'pending';
      v_event_type := 'order_cancelled';
    else
      return new;
    end if;
    update public.marketplace_contract_milestones
    set status = v_milestone_status,
        order_id = case when v_milestone_status = 'pending' then null else order_id end,
        updated_at = clock_timestamp()
    where id = v_milestone.id;
    insert into public.marketplace_contract_events (contract_id, actor_id, event_type, metadata)
    values (v_contract_id, null, v_event_type,
      jsonb_build_object('milestone_id', v_milestone.id, 'order_id', new.id));
    if v_milestone_status = 'completed' and not exists (
      select 1 from public.marketplace_contract_milestones as milestone
      where milestone.contract_id = v_contract_id and milestone.status <> 'completed'
    ) then
      update public.marketplace_contracts
      set status = 'completed', completed_at = clock_timestamp(), updated_at = clock_timestamp()
      where id = v_contract_id and status = 'active';
    end if;
    return new;
  end if;

  select * into v_entry
  from public.marketplace_contract_time_entries
  where order_id = new.id
  for update;
  if not found then
    return new;
  end if;
  v_contract_id := v_entry.contract_id;
  if new.status = 'paid' then
    update public.marketplace_contract_time_entries
    set status = 'paid', updated_at = clock_timestamp()
    where id = v_entry.id;
    v_event_type := 'hourly_invoice_paid';
  elsif new.status = 'completed' then
    update public.marketplace_contract_time_entries
    set status = 'completed', updated_at = clock_timestamp()
    where id = v_entry.id;
    v_event_type := 'hourly_invoice_completed';
  elsif new.status in ('cancelled', 'refunded') then
    update public.marketplace_contract_time_entries
    set status = 'approved', order_id = null, updated_at = clock_timestamp()
    where id = v_entry.id;
    v_event_type := 'order_cancelled';
  else
    return new;
  end if;
  insert into public.marketplace_contract_events (contract_id, actor_id, event_type, metadata)
  values (v_contract_id, null, v_event_type,
    jsonb_build_object('time_entry_id', v_entry.id, 'order_id', new.id));
  return new;
end;
$$;

drop trigger if exists marketplace_contract_order_sync on public.marketplace_orders;
create trigger marketplace_contract_order_sync
  after update of status on public.marketplace_orders
  for each row execute function public.sync_marketplace_contract_order();

revoke all on function public.create_marketplace_contract(uuid, text, text, text, integer, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.create_marketplace_contract(uuid, text, text, text, integer, jsonb, timestamptz) to authenticated;
revoke all on function public.respond_to_marketplace_contract(uuid, text) from public, anon, authenticated;
grant execute on function public.respond_to_marketplace_contract(uuid, text) to authenticated;
revoke all on function public.cancel_marketplace_contract(uuid) from public, anon, authenticated;
grant execute on function public.cancel_marketplace_contract(uuid) to authenticated;
revoke all on function public.create_marketplace_contract_milestone_order(uuid, uuid) from public, anon, authenticated;
grant execute on function public.create_marketplace_contract_milestone_order(uuid, uuid) to authenticated;
revoke all on function public.submit_marketplace_contract_time_entry(uuid, numeric, text) from public, anon, authenticated;
grant execute on function public.submit_marketplace_contract_time_entry(uuid, numeric, text) to authenticated;
revoke all on function public.review_marketplace_contract_time_entry(uuid, text) from public, anon, authenticated;
grant execute on function public.review_marketplace_contract_time_entry(uuid, text) to authenticated;
revoke all on function public.complete_marketplace_hourly_contract(uuid) from public, anon, authenticated;
grant execute on function public.complete_marketplace_hourly_contract(uuid) to authenticated;
revoke all on function public.sync_marketplace_contract_order() from public, anon, authenticated;

notify pgrst, 'reload schema';
