-- Review editing, seller replies, and moderation reports.

create table if not exists public.marketplace_review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.marketplace_reviews(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete restrict,
  reason text not null check (char_length(trim(reason)) between 10 and 1000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now(),
  unique (review_id, reporter_id)
);

alter table public.marketplace_review_reports enable row level security;

drop policy if exists "reporters and admins read review reports" on public.marketplace_review_reports;
create policy "reporters and admins read review reports"
  on public.marketplace_review_reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_marketplace_super_admin());

create or replace function public.edit_marketplace_review(
  p_review_id uuid,
  p_rating integer,
  p_review_body text
)
returns public.marketplace_reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_review public.marketplace_reviews;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_rating not between 1 and 5 then raise exception 'Rating must be between 1 and 5'; end if;
  if char_length(trim(coalesce(p_review_body, ''))) not between 10 and 2000 then raise exception 'Review must be between 10 and 2,000 characters'; end if;
  select * into v_review from public.marketplace_reviews where id = p_review_id for update;
  if not found or v_review.buyer_id <> auth.uid() then raise exception 'Only the buyer can edit this review'; end if;
  if now() > v_review.edited_until then raise exception 'The review editing window has closed'; end if;
  update public.marketplace_reviews
    set rating = p_rating, review_body = trim(p_review_body), updated_at = now()
    where id = p_review_id
    returning * into v_review;
  return v_review;
end;
$$;

create or replace function public.report_marketplace_review(
  p_review_id uuid,
  p_reason text
)
returns public.marketplace_review_reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.marketplace_review_reports;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 10 and 1000 then raise exception 'Report reason must be between 10 and 1,000 characters'; end if;
  insert into public.marketplace_review_reports(review_id, reporter_id, reason)
  values (p_review_id, auth.uid(), trim(p_reason))
  on conflict (review_id, reporter_id) do update set reason = excluded.reason, status = 'open'
  returning * into v_report;
  return v_report;
end;
$$;

create or replace function public.set_marketplace_review_visibility(
  p_review_id uuid,
  p_status text
)
returns public.marketplace_reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_review public.marketplace_reviews;
begin
  if not public.is_marketplace_super_admin() then raise exception 'Marketplace admin access required'; end if;
  if p_status not in ('published', 'hidden') then raise exception 'Invalid review visibility'; end if;
  update public.marketplace_reviews set status = p_status, updated_at = now() where id = p_review_id returning * into v_review;
  if not found then raise exception 'Review not found'; end if;
  return v_review;
end;
$$;

revoke all on function public.edit_marketplace_review(uuid, integer, text) from public, anon;
grant execute on function public.edit_marketplace_review(uuid, integer, text) to authenticated;
revoke all on function public.report_marketplace_review(uuid, text) from public, anon;
grant execute on function public.report_marketplace_review(uuid, text) to authenticated;
revoke all on function public.set_marketplace_review_visibility(uuid, text) from public, anon, authenticated;
grant execute on function public.set_marketplace_review_visibility(uuid, text) to authenticated;
