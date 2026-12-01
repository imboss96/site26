-- Verified marketplace reviews for completed service orders.

create table if not exists public.marketplace_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.marketplace_orders(id) on delete restrict,
  service_id uuid references public.freelancer_services(id) on delete set null,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  rating integer not null check (rating between 1 and 5),
  review_body text not null check (char_length(trim(review_body)) between 10 and 2000),
  status text not null default 'published' check (status in ('published', 'hidden')),
  verified_order boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_until timestamptz not null default (now() + interval '7 days')
);

create index if not exists marketplace_reviews_service_idx
  on public.marketplace_reviews(service_id, status, created_at desc);
create index if not exists marketplace_reviews_seller_idx
  on public.marketplace_reviews(seller_id, status, created_at desc);

create table if not exists public.marketplace_review_replies (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null unique references public.marketplace_reviews(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  reply_body text not null check (char_length(trim(reply_body)) between 3 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.marketplace_reviews enable row level security;
alter table public.marketplace_review_replies enable row level security;

drop policy if exists "public read published marketplace reviews" on public.marketplace_reviews;
create policy "public read published marketplace reviews"
  on public.marketplace_reviews for select to anon, authenticated
  using (status = 'published' or buyer_id = auth.uid() or seller_id = auth.uid() or public.is_marketplace_super_admin());

drop policy if exists "public read published marketplace review replies" on public.marketplace_review_replies;
create policy "public read published marketplace review replies"
  on public.marketplace_review_replies for select to anon, authenticated
  using (exists (
    select 1 from public.marketplace_reviews r
    where r.id = review_id and (r.status = 'published' or r.buyer_id = auth.uid() or r.seller_id = auth.uid() or public.is_marketplace_super_admin())
  ));

create or replace function public.create_marketplace_review(
  p_order_id uuid,
  p_rating integer,
  p_review_body text
)
returns public.marketplace_reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.marketplace_orders;
  v_review public.marketplace_reviews;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_rating not between 1 and 5 then raise exception 'Rating must be between 1 and 5'; end if;
  if char_length(trim(coalesce(p_review_body, ''))) not between 10 and 2000 then
    raise exception 'Review must be between 10 and 2,000 characters';
  end if;
  select * into v_order from public.marketplace_orders where id = p_order_id;
  if not found or v_order.buyer_id <> v_user_id then raise exception 'Only the buyer can review this order'; end if;
  if v_order.status <> 'completed' then raise exception 'Only completed orders can be reviewed'; end if;
  if exists (select 1 from public.marketplace_reviews where order_id = p_order_id) then raise exception 'This order already has a review'; end if;

  insert into public.marketplace_reviews(order_id, service_id, buyer_id, seller_id, rating, review_body)
  values (v_order.id, v_order.service_id, v_order.buyer_id, v_order.seller_id, p_rating, trim(p_review_body))
  returning * into v_review;
  return v_review;
end;
$$;

create or replace function public.reply_marketplace_review(
  p_review_id uuid,
  p_reply_body text
)
returns public.marketplace_review_replies
language plpgsql
security definer
set search_path = public
as $$
declare
  v_review public.marketplace_reviews;
  v_reply public.marketplace_review_replies;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(trim(coalesce(p_reply_body, ''))) not between 3 and 2000 then raise exception 'Reply must be between 3 and 2,000 characters'; end if;
  select * into v_review from public.marketplace_reviews where id = p_review_id;
  if not found or v_review.seller_id <> auth.uid() then raise exception 'Only the seller can reply to this review'; end if;
  insert into public.marketplace_review_replies(review_id, seller_id, reply_body)
  values (p_review_id, auth.uid(), trim(p_reply_body))
  on conflict (review_id) do update set reply_body = excluded.reply_body, updated_at = now()
  returning * into v_reply;
  return v_reply;
end;
$$;

create or replace function public.list_public_marketplace_service_rating(p_service_id uuid)
returns table (
  average_rating numeric,
  review_count integer,
  one_star integer,
  two_star integer,
  three_star integer,
  four_star integer,
  five_star integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    round(avg(r.rating)::numeric, 1),
    count(*)::integer,
    count(*) filter (where r.rating = 1)::integer,
    count(*) filter (where r.rating = 2)::integer,
    count(*) filter (where r.rating = 3)::integer,
    count(*) filter (where r.rating = 4)::integer,
    count(*) filter (where r.rating = 5)::integer
  from public.marketplace_reviews r
  where r.service_id = p_service_id and r.status = 'published';
$$;

revoke all on function public.create_marketplace_review(uuid, integer, text) from public, anon;
grant execute on function public.create_marketplace_review(uuid, integer, text) to authenticated;
revoke all on function public.reply_marketplace_review(uuid, text) from public, anon;
grant execute on function public.reply_marketplace_review(uuid, text) to authenticated;
revoke all on function public.list_public_marketplace_service_rating(uuid) from public;
grant execute on function public.list_public_marketplace_service_rating(uuid) to anon, authenticated;
