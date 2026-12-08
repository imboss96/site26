-- The marketplace payment callback previously ignored the M-Pesa result code, so a
-- failed STK push (for example insufficient balance) could still be recorded as paid.
drop function if exists public.record_marketplace_payment_result(text, text, integer, text, text, jsonb);

create or replace function public.record_marketplace_payment_result(
  p_tinypesa_id text,
  p_external_reference text,
  p_result_code integer,
  p_amount_kes integer,
  p_phone_number text,
  p_receipt text,
  p_callback_payload jsonb
)
returns public.marketplace_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.marketplace_payments;
  v_order public.marketplace_orders;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception using errcode = '42501', message = 'Marketplace payment callbacks must be processed by the payment backend.';
  end if;
  select * into v_payment
  from public.marketplace_payments
  where provider_external_reference = p_external_reference
  for update;
  if not found then raise exception using errcode = 'P0002', message = 'Marketplace payment was not found.'; end if;
  if v_payment.status = 'paid' then return v_payment; end if;
  if v_payment.tinypesa_request_id is not null and v_payment.tinypesa_request_id <> p_tinypesa_id then
    raise exception using errcode = '22023', message = 'TinyPesa request ID does not match the marketplace payment.';
  end if;

  if coalesce(p_result_code, 1) <> 0 then
    if v_payment.status in ('pending', 'initiating') then
      update public.marketplace_payments
      set status = 'failed',
          tinypesa_request_id = p_tinypesa_id,
          failure_reason = left(coalesce(
            p_callback_payload #>> '{webhook,Body,stkCallback,ResultDesc}',
            p_callback_payload #>> '{webhook,ResultDesc}',
            'M-Pesa payment was not completed.'
          ), 1000),
          callback_payload = p_callback_payload,
          updated_at = clock_timestamp()
      where id = v_payment.id
      returning * into v_payment;
    end if;
    return v_payment;
  end if;

  if v_payment.amount_kes <> p_amount_kes or v_payment.phone_number <> p_phone_number then
    update public.marketplace_payments
    set status = 'failed', failure_reason = 'Verified payment details did not match the marketplace checkout.', callback_payload = p_callback_payload, updated_at = clock_timestamp()
    where id = v_payment.id
    returning * into v_payment;
    return v_payment;
  end if;
  select * into v_order from public.marketplace_orders where id = v_payment.order_id for update;
  if v_order.status <> 'awaiting_payment' then return v_payment; end if;

  update public.marketplace_payments
  set status = 'paid',
      tinypesa_request_id = p_tinypesa_id,
      mpesa_receipt = nullif(trim(p_receipt), ''),
      callback_payload = p_callback_payload,
      failure_reason = null,
      paid_at = coalesce(paid_at, clock_timestamp()),
      updated_at = clock_timestamp()
  where id = v_payment.id
  returning * into v_payment;

  update public.marketplace_orders
  set status = 'paid', payment_reference = v_payment.provider_external_reference,
      paid_at = coalesce(paid_at, clock_timestamp()), updated_at = clock_timestamp()
  where id = v_order.id;

  insert into public.marketplace_order_events (order_id, actor_id, event_type, from_status, to_status, metadata)
  values (v_order.id, null, 'payment_confirmed', 'awaiting_payment', 'paid', jsonb_build_object('payment_id', v_payment.id, 'receipt', p_receipt));
  insert into public.marketplace_ledger_entries (order_id, payment_id, owner_id, entry_type, amount, currency)
  values
    (v_order.id, v_payment.id, v_order.buyer_id, 'buyer_payment', v_order.subtotal_amount, v_order.currency),
    (v_order.id, v_payment.id, null, 'platform_fee', v_order.platform_fee_amount, v_order.currency),
    (v_order.id, v_payment.id, v_order.seller_id, 'seller_pending', v_order.seller_net_amount, v_order.currency)
  on conflict (payment_id, entry_type) do nothing;
  return v_payment;
end;
$$;

revoke all on function public.record_marketplace_payment_result(text, text, integer, integer, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_marketplace_payment_result(text, text, integer, integer, text, text, jsonb) to service_role;
