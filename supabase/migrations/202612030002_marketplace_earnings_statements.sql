-- Phase 11: seller statements and printable order receipts.

create or replace function public.get_my_marketplace_earnings_statement(
  p_from timestamptz,
  p_to timestamptz
)
returns table (
  currency text,
  opening_pending numeric,
  opening_cleared numeric,
  opening_reserved numeric,
  period_pending_movement numeric,
  period_cleared_movement numeric,
  period_reserved_movement numeric,
  closing_pending numeric,
  closing_cleared numeric,
  closing_reserved numeric,
  period_gross_sales numeric,
  period_platform_fees numeric,
  period_refund_deductions numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Sign in to view marketplace earnings statements.';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '367 days' then
    raise exception using errcode = '22023', message = 'Choose a statement period of up to 366 days.';
  end if;

  return query
  with scoped_entries as (
    select
      entry.currency,
      entry.created_at,
      entry.balance_bucket,
      entry.amount,
      entry.event_type,
      entry.gross_amount,
      entry.platform_fee_amount
    from public.marketplace_earnings_ledger as entry
    where entry.seller_id = auth.uid()
      and entry.created_at < p_to
  ),
  statement_totals as (
    select
      scoped_entries.currency,
      coalesce(sum(scoped_entries.amount) filter (
        where scoped_entries.created_at < p_from and scoped_entries.balance_bucket = 'pending'
      ), 0) as opening_pending,
      coalesce(sum(scoped_entries.amount) filter (
        where scoped_entries.created_at < p_from and scoped_entries.balance_bucket = 'cleared'
      ), 0) as opening_cleared,
      coalesce(sum(scoped_entries.amount) filter (
        where scoped_entries.created_at < p_from and scoped_entries.balance_bucket = 'reserved'
      ), 0) as opening_reserved,
      coalesce(sum(scoped_entries.amount) filter (
        where scoped_entries.created_at >= p_from and scoped_entries.balance_bucket = 'pending'
      ), 0) as period_pending_movement,
      coalesce(sum(scoped_entries.amount) filter (
        where scoped_entries.created_at >= p_from and scoped_entries.balance_bucket = 'cleared'
      ), 0) as period_cleared_movement,
      coalesce(sum(scoped_entries.amount) filter (
        where scoped_entries.created_at >= p_from and scoped_entries.balance_bucket = 'reserved'
      ), 0) as period_reserved_movement,
      coalesce(sum(scoped_entries.gross_amount) filter (
        where scoped_entries.created_at >= p_from and scoped_entries.event_type = 'sale_pending'
      ), 0) as period_gross_sales,
      coalesce(sum(scoped_entries.platform_fee_amount) filter (
        where scoped_entries.created_at >= p_from and scoped_entries.event_type = 'sale_pending'
      ), 0) as period_platform_fees,
      coalesce(sum(-scoped_entries.amount) filter (
        where scoped_entries.created_at >= p_from and scoped_entries.event_type = 'refund_deduction'
      ), 0) as period_refund_deductions
    from scoped_entries
    group by scoped_entries.currency
  )
  select
    statement_totals.currency,
    statement_totals.opening_pending,
    statement_totals.opening_cleared,
    statement_totals.opening_reserved,
    statement_totals.period_pending_movement,
    statement_totals.period_cleared_movement,
    statement_totals.period_reserved_movement,
    statement_totals.opening_pending + statement_totals.period_pending_movement,
    statement_totals.opening_cleared + statement_totals.period_cleared_movement,
    statement_totals.opening_reserved + statement_totals.period_reserved_movement,
    statement_totals.period_gross_sales,
    statement_totals.period_platform_fees,
    statement_totals.period_refund_deductions
  from statement_totals
  order by statement_totals.currency;
end;
$$;

create or replace function public.list_my_marketplace_earnings_statement_entries(
  p_from timestamptz,
  p_to timestamptz
)
returns table (
  id uuid,
  order_id uuid,
  service_title text,
  event_type text,
  balance_bucket text,
  amount numeric,
  currency text,
  gross_amount numeric,
  platform_fee_amount numeric,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Sign in to view marketplace earnings statements.';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '367 days' then
    raise exception using errcode = '22023', message = 'Choose a statement period of up to 366 days.';
  end if;

  return query
  select
    entry.id,
    entry.order_id,
    marketplace_order.service_title,
    entry.event_type,
    entry.balance_bucket,
    entry.amount,
    entry.currency,
    entry.gross_amount,
    entry.platform_fee_amount,
    entry.created_at
  from public.marketplace_earnings_ledger as entry
  join public.marketplace_orders as marketplace_order on marketplace_order.id = entry.order_id
  where entry.seller_id = auth.uid()
    and entry.created_at >= p_from
    and entry.created_at < p_to
  order by entry.created_at, entry.id;
end;
$$;

create or replace function public.get_my_marketplace_earnings_receipt(p_order_id uuid)
returns table (
  order_id uuid,
  service_title text,
  currency text,
  order_status text,
  order_created_at timestamptz,
  paid_at timestamptz,
  completed_at timestamptz,
  gross_amount numeric,
  platform_fee_amount numeric,
  seller_net_amount numeric,
  refund_deductions numeric,
  pending_balance numeric,
  cleared_balance numeric,
  reserved_balance numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    marketplace_order.id,
    marketplace_order.service_title,
    marketplace_order.currency,
    marketplace_order.status,
    marketplace_order.created_at,
    marketplace_order.paid_at,
    marketplace_order.completed_at,
    coalesce(sum(entry.gross_amount) filter (where entry.event_type = 'sale_pending'), 0),
    coalesce(sum(entry.platform_fee_amount) filter (where entry.event_type = 'sale_pending'), 0),
    coalesce(sum(entry.amount) filter (where entry.event_type = 'sale_pending'), 0),
    coalesce(sum(-entry.amount) filter (where entry.event_type = 'refund_deduction'), 0),
    coalesce(sum(entry.amount) filter (where entry.balance_bucket = 'pending'), 0),
    coalesce(sum(entry.amount) filter (where entry.balance_bucket = 'cleared'), 0),
    coalesce(sum(entry.amount) filter (where entry.balance_bucket = 'reserved'), 0)
  from public.marketplace_earnings_ledger as entry
  join public.marketplace_orders as marketplace_order on marketplace_order.id = entry.order_id
  where entry.seller_id = auth.uid()
    and entry.order_id = p_order_id
  group by
    marketplace_order.id,
    marketplace_order.service_title,
    marketplace_order.currency,
    marketplace_order.status,
    marketplace_order.created_at,
    marketplace_order.paid_at,
    marketplace_order.completed_at
  having bool_or(entry.event_type = 'sale_pending');
$$;

revoke all on function public.get_my_marketplace_earnings_statement(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.get_my_marketplace_earnings_statement(timestamptz, timestamptz) to authenticated;
revoke all on function public.list_my_marketplace_earnings_statement_entries(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.list_my_marketplace_earnings_statement_entries(timestamptz, timestamptz) to authenticated;
revoke all on function public.get_my_marketplace_earnings_receipt(uuid) from public, anon, authenticated;
grant execute on function public.get_my_marketplace_earnings_receipt(uuid) to authenticated;
