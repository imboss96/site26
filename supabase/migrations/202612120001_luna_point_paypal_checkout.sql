alter table public.luna_point_purchases
  add column paypal_order_id text unique,
  add column paypal_capture_id text unique,
  add column paypal_approval_url text;

alter table public.luna_point_purchases
  drop constraint if exists luna_point_purchases_payment_method_check;

alter table public.luna_point_purchases
  add constraint luna_point_purchases_payment_method_check
  check (
    (
      payment_method = 'mpesa'
      and amount_kes is not null
      and amount_kes > 0
      and exchange_rate is not null
      and exchange_rate > 0
      and exchange_rate_source is not null
      and exchange_rate_at is not null
      and phone_number is not null
      and crypto_pay_currency is null
      and paypal_order_id is null
      and paypal_capture_id is null
      and paypal_approval_url is null
    )
    or (
      payment_method = 'crypto'
      and amount_kes is null
      and exchange_rate is null
      and exchange_rate_source is null
      and exchange_rate_at is null
      and phone_number is null
      and crypto_pay_currency is not null
      and crypto_pay_currency ~ '^[a-z0-9]+$'
      and paypal_order_id is null
      and paypal_capture_id is null
      and paypal_approval_url is null
    )
    or (
      payment_method = 'paypal'
      and amount_kes is null
      and exchange_rate is null
      and exchange_rate_source is null
      and exchange_rate_at is null
      and phone_number is null
      and crypto_pay_currency is null
      and crypto_payment_id is null
      and crypto_network is null
      and crypto_pay_amount is null
      and crypto_pay_address is null
      and crypto_payin_extra_id is null
      and crypto_payment_status is null
    )
  );

create or replace function public.begin_luna_point_paypal_purchase(
  p_user_id uuid,
  p_points integer,
  p_price_usd numeric
)
returns public.luna_point_purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.luna_point_purchases;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'PayPal purchases must be created by the payment backend.';
  end if;
  if not (
    (p_points = 50 and p_price_usd = 0.50)
    or (p_points = 150 and p_price_usd = 1.25)
    or (p_points = 500 and p_price_usd = 4.00)
    or (p_points = 1000 and p_price_usd = 7.50)
  ) then
    raise exception using errcode = '22023', message = 'Choose a valid Luna Points package.';
  end if;

  insert into public.luna_point_accounts(user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;
  perform 1
  from public.luna_point_accounts
  where user_id = p_user_id
  for update;

  update public.luna_point_purchases
  set status = 'expired', updated_at = pg_catalog.clock_timestamp()
  where user_id = p_user_id
    and status in ('pending', 'initiating')
    and hold_expires_at <= pg_catalog.clock_timestamp();

  select * into v_purchase
  from public.luna_point_purchases
  where user_id = p_user_id
    and status in ('pending', 'initiating')
  limit 1
  for update;
  if found then
    if v_purchase.payment_method <> 'paypal'
      or v_purchase.points <> p_points
      or v_purchase.price_usd <> p_price_usd then
      raise exception using
        errcode = 'P0001',
        message = 'Another Luna Points purchase is already pending. Complete it or wait for it to expire before choosing another payment.';
    end if;
    return v_purchase;
  end if;

  insert into public.luna_point_purchases(
    user_id, points, price_usd, payment_method, hold_expires_at
  ) values (
    p_user_id, p_points, p_price_usd, 'paypal',
    pg_catalog.clock_timestamp() + interval '30 minutes'
  )
  returning * into v_purchase;
  return v_purchase;
end;
$$;

revoke all on function public.begin_luna_point_paypal_purchase(uuid, integer, numeric) from public, anon, authenticated;
grant execute on function public.begin_luna_point_paypal_purchase(uuid, integer, numeric) to service_role;

create or replace function public.record_luna_point_paypal_result(
  p_purchase_id uuid,
  p_order_id text,
  p_capture_id text,
  p_capture_status text,
  p_amount numeric,
  p_currency text
)
returns public.luna_point_purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.luna_point_purchases;
  v_balance integer;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'PayPal payments must be recorded by the payment backend.';
  end if;
  if upper(coalesce(p_capture_status, '')) <> 'COMPLETED'
    or nullif(btrim(coalesce(p_capture_id, '')), '') is null
    or upper(coalesce(p_currency, '')) <> 'USD' then
    raise exception using errcode = '22023', message = 'PayPal has not confirmed a completed USD payment.';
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
  if p_amount is distinct from v_purchase.price_usd then
    raise exception using errcode = '22023', message = 'PayPal amount does not match this Luna Points purchase.';
  end if;
  if v_purchase.status = 'paid' then
    if v_purchase.paypal_capture_id is distinct from p_capture_id then
      raise exception using errcode = '22023', message = 'A different PayPal capture was already recorded for this purchase.';
    end if;
    return v_purchase;
  end if;
  if v_purchase.status not in ('pending', 'initiating') then
    raise exception using errcode = 'P0001', message = 'This Luna Points purchase is no longer active.';
  end if;

  update public.luna_point_purchases
  set status = 'paid',
      paypal_capture_id = p_capture_id,
      failure_reason = null,
      updated_at = pg_catalog.clock_timestamp()
  where id = p_purchase_id
  returning * into v_purchase;

  insert into public.luna_point_accounts(user_id)
  values (v_purchase.user_id)
  on conflict (user_id) do nothing;
  update public.luna_point_accounts
  set balance = balance + v_purchase.points,
      updated_at = pg_catalog.clock_timestamp()
  where user_id = v_purchase.user_id
  returning balance into v_balance;
  insert into public.luna_point_ledger(user_id, amount, balance_after, entry_type, reference_id, description)
  values (
    v_purchase.user_id, v_purchase.points, v_balance, 'purchase', v_purchase.id,
    'Purchased ' || v_purchase.points::text || ' Luna Points for USD $'
      || pg_catalog.to_char(v_purchase.price_usd, 'FM999999990.00')
      || ' with PayPal'
  )
  on conflict (reference_id) where entry_type = 'purchase' do nothing;

  return v_purchase;
end;
$$;

revoke all on function public.record_luna_point_paypal_result(uuid, text, text, text, numeric, text) from public, anon, authenticated;
grant execute on function public.record_luna_point_paypal_result(uuid, text, text, text, numeric, text) to service_role;

notify pgrst, 'reload schema';
