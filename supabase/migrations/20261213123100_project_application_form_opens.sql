create table public.project_application_form_opens (
  project_id uuid not null references public.projects(id) on delete cascade,
  tester_id uuid not null references public.profiles(id) on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (project_id, tester_id)
);

create index project_application_form_opens_tester_idx
  on public.project_application_form_opens (tester_id, project_id);

alter table public.project_application_form_opens enable row level security;
revoke all on table public.project_application_form_opens from public, anon, authenticated;
grant select, insert on table public.project_application_form_opens to authenticated;

create policy "Freelancers record their own Google Form opens"
  on public.project_application_form_opens
  for insert
  to authenticated
  with check (
    tester_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles profile
      where profile.id = (select auth.uid())
        and profile.role = 'tester'
    )
    and exists (
      select 1
      from public.projects project
      where project.id = project_id
        and project.status = 'active'
        and nullif(btrim(project.project_data ->> 'applicationFormUrl'), '') is not null
    )
  );

create policy "Participants and project staff view Google Form opens"
  on public.project_application_form_opens
  for select
  to authenticated
  using (
    tester_id = (select auth.uid())
    or public.can_manage_projects()
    or public.can_review_submissions()
    or exists (
      select 1
      from public.projects project
      where project.id = project_id
        and project.client_id = (select auth.uid())
    )
  );