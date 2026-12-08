alter table public.marketplace_seller_profiles
  add column if not exists hourly_rate_kes integer;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conrelid = 'public.marketplace_seller_profiles'::regclass
      and conname = 'marketplace_seller_profiles_hourly_rate_check'
  ) then
    alter table public.marketplace_seller_profiles
      add constraint marketplace_seller_profiles_hourly_rate_check
      check (hourly_rate_kes is null or hourly_rate_kes between 1 and 100000);
  end if;
end
$$;

create or replace function public.set_marketplace_seller_hourly_rate(p_hourly_rate_kes integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller_id uuid := auth.uid();
  v_hourly_rate integer;
begin
  if v_seller_id is null then
    raise exception using errcode = '28000', message = 'Sign in to update your hourly rate.';
  end if;
  if not exists (
    select 1
    from public.profiles
    where id = v_seller_id and role = 'tester'
  ) then
    raise exception using errcode = '42501', message = 'Only freelancers can update an hourly rate.';
  end if;
  if p_hourly_rate_kes is not null and p_hourly_rate_kes not between 1 and 100000 then
    raise exception using errcode = '22023', message = 'Enter an hourly rate from KES 1 to KES 100,000, or leave it blank to hide it.';
  end if;

  perform public.refresh_marketplace_seller_profile(v_seller_id);
  update public.marketplace_seller_profiles
  set hourly_rate_kes = p_hourly_rate_kes,
      updated_at = pg_catalog.clock_timestamp()
  where seller_id = v_seller_id
  returning hourly_rate_kes into v_hourly_rate;

  return v_hourly_rate;
end;
$$;

create or replace function public.get_public_marketplace_seller_hourly_rate(p_seller_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select seller_profile.hourly_rate_kes
  from public.marketplace_seller_profiles as seller_profile
  where seller_profile.seller_id = p_seller_id
    and seller_profile.moderation_status <> 'suspended'
    and exists (
      select 1
      from public.freelancer_services as service
      where service.seller_id = p_seller_id
        and service.status = 'published'
    );
$$;

alter table public.job_listings
  add column if not exists salary_period text not null default 'unspecified';

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conrelid = 'public.job_listings'::regclass
      and conname = 'job_listings_salary_period_check'
  ) then
    alter table public.job_listings
      add constraint job_listings_salary_period_check
      check (salary_period in ('hourly', 'monthly', 'yearly', 'fixed', 'unspecified'));
  end if;
end
$$;

revoke all on function public.set_marketplace_seller_hourly_rate(integer) from public, anon;
grant execute on function public.set_marketplace_seller_hourly_rate(integer) to authenticated;
revoke all on function public.get_public_marketplace_seller_hourly_rate(uuid) from public;
grant execute on function public.get_public_marketplace_seller_hourly_rate(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
