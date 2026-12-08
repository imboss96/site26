-- Keep job application resumes private and share them only with the applicant and hiring organization.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'job-application-resumes',
  'job-application-resumes',
  false,
  10485760,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "job applicants upload resumes for open jobs" on storage.objects;
create policy "job applicants upload resumes for open jobs"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'job-application-resumes'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[2] = auth.uid()::text
    and name ~* '\.(pdf|doc|docx)$'
    and exists (
      select 1 from public.profiles profile
      where profile.id = auth.uid() and profile.role = 'tester'
    )
    and exists (
      select 1 from public.job_listings job
      where job.id::text = (storage.foldername(name))[1]
        and job.status = 'published'
        and (job.application_deadline is null or job.application_deadline >= current_date)
    )
  );

drop policy if exists "applicants and hiring organizations read submitted resumes" on storage.objects;
create policy "applicants and hiring organizations read submitted resumes"
  on storage.objects
  for select to authenticated
  using (
    bucket_id = 'job-application-resumes'
    and array_length(storage.foldername(name), 1) = 2
    and exists (
      select 1
      from public.job_applications application
      join public.job_listings job on job.id = application.job_id
      where application.resume_url = name
        and (
          application.applicant_id = auth.uid()
          or job.organization_id = auth.uid()
          or public.is_admin()
        )
    )
  );

drop policy if exists "applicants delete their own unsubmitted resumes" on storage.objects;
create policy "applicants delete their own unsubmitted resumes"
  on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'job-application-resumes'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[2] = auth.uid()::text
    and not exists (
      select 1 from public.job_applications application
      where application.resume_url = name
    )
  );
