-- Published organization jobs are public to browse; applications remain private/authenticated.
grant select on public.job_listings to anon;

drop policy if exists "public can browse published jobs" on public.job_listings;
create policy "public can browse published jobs"
  on public.job_listings
  for select to anon
  using (
    status = 'published'
    and (application_deadline is null or application_deadline >= current_date)
  );

notify pgrst, 'reload schema';
