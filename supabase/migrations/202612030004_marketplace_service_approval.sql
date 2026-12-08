-- Phase 12: require Super Admin review before new or edited services are published.

alter table public.freelancer_services
  add column if not exists moderation_status text not null default 'approved',
  add column if not exists moderated_by uuid references public.profiles(id) on delete set null,
  add column if not exists moderated_at timestamptz,
  add column if not exists moderation_reason text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.freelancer_services'::regclass
      and conname = 'freelancer_services_moderation_status_check'
  ) then
    alter table public.freelancer_services
      add constraint freelancer_services_moderation_status_check
      check (moderation_status in ('draft', 'pending', 'approved', 'rejected'));
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.freelancer_services'::regclass
      and conname = 'freelancer_services_moderation_reason_check'
  ) then
    alter table public.freelancer_services
      add constraint freelancer_services_moderation_reason_check
      check (
        moderation_reason is null
        or char_length(trim(moderation_reason)) between 1 and 2000
      );
  end if;
end;
$$;

update public.freelancer_services
set moderation_status = 'draft'
where status = 'draft'
  and moderation_status = 'approved';

alter table public.freelancer_services
  alter column moderation_status set default 'draft';

create index if not exists freelancer_services_moderation_queue_idx
  on public.freelancer_services (updated_at asc, id)
  where moderation_status = 'pending';

create or replace function public.guard_marketplace_service_publication()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_listing_changed boolean;
begin
  if public.is_marketplace_super_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.moderated_by := null;
    new.moderated_at := null;
    new.moderation_reason := null;
    if new.status = 'published' then
      new.status := 'draft';
      new.moderation_status := 'pending';
    else
      new.moderation_status := 'draft';
    end if;
    return new;
  end if;

  new.moderation_status := old.moderation_status;
  new.moderated_by := old.moderated_by;
  new.moderated_at := old.moderated_at;
  new.moderation_reason := old.moderation_reason;

  v_listing_changed :=
    (to_jsonb(new) - array[
      'id', 'seller_id', 'status', 'created_at', 'updated_at',
      'moderation_status', 'moderated_by', 'moderated_at', 'moderation_reason'
    ]) is distinct from
    (to_jsonb(old) - array[
      'id', 'seller_id', 'status', 'created_at', 'updated_at',
      'moderation_status', 'moderated_by', 'moderated_at', 'moderation_reason'
    ]);

  if old.moderation_status = 'pending' and new.status = 'paused' then
    new.moderation_status := 'draft';
    new.moderated_by := null;
    new.moderated_at := null;
    new.moderation_reason := null;
    return new;
  end if;

  if v_listing_changed then
    if new.status = 'published' then
      new.status := 'draft';
      new.moderation_status := 'pending';
      new.moderated_by := null;
      new.moderated_at := null;
      new.moderation_reason := null;
      new.updated_at := clock_timestamp();
    elsif old.moderation_status = 'approved' then
      new.moderation_status := 'draft';
      new.moderated_by := null;
      new.moderated_at := null;
      new.moderation_reason := null;
    end if;
  end if;

  if new.status = 'published' and old.moderation_status <> 'approved' then
    new.status := 'draft';
    new.moderation_status := 'pending';
    new.moderated_by := null;
    new.moderated_at := null;
    new.moderation_reason := null;
    new.updated_at := clock_timestamp();
  end if;

  return new;
end;
$$;

drop trigger if exists guard_marketplace_service_publication on public.freelancer_services;
create trigger guard_marketplace_service_publication
  before insert or update on public.freelancer_services
  for each row execute function public.guard_marketplace_service_publication();

create or replace function public.list_marketplace_service_approval_queue(
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  service_id uuid,
  seller_id uuid,
  seller_name text,
  title text,
  description text,
  category text,
  price_amount numeric,
  currency text,
  delivery_days integer,
  standard_price_amount numeric,
  standard_delivery_days integer,
  standard_description text,
  premium_price_amount numeric,
  premium_delivery_days integer,
  premium_description text,
  image_url text,
  media jsonb,
  created_at timestamptz,
  updated_at timestamptz,
  moderation_reason text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;

  return query
  select
    service.id,
    service.seller_id,
    coalesce(nullif(trim(profile.name), ''), 'Freelancer'),
    service.title,
    service.description,
    service.category,
    service.price_amount,
    service.currency,
    service.delivery_days,
    service.standard_price_amount,
    service.standard_delivery_days,
    service.standard_description,
    service.premium_price_amount,
    service.premium_delivery_days,
    service.premium_description,
    service.image_url,
    service.media,
    service.created_at,
    service.updated_at,
    service.moderation_reason
  from public.freelancer_services as service
  join public.profiles as profile on profile.id = service.seller_id
  where service.moderation_status = 'pending'
  order by service.updated_at asc, service.id
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_moderate_marketplace_service(
  p_service_id uuid,
  p_decision text,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_service public.freelancer_services;
  v_previous_status text;
  v_previous_moderation_status text;
  v_new_status text;
  v_new_moderation_status text;
begin
  if not public.is_marketplace_super_admin() then
    raise exception using errcode = '42501', message = 'Marketplace super admin access required.';
  end if;
  if p_decision is null or p_decision not in ('approve', 'reject') then
    raise exception using errcode = '22023', message = 'Choose a valid service moderation decision.';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 10 and 2000 then
    raise exception using errcode = '22023', message = 'Provide a moderation reason between 10 and 2,000 characters.';
  end if;

  select *
  into v_service
  from public.freelancer_services as service
  where service.id = p_service_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Freelancer service not found.';
  end if;
  if v_service.moderation_status <> 'pending' then
    raise exception using errcode = '55000', message = 'This service is no longer awaiting moderation.';
  end if;

  v_previous_status := v_service.status;
  v_previous_moderation_status := v_service.moderation_status;
  v_new_status := case when p_decision = 'approve' then 'published' else 'draft' end;
  v_new_moderation_status := case when p_decision = 'approve' then 'approved' else 'rejected' end;

  update public.freelancer_services
  set status = v_new_status,
      moderation_status = v_new_moderation_status,
      moderated_by = auth.uid(),
      moderated_at = clock_timestamp(),
      moderation_reason = trim(p_reason),
      updated_at = clock_timestamp()
  where id = v_service.id
  returning * into v_service;

  perform public.record_marketplace_admin_audit(
    case when p_decision = 'approve' then 'service_approved' else 'service_rejected' end,
    'freelancer_service',
    v_service.id,
    jsonb_build_object('status', v_previous_status, 'moderation_status', v_previous_moderation_status),
    jsonb_build_object('status', v_new_status, 'moderation_status', v_new_moderation_status),
    p_reason
  );

  return v_service.id;
end;
$$;

revoke all on function public.guard_marketplace_service_publication() from public, anon, authenticated;
revoke all on function public.list_marketplace_service_approval_queue(integer, integer) from public, anon, authenticated;
grant execute on function public.list_marketplace_service_approval_queue(integer, integer) to authenticated;
revoke all on function public.admin_moderate_marketplace_service(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_moderate_marketplace_service(uuid, text, text) to authenticated;
