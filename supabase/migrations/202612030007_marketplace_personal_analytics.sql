-- Phase 13: private seller and buyer analytics from existing discovery and order data.

create or replace function public.get_marketplace_my_analytics(
  p_days integer default 30,
  p_viewer_role text default 'seller'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_days integer;
  v_since timestamptz;
  v_impressions integer := 0;
  v_views integer := 0;
  v_saves integer := 0;
  v_messages integer := 0;
  v_paid_orders integer := 0;
  v_completed_orders integer := 0;
  v_order_conversion_percent numeric;
  v_top_services jsonb := '[]'::jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in to view marketplace analytics.';
  end if;
  if p_viewer_role is null or p_viewer_role not in ('seller', 'buyer') then
    raise exception using errcode = '22023', message = 'Choose seller or buyer analytics.';
  end if;
  if p_days is null or p_days not in (7, 30, 90) then
    raise exception using errcode = '22023', message = 'Choose a 7, 30, or 90 day analytics window.';
  end if;

  v_days := p_days;
  v_since := now() - make_interval(days => v_days);

  select
    count(*) filter (where event.event_type = 'impression')::integer,
    count(*) filter (where event.event_type = 'view')::integer,
    count(*) filter (where event.event_type = 'save')::integer,
    count(*) filter (where event.event_type = 'message')::integer
  into v_impressions, v_views, v_saves, v_messages
  from public.marketplace_service_events as event
  left join public.freelancer_services as service on service.id = event.service_id
  where event.created_at >= v_since
    and (
      (p_viewer_role = 'seller' and service.seller_id = v_user_id)
      or (p_viewer_role = 'buyer' and event.user_id = v_user_id)
    );

  select
    count(*) filter (where marketplace_order.paid_at >= v_since)::integer,
    count(*) filter (where marketplace_order.completed_at >= v_since)::integer
  into v_paid_orders, v_completed_orders
  from public.marketplace_orders as marketplace_order
  where (
      (p_viewer_role = 'seller' and marketplace_order.seller_id = v_user_id)
      or (p_viewer_role = 'buyer' and marketplace_order.buyer_id = v_user_id)
    );

  with service_activity as (
    select
      event.service_id,
      count(*) filter (where event.event_type = 'impression')::integer as impressions,
      count(*) filter (where event.event_type = 'view')::integer as views,
      count(*) filter (where event.event_type = 'save')::integer as saves,
      count(*) filter (where event.event_type = 'message')::integer as messages
    from public.marketplace_service_events as event
    where event.created_at >= v_since
      and (
        (p_viewer_role = 'seller' and exists (
          select 1 from public.freelancer_services as owned_service
          where owned_service.id = event.service_id and owned_service.seller_id = v_user_id
        ))
        or (p_viewer_role = 'buyer' and event.user_id = v_user_id)
      )
    group by event.service_id
  ),
  service_orders as (
    select
      marketplace_order.service_id,
      count(*) filter (where marketplace_order.paid_at >= v_since)::integer as paid_orders,
      count(*) filter (where marketplace_order.completed_at >= v_since)::integer as completed_orders
    from public.marketplace_orders as marketplace_order
    where marketplace_order.service_id is not null
      and (
        (p_viewer_role = 'seller' and marketplace_order.seller_id = v_user_id)
        or (p_viewer_role = 'buyer' and marketplace_order.buyer_id = v_user_id)
      )
    group by marketplace_order.service_id
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'service_id', ranked.service_id,
      'title', ranked.title,
      'impressions', ranked.impressions,
      'views', ranked.views,
      'saves', ranked.saves,
      'messages', ranked.messages,
      'paid_orders', ranked.paid_orders,
      'completed_orders', ranked.completed_orders
    ) order by ranked.paid_orders desc, ranked.views desc, ranked.title
  ), '[]'::jsonb)
  into v_top_services
  from (
    select
      service.id as service_id,
      service.title,
      coalesce(activity.impressions, 0) as impressions,
      coalesce(activity.views, 0) as views,
      coalesce(activity.saves, 0) as saves,
      coalesce(activity.messages, 0) as messages,
      coalesce(orders.paid_orders, 0) as paid_orders,
      coalesce(orders.completed_orders, 0) as completed_orders
    from public.freelancer_services as service
    left join service_activity as activity on activity.service_id = service.id
    left join service_orders as orders on orders.service_id = service.id
    where service.status = 'published'
      and (
        (p_viewer_role = 'seller' and service.seller_id = v_user_id)
        or (p_viewer_role = 'buyer' and activity.service_id is not null)
      )
      and (
        coalesce(activity.impressions, 0) + coalesce(activity.views, 0)
        + coalesce(activity.saves, 0) + coalesce(activity.messages, 0)
        + coalesce(orders.paid_orders, 0) + coalesce(orders.completed_orders, 0)
      ) > 0
    order by coalesce(orders.paid_orders, 0) desc,
      coalesce(activity.views, 0) desc,
      service.title
    limit 5
  ) as ranked;

  if p_viewer_role = 'seller' and v_views > 0 then
    v_order_conversion_percent := round(v_paid_orders::numeric * 100 / v_views, 2);
  end if;

  return jsonb_build_object(
    'window_days', v_days,
    'viewer_role', p_viewer_role,
    'totals', jsonb_build_object(
      'impressions', v_impressions,
      'views', v_views,
      'saves', v_saves,
      'messages', v_messages,
      'paid_orders', v_paid_orders,
      'completed_orders', v_completed_orders,
      'order_conversion_percent', v_order_conversion_percent
    ),
    'top_services', v_top_services
  );
end;
$$;

revoke all on function public.get_marketplace_my_analytics(integer, text) from public, anon, authenticated;
grant execute on function public.get_marketplace_my_analytics(integer, text) to authenticated;

notify pgrst, 'reload schema';
