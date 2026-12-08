-- A marketplace payment left pending/initiating (prompt ignored, timed out, or the callback
-- never arrived) previously blocked every retry: begin_marketplace_payment kept returning it,
-- so no new M-Pesa prompt was sent and a corrected phone number was ignored.
-- An STK prompt is only valid for about a minute, so after 3 minutes the checkout is re-armed.
create or replace function public.begin_marketplace_payment(
  p_order_id uuid,
  p_buyer_id uuid,
  p_phone_number text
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
  if v_order.currency <> 'KES' then
    raise exception using errcode = '22023', message = 'Marketplace checkout currently supports KES orders only.';
  end if;
  if v_order.subtotal_amount <> round(v_order.subtotal_amount, 0) then
    raise exception using errcode = '22023', message = 'KES marketplace orders must use whole-shilling amounts.';
  end if;
  if v_order.status <> 'awaiting_payment' then
    select * into v_payment from public.marketplace_payments where order_id = p_order_id;
    if found then return v_payment; end if;
    raise exception using errcode = '55000', message = 'This order is not awaiting payment.';
  end if;
  if p_phone_number is null or p_phone_number !~ '^254[17][0-9]{8}$' then
    raise exception using errcode = '22023', message = 'A valid Kenyan mobile number is required.';
  end if;

  select * into v_payment from public.marketplace_payments where order_id = p_order_id for update;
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
        amount_kes = round(v_order.subtotal_amount)::integer,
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
      order_id, buyer_id, provider_external_reference, phone_number, amount_kes
    ) values (
      p_order_id, p_buyer_id, v_reference, p_phone_number, round(v_order.subtotal_amount)::integer
    ) returning * into v_payment;
  end if;
  return v_payment;
end;
$$;

revoke all on function public.begin_marketplace_payment(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.begin_marketplace_payment(uuid, uuid, text) to service_role;
