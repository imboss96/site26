create or replace function public.list_my_received_marketplace_seller_recommendations()
returns table (
  id uuid,
  recommender_name text,
  recommender_title text,
  company text,
  relationship text,
  recommendation_text text,
  status text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception using errcode = '28000', message = 'Sign in to review recommendations.';
  end if;
  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = v_user
      and profile.role = 'tester'
  ) then
    raise exception using errcode = '42501', message = 'Only freelancers can manage received recommendations.';
  end if;

  return query
  select
    recommendation.id,
    coalesce(
      nullif(pg_catalog.btrim(recommender.name), ''),
      nullif(pg_catalog.btrim(recommender.profile_data -> 'testerProfile' ->> 'name'), ''),
      nullif(pg_catalog.btrim(recommender.profile_data -> 'clientProfile' ->> 'name'), ''),
      'Trainluna member'
    ),
    recommendation.recommender_title,
    recommendation.company,
    recommendation.relationship,
    recommendation.recommendation_text,
    recommendation.status,
    recommendation.created_at
  from public.marketplace_seller_recommendations as recommendation
  join public.profiles as recommender
    on recommender.id = recommendation.recommender_id
  where recommendation.seller_id = v_user
  order by recommendation.created_at desc;
end;
$$;

revoke all on function public.list_my_received_marketplace_seller_recommendations() from public, anon, authenticated;
grant execute on function public.list_my_received_marketplace_seller_recommendations() to authenticated;
