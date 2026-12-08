create or replace function public.list_public_marketplace_seller_profiles(p_seller_ids uuid[])
returns table (
  seller_id uuid,
  seller_name text,
  seller_avatar text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    profile.id,
    coalesce(
      nullif(pg_catalog.btrim(profile.profile_data -> 'testerProfile' ->> 'name'), ''),
      nullif(pg_catalog.btrim(profile.profile_data -> 'clientProfile' ->> 'name'), ''),
      nullif(pg_catalog.btrim(profile.name), ''),
      'Freelancer'
    ),
    coalesce(
      nullif(pg_catalog.btrim(profile.avatar_url), ''),
      nullif(pg_catalog.btrim(profile.profile_data -> 'testerProfile' ->> 'avatar'), ''),
      nullif(pg_catalog.btrim(profile.profile_data -> 'clientProfile' ->> 'avatar'), '')
    )
  from public.profiles as profile
  where profile.id = any(coalesce(p_seller_ids, '{}'::uuid[]))
    and exists (
      select 1
      from public.freelancer_services as service
      where service.seller_id = profile.id
        and service.status = 'published'
    )
    and not exists (
      select 1
      from public.marketplace_seller_profiles as seller_profile
      where seller_profile.seller_id = profile.id
        and seller_profile.moderation_status = 'suspended'
    );
$$;

revoke all on function public.list_public_marketplace_seller_profiles(uuid[]) from public;
grant execute on function public.list_public_marketplace_seller_profiles(uuid[]) to anon, authenticated;

notify pgrst, 'reload schema';
