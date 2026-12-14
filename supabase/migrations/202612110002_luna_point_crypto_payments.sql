alter table public.luna_point_purchases
  add column payment_method text not null default 'mpesa',
  add column crypto_payment_id text unique,
  add column crypto_pay_currency text,
  add column crypto_network text,
  add column crypto_pay_amount numeric(28, 12),
  add column crypto_pay_address text,
  add column crypto_payin_extra_id text,
  add column crypto_payment_status text,
  add column crypto_claim_token uuid;

alter table public.luna_point_purchases
  alter column amount_kes drop not null,
  alter column exchange_rate drop not null,
  alter column exchange_rate_source drop not null,
  alter column exchange_rate_at drop not null,
  alter column phone_number drop not null;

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
    )
  );

create or replace function public.begin_luna_point_crypto_purchase(
  p_user_id uuid,
  p_points integer,
  p_price_usd numeric,
  p_pay_currency text
)
returns public.luna_point_purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.luna_point_purchases;
  v_currency text := lower(trim(coalesce(p_pay_currency, '')));
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'Crypto purchases must be created by the payment backend.';
  end if;
  if v_currency !~ '^usdt[a-z0-9]*$' then
    raise exception using errcode = '22023', message = 'Choose a supported USDT network.';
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
    if v_purchase.payment_method <> 'crypto'
      or v_purchase.points <> p_points
      or v_purchase.price_usd <> p_price_usd
      or v_purchase.crypto_pay_currency <> v_currency then
      raise exception using
        errcode = 'P0001',
        message = 'Another Luna Points purchase is already pending. Complete it or wait for it to expire before choosing another payment.';
    end if;
    return v_purchase;
  end if;

  insert into public.luna_point_purchases(
    user_id, points, price_usd, payment_method, crypto_pay_currency,
    hold_expires_at
  ) values (
    p_user_id, p_points, p_price_usd, 'crypto', v_currency,
    pg_catalog.clock_timestamp() + interval '10 minutes'
  )
  returning * into v_purchase;
  return v_purchase;
end;
$$;

create or replace function public.claim_luna_point_crypto_purchase(
  p_purchase_id uuid,
  p_claim_token uuid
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
    raise exception using errcode = '42501', message = 'Crypto checkouts must be started by the payment backend.';
  end if;

  update public.luna_point_purchases
  set status = 'initiating',
      crypto_claim_token = p_claim_token,
      provider_external_reference = 'LPCRYPTO' || replace(id::text, '-', ''),
      updated_at = pg_catalog.clock_timestamp()
  where id = p_purchase_id
    and payment_method = 'crypto'
    and status = 'pending'
    and crypto_claim_token is null
  returning * into v_purchase;
  if found then return v_purchase; end if;

  select * into v_purchase
  from public.luna_point_purchases
  where id = p_purchase_id;
  return v_purchase;
end;
$$;

create or replace function public.record_luna_point_crypto_result(
  p_purchase_id uuid,
  p_payment_id text,
  p_order_id text,
  p_payment_status text,
  p_price_amount numeric,
  p_price_currency text,
  p_pay_currency text,
  p_pay_amount numeric,
  p_actually_paid numeric,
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
  v_status text := lower(trim(coalesce(p_payment_status, '')));
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'Crypto payment callbacks must be processed by the payment backend.';
  end if;
  if v_status not in ('waiting', 'confirming', 'confirmed', 'sending', 'partially_paid', 'finished', 'failed', 'expired', 'refunded') then
    raise exception using errcode = '22023', message = 'Unsupported crypto payment status.';
  end if;

  select * into v_purchase
  from public.luna_point_purchases
  where id = p_purchase_id
    and payment_method = 'crypto'
    and crypto_payment_id = p_payment_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Crypto payment does not match a Luna Points purchase.';
  end if;
  if p_order_id is distinct from v_purchase.id::text
    or lower(coalesce(p_price_currency, '')) <> 'usd'
    or p_price_amount is distinct from v_purchase.price_usd
    or lower(coalesce(p_pay_currency, '')) <> v_purchase.crypto_pay_currency
    or p_pay_amount is null
    or pg_catalog.abs(p_pay_amount - v_purchase.crypto_pay_amount) > 0.00000001 then
    raise exception using errcode = '22023', message = 'Crypto payment details do not match this Luna Points purchase.';
  end if;
  if v_status = 'finished'
    and (p_actually_paid is null or p_actually_paid + 0.00000001 < v_purchase.crypto_pay_amount) then
    raise exception using errcode = '22023', message = 'The provider has not confirmed the full crypto payment.';
  end if;
  if v_purchase.status = 'paid' then return v_purchase; end if;

  update public.luna_point_purchases
  set status = case
        when v_status = 'finished' then 'paid'
        when v_status = 'failed' then 'failed'
        when v_status = 'expired' then 'expired'
        when v_status = 'refunded' then 'failed'
        else status
      end,
      crypto_payment_status = v_status,
      failure_reason = case
        when v_status = 'partially_paid' then 'Crypto payment is incomplete. Send the remaining amount to the same payment address.'
        when v_status = 'failed' then 'The crypto payment failed.'
        when v_status = 'expired' then 'The crypto payment expired before completion.'
        when v_status = 'refunded' then 'The crypto payment was refunded by the provider.'
        when v_status = 'finished' then null
        else failure_reason
      end,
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
        || ' with USDT (' || v_purchase.crypto_pay_currency || ')'
    )
    on conflict (reference_id) where entry_type = 'purchase' do nothing;
  end if;
  return v_purchase;
end;
$$;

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
  if v_purchase.payment_method <> 'mpesa' then
    raise exception using errcode = '22023', message = 'M-Pesa callback does not match an M-Pesa purchase.';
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

create or replace function public.claim_luna_point_purchase_stk(
  p_purchase_id uuid,
  p_claim_token uuid
)
returns public.luna_point_purchases
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.luna_point_purchases;
begin
  update public.luna_point_purchases
  set status = 'initiating',
      stk_claim_token = p_claim_token,
      provider_external_reference = 'LP' || replace(id::text, '-', ''),
      updated_at = pg_catalog.clock_timestamp()
  where id = p_purchase_id
    and payment_method = 'mpesa'
    and status = 'pending'
    and stk_claim_token is null
  returning * into v_purchase;
  if found then return v_purchase; end if;

  select * into v_purchase
  from public.luna_point_purchases
  where id = p_purchase_id;
  return v_purchase;
end;
$$;

revoke all on function public.begin_luna_point_crypto_purchase(uuid, integer, numeric, text) from public, anon, authenticated;
revoke all on function public.claim_luna_point_crypto_purchase(uuid, uuid) from public, anon, authenticated;
revoke all on function public.record_luna_point_crypto_result(uuid, text, text, text, numeric, text, text, numeric, numeric, jsonb) from public, anon, authenticated;
revoke all on function public.claim_luna_point_purchase_stk(uuid, uuid) from public, anon, authenticated;
grant execute on function public.begin_luna_point_crypto_purchase(uuid, integer, numeric, text) to service_role;
grant execute on function public.claim_luna_point_crypto_purchase(uuid, uuid) to service_role;
grant execute on function public.record_luna_point_crypto_result(uuid, text, text, text, numeric, text, text, numeric, numeric, jsonb) to service_role;
grant execute on function public.claim_luna_point_purchase_stk(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
