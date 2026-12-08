update public.marketplace_settings
set payout_verification_deposit_kes = 0,
    updated_at = pg_catalog.clock_timestamp()
where singleton = true;

update public.job_applications
set payout_verification_required_kes = 0,
    updated_at = pg_catalog.clock_timestamp()
where payout_verification_required_kes <> 0;

revoke all on function public.admin_set_payout_verification_deposit_kes(integer, text)
  from public, anon, authenticated, service_role;

alter table public.job_applications
  drop constraint if exists job_applications_status_check;
alter table public.job_applications
  add constraint job_applications_status_check
  check (status in ('submitted', 'reviewing', 'shortlisted', 'approved', 'accepted', 'declined', 'rejected'));

create or replace function public.update_job_application_status(
  p_application_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
  v_current_status text;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to review job applications.';
  end if;
  if p_status is null or p_status not in ('reviewing', 'shortlisted', 'approved', 'rejected') then
    raise exception using errcode = '22023', message = 'Choose a valid application status.';
  end if;

  select job.organization_id, application.status
    into v_organization_id, v_current_status
  from public.job_applications as application
  join public.job_listings as job on job.id = application.job_id
  where application.id = p_application_id
  for update of application;

  if not found then
    raise exception using errcode = 'P0002', message = 'Job application not found.';
  end if;
  if v_organization_id is distinct from auth.uid() and not public.is_admin() then
    raise exception using errcode = '42501', message = 'Only the hiring organization can update this application.';
  end if;
  if v_current_status in ('accepted', 'declined') then
    raise exception using errcode = '22023', message = 'A candidate decision cannot be changed by the organization.';
  end if;

  update public.job_applications
  set status = p_status,
      payout_verification_required_kes = 0,
      updated_at = pg_catalog.clock_timestamp()
  where id = p_application_id;
end;
$$;

revoke all on function public.update_job_application_status(uuid, text) from public, anon;
grant execute on function public.update_job_application_status(uuid, text) to authenticated;

create or replace function public.accept_job_offer(p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.job_applications;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to accept the offer.';
  end if;

  select * into v_application
  from public.job_applications
  where id = p_application_id
  for update;

  if not found or v_application.applicant_id <> auth.uid() then
    raise exception using errcode = '42501', message = 'This offer does not belong to your account.';
  end if;
  if v_application.status <> 'approved' then
    raise exception using errcode = '22023', message = 'This offer is not awaiting your acceptance.';
  end if;

  update public.job_applications
  set status = 'accepted',
      updated_at = pg_catalog.clock_timestamp()
  where id = p_application_id;
end;
$$;

create or replace function public.decline_job_offer(p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_applicant_id uuid;
  v_status text;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to respond to the offer.';
  end if;

  select applicant_id, status
    into v_applicant_id, v_status
  from public.job_applications
  where id = p_application_id
  for update;

  if not found or v_applicant_id <> auth.uid() then
    raise exception using errcode = '42501', message = 'This offer does not belong to your account.';
  end if;
  if v_status <> 'approved' then
    raise exception using errcode = '22023', message = 'This offer is not awaiting your response.';
  end if;

  update public.job_applications
  set status = 'declined',
      updated_at = pg_catalog.clock_timestamp()
  where id = p_application_id;
end;
$$;

revoke all on function public.accept_job_offer(uuid) from public, anon;
grant execute on function public.accept_job_offer(uuid) to authenticated;
revoke all on function public.decline_job_offer(uuid) from public, anon;
grant execute on function public.decline_job_offer(uuid) to authenticated;

create table if not exists public.job_tasks (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.job_applications(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text not null check (char_length(btrim(description)) between 10 and 5000),
  due_date date,
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'submitted', 'changes_requested', 'completed')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists job_tasks_application_created_idx
  on public.job_tasks (application_id, created_at desc);

create table if not exists public.job_task_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.job_tasks(id) on delete cascade,
  actor_id uuid not null references public.profiles(id),
  actor_role text not null check (actor_role in ('organization', 'freelancer')),
  event_type text not null
    check (event_type in ('created', 'in_progress', 'submitted', 'changes_requested', 'completed')),
  note text not null default '' check (char_length(note) <= 3000),
  created_at timestamptz not null default now()
);

create index if not exists job_task_events_task_created_idx
  on public.job_task_events (task_id, created_at);

alter table public.job_tasks enable row level security;
alter table public.job_task_events enable row level security;
revoke all on public.job_tasks from anon, authenticated;
revoke all on public.job_task_events from anon, authenticated;
grant select on public.job_tasks to authenticated;
grant select on public.job_task_events to authenticated;

drop policy if exists "job participants read assigned tasks" on public.job_tasks;
create policy "job participants read assigned tasks"
  on public.job_tasks
  for select to authenticated
  using (
    exists (
      select 1
      from public.job_applications as application
      join public.job_listings as job on job.id = application.job_id
      where application.id = job_tasks.application_id
        and (
          application.applicant_id = auth.uid()
          or job.organization_id = auth.uid()
          or public.is_admin()
        )
    )
  );

drop policy if exists "job participants read task activity" on public.job_task_events;
create policy "job participants read task activity"
  on public.job_task_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.job_tasks as task
      join public.job_applications as application on application.id = task.application_id
      join public.job_listings as job on job.id = application.job_id
      where task.id = job_task_events.task_id
        and (
          application.applicant_id = auth.uid()
          or job.organization_id = auth.uid()
          or public.is_admin()
        )
    )
  );

create or replace function public.create_job_task(
  p_application_id uuid,
  p_title text,
  p_description text,
  p_due_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
  v_application_status text;
  v_task_id uuid;
  v_title text := pg_catalog.btrim(coalesce(p_title, ''));
  v_description text := pg_catalog.btrim(coalesce(p_description, ''));
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to assign a task.';
  end if;
  if pg_catalog.char_length(v_title) not between 3 and 120 then
    raise exception using errcode = '22023', message = 'Task titles must be between 3 and 120 characters.';
  end if;
  if pg_catalog.char_length(v_description) not between 10 and 5000 then
    raise exception using errcode = '22023', message = 'Task descriptions must be between 10 and 5,000 characters.';
  end if;
  if p_due_date is not null and p_due_date < current_date then
    raise exception using errcode = '22023', message = 'Choose a due date that is today or later.';
  end if;

  select job.organization_id, application.status
    into v_organization_id, v_application_status
  from public.job_applications as application
  join public.job_listings as job on job.id = application.job_id
  where application.id = p_application_id
  for update of application;

  if not found then
    raise exception using errcode = 'P0002', message = 'Job application not found.';
  end if;
  if v_organization_id is distinct from auth.uid() and not public.is_admin() then
    raise exception using errcode = '42501', message = 'Only the hiring organization can assign tasks.';
  end if;
  if v_application_status <> 'accepted' then
    raise exception using errcode = '22023', message = 'The freelancer must accept the offer before tasks can be assigned.';
  end if;

  insert into public.job_tasks (application_id, title, description, due_date, created_by)
  values (p_application_id, v_title, v_description, p_due_date, auth.uid())
  returning id into v_task_id;

  insert into public.job_task_events (task_id, actor_id, actor_role, event_type)
  values (v_task_id, auth.uid(), 'organization', 'created');

  return v_task_id;
end;
$$;

create or replace function public.update_job_task_status(
  p_task_id uuid,
  p_status text,
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.job_tasks;
  v_applicant_id uuid;
  v_organization_id uuid;
  v_application_status text;
  v_actor_role text;
  v_note text := pg_catalog.btrim(coalesce(p_note, ''));
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Sign in to update this task.';
  end if;
  if p_status is null or p_status not in ('in_progress', 'submitted', 'changes_requested', 'completed') then
    raise exception using errcode = '22023', message = 'Choose a valid task status.';
  end if;
  if pg_catalog.char_length(v_note) > 3000 then
    raise exception using errcode = '22023', message = 'Task notes cannot exceed 3,000 characters.';
  end if;
  if p_status in ('submitted', 'changes_requested') and pg_catalog.char_length(v_note) < 10 then
    raise exception using errcode = '22023', message = 'Add a note of at least 10 characters for this task update.';
  end if;

  select task.* into v_task
  from public.job_tasks as task
  where task.id = p_task_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Job task not found.';
  end if;

  select application.applicant_id, job.organization_id, application.status
    into v_applicant_id, v_organization_id, v_application_status
  from public.job_applications as application
  join public.job_listings as job on job.id = application.job_id
  where application.id = v_task.application_id;

  if v_application_status <> 'accepted' then
    raise exception using errcode = '22023', message = 'Only an accepted freelancer can work on assigned tasks.';
  end if;

  if auth.uid() = v_organization_id or public.is_admin() then
    v_actor_role := 'organization';
    if v_task.status <> 'submitted' or p_status not in ('changes_requested', 'completed') then
      raise exception using errcode = '22023', message = 'Organizations can request changes or complete tasks that are submitted for review.';
    end if;
  elsif auth.uid() = v_applicant_id then
    v_actor_role := 'freelancer';
    if not (
      (v_task.status = 'not_started' and p_status = 'in_progress')
      or (v_task.status in ('in_progress', 'changes_requested') and p_status = 'submitted')
    ) then
      raise exception using errcode = '22023', message = 'This task cannot be moved to the selected status.';
    end if;
  else
    raise exception using errcode = '42501', message = 'Only the assigned freelancer or hiring organization may update this task.';
  end if;

  update public.job_tasks
  set status = p_status,
      updated_at = pg_catalog.clock_timestamp()
  where id = p_task_id;

  insert into public.job_task_events (task_id, actor_id, actor_role, event_type, note)
  values (p_task_id, auth.uid(), v_actor_role, p_status, v_note);
end;
$$;

revoke all on function public.create_job_task(uuid, text, text, date) from public, anon, authenticated;
grant execute on function public.create_job_task(uuid, text, text, date) to authenticated;
revoke all on function public.update_job_task_status(uuid, text, text) from public, anon, authenticated;
grant execute on function public.update_job_task_status(uuid, text, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1
      from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'job_tasks'
    ) then
    alter publication supabase_realtime add table public.job_tasks;
  end if;
end;
$$;

notify pgrst, 'reload schema';
