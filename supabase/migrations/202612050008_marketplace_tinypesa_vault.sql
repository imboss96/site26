-- Keep provider credentials encrypted with Supabase Vault. The application backend
-- accesses these narrow RPCs using its service role; browser roles cannot execute them.
create extension if not exists supabase_vault with schema vault;

create or replace function public.get_marketplace_tinypesa_secret()
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = 'marketplace_tinypesa_configuration'
  order by created_at desc
  limit 1;
$$;

create or replace function public.set_marketplace_tinypesa_secret(p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
begin
  if nullif(trim(coalesce(p_secret, '')), '') is null then
    raise exception using errcode = '22023', message = 'TinyPesa settings cannot be empty.';
  end if;

  select id into v_secret_id
  from vault.secrets
  where name = 'marketplace_tinypesa_configuration'
  order by created_at desc
  limit 1;

  if v_secret_id is null then
    perform vault.create_secret(p_secret, 'marketplace_tinypesa_configuration', 'TinyPesa collection credentials managed in Marketplace Settings.');
  else
    perform vault.update_secret(v_secret_id, p_secret, 'marketplace_tinypesa_configuration', 'TinyPesa collection credentials managed in Marketplace Settings.');
  end if;
end;
$$;

revoke all on function public.get_marketplace_tinypesa_secret() from public, anon, authenticated;
revoke all on function public.set_marketplace_tinypesa_secret(text) from public, anon, authenticated;
grant execute on function public.get_marketplace_tinypesa_secret() to service_role;
grant execute on function public.set_marketplace_tinypesa_secret(text) to service_role;
