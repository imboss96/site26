-- Buyer briefs let clients describe a project and receive fixed-price proposals.

alter table public.freelancer_service_conversations
  add column if not exists buyer_brief_id uuid;

create table if not exists public.marketplace_buyer_briefs (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 5 and 120),
  description text not null check (char_length(btrim(description)) between 20 and 3000),
  category text not null check (char_length(btrim(category)) between 2 and 80),
  budget_min integer not null check (budget_min between 1 and 1000000),
  budget_max integer not null check (budget_max between 1 and 1000000),
  status text not null default 'open' check (status in ('open', 'awarded', 'closed')),
  closes_at timestamptz not null default (now() + interval '30 days'),
  selected_proposal_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (budget_min <= budget_max)
);

create table if not exists public.marketplace_brief_proposals (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references public.marketplace_buyer_briefs(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid not null references public.freelancer_service_conversations(id) on delete restrict,
  proposal_text text not null check (char_length(btrim(proposal_text)) between 20 and 2000),
  price_amount integer not null check (price_amount between 1 and 1000000),
  delivery_days integer not null check (delivery_days between 1 and 365),
  status text not null default 'submitted' check (status in ('submitted', 'accepted', 'rejected')),
  order_id uuid unique references public.marketplace_orders(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brief_id, seller_id)
);

alter table public.marketplace_buyer_briefs
  drop constraint if exists marketplace_buyer_briefs_selected_proposal_id_fkey;
alter table public.marketplace_buyer_briefs
  add constraint marketplace_buyer_briefs_selected_proposal_id_fkey
  foreign key (selected_proposal_id) references public.marketplace_brief_proposals(id) on delete set null;

alter table public.freelancer_service_conversations
  drop constraint if exists freelancer_service_conversations_buyer_brief_id_fkey;
alter table public.freelancer_service_conversations
  add constraint freelancer_service_conversations_buyer_brief_id_fkey
  foreign key (buyer_brief_id) references public.marketplace_buyer_briefs(id) on delete set null;

create unique index if not exists freelancer_service_conversations_brief_participants_idx
  on public.freelancer_service_conversations (buyer_brief_id, buyer_id, seller_id)
  where buyer_brief_id is not null;
create index if not exists marketplace_buyer_briefs_open_created_idx
  on public.marketplace_buyer_briefs (created_at desc)
  where status = 'open';
create index if not exists marketplace_buyer_briefs_buyer_created_idx
  on public.marketplace_buyer_briefs (buyer_id, created_at desc);
create index if not exists marketplace_brief_proposals_brief_created_idx
  on public.marketplace_brief_proposals (brief_id, created_at);
create index if not exists marketplace_brief_proposals_seller_created_idx
  on public.marketplace_brief_proposals (seller_id, created_at desc);

alter table public.marketplace_buyer_briefs enable row level security;
alter table public.marketplace_brief_proposals enable row level security;

revoke all on public.marketplace_buyer_briefs from anon, authenticated;
grant select on public.marketplace_buyer_briefs to authenticated;
revoke all on public.marketplace_brief_proposals from anon, authenticated;
grant select on public.marketplace_brief_proposals to authenticated;
revoke all on public.freelancer_service_conversations from anon, authenticated;
grant select on public.freelancer_service_conversations to authenticated;

drop policy if exists "marketplace briefs are visible to eligible users"
  on public.marketplace_buyer_briefs;
create policy "marketplace briefs are visible to eligible users"
  on public.marketplace_buyer_briefs for select to authenticated
  using (
    buyer_id = auth.uid()
    or (status = 'open' and closes_at > now())
    or public.is_marketplace_super_admin()
  );

drop policy if exists "brief proposals are visible to participants"
  on public.marketplace_brief_proposals;
create policy "brief proposals are visible to participants"
  on public.marketplace_brief_proposals for select to authenticated
  using (
    seller_id = auth.uid()
    or exists (
      select 1 from public.marketplace_buyer_briefs brief
      where brief.id = brief_id and brief.buyer_id = auth.uid()
    )
    or public.is_marketplace_super_admin()
  );

create or replace function public.list_marketplace_buyer_briefs(p_mine boolean default false)
returns table (
  id uuid,
  buyer_id uuid,
  title text,
  description text,
  category text,
  budget_min integer,
  budget_max integer,
  status text,
  closes_at timestamptz,
  created_at timestamptz,
  proposal_count bigint,
  my_proposal_id uuid,
  my_proposal_status text,
  my_conversation_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to browse marketplace briefs.';
  end if;
  select profile.role into v_role from public.profiles profile where profile.id = auth.uid();
  if p_mine and coalesce(v_role, '') not in ('client', 'admin') then
    raise exception using errcode = '42501', message = 'Only buyers can view their marketplace briefs.';
  end if;
  if not p_mine and coalesce(v_role, '') <> 'tester' then
    raise exception using errcode = '42501', message = 'Only freelancers can browse buyer briefs.';
  end if;

  return query
  select brief.id, brief.buyer_id, brief.title, brief.description, brief.category,
    brief.budget_min, brief.budget_max, brief.status, brief.closes_at, brief.created_at,
    (select count(*) from public.marketplace_brief_proposals proposal where proposal.brief_id = brief.id),
    own_proposal.id, own_proposal.status, own_proposal.conversation_id
  from public.marketplace_buyer_briefs brief
  left join public.marketplace_brief_proposals own_proposal
    on own_proposal.brief_id = brief.id and own_proposal.seller_id = auth.uid()
  where
    (p_mine and brief.buyer_id = auth.uid())
    or (not p_mine and brief.status = 'open' and brief.closes_at > now())
  order by brief.created_at desc
  limit 100;
end;
$$;

create or replace function public.list_marketplace_brief_proposals(p_brief_id uuid)
returns table (
  id uuid,
  brief_id uuid,
  seller_id uuid,
  seller_name text,
  proposal_text text,
  price_amount integer,
  delivery_days integer,
  status text,
  conversation_id uuid,
  order_id uuid,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_buyer_id uuid;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to view proposals.';
  end if;
  select brief.buyer_id into v_buyer_id
  from public.marketplace_buyer_briefs brief where brief.id = p_brief_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'This brief is no longer available.';
  end if;
  select profile.role into v_role from public.profiles profile where profile.id = auth.uid();
  if auth.uid() <> v_buyer_id and not (
    v_role = 'tester' and exists (
      select 1 from public.marketplace_brief_proposals own_proposal
      where own_proposal.brief_id = p_brief_id and own_proposal.seller_id = auth.uid()
    )
  ) and not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'You cannot view proposals for this brief.';
  end if;

  return query
  select proposal.id, proposal.brief_id, proposal.seller_id,
    coalesce(nullif(btrim(profile.name), ''), 'Freelancer'),
    proposal.proposal_text, proposal.price_amount, proposal.delivery_days,
    proposal.status, proposal.conversation_id, proposal.order_id, proposal.created_at
  from public.marketplace_brief_proposals proposal
  join public.profiles profile on profile.id = proposal.seller_id
  where proposal.brief_id = p_brief_id
    and (auth.uid() = v_buyer_id or proposal.seller_id = auth.uid() or public.is_marketplace_super_admin())
  order by proposal.created_at;
end;
$$;

create or replace function public.create_marketplace_buyer_brief(
  p_title text,
  p_description text,
  p_category text,
  p_budget_min integer,
  p_budget_max integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_brief_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before publishing a brief.';
  end if;
  select profile.role into v_role from public.profiles profile where profile.id = v_user_id;
  if coalesce(v_role, '') not in ('client', 'admin') then
    raise exception using errcode = '42501', message = 'Only buyers can publish marketplace briefs.';
  end if;
  if p_title is null or char_length(btrim(p_title)) not between 5 and 120
    or p_description is null or char_length(btrim(p_description)) not between 20 and 3000
    or p_budget_min is null or p_budget_min not between 1 and 1000000
    or p_budget_max is null or p_budget_max not between p_budget_min and 1000000 then
    raise exception using errcode = '22023', message = 'Enter a title, detailed project description, and valid KES budget range.';
  end if;
  if not exists (
    select 1 from public.marketplace_categories category
    where lower(category.name) = lower(btrim(p_category)) and category.is_active
  ) then
    raise exception using errcode = '22023', message = 'Choose an active marketplace category.';
  end if;

  insert into public.marketplace_buyer_briefs (
    buyer_id, title, description, category, budget_min, budget_max
  ) values (
    v_user_id, btrim(p_title), btrim(p_description), btrim(p_category), p_budget_min, p_budget_max
  ) returning id into v_brief_id;
  return v_brief_id;
end;
$$;

create or replace function public.submit_marketplace_brief_proposal(
  p_brief_id uuid,
  p_proposal_text text,
  p_price_amount integer,
  p_delivery_days integer
)
returns public.marketplace_brief_proposals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_brief public.marketplace_buyer_briefs%rowtype;
  v_conversation_id uuid;
  v_proposal public.marketplace_brief_proposals%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in before submitting a proposal.';
  end if;
  select profile.role into v_role from public.profiles profile where profile.id = v_user_id;
  if coalesce(v_role, '') <> 'tester' then
    raise exception using errcode = '42501', message = 'Only freelancers can submit proposals.';
  end if;
  if exists (
    select 1 from public.marketplace_seller_profiles seller_profile
    where seller_profile.seller_id = v_user_id and seller_profile.moderation_status = 'suspended'
  ) then
    raise exception using errcode = '42501', message = 'Your freelancer account cannot submit proposals right now.';
  end if;
  select * into v_brief
  from public.marketplace_buyer_briefs brief
  where brief.id = p_brief_id
  for update;
  if not found or v_brief.status <> 'open' or v_brief.closes_at <= now() then
    raise exception using errcode = 'P0002', message = 'This brief is no longer accepting proposals.';
  end if;
  if v_brief.buyer_id = v_user_id then
    raise exception using errcode = '22023', message = 'You cannot submit a proposal to your own brief.';
  end if;
  if p_proposal_text is null or char_length(btrim(p_proposal_text)) not between 20 and 2000
    or p_price_amount is null or p_price_amount not between v_brief.budget_min and v_brief.budget_max
    or p_delivery_days is null or p_delivery_days not between 1 and 365 then
    raise exception using errcode = '22023', message = 'Enter a proposal, a whole-KES price within the buyer budget, and valid delivery days.';
  end if;

  insert into public.freelancer_service_conversations (
    buyer_brief_id, buyer_id, seller_id, service_title
  ) values (
    v_brief.id, v_brief.buyer_id, v_user_id, 'Brief: ' || v_brief.title
  )
  on conflict (buyer_brief_id, buyer_id, seller_id) where buyer_brief_id is not null
  do update set service_title = excluded.service_title
  returning id into v_conversation_id;

  insert into public.marketplace_brief_proposals as existing_proposal (
    brief_id, seller_id, conversation_id, proposal_text, price_amount, delivery_days
  ) values (
    v_brief.id, v_user_id, v_conversation_id, btrim(p_proposal_text), p_price_amount, p_delivery_days
  )
  on conflict (brief_id, seller_id) do update set
    conversation_id = excluded.conversation_id,
    proposal_text = excluded.proposal_text,
    price_amount = excluded.price_amount,
    delivery_days = excluded.delivery_days,
    updated_at = now()
  where existing_proposal.status = 'submitted'
  returning * into v_proposal;

  if not found then
    raise exception using errcode = '55000', message = 'You can no longer update your proposal for this brief.';
  end if;
  return v_proposal;
end;
$$;

create or replace function public.respond_to_marketplace_brief_proposal(
  p_proposal_id uuid,
  p_action text
)
returns public.marketplace_brief_proposals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_brief public.marketplace_buyer_briefs%rowtype;
  v_proposal public.marketplace_brief_proposals%rowtype;
  v_fee_percent numeric(5,2);
  v_fee numeric(12,2);
  v_order_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in to respond to a proposal.';
  end if;
  if p_action is null or p_action not in ('accept', 'reject') then
    raise exception using errcode = '22023', message = 'Choose accept or reject.';
  end if;
  select brief.* into v_brief
  from public.marketplace_buyer_briefs brief
  join public.marketplace_brief_proposals proposal on proposal.brief_id = brief.id
  where proposal.id = p_proposal_id
  for update of brief;
  if not found or v_brief.buyer_id <> v_user_id then
    raise exception using errcode = '42501', message = 'Only the brief owner can respond to this proposal.';
  end if;
  select * into v_proposal from public.marketplace_brief_proposals proposal
  where proposal.id = p_proposal_id for update;
  if v_proposal.status <> 'submitted' or v_brief.status <> 'open' or v_brief.closes_at <= now() then
    raise exception using errcode = '55000', message = 'This proposal is no longer available.';
  end if;
  if p_action = 'reject' then
    update public.marketplace_brief_proposals
      set status = 'rejected', updated_at = now()
      where id = p_proposal_id returning * into v_proposal;
    return v_proposal;
  end if;

  select coalesce(settings.platform_fee_percent, 0) into v_fee_percent
  from public.marketplace_settings settings where settings.singleton = true;
  v_fee := round(v_proposal.price_amount * coalesce(v_fee_percent, 0) / 100, 2);
  insert into public.marketplace_orders (
    buyer_id, seller_id, service_title, package_tier, package_description,
    package_delivery_days, price_amount, currency, quantity, subtotal_amount,
    platform_fee_amount, seller_net_amount, requirements, delivery_deadline
  ) values (
    v_brief.buyer_id, v_proposal.seller_id, 'Brief: ' || v_brief.title, 'basic',
    v_proposal.proposal_text, v_proposal.delivery_days, v_proposal.price_amount,
    'KES', 1, v_proposal.price_amount, v_fee, v_proposal.price_amount - v_fee,
    v_brief.description, now() + make_interval(days => v_proposal.delivery_days)
  ) returning id into v_order_id;

  update public.marketplace_buyer_briefs
  set status = 'awarded', selected_proposal_id = v_proposal.id, updated_at = now()
  where id = v_brief.id;
  update public.marketplace_brief_proposals
  set status = 'accepted', order_id = v_order_id, updated_at = now()
  where id = v_proposal.id
  returning * into v_proposal;
  update public.marketplace_brief_proposals
  set status = 'rejected', updated_at = now()
  where brief_id = v_brief.id and id <> v_proposal.id and status = 'submitted';
  return v_proposal;
end;
$$;

create or replace function public.close_marketplace_buyer_brief(p_brief_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brief public.marketplace_buyer_briefs%rowtype;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to close a brief.';
  end if;
  select * into v_brief from public.marketplace_buyer_briefs
  where id = p_brief_id and buyer_id = auth.uid()
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Only the brief owner can close this brief.';
  end if;
  if v_brief.status <> 'open' then
    raise exception using errcode = '55000', message = 'This brief is no longer open.';
  end if;
  update public.marketplace_buyer_briefs
  set status = 'closed', updated_at = now()
  where id = p_brief_id;
  update public.marketplace_brief_proposals
  set status = 'rejected', updated_at = now()
  where brief_id = p_brief_id and status = 'submitted';
end;
$$;

create or replace function public.notify_marketplace_brief_proposal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brief public.marketplace_buyer_briefs%rowtype;
begin
  select * into v_brief from public.marketplace_buyer_briefs where id = new.brief_id;
  if tg_op = 'INSERT' then
    perform public.enqueue_marketplace_notification(
      v_brief.buyer_id, 'brief-proposal:' || new.id::text,
      'marketplace_brief_proposal', 'New proposal for your brief',
      'A freelancer submitted a proposal for "' || v_brief.title || '".',
      'brief', v_brief.id, '/?marketplace=1&marketplaceView=briefs'
    );
  elsif old.status is distinct from new.status and new.status = 'accepted' then
    perform public.enqueue_marketplace_notification(
      new.seller_id, 'brief-proposal:' || new.id::text || ':accepted',
      'marketplace_brief_proposal_accepted', 'Your proposal was accepted',
      'A buyer accepted your proposal for "' || v_brief.title || '". The order is awaiting payment.',
      'brief', v_brief.id, '/?marketplace=1&marketplaceView=orders'
    );
  elsif old.status is distinct from new.status and new.status = 'rejected' then
    perform public.enqueue_marketplace_notification(
      new.seller_id, 'brief-proposal:' || new.id::text || ':rejected',
      'marketplace_brief_proposal_rejected', 'Brief proposal update',
      'Your proposal for "' || v_brief.title || '" was not selected.',
      'brief', v_brief.id, '/?marketplace=1&marketplaceView=briefs'
    );
  end if;
  return new;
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
    case when v_conversation.buyer_brief_id is not null
      then '/?conversationId=' || v_conversation.id::text
      else '/?marketplace=1&marketplaceView=orders'
    end
  );
  return new;
end;
$$;

create or replace function public.claim_marketplace_buyer_brief_for_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brief_id uuid;
  v_brief public.marketplace_buyer_briefs%rowtype;
begin
  if new.custom_offer_id is null then
    return new;
  end if;
  select conversation.buyer_brief_id into v_brief_id
  from public.marketplace_custom_offers offer
  join public.freelancer_service_conversations conversation on conversation.id = offer.conversation_id
  where offer.id = new.custom_offer_id;
  if v_brief_id is null then
    return new;
  end if;

  select * into v_brief from public.marketplace_buyer_briefs
  where id = v_brief_id for update;
  if not found or v_brief.status <> 'open' or v_brief.closes_at <= now() then
    raise exception using errcode = '55000', message = 'This buyer brief is no longer available for a new order.';
  end if;
  update public.marketplace_buyer_briefs
  set status = 'awarded', updated_at = now()
  where id = v_brief_id;
  update public.marketplace_brief_proposals
  set status = 'rejected', updated_at = now()
  where brief_id = v_brief_id and status = 'submitted';
  return new;
end;
$$;

create or replace function public.claim_marketplace_buyer_brief_for_contract()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brief_id uuid;
  v_brief public.marketplace_buyer_briefs%rowtype;
begin
  if new.status <> 'active' or old.status = 'active' then
    return new;
  end if;
  select conversation.buyer_brief_id into v_brief_id
  from public.freelancer_service_conversations conversation
  where conversation.id = new.conversation_id;
  if v_brief_id is null then
    return new;
  end if;

  select * into v_brief from public.marketplace_buyer_briefs
  where id = v_brief_id for update;
  if not found or v_brief.status <> 'open' or v_brief.closes_at <= now() then
    raise exception using errcode = '55000', message = 'This buyer brief is no longer available for a new contract.';
  end if;
  update public.marketplace_buyer_briefs
  set status = 'awarded', updated_at = now()
  where id = v_brief_id;
  update public.marketplace_brief_proposals
  set status = 'rejected', updated_at = now()
  where brief_id = v_brief_id and status = 'submitted';
  return new;
end;
$$;

drop trigger if exists marketplace_brief_proposal_notify_participants
  on public.marketplace_brief_proposals;
create trigger marketplace_brief_proposal_notify_participants
  after insert or update of status on public.marketplace_brief_proposals
  for each row execute function public.notify_marketplace_brief_proposal();

drop trigger if exists marketplace_brief_claim_on_custom_offer_order
  on public.marketplace_orders;
create trigger marketplace_brief_claim_on_custom_offer_order
  before insert on public.marketplace_orders
  for each row execute function public.claim_marketplace_buyer_brief_for_order();

drop trigger if exists marketplace_brief_claim_on_contract_acceptance
  on public.marketplace_contracts;
create trigger marketplace_brief_claim_on_contract_acceptance
  before update of status on public.marketplace_contracts
  for each row execute function public.claim_marketplace_buyer_brief_for_contract();

revoke all on function public.list_marketplace_buyer_briefs(boolean) from public, anon, authenticated;
grant execute on function public.list_marketplace_buyer_briefs(boolean) to authenticated;
revoke all on function public.list_marketplace_brief_proposals(uuid) from public, anon, authenticated;
grant execute on function public.list_marketplace_brief_proposals(uuid) to authenticated;
revoke all on function public.create_marketplace_buyer_brief(text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.create_marketplace_buyer_brief(text, text, text, integer, integer) to authenticated;
revoke all on function public.submit_marketplace_brief_proposal(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.submit_marketplace_brief_proposal(uuid, text, integer, integer) to authenticated;
revoke all on function public.respond_to_marketplace_brief_proposal(uuid, text) from public, anon, authenticated;
grant execute on function public.respond_to_marketplace_brief_proposal(uuid, text) to authenticated;
revoke all on function public.close_marketplace_buyer_brief(uuid) from public, anon, authenticated;
grant execute on function public.close_marketplace_buyer_brief(uuid) to authenticated;
revoke all on function public.notify_marketplace_brief_proposal() from public, anon, authenticated;
revoke all on function public.notify_marketplace_message_recipient() from public, anon, authenticated;
revoke all on function public.claim_marketplace_buyer_brief_for_order() from public, anon, authenticated;
revoke all on function public.claim_marketplace_buyer_brief_for_contract() from public, anon, authenticated;

notify pgrst, 'reload schema';
