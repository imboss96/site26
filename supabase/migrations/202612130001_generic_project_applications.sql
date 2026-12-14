alter table public.applications
  add column if not exists portfolio_url text;

alter table public.applications
  drop constraint if exists applications_portfolio_url_check,
  add constraint applications_portfolio_url_check
    check (
      portfolio_url is null
      or (
        char_length(portfolio_url) <= 2048
        and portfolio_url ~* '^https?://[^[:space:]]+$'
      )
    );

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
    if p_application_fee_payment_id is not null
      and v_application.application_fee_payment_id = p_application_fee_payment_id then
      return v_application;
    end if;
    raise exception 'You have already applied to this project.';
  end if;

  if v_project.application_fee_kes > 0 and p_application_fee_payment_id is null then
    raise exception 'Pay the project application fee before applying.';
  end if;

  if v_project.application_fee_kes = 0 and p_application_fee_payment_id is not null then
    raise exception 'This project does not require an application fee.';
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
    p_application_fee_payment_id
  )
  returning * into v_application;

  return v_application;
end;
$$;

revoke all on function public.submit_project_application(uuid, text, text, uuid) from public, anon;
grant execute on function public.submit_project_application(uuid, text, text, uuid) to authenticated;

create or replace function public.guard_tester_project_application_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is distinct from old.tester_id or public.is_admin() then
    return new;
  end if;

  if new.id is distinct from old.id
    or new.project_id is distinct from old.project_id
    or new.tester_id is distinct from old.tester_id
    or new.status is distinct from old.status
    or new.experience_note is distinct from old.experience_note
    or new.portfolio_url is distinct from old.portfolio_url
    or new.applied_at is distinct from old.applied_at
    or new.last_invite_sent_at is distinct from old.last_invite_sent_at
    or new.invite_history is distinct from old.invite_history
    or new.application_fee_payment_id is distinct from old.application_fee_payment_id then
    raise exception 'Freelancers cannot change application details or review status.'
      using errcode = '42501';
  end if;

  if old.invite_status is distinct from 'invited'
    or (
      new.invite_status is distinct from 'accepted'
      and new.invite_status is distinct from 'declined'
    ) then
    raise exception 'Only a pending project invitation can be accepted or declined.'
      using errcode = '42501';
  end if;

  if new.invite_status = 'accepted' and new.accepted_invite_at is null then
    raise exception 'An accepted invitation must include its acceptance time.'
      using errcode = '22023';
  end if;

  if new.invite_status = 'declined'
    and (
      new.accepted_invite_at is distinct from old.accepted_invite_at
      or new.selected_devices is distinct from old.selected_devices
    ) then
    raise exception 'Declining an invitation cannot change acceptance details.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists applications_guard_tester_update on public.applications;
create trigger applications_guard_tester_update
  before update on public.applications
  for each row
  execute function public.guard_tester_project_application_update();

notify pgrst, 'reload schema';
