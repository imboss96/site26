-- Phase 13: seller weekly availability and date-based time off.

create table if not exists public.marketplace_seller_weekly_availability (
  seller_id uuid not null references public.marketplace_seller_profiles(seller_id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  updated_at timestamptz not null default now(),
  primary key (seller_id, weekday),
  check (start_time < end_time)
);

create table if not exists public.marketplace_seller_time_off_dates (
  seller_id uuid not null references public.marketplace_seller_profiles(seller_id) on delete cascade,
  unavailable_date date not null,
  created_at timestamptz not null default now(),
  primary key (seller_id, unavailable_date)
);

alter table public.marketplace_seller_weekly_availability enable row level security;
alter table public.marketplace_seller_time_off_dates enable row level security;
revoke all on public.marketplace_seller_weekly_availability from public, anon, authenticated;
revoke all on public.marketplace_seller_time_off_dates from public, anon, authenticated;

create or replace function public.get_marketplace_seller_availability(p_seller_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile public.marketplace_seller_profiles;
  v_local_today date := (current_timestamp at time zone 'UTC')::date;
begin
  if p_seller_id is null then
    raise exception using errcode = '22023', message = 'A freelancer ID is required.';
  end if;

  select * into v_profile
  from public.marketplace_seller_profiles
  where seller_id = p_seller_id;
  if not found then
    return null;
  end if;

  if v_profile.timezone is not null
    and exists (
      select 1
      from pg_catalog.pg_timezone_names as timezones
      where timezones.name = v_profile.timezone
    ) then
    v_local_today := (current_timestamp at time zone v_profile.timezone)::date;
  end if;

  if v_profile.moderation_status = 'suspended'
    and auth.uid() is distinct from p_seller_id
    and not public.is_marketplace_super_admin() then
    return null;
  end if;

  return jsonb_build_object(
    'seller_id', v_profile.seller_id,
    'availability_status', v_profile.availability_status,
    'timezone', v_profile.timezone,
    'weekly_schedule', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'weekday', schedule.weekday,
          'start_time', to_char(schedule.start_time, 'HH24:MI'),
          'end_time', to_char(schedule.end_time, 'HH24:MI')
        )
        order by schedule.weekday
      )
      from public.marketplace_seller_weekly_availability as schedule
      where schedule.seller_id = p_seller_id
    ), '[]'::jsonb),
    'time_off_dates', coalesce((
      select jsonb_agg(to_char(time_off.unavailable_date, 'YYYY-MM-DD') order by time_off.unavailable_date)
      from public.marketplace_seller_time_off_dates as time_off
      where time_off.seller_id = p_seller_id
        and time_off.unavailable_date >= v_local_today
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.save_marketplace_seller_availability(
  p_weekly_schedule jsonb,
  p_time_off_dates date[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller_id uuid := auth.uid();
  v_item jsonb;
  v_weekday smallint;
  v_start_time time;
  v_end_time time;
  v_seen_days boolean[] := array_fill(false, array[7]);
  v_time_off_dates date[] := coalesce(p_time_off_dates, '{}'::date[]);
begin
  if v_seller_id is null then
    raise exception using errcode = '28000', message = 'Sign in to update your availability calendar.';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = v_seller_id and role = 'tester'
  ) then
    raise exception using errcode = '42501', message = 'Only freelancers can update an availability calendar.';
  end if;
  if p_weekly_schedule is null
    or jsonb_typeof(p_weekly_schedule) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Provide up to seven weekly availability windows.';
  end if;
  if jsonb_array_length(p_weekly_schedule) > 7 then
    raise exception using errcode = '22023', message = 'Provide up to seven weekly availability windows.';
  end if;
  if cardinality(v_time_off_dates) > 366
    or exists (select 1 from unnest(v_time_off_dates) as dates(unavailable_date) where unavailable_date is null)
    or cardinality(v_time_off_dates) <> (
      select count(distinct dates.unavailable_date)
      from unnest(v_time_off_dates) as dates(unavailable_date)
    ) then
    raise exception using errcode = '22023', message = 'Time-off dates must be unique and limited to 366 entries.';
  end if;

  perform public.refresh_marketplace_seller_profile(v_seller_id);
  perform 1
  from public.marketplace_seller_profiles
  where seller_id = v_seller_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Freelancer profile not found.';
  end if;

  delete from public.marketplace_seller_weekly_availability
  where seller_id = v_seller_id;
  for v_item in select value from jsonb_array_elements(p_weekly_schedule)
  loop
    if jsonb_typeof(v_item) is distinct from 'object'
      or jsonb_typeof(v_item -> 'weekday') is distinct from 'number'
      or jsonb_typeof(v_item -> 'start_time') is distinct from 'string'
      or jsonb_typeof(v_item -> 'end_time') is distinct from 'string' then
      raise exception using errcode = '22023', message = 'Each weekly window needs a weekday, start time, and end time.';
    end if;

    begin
      v_weekday := (v_item ->> 'weekday')::smallint;
      v_start_time := (v_item ->> 'start_time')::time;
      v_end_time := (v_item ->> 'end_time')::time;
    exception
      when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
        raise exception using errcode = '22023', message = 'A weekly availability window contains an invalid day or time.';
    end;

    if v_weekday not between 0 and 6
      or v_seen_days[v_weekday + 1]
      or v_start_time >= v_end_time then
      raise exception using errcode = '22023', message = 'Use one valid, non-overlapping time window per weekday.';
    end if;
    v_seen_days[v_weekday + 1] := true;

    insert into public.marketplace_seller_weekly_availability (
      seller_id, weekday, start_time, end_time, updated_at
    ) values (
      v_seller_id, v_weekday, v_start_time, v_end_time, clock_timestamp()
    );
  end loop;

  delete from public.marketplace_seller_time_off_dates
  where seller_id = v_seller_id;
  insert into public.marketplace_seller_time_off_dates (seller_id, unavailable_date)
  select v_seller_id, dates.unavailable_date
  from unnest(v_time_off_dates) as dates(unavailable_date);

  update public.marketplace_seller_profiles
  set updated_at = clock_timestamp()
  where seller_id = v_seller_id;

  return public.get_marketplace_seller_availability(v_seller_id);
end;
$$;

revoke all on function public.get_marketplace_seller_availability(uuid) from public, anon, authenticated;
grant execute on function public.get_marketplace_seller_availability(uuid) to anon, authenticated;
revoke all on function public.save_marketplace_seller_availability(jsonb, date[]) from public, anon, authenticated;
grant execute on function public.save_marketplace_seller_availability(jsonb, date[]) to authenticated;

