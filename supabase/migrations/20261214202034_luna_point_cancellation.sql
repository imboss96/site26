alter table public.luna_point_purchases
  add column if not exists paypal_capture_started_at timestamptz;

create or replace function public.claim_luna_point_paypal_capture(
  p_purchase_id uuid,
  p_order_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.luna_point_purchases;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'PayPal captures must be claimed by the payment backend.';
  end if;

  select * into v_purchase
  from public.luna_point_purchases
  where id = p_purchase_id
    and payment_method = 'paypal'
    and paypal_order_id = p_order_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'PayPal order does not match a Luna Points purchase.';
  end if;
  if v_purchase.status = 'paid' then
    return true;
  end if;
  if v_purchase.status not in ('pending', 'initiating') then
    raise exception using errcode = 'P0001', message = 'This Luna Points purchase is no longer active.';
  end if;

  update public.luna_point_purchases
  set paypal_capture_started_at = coalesce(paypal_capture_started_at, pg_catalog.clock_timestamp()),
      updated_at = pg_catalog.clock_timestamp()
  where id = p_purchase_id;
  return true;
end;
$$;

revoke all on function public.claim_luna_point_paypal_capture(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_luna_point_paypal_capture(uuid, text) to service_role;

create or replace function public.cancel_luna_point_purchase(
  p_purchase_id uuid,
  p_user_id uuid
)
returns public.luna_point_purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.luna_point_purchases;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Luna Points purchases must be cancelled by the payment backend.';
  end if;

  select * into v_purchase
  from public.luna_point_purchases
  where id = p_purchase_id
    and user_id = p_user_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Luna Points purchase was not found.';
  end if;
  if v_purchase.status = 'paid' then
    raise exception using errcode = 'P0001', message = 'A completed Luna Points purchase cannot be cancelled.';
  end if;
  if v_purchase.status in ('failed', 'expired') then
    return v_purchase;
  end if;
  if v_purchase.status not in ('pending', 'initiating') then
    raise exception using errcode = 'P0001', message = 'This Luna Points purchase cannot be cancelled.';
  end if;
  if v_purchase.payment_method = 'paypal'
    and v_purchase.paypal_capture_started_at is not null then
    raise exception using errcode = 'P0001', message = 'PayPal payment confirmation is in progress. Refresh the purchase status before trying again.';
  end if;

  update public.luna_point_purchases
  set status = 'expired',
      failure_reason = 'Cancelled by you. Any payment already submitted may still complete and will be credited.',
      updated_at = pg_catalog.clock_timestamp()
  where id = p_purchase_id
  returning * into v_purchase;
  return v_purchase;
end;
$$;

revoke all on function public.cancel_luna_point_purchase(uuid, uuid) from public, anon, authenticated;
grant execute on function public.cancel_luna_point_purchase(uuid, uuid) to service_role;

notify pgrst, 'reload schema';