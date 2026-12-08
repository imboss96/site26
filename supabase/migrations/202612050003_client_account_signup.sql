create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
begin
  v_role := case
    when new.raw_user_meta_data ->> 'signup_account_type' = 'client' then 'client'::public.user_role
    else 'tester'::public.user_role
  end;

  insert into public.profiles (id, email, name, avatar_url, role, company)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'avatar_url',
    v_role,
    case when v_role = 'client' then coalesce(new.raw_user_meta_data ->> 'company_name', '') else '' end
  )
  on conflict (id) do update
  set email = excluded.email,
      updated_at = now();
  return new;
end;
$$;

create or replace function public.complete_signup_account_type(
  p_account_type text,
  p_organization_name text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in to finish account setup.';
  end if;
  if p_account_type not in ('tester', 'client') then
    raise exception using errcode = '22023', message = 'Choose a valid account type.';
  end if;
  if p_account_type = 'client'
    and (p_organization_name is null or char_length(btrim(p_organization_name)) not between 2 and 160) then
    raise exception using errcode = '22023', message = 'Enter an organization name between 2 and 160 characters.';
  end if;
  if exists (select 1 from public.profiles where id = v_user_id and role = 'admin') then
    raise exception using errcode = '42501', message = 'Administrator account type cannot be changed here.';
  end if;

  update public.profiles
  set role = p_account_type::public.user_role,
      company = case when p_account_type = 'client' then btrim(p_organization_name) else company end,
      updated_at = clock_timestamp()
  where id = v_user_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'Account profile was not found.';
  end if;
end;
$$;

revoke all on function public.complete_signup_account_type(text, text) from public, anon;
grant execute on function public.complete_signup_account_type(text, text) to authenticated;

notify pgrst, 'reload schema';
