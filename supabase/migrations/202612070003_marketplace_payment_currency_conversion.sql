-- Marketplace checkout is M-Pesa (KES) only, but orders can be priced in other currencies.
-- The payment backend quotes the order in KES at the current exchange rate and passes the
-- result here. The order, ledger and earnings stay in the order currency; only the M-Pesa
-- charge (marketplace_payments.amount_kes) is in shillings, and the rate used is recorded.
alter table public.marketplace_payments
  add column if not exists source_currency text,
  add column if not exists source_amount numeric(12, 2),
  add column if not exists exchange_rate numeric(18, 8),
  add column if not exists rate_quoted_at timestamptz;

drop function if exists public.begin_marketplace_payment(uuid, uuid, text);

create or replace function public.begin_marketplace_payment(
  p_order_id uuid,
  p_buyer_id uuid,
  p_phone_number text,
  p_amount_kes integer default null,
  p_exchange_rate numeric default null,
  p_rate_quoted_at timestamptz default null
)
returns public.marketplace_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.marketplace_orders;
  v_payment public.marketplace_payments;
  v_reference text;
  v_amount_kes integer;
  v_rate numeric;
  v_rate_quoted_at timestamptz;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception using errcode = '42501', message = 'Marketplace payment checkouts must be created by the payment backend.';
  end if;
  select * into v_order
  from public.marketplace_orders
  where id = p_order_id and buyer_id = p_buyer_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Marketplace order was not found.';
  end if;
  if v_order.status <> 'awaiting_payment' then
    select * into v_payment from public.marketplace_payments where order_id = p_order_id;
    if found then return v_payment; end if;
    raise exception using errcode = '55000', message = 'This order is not awaiting payment.';
  end if;
  if p_phone_number is null or p_phone_number !~ '^254[17][0-9]{8}$' then
    raise exception using errcode = '22023', message = 'A valid Kenyan mobile number is required.';
  end if;

  if v_order.currency = 'KES' then
    if v_order.subtotal_amount <> round(v_order.subtotal_amount, 0) then
      raise exception using errcode = '22023', message = 'KES marketplace orders must use whole-shilling amounts.';
    end if;
    v_amount_kes := round(v_order.subtotal_amount)::integer;
    v_rate := null;
    v_rate_quoted_at := null;
  else
    if p_amount_kes is null or p_amount_kes <= 0 or p_exchange_rate is null or p_exchange_rate <= 0 then
      raise exception using errcode = '22023', message = 'A KES quote is required to pay for a non-KES order.';
    end if;
    v_amount_kes := p_amount_kes;
    v_rate := p_exchange_rate;
    v_rate_quoted_at := p_rate_quoted_at;
  end if;

  select * into v_payment from public.marketplace_payments where order_id = p_order_id for update;
  -- A pending checkout keeps its quoted amount until it goes stale (an STK prompt lasts about a
  -- minute); after 3 minutes the next attempt is re-armed with a fresh quote and phone number.
  if found and (
    v_payment.status = 'paid'
    or (v_payment.status in ('pending', 'initiating') and v_payment.updated_at > clock_timestamp() - interval '3 minutes')
  ) then
    return v_payment;
  end if;
  v_reference := coalesce(v_payment.provider_external_reference, 'MKT-' || upper(replace(p_order_id::text, '-', '')));

  if found then
    update public.marketplace_payments
    set buyer_id = p_buyer_id,
        phone_number = p_phone_number,
        amount_kes = v_amount_kes,
        source_currency = v_order.currency,
        source_amount = v_order.subtotal_amount,
        exchange_rate = v_rate,
        rate_quoted_at = v_rate_quoted_at,
        status = 'pending',
        tinypesa_request_id = null,
        checkout_claim_token = null,
        failure_reason = null,
        callback_payload = null,
        updated_at = clock_timestamp()
    where id = v_payment.id
    returning * into v_payment;
  else
    insert into public.marketplace_payments (
      order_id, buyer_id, provider_external_reference, phone_number, amount_kes,
      source_currency, source_amount, exchange_rate, rate_quoted_at
    ) values (
      p_order_id, p_buyer_id, v_reference, p_phone_number, v_amount_kes,
      v_order.currency, v_order.subtotal_amount, v_rate, v_rate_quoted_at
    ) returning * into v_payment;
  end if;
  return v_payment;
end;
$$;

revoke all on function public.begin_marketplace_payment(uuid, uuid, text, integer, numeric, timestamptz) from public, anon, authenticated;
grant execute on function public.begin_marketplace_payment(uuid, uuid, text, integer, numeric, timestamptz) to service_role;
