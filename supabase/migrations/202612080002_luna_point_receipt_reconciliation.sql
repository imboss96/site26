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
      'Purchased 50 Luna Points for USD 0.50'
    )
    on conflict (reference_id) where entry_type = 'purchase' do nothing;
  end if;
  return v_purchase;
end;
$$;

notify pgrst, 'reload schema';
