create table if not exists public.job_listings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.profiles(id) on delete cascade,
  organization_name text not null check (char_length(btrim(organization_name)) between 1 and 120),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  employment_type text not null check (employment_type in ('Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary')),
  workplace_type text not null check (workplace_type in ('On-site', 'Hybrid', 'Remote')),
  location text not null default '' check (char_length(location) <= 160),
  description text not null check (char_length(btrim(description)) between 30 and 12000),
  requirements text not null default '' check (char_length(requirements) <= 8000),
  salary_min numeric(12,2) check (salary_min is null or salary_min >= 0),
  salary_max numeric(12,2) check (salary_max is null or salary_max >= 0),
  salary_currency text not null default 'KES' check (salary_currency in ('KES', 'USD', 'EUR', 'GBP')),
  application_deadline date,
  status text not null default 'published' check (status in ('published', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (salary_min is null or salary_max is null or salary_max >= salary_min)
);

create index if not exists job_listings_public_created_idx
  on public.job_listings(status, created_at desc);
create index if not exists job_listings_organization_idx
  on public.job_listings(organization_id, created_at desc);

create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.job_listings(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  candidate_name text not null check (char_length(btrim(candidate_name)) between 1 and 120),
  candidate_email text not null check (char_length(btrim(candidate_email)) <= 254),
  cover_letter text not null check (char_length(btrim(cover_letter)) between 20 and 6000),
  resume_url text check (resume_url is null or char_length(resume_url) <= 2048),
  status text not null default 'submitted' check (status in ('submitted', 'reviewing', 'shortlisted', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(job_id, applicant_id)
);

create index if not exists job_applications_job_created_idx
  on public.job_applications(job_id, created_at desc);
create index if not exists job_applications_candidate_created_idx
  on public.job_applications(applicant_id, created_at desc);

alter table public.job_listings enable row level security;
alter table public.job_applications enable row level security;

revoke all on public.job_listings from anon, authenticated;
revoke all on public.job_applications from anon, authenticated;
grant select, insert, update, delete on public.job_listings to authenticated;
grant select, insert on public.job_applications to authenticated;

drop policy if exists "published jobs and owners are visible" on public.job_listings;
create policy "published jobs and owners are visible"
  on public.job_listings for select to authenticated
  using (status = 'published' or organization_id = auth.uid() or public.is_admin());

drop policy if exists "organizations create their own jobs" on public.job_listings;
create policy "organizations create their own jobs"
  on public.job_listings for insert to authenticated
  with check (
    organization_id = auth.uid()
    and exists (select 1 from public.profiles profile where profile.id = auth.uid() and profile.role in ('client', 'admin'))
  );

drop policy if exists "organizations update their own jobs" on public.job_listings;
create policy "organizations update their own jobs"
  on public.job_listings for update to authenticated
  using (organization_id = auth.uid() or public.is_admin())
  with check (organization_id = auth.uid() or public.is_admin());

drop policy if exists "organizations delete their own jobs" on public.job_listings;
create policy "organizations delete their own jobs"
  on public.job_listings for delete to authenticated
  using (organization_id = auth.uid() or public.is_admin());

drop policy if exists "candidates and hiring organizations read applications" on public.job_applications;
create policy "candidates and hiring organizations read applications"
  on public.job_applications for select to authenticated
  using (
    applicant_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.job_listings job
      where job.id = job_id and job.organization_id = auth.uid()
    )
  );

drop policy if exists "testers apply to published jobs" on public.job_applications;
create policy "testers apply to published jobs"
  on public.job_applications for insert to authenticated
  with check (
    applicant_id = auth.uid()
    and status = 'submitted'
    and exists (select 1 from public.profiles profile where profile.id = auth.uid() and profile.role = 'tester')
    and exists (
      select 1 from public.job_listings job
      where job.id = job_id
        and job.status = 'published'
        and (job.application_deadline is null or job.application_deadline >= current_date)
    )
  );

create or replace function public.update_job_application_status(p_application_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.job_listings;
begin
  if p_status not in ('reviewing', 'shortlisted', 'rejected') then
    raise exception using errcode = '22023', message = 'Choose a valid application status.';
  end if;

  select job.* into v_job
  from public.job_applications application
  join public.job_listings job on job.id = application.job_id
  where application.id = p_application_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'Job application not found.';
  end if;
  if v_job.organization_id <> auth.uid() and not public.is_admin() then
    raise exception using errcode = '42501', message = 'Only the hiring organization can update this application.';
  end if;

  update public.job_applications
  set status = p_status, updated_at = clock_timestamp()
  where id = p_application_id;
end;
$$;

revoke all on function public.update_job_application_status(uuid, text) from public, anon;
grant execute on function public.update_job_application_status(uuid, text) to authenticated;

notify pgrst, 'reload schema';
