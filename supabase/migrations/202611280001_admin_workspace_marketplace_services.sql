drop policy if exists "admin accounts create their own freelancer services"
  on public.freelancer_services;

create policy "admin accounts create their own freelancer services"
  on public.freelancer_services
  for insert to authenticated
  with check (
    seller_id = auth.uid()
    and exists (
      select 1
      from public.profiles
      where id = auth.uid()
        and role = 'admin'
    )
  );

drop policy if exists "sellers manage their own freelancer services"
  on public.freelancer_services;

create policy "sellers manage their own freelancer services"
  on public.freelancer_services
  for update to authenticated
  using (
    seller_id = auth.uid()
    or public.is_marketplace_super_admin()
  )
  with check (
    public.is_marketplace_super_admin()
    or (
      seller_id = auth.uid()
      and exists (
        select 1
        from public.profiles
        where id = auth.uid()
          and role in ('tester', 'admin')
      )
    )
  );
