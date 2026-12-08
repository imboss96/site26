-- Admin accounts can use the seller-side brief workflow while in Tester mode.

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
  if not p_mine and coalesce(v_role, '') not in ('tester', 'admin') then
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
  if coalesce(v_role, '') not in ('tester', 'admin') then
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

revoke all on function public.list_marketplace_buyer_briefs(boolean) from public, anon, authenticated;
grant execute on function public.list_marketplace_buyer_briefs(boolean) to authenticated;
revoke all on function public.submit_marketplace_brief_proposal(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.submit_marketplace_brief_proposal(uuid, text, integer, integer) to authenticated;

notify pgrst, 'reload schema';
