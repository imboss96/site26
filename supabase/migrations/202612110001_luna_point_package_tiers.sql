alter table public.luna_point_purchases
  drop constraint if exists luna_point_purchases_points_check,
  drop constraint if exists luna_point_purchases_price_usd_check;

alter table public.luna_point_purchases
  add constraint luna_point_purchases_package_price_check
  check (
    (points = 50 and price_usd = 0.50)
    or (points = 150 and price_usd = 1.25)
    or (points = 500 and price_usd = 4.00)
    or (points = 1000 and price_usd = 7.50)
  );

drop function if exists public.begin_luna_point_purchase(uuid, integer, numeric, text, timestamptz, text);

create function public.begin_luna_point_purchase(
  p_user_id uuid,
  p_points integer,
  p_price_usd numeric,
  p_amount_kes integer,
  p_exchange_rate numeric,
  p_exchange_rate_source text,
  p_exchange_rate_at timestamptz,
  p_phone_number text
)
returns public.luna_point_purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.luna_point_purchases;
begin
  insert into public.luna_point_accounts(user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;
  perform 1
  from public.luna_point_accounts
  where user_id = p_user_id
  for update;

  update public.luna_point_purchases
  set status = 'expired', updated_at = pg_catalog.clock_timestamp()
  where user_id = p_user_id and status in ('pending', 'initiating') and hold_expires_at <= pg_catalog.clock_timestamp();

  select * into v_purchase
  from public.luna_point_purchases
  where user_id = p_user_id and status in ('pending', 'initiating')
  limit 1
  for update;
  if found then
    if v_purchase.points <> p_points or v_purchase.price_usd <> p_price_usd then
      raise exception using
        errcode = 'P0001',
        message = 'A different Luna Points purchase is already pending. Complete it or wait for it to expire before choosing another package.';
    end if;
    return v_purchase;
  end if;

  insert into public.luna_point_purchases(
    user_id, points, price_usd, amount_kes, exchange_rate,
    exchange_rate_source, exchange_rate_at, phone_number
  ) values (
    p_user_id, p_points, p_price_usd, p_amount_kes, p_exchange_rate,
    left(p_exchange_rate_source, 120), p_exchange_rate_at, p_phone_number
  )
  returning * into v_purchase;
  return v_purchase;
end;
$$;

revoke all on function public.begin_luna_point_purchase(uuid, integer, numeric, integer, numeric, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.begin_luna_point_purchase(uuid, integer, numeric, integer, numeric, text, timestamptz, text) to service_role;

create or replace function public.record_luna_point_purchase_result(
  p_purchase_id uuid,
  p_tinypesa_id text,
  p_result_code integer,
  p_amount_kes integer,
  p_receipt text,
  p_callback_payload jsonb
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
  select * into v_purchase
  from public.luna_point_purchases
  where id = p_purchase_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Luna Points purchase was not found.';
  end if;
  if v_purchase.tinypesa_request_id is not null and v_purchase.tinypesa_request_id <> p_tinypesa_id then
    raise exception using errcode = '22023', message = 'TinyPesa request does not match this Luna Points purchase.';
  end if;
  if v_purchase.amount_kes <> p_amount_kes then
    raise exception using errcode = '22023', message = 'TinyPesa amount does not match this Luna Points purchase.';
  end if;

  if v_purchase.status = 'paid' then
    if v_purchase.mpesa_receipt is null and nullif(btrim(coalesce(p_receipt, '')), '') is not null then
      update public.luna_point_purchases
      set mpesa_receipt = left(btrim(p_receipt), 80),
          callback_payload = p_callback_payload,
          updated_at = pg_catalog.clock_timestamp()
      where id = p_purchase_id
      returning * into v_purchase;
    end if;
    return v_purchase;
  end if;

  update public.luna_point_purchases
  set tinypesa_request_id = p_tinypesa_id,
      status = case when p_result_code = 0 then 'paid' else 'failed' end,
      mpesa_receipt = nullif(left(btrim(coalesce(p_receipt, '')), 80), ''),
      failure_reason = case when p_result_code = 0 then null else 'M-Pesa payment was not completed.' end,
      callback_payload = p_callback_payload,
      updated_at = pg_catalog.clock_timestamp()
  where id = p_purchase_id
  returning * into v_purchase;

  if v_purchase.status = 'paid' then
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
    )
    on conflict (reference_id) where entry_type = 'purchase' do nothing;
  end if;
  return v_purchase;
end;
$$;

notify pgrst, 'reload schema';
