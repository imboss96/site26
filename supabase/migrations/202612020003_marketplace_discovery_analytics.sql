-- Phase 9 completion: discovery analytics, personalized listings, and public sitemap data.

create table if not exists public.marketplace_service_events (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.freelancer_services(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  session_id uuid,
  event_type text not null check (event_type in ('impression', 'view', 'save', 'message', 'order')),
  event_key text not null unique,
  created_at timestamptz not null default now(),
  check (user_id is not null or session_id is not null)
);

create index if not exists marketplace_service_events_service_type_created_idx
  on public.marketplace_service_events(service_id, event_type, created_at desc);
create index if not exists marketplace_service_events_user_type_created_idx
  on public.marketplace_service_events(user_id, event_type, created_at desc)
  where user_id is not null;
create index if not exists marketplace_service_events_session_viewed_idx
  on public.marketplace_service_events(session_id, created_at desc)
  where session_id is not null and event_type = 'view';

alter table public.marketplace_service_events enable row level security;
revoke all on public.marketplace_service_events from public, anon, authenticated;
grant all on public.marketplace_service_events to service_role;

create or replace function public.record_marketplace_service_events(
  p_service_ids uuid[],
  p_event_type text,
  p_session_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_actor_key text;
  v_event_day text := ((now() at time zone 'UTC')::date)::text;
  v_inserted integer := 0;
begin
  if p_event_type not in ('impression', 'view') then
    raise exception using errcode = '22023', message = 'Only public discovery events can be recorded by this function.';
  end if;
  if coalesce(cardinality(p_service_ids), 0) > 50 then
    raise exception using errcode = '22023', message = 'Record at most 50 service discovery events at a time.';
  end if;
  if v_user_id is null and p_session_id is null then
    raise exception using errcode = '22023', message = 'A temporary browsing session is required for anonymous discovery events.';
  end if;
  if coalesce(cardinality(p_service_ids), 0) = 0 then
    return 0;
  end if;

  v_actor_key := coalesce(v_user_id::text, p_session_id::text);
  insert into public.marketplace_service_events (
    service_id, user_id, session_id, event_type, event_key
  )
  select distinct
    service.id,
    v_user_id,
    case when v_user_id is null then p_session_id else null end,
    p_event_type,
    p_event_type || ':' || service.id::text || ':' || v_actor_key || ':' || v_event_day
  from unnest(p_service_ids) requested(service_id)
  join public.freelancer_services service on service.id = requested.service_id
  left join public.marketplace_seller_profiles seller_profile on seller_profile.seller_id = service.seller_id
  where service.status = 'published'
    and coalesce(seller_profile.moderation_status, 'active') <> 'suspended'
  on conflict (event_key) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

create or replace function public.record_marketplace_service_event_internal(
  p_service_id uuid,
  p_user_id uuid,
  p_event_type text,
  p_event_key text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_service_id is null then
    return;
  end if;
  insert into public.marketplace_service_events (
    service_id, user_id, event_type, event_key
  )
  select service.id, p_user_id, p_event_type, p_event_key
  from public.freelancer_services service
  left join public.marketplace_seller_profiles seller_profile on seller_profile.seller_id = service.seller_id
  where service.id = p_service_id
    and service.status = 'published'
    and coalesce(seller_profile.moderation_status, 'active') <> 'suspended'
  on conflict (event_key) do nothing;
end;
$$;

create or replace function public.record_marketplace_favorite_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.record_marketplace_service_event_internal(
    new.service_id,
    new.user_id,
    'save',
    'save:' || new.user_id::text || ':' || new.service_id::text || ':' || extract(epoch from new.created_at)::text
  );
  return new;
end;
$$;

create or replace function public.record_marketplace_message_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_service_id uuid;
begin
  select conversation.service_id
    into v_service_id
  from public.freelancer_service_conversations conversation
  where conversation.id = new.conversation_id;

  perform public.record_marketplace_service_event_internal(
    v_service_id,
    new.sender_id,
    'message',
    'message:' || new.id::text
  );
  return new;
end;
$$;

create or replace function public.record_marketplace_paid_order_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from new.status and new.status = 'paid' then
    perform public.record_marketplace_service_event_internal(
      new.service_id,
      new.buyer_id,
      'order',
      'order:' || new.id::text || ':paid'
    );
  end if;
  return new;
end;
$$;

create or replace function public.list_trending_marketplace_services(p_limit integer default 8)
returns setof public.freelancer_services
language sql
stable
security definer
set search_path = ''
as $$
  with recent_activity as (
    select
      event.service_id,
      sum(
        (case event.event_type
          when 'impression' then 0.1
          when 'view' then 0.5
          when 'save' then 2.0
          when 'message' then 3.0
          when 'order' then 6.0
          else 0
        end) * exp(-greatest(extract(epoch from (now() - event.created_at)), 0) / 1209600.0)
      ) as score
    from public.marketplace_service_events event
    where event.created_at >= now() - interval '30 days'
    group by event.service_id
  )
  select service.*
  from public.freelancer_services service
  left join recent_activity activity on activity.service_id = service.id
  left join public.marketplace_seller_profiles seller_profile on seller_profile.seller_id = service.seller_id
  where service.status = 'published'
    and coalesce(seller_profile.moderation_status, 'active') <> 'suspended'
    and (auth.uid() is null or service.seller_id <> auth.uid())
  order by coalesce(activity.score, 0) desc, service.created_at desc, service.id
  limit least(greatest(coalesce(p_limit, 8), 1), 24);
$$;

create or replace function public.list_recommended_marketplace_services(p_limit integer default 8)
returns setof public.freelancer_services
language sql
stable
security definer
set search_path = ''
as $$
  with interests as (
    select
      service.category,
      sum(
        (case event.event_type
          when 'view' then 1.0
          when 'save' then 3.0
          when 'message' then 4.0
          when 'order' then 6.0
          else 0
        end) * exp(-greatest(extract(epoch from (now() - event.created_at)), 0) / 7776000.0)
      ) as score
    from public.marketplace_service_events event
    join public.freelancer_services service on service.id = event.service_id
    where auth.uid() is not null
      and event.user_id = auth.uid()
      and event.created_at >= now() - interval '90 days'
      and event.event_type in ('view', 'save', 'message', 'order')
    group by service.category
  ),
  popularity as (
    select
      event.service_id,
      sum(
        (case event.event_type
          when 'impression' then 0.1
          when 'view' then 0.5
          when 'save' then 2.0
          when 'message' then 3.0
          when 'order' then 6.0
          else 0
        end) * exp(-greatest(extract(epoch from (now() - event.created_at)), 0) / 1209600.0)
      ) as score
    from public.marketplace_service_events event
    where event.created_at >= now() - interval '30 days'
    group by event.service_id
  )
  select service.*
  from public.freelancer_services service
  left join interests on interests.category = service.category
  left join popularity on popularity.service_id = service.id
  left join public.marketplace_seller_profiles seller_profile on seller_profile.seller_id = service.seller_id
  where service.status = 'published'
    and coalesce(seller_profile.moderation_status, 'active') <> 'suspended'
    and (auth.uid() is null or service.seller_id <> auth.uid())
  order by coalesce(interests.score, 0) desc,
    coalesce(popularity.score, 0) desc,
    service.created_at desc,
    service.id
  limit least(greatest(coalesce(p_limit, 8), 1), 24);
$$;

create or replace function public.list_related_marketplace_services(
  p_service_id uuid,
  p_limit integer default 8
)
returns setof public.freelancer_services
language sql
stable
security definer
set search_path = ''
as $$
  with target as (
    select service.id, service.seller_id, service.category, service.price_amount
    from public.freelancer_services service
    where service.id = p_service_id and service.status = 'published'
  ),
  ratings as (
    select review.service_id, avg(review.rating)::numeric as average_rating
    from public.marketplace_reviews review
    where review.status = 'published'
    group by review.service_id
  )
  select service.*
  from public.freelancer_services service
  cross join target
  left join ratings on ratings.service_id = service.id
  left join public.marketplace_seller_profiles seller_profile on seller_profile.seller_id = service.seller_id
  where service.status = 'published'
    and service.id <> target.id
    and coalesce(seller_profile.moderation_status, 'active') <> 'suspended'
  order by
    (service.category = target.category) desc,
    (service.seller_id <> target.seller_id) desc,
    abs(service.price_amount - target.price_amount) / greatest(target.price_amount, 1) asc,
    ratings.average_rating desc nulls last,
    service.created_at desc,
    service.id
  limit least(greatest(coalesce(p_limit, 8), 1), 24);
$$;

create or replace function public.list_recently_viewed_marketplace_services(
  p_session_id uuid default null,
  p_limit integer default 8
)
returns setof public.freelancer_services
language sql
stable
security definer
set search_path = ''
as $$
  with recent_views as (
    select event.service_id, max(event.created_at) as viewed_at
    from public.marketplace_service_events event
    where event.event_type = 'view'
      and (
        (auth.uid() is not null and event.user_id = auth.uid())
        or (auth.uid() is null and p_session_id is not null and event.session_id = p_session_id)
      )
    group by event.service_id
  )
  select service.*
  from recent_views recent
  join public.freelancer_services service on service.id = recent.service_id
  left join public.marketplace_seller_profiles seller_profile on seller_profile.seller_id = service.seller_id
  where service.status = 'published'
    and coalesce(seller_profile.moderation_status, 'active') <> 'suspended'
  order by recent.viewed_at desc
  limit least(greatest(coalesce(p_limit, 8), 1), 24);
$$;

create or replace function public.list_marketplace_service_sitemap()
returns table (id uuid, title text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select service.id, service.title, service.updated_at
  from public.freelancer_services service
  left join public.marketplace_seller_profiles seller_profile on seller_profile.seller_id = service.seller_id
  where service.status = 'published'
    and coalesce(seller_profile.moderation_status, 'active') <> 'suspended'
  order by service.updated_at desc
  limit 10000;
$$;

drop trigger if exists marketplace_service_favorite_analytics on public.freelancer_service_favorites;
create trigger marketplace_service_favorite_analytics
  after insert on public.freelancer_service_favorites
  for each row execute function public.record_marketplace_favorite_event();

drop trigger if exists marketplace_service_message_analytics on public.freelancer_service_messages;
create trigger marketplace_service_message_analytics
  after insert on public.freelancer_service_messages
  for each row execute function public.record_marketplace_message_event();

drop trigger if exists marketplace_paid_order_analytics on public.marketplace_orders;
create trigger marketplace_paid_order_analytics
  after update of status on public.marketplace_orders
  for each row execute function public.record_marketplace_paid_order_event();

revoke all on function public.record_marketplace_service_events(uuid[], text, uuid) from public;
grant execute on function public.record_marketplace_service_events(uuid[], text, uuid) to anon, authenticated;
revoke all on function public.record_marketplace_service_event_internal(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.record_marketplace_favorite_event() from public, anon, authenticated;
revoke all on function public.record_marketplace_message_event() from public, anon, authenticated;
revoke all on function public.record_marketplace_paid_order_event() from public, anon, authenticated;
revoke all on function public.list_trending_marketplace_services(integer) from public;
grant execute on function public.list_trending_marketplace_services(integer) to anon, authenticated;
revoke all on function public.list_recommended_marketplace_services(integer) from public;
grant execute on function public.list_recommended_marketplace_services(integer) to anon, authenticated;
revoke all on function public.list_related_marketplace_services(uuid, integer) from public;
grant execute on function public.list_related_marketplace_services(uuid, integer) to anon, authenticated;
revoke all on function public.list_recently_viewed_marketplace_services(uuid, integer) from public;
grant execute on function public.list_recently_viewed_marketplace_services(uuid, integer) to anon, authenticated;
revoke all on function public.list_marketplace_service_sitemap() from public;
grant execute on function public.list_marketplace_service_sitemap() to anon, authenticated;

notify pgrst, 'reload schema';
