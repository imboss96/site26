update public.projects
set application_fee_kes = 0
where application_fee_kes <> 0;

alter table public.projects
  alter column application_fee_kes set default 0,
  drop constraint if exists projects_application_fee_must_be_zero,
  add constraint projects_application_fee_must_be_zero
    check (application_fee_kes = 0);

drop function if exists public.begin_application_fee_checkout(uuid, uuid, text, boolean);
drop function if exists public.claim_application_fee_stk_request(uuid, uuid);

drop trigger if exists application_fee_payments_sync_project_slots on public.application_fee_payments;
drop function if exists public.sync_project_application_fee_slots();

drop trigger if exists applications_link_application_fee_payment on public.applications;
drop function if exists public.link_application_fee_payment();

create or replace function public.refresh_project_application_slots(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  applicant_count integer;
begin
  select count(*)::integer
    into applicant_count
    from public.applications
    where project_id = p_project_id;

  update public.projects
  set slots_filled = applicant_count,
      status = case
        when applicant_count >= slots_total then 'closed'
        else status
      end,
      updated_at = now()
  where id = p_project_id;
end;
$$;

create or replace function public.guard_project_application_capacity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  slot_capacity integer;
  project_status text;
  project_deadline date;
  submitted_count integer;
begin
  if tg_op = 'UPDATE' then
    if new.application_fee_payment_id is distinct from old.application_fee_payment_id then
      raise exception 'An application fee payment link cannot be changed'
        using errcode = '42501';
    end if;
    return new;
  end if;

  select slots_total, status::text, deadline
    into slot_capacity, project_status, project_deadline
    from public.projects
    where id = new.project_id
    for update;

  if not found then
    raise exception 'The selected project does not exist.';
  end if;

  if project_status <> 'active'
    or (project_deadline is not null and project_deadline < current_date) then
    raise exception 'This project is no longer accepting applications.';
  end if;

  select count(*)::integer
    into submitted_count
    from public.applications
    where project_id = new.project_id;

  if submitted_count >= slot_capacity then
    raise exception 'This project has no remaining slots.';
  end if;

  return new;
end;
$$;

create or replace function public.submit_project_application(
  p_project_id uuid,
  p_experience_note text,
  p_portfolio_url text default null,
  p_application_fee_payment_id uuid default null
)
returns public.applications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tester_id uuid := auth.uid();
  v_project public.projects;
  v_application public.applications;
  v_experience_note text := btrim(coalesce(p_experience_note, ''));
  v_portfolio_url text := nullif(btrim(coalesce(p_portfolio_url, '')), '');
begin
  if v_tester_id is null then
    raise exception 'Sign in as a freelancer before applying.'
      using errcode = '28000';
  end if;

  if not exists (
    select 1
    from public.profiles
    where id = v_tester_id
      and role::text = 'tester'
  ) then
    raise exception 'Only freelancer accounts can apply to projects.'
      using errcode = '42501';
  end if;

  if char_length(v_experience_note) < 20 or char_length(v_experience_note) > 4000 then
    raise exception 'Your application message must be between 20 and 4000 characters.'
      using errcode = '22023';
  end if;

  if v_portfolio_url is not null
    and (
      char_length(v_portfolio_url) > 2048
      or v_portfolio_url !~* '^https?://[^[:space:]]+$'
    ) then
    raise exception 'Enter a valid http or https portfolio link.'
      using errcode = '22023';
  end if;

  select *
    into v_project
    from public.projects
    where id = p_project_id
    for update;

  if not found then
    raise exception 'The selected project does not exist.';
  end if;

  if v_project.status::text <> 'active'
    or (v_project.deadline is not null and v_project.deadline < current_date) then
    raise exception 'This project is no longer accepting applications.';
  end if;

  select *
    into v_application
    from public.applications
    where project_id = p_project_id
      and tester_id = v_tester_id;

  if found then
    return v_application;
  end if;

  insert into public.applications (
    project_id,
    tester_id,
    status,
    selected_devices,
    experience_note,
    portfolio_url,
    application_fee_payment_id
  )
  values (
    p_project_id,
    v_tester_id,
    'pending',
    '{}',
    v_experience_note,
    v_portfolio_url,
    null
  )
  returning * into v_application;

  return v_application;
end;
$$;

revoke all on function public.submit_project_application(uuid, text, text, uuid) from public, anon;
grant execute on function public.submit_project_application(uuid, text, text, uuid) to authenticated;

select public.refresh_project_application_slots(id) from public.projects;

notify pgrst, 'reload schema';